package conversation

import (
	"context"
	"encoding/json"
	"fmt"
	"strings"

	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/contract"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/internal/biz/interaction"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/internal/biz/queue"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/internal/biz/session"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/internal/biz/turn"
)

// sendJob is the provider delivery of an opened turn, run after commit on the session's job key.
type sendJob struct {
	turnID   string
	nativeID string
	text     string
	attach   []contract.Attachment
	launch   contract.Launch
	reset    contract.SettingsPatch
	compact  bool
}

// open implements queue.Host.Open: it merges the turn sources (a hold keeps the submission
// queued), applies the item's settings, chooses the native session (B17), starts the turn with
// its message, cancels pending detached interactions, updates the main session's send time and
// initial title, and queues the send after commit.
func (u *unit) open(row *queue.Row, trigger contract.TurnTrigger) (contract.Turn, bool, error) {
	var item contract.Input
	if err := json.Unmarshal([]byte(row.Input), &item); err != nil {
		return contract.Turn{}, false, fmt.Errorf("decode queued input: %w", err)
	}
	seq, err := u.repo.NextTurnSeq(u.ctx, u.id())
	if err != nil {
		return contract.Turn{}, false, fmt.Errorf("allocate turn seq: %w", err)
	}
	current, err := u.e.sessionOf(u.ctx, &u.row)
	if err != nil {
		return contract.Turn{}, false, err
	}
	prepared, err := turn.Prepare(u.ctx, &turn.Request{
		Input: contract.TurnInput{
			Session: current, FirstTurn: seq == 1, Submission: row.Resource(), Input: item, Trigger: trigger,
		},
		Archived: current.Archived, Context: row.Context, Tools: u.e.runtime.Tooling(),
	}, u.e.turnSources())
	if err != nil {
		return contract.Turn{}, false, fmt.Errorf("prepare turn: %w", err)
	}
	if prepared.Hold {
		return contract.Turn{}, false, nil
	}
	if err := u.e.runtime.ValidateLaunch(current.Provider, &prepared.Launch); err != nil {
		return contract.Turn{}, false, fmt.Errorf("validate turn launch: %w", err)
	}
	if err := u.applySettings(&prepared); err != nil {
		return contract.Turn{}, false, err
	}
	t, native, err := u.startTurn(seq, "")
	if err != nil {
		return contract.Turn{}, false, err
	}
	text, err := u.providerText(&item, &native, prepared.Context)
	if err != nil {
		return contract.Turn{}, false, err
	}
	if _, err := u.saveMessage(&t, row.ID, &item, false); err != nil {
		return contract.Turn{}, false, err
	}
	if err := u.started(&t, &item); err != nil {
		return contract.Turn{}, false, err
	}
	u.after = append(u.after, prepared.AfterCommit...)
	id, job := u.id(), &sendJob{
		turnID: t.ID, nativeID: native.id, text: text, attach: item.Attachments,
		launch: prepared.Launch, reset: prepared.Reset,
	}
	u.later("send turn", func(ctx context.Context) error { return u.e.send(ctx, id, job) })
	return t.Resource(), true, nil
}

func (u *unit) applySettings(prepared *turn.Prepared) error {
	u.row.Settings = prepared.Settings
	if prepared.Event == nil {
		return nil
	}
	_, err := u.emit("", "", contract.EventConversationUpdated, 0, prepared.Event)
	return err
}

// startTurn chooses the native session and inserts the running turn; requestID is the
// compaction receipt ("" for a normal turn). A session runs at most one turn (B20): the schema
// does not enforce it, so an existing running turn is an internal error. The single write
// connection serializes this check with the insert.
func (u *unit) startTurn(seq int64, requestID string) (TurnRow, nativeChoice, error) {
	if running, ok, err := u.runningTurn(); err != nil {
		return TurnRow{}, nativeChoice{}, err
	} else if ok {
		return TurnRow{}, nativeChoice{}, fmt.Errorf("start turn: session %s already runs turn %s", u.id(), running.ID)
	}
	native, err := u.chooseNative()
	if err != nil {
		return TurnRow{}, native, err
	}
	id, err := u.e.newID()
	if err != nil {
		return TurnRow{}, native, err
	}
	t := TurnRow{
		ID: id, SessionID: u.id(), Seq: seq, NativeSessionID: native.id, Status: contract.TurnRunning,
		CompactionRequestID: requestID, StartedAt: u.ms(),
	}
	if err := u.repo.InsertTurn(u.ctx, &t); err != nil {
		return TurnRow{}, native, fmt.Errorf("insert turn: %w", err)
	}
	u.setRunning(id)
	u.opened = true
	return t, native, nil
}

// providerText is the turn's provider input: the reference prefix, the user's text, then the
// handoff of a replacing native session and the sources' and submission's context.
func (u *unit) providerText(item *contract.Input, native *nativeChoice, sourceContext string) (string, error) {
	prefix, err := u.e.referencePrefix(u.ctx, item.References)
	if err != nil {
		return "", err
	}
	providerContext := sourceContext
	if native.handoff != "" {
		providerContext = strings.TrimSpace(native.handoff + "\n\n" + sourceContext)
	}
	return turn.InputText(prefix, item.Text, providerContext), nil
}

// started emits turn.started, cancels pending detached interactions and, on a main session,
// records the send time and the initial title of turn 1.
func (u *unit) started(t *TurnRow, item *contract.Input) error {
	if _, err := u.emit(t.ID, "", contract.EventTurnStarted, 0, t.Resource()); err != nil {
		return err
	}
	if err := u.cancelPending("", true); err != nil {
		return err
	}
	if !u.main() {
		return nil
	}
	u.row.LastTurnSentAt = u.ms()
	title, ok := session.InitialTitle(u.row.Title, u.row.TitleState, item.Text)
	if t.Seq != 1 || !ok {
		return nil
	}
	u.row.Title, u.row.TitleState = title, contract.TitleInitial
	_, err := u.emit("", "", contract.EventConversationUpdated, 0, contract.ConversationPatch{Title: &title})
	return err
}

// saveMessage inserts a user message of the turn and emits message.created; the message's seq is
// the event's.
func (u *unit) saveMessage(t *TurnRow, submissionID string, item *contract.Input, steered bool) (contract.Message, error) {
	id, err := u.e.newID()
	if err != nil {
		return contract.Message{}, err
	}
	attachments := item.Attachments
	if attachments == nil {
		attachments = []contract.Attachment{}
	}
	message := contract.Message{
		ID: id, TurnID: t.ID, Seq: u.nextSeq(), SubmissionID: submissionID, Kind: item.Kind, Text: item.Text,
		Attachments: attachments, Steered: steered, CreatedAt: u.now,
	}
	if err := u.repo.InsertMessage(u.ctx, u.id(), &message); err != nil {
		return contract.Message{}, fmt.Errorf("insert message: %w", err)
	}
	_, err = u.emit(t.ID, "", contract.EventMessageCreated, 0, message)
	return message, err
}

// cancelPending cancels pending interactions: those of turnID that are not detached when a turn
// ends, or every detached one when a new turn opens.
func (u *unit) cancelPending(turnID string, detached bool) error {
	records, err := u.repo.PendingInteractions(u.ctx, u.id())
	if err != nil {
		return fmt.Errorf("read pending interactions: %w", err)
	}
	cancellable := interaction.Cancellable(records, turnID, detached)
	for i := range cancellable {
		record := &cancellable[i]
		record.Resolve(contract.InteractionCancelled, "", u.now)
		if err := u.resolved(record); err != nil {
			return err
		}
	}
	return nil
}

// resolved saves a resolved interaction and emits interaction.resolved.
func (u *unit) resolved(record *interaction.Record) error {
	if err := u.repo.SaveInteraction(u.ctx, u.id(), record); err != nil {
		return fmt.Errorf("save interaction: %w", err)
	}
	resource := record.Resource()
	_, err := u.emit(record.TurnID, "", contract.EventInteractionResolved, 0, &resource)
	return err
}
