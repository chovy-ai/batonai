package bridge

import (
	"context"
	"encoding/json"
	"fmt"
	"strings"
	"time"

	"github.com/chovy-ai/batonai/daemon/internal/modules/im/contract"
	bizbot "github.com/chovy-ai/batonai/daemon/internal/modules/im/internal/biz/bot"
)

const outboundBatchLimit = 100

type eventItemPayload struct {
	ID      string  `json:"item_id"`
	Kind    string  `json:"kind"`
	Status  string  `json:"status"`
	Text    *string `json:"text"`
	Command string  `json:"command"`
	Tool    string  `json:"tool"`
	Error   *struct {
		Code int32  `json:"code"`
		Msg  string `json:"msg"`
	} `json:"error"`
}

type eventDeltaPayload struct {
	Field string `json:"field"`
	Text  string `json:"text"`
}

type eventTurnPayload struct {
	ID     string `json:"turn_id"`
	Status string `json:"status"`
	Reason *struct {
		Code int32  `json:"code"`
		Msg  string `json:"msg"`
	} `json:"reason"`
}

type eventInteractionPayload struct {
	ID      string          `json:"interaction_id"`
	TurnID  string          `json:"turn_id"`
	Kind    string          `json:"kind"`
	Status  string          `json:"status"`
	Request json.RawMessage `json:"request"`
}

type approvalDetails struct {
	Tool    string   `json:"tool"`
	Command string   `json:"command"`
	Cwd     string   `json:"cwd"`
	Paths   []string `json:"paths"`
	Reason  string   `json:"reason"`
}

type questionDetails struct {
	Questions []struct {
		ID      string `json:"id"`
		Header  string `json:"header"`
		Text    string `json:"text"`
		Options []struct {
			Label       string `json:"label"`
			Description string `json:"description"`
		} `json:"options"`
	} `json:"questions"`
}

func (b *Bridge) drainBinding(ctx context.Context, bindingID string) error {
	if b.deferIfBindingSending(bindingID) {
		return nil
	}
	binding, botRec, caps, ok, err := b.loadDrainContext(ctx, bindingID)
	if err != nil || !ok {
		return err
	}

	deliveredSeq := binding.DeliveredSeq
	for {
		events, listErr := b.sessions.ListEvents(ctx, botRec.AgentID, binding.SessionID, deliveredSeq, outboundBatchLimit)
		if listErr != nil {
			return fmt.Errorf("list agent session events for im drain: %w", listErr)
		}
		if len(events) == 0 {
			break
		}
		for i := range events {
			ev := &events[i]
			if procErr := b.processOutboundEvent(ctx, &binding, &botRec, caps, ev); procErr != nil {
				return procErr
			}
			deliveredSeq = ev.Seq
			if advErr := b.tx.InTx(ctx, func(txCtx context.Context) error {
				return b.repo.AdvanceBindingDeliveredSeq(txCtx, binding.ID, deliveredSeq, b.clock.Now())
			}); advErr != nil {
				return fmt.Errorf("advance im delivered_seq: %w", advErr)
			}
		}
		if len(events) < outboundBatchLimit {
			break
		}
	}

	return b.dispatchNextPending(ctx, &binding, &botRec)
}

func (b *Bridge) loadDrainContext(
	ctx context.Context,
	bindingID string,
) (bizbot.BindingRecord, bizbot.Record, contract.Capabilities, bool, error) {
	var binding bizbot.BindingRecord
	err := b.tx.InReadTx(ctx, func(readCtx context.Context) error {
		var readErr error
		binding, readErr = b.repo.GetBinding(readCtx, bindingID)
		if readErr != nil {
			return fmt.Errorf("query im binding: %w", readErr)
		}
		return nil
	})
	if err != nil {
		return bizbot.BindingRecord{}, bizbot.Record{}, contract.Capabilities{}, false, fmt.Errorf("load im binding for drain: %w", err)
	}
	if binding.ArchivedAt != nil {
		return binding, bizbot.Record{}, contract.Capabilities{}, false, nil
	}
	botRec, err := b.bots.GetBotRecord(ctx, binding.BotID)
	if err != nil {
		b.logger.DebugContext(ctx, "skip im drain for unavailable bot", "bot_id", binding.BotID, "error", err)
		return binding, botRec, contract.Capabilities{}, false, nil
	}
	if !botRec.Enabled {
		return binding, botRec, contract.Capabilities{}, false, nil
	}
	caps, _ := b.runtime.Capabilities(botRec.Platform)
	return binding, botRec, caps, true, nil
}

func (b *Bridge) processOutboundEvent(
	ctx context.Context,
	binding *bizbot.BindingRecord,
	botRec *bizbot.Record,
	caps contract.Capabilities,
	ev *SessionEvent,
) error {
	// Bidirectional interaction resolution: always update any pending IM card, even if resolved from Desktop.
	if ev.Type == "interaction.resolved" {
		return b.handleInteractionResolved(ctx, botRec, ev)
	}
	if ev.TurnID == "" {
		return nil
	}

	var delivery TurnDelivery
	var found bool
	err := b.tx.InReadTx(ctx, func(readCtx context.Context) error {
		var readErr error
		delivery, found, readErr = b.repo.GetTurnDelivery(readCtx, ev.TurnID)
		if readErr != nil {
			return fmt.Errorf("query im turn delivery: %w", readErr)
		}
		return nil
	})
	if err != nil {
		return fmt.Errorf("read im turn delivery: %w", err)
	}
	// Desktop-initiated turn (not in im_turn_delivery) or already settled turn: skip outbound delivery.
	if !found || delivery.Phase == "settled" {
		return nil
	}

	switch ev.Type {
	case "item.started", "item.updated", "item.completed":
		return b.handleItemEvent(ctx, binding, botRec, caps, &delivery, ev)
	case "item.delta":
		return b.handleDeltaEvent(ctx, binding, botRec, caps, &delivery, ev)
	case "interaction.requested":
		return b.handleInteractionRequested(ctx, binding, botRec, &delivery, ev)
	case "turn.completed":
		return b.handleTurnCompleted(ctx, binding, botRec, caps, &delivery, ev)
	default:
		return nil
	}
}

func (b *Bridge) handleItemEvent(
	ctx context.Context,
	binding *bizbot.BindingRecord,
	botRec *bizbot.Record,
	caps contract.Capabilities,
	delivery *TurnDelivery,
	ev *SessionEvent,
) error {
	var item eventItemPayload
	if err := json.Unmarshal(ev.Payload, &item); err != nil {
		b.logger.DebugContext(ctx, "ignore malformed im item event", "seq", ev.Seq, "error", err)
		return nil
	}
	st := b.renderState(delivery.TurnID)
	if item.ID != "" && item.Kind != "" {
		st.itemKinds[item.ID] = item.Kind
	}
	switch item.Kind {
	case "assistant_text":
		if item.Text != nil {
			st.itemText[item.ID] = *item.Text
			st.activeItemID = item.ID
			st.statusLine = ""
			if ev.Type == "item.completed" && strings.TrimSpace(*item.Text) != "" {
				st.segments = append(st.segments, *item.Text)
				delete(st.itemText, item.ID)
			}
		}
	case "command":
		if item.Command != "" {
			st.statusLine = fmt.Sprintf("Running %#q…", truncateText(item.Command, 80))
		}
	case "tool_call":
		if item.Tool != "" {
			st.statusLine = fmt.Sprintf("Calling %#q…", item.Tool)
		}
	case "file_change":
		st.statusLine = "Updating files…"
	case "error":
		if item.Error != nil && item.Error.Msg != "" {
			st.segments = append(st.segments, "**Error:** "+item.Error.Msg)
		}
	}
	return b.flushStreamingCard(ctx, binding, botRec, caps, delivery, st, false, "")
}

func (b *Bridge) handleDeltaEvent(
	ctx context.Context,
	binding *bizbot.BindingRecord,
	botRec *bizbot.Record,
	caps contract.Capabilities,
	delivery *TurnDelivery,
	ev *SessionEvent,
) error {
	var delta eventDeltaPayload
	if err := json.Unmarshal(ev.Payload, &delta); err != nil {
		b.logger.DebugContext(ctx, "ignore malformed im delta event", "seq", ev.Seq, "error", err)
		return nil
	}
	if delta.Text == "" || (delta.Field != "" && delta.Field != "text") {
		return nil
	}
	st := b.renderState(delivery.TurnID)
	itemID := ev.ItemID
	if kind, ok := st.itemKinds[itemID]; ok && kind != "assistant_text" {
		return nil
	}
	st.activeItemID = itemID
	st.itemText[itemID] += delta.Text
	st.statusLine = ""
	return b.flushStreamingCard(ctx, binding, botRec, caps, delivery, st, false, "")
}

func (b *Bridge) handleInteractionRequested(
	ctx context.Context,
	binding *bizbot.BindingRecord,
	botRec *bizbot.Record,
	delivery *TurnDelivery,
	ev *SessionEvent,
) error {
	var inter eventInteractionPayload
	if err := json.Unmarshal(ev.Payload, &inter); err != nil {
		b.logger.DebugContext(ctx, "ignore malformed im interaction event", "seq", ev.Seq, "error", err)
		return nil
	}
	if inter.ID == "" {
		return nil
	}
	var exists bool
	err := b.tx.InReadTx(ctx, func(readCtx context.Context) error {
		_, found, readErr := b.repo.GetInteractionMsg(readCtx, inter.ID)
		if readErr != nil {
			return fmt.Errorf("query interaction msg: %w", readErr)
		}
		exists = found
		return nil
	})
	if err != nil {
		return fmt.Errorf("check existing interaction card: %w", err)
	}
	if exists {
		return nil
	}

	view := buildInteractionCardView(&inter)
	msgRef, err := b.runtime.SendMessage(ctx, botRec.ID, &OutboundMessage{
		ChatID:            binding.ChatID,
		ReplyToMessageRef: delivery.TriggerMessageID,
		InThread:          delivery.TriggerThreadID != "",
		MentionSenderID:   groupMentionSender(binding, delivery),
		Kind:              MessageKindInteractionCard,
		Interaction:       view,
	})
	if err != nil {
		return fmt.Errorf("send im interaction card: %w", err)
	}
	if err := b.tx.InTx(ctx, func(txCtx context.Context) error {
		return b.repo.CreateInteractionMsg(txCtx, &InteractionMsg{
			InteractionID:      inter.ID,
			BindingID:          binding.ID,
			ExternalMessageRef: msgRef,
			CreatedAt:          b.clock.Now(),
		})
	}); err != nil {
		return fmt.Errorf("record im interaction card: %w", err)
	}
	return nil
}

func (b *Bridge) handleInteractionResolved(
	ctx context.Context,
	botRec *bizbot.Record,
	ev *SessionEvent,
) error {
	var inter eventInteractionPayload
	if err := json.Unmarshal(ev.Payload, &inter); err != nil {
		b.logger.DebugContext(ctx, "ignore malformed im interaction resolved event", "seq", ev.Seq, "error", err)
		return nil
	}
	if inter.ID == "" {
		return nil
	}
	var rec InteractionMsg
	var found bool
	err := b.tx.InReadTx(ctx, func(readCtx context.Context) error {
		var readErr error
		rec, found, readErr = b.repo.GetInteractionMsg(readCtx, inter.ID)
		if readErr != nil {
			return fmt.Errorf("query interaction msg: %w", readErr)
		}
		return nil
	})
	if err != nil {
		return fmt.Errorf("load im interaction card for resolution: %w", err)
	}
	if !found {
		return nil
	}
	view := buildInteractionCardView(&inter)
	view.Resolved = true
	view.Options = nil
	view.StatusNote = "Resolved: " + inter.Status

	if editErr := b.runtime.EditMessage(ctx, botRec.ID, &OutboundEdit{
		MessageRef:  rec.ExternalMessageRef,
		Kind:        MessageKindInteractionCard,
		Interaction: view,
	}); editErr != nil {
		b.logger.WarnContext(ctx, "patch resolved im interaction card", "interaction_id", inter.ID, "error", editErr)
	}
	if err := b.tx.InTx(ctx, func(txCtx context.Context) error {
		return b.repo.ResolveInteractionMsg(txCtx, inter.ID, b.clock.Now())
	}); err != nil {
		return fmt.Errorf("mark im interaction card resolved: %w", err)
	}
	return nil
}

func (b *Bridge) handleTurnCompleted(
	ctx context.Context,
	binding *bizbot.BindingRecord,
	botRec *bizbot.Record,
	caps contract.Capabilities,
	delivery *TurnDelivery,
	ev *SessionEvent,
) error {
	var turn eventTurnPayload
	if err := json.Unmarshal(ev.Payload, &turn); err != nil {
		b.logger.DebugContext(ctx, "decode im turn.completed payload", "seq", ev.Seq, "error", err)
	}
	st := b.renderState(delivery.TurnID)
	footer := ""
	switch turn.Status {
	case "interrupted":
		footer = "Turn interrupted"
	case "failed":
		if turn.Reason != nil && turn.Reason.Msg != "" {
			footer = "Failed: " + turn.Reason.Msg
		} else {
			footer = "Turn failed"
		}
	}
	if err := b.flushStreamingCard(ctx, binding, botRec, caps, delivery, st, true, footer); err != nil {
		return err
	}
	if err := b.tx.InTx(ctx, func(txCtx context.Context) error {
		return b.repo.SettleTurnDelivery(txCtx, delivery.TurnID, delivery.ReplyMessageRef, b.clock.Now())
	}); err != nil {
		return fmt.Errorf("settle im turn delivery: %w", err)
	}
	b.clearRenderState(delivery.TurnID)
	return nil
}

func (b *Bridge) flushStreamingCard(
	ctx context.Context,
	binding *bizbot.BindingRecord,
	botRec *bizbot.Record,
	caps contract.Capabilities,
	delivery *TurnDelivery,
	st *turnRenderState,
	final bool,
	footer string,
) error {
	fullText, footer, ready := prepareStreamingText(st, final, footer)
	if !ready {
		return nil
	}
	maxChars, minInterval := effectiveRenderLimits(caps)
	mention := groupMentionSender(binding, delivery)

	remaining := sliceFromRuneOffset(fullText, st.flushedPrefix)
	if remaining == "" {
		remaining = st.statusLine
	}
	var err error
	remaining, err = b.flushOverflowChunks(ctx, binding, botRec, caps, delivery, st, remaining, maxChars, mention)
	if err != nil {
		return err
	}

	displayFooter := footer
	if !final && st.statusLine != "" && remaining != st.statusLine {
		displayFooter = st.statusLine
	}
	if b.shouldThrottleStreamingEdit(caps, delivery, st, remaining, displayFooter, minInterval, final) {
		return nil
	}
	return b.sendOrEditCard(ctx, binding, botRec, caps, delivery, st, remaining, displayFooter, mention, final)
}

func prepareStreamingText(st *turnRenderState, final bool, footer string) (string, string, bool) {
	fullText := st.composeText()
	if fullText == "" && st.statusLine == "" && !final {
		return "", footer, false
	}
	if fullText != "" || !final {
		return fullText, footer, true
	}
	if footer != "" {
		return footer, "", true
	}
	return "(Done)", "", true
}

func effectiveRenderLimits(caps contract.Capabilities) (int, time.Duration) {
	maxChars := caps.MaxMessageChars
	if maxChars <= 0 {
		maxChars = DefaultMaxMessageChars
	}
	minInterval := time.Duration(caps.EditMinIntervalMS) * time.Millisecond
	if minInterval <= 0 {
		minInterval = DefaultEditMinInterval
	}
	return maxChars, minInterval
}

func (b *Bridge) flushOverflowChunks(
	ctx context.Context,
	binding *bizbot.BindingRecord,
	botRec *bizbot.Record,
	caps contract.Capabilities,
	delivery *TurnDelivery,
	st *turnRenderState,
	remaining string,
	maxChars int,
	mention string,
) (string, error) {
	for len([]rune(remaining)) > maxChars {
		chunk, rest := splitAtRuneLimit(remaining, maxChars)
		if err := b.sendOrEditCard(ctx, binding, botRec, caps, delivery, st, chunk, "", mention, true); err != nil {
			return "", err
		}
		st.flushedPrefix += len([]rune(chunk))
		delivery.ReplyMessageRef = ""
		remaining = rest
	}
	return remaining, nil
}

func (b *Bridge) shouldThrottleStreamingEdit(
	caps contract.Capabilities,
	delivery *TurnDelivery,
	st *turnRenderState,
	remaining string,
	displayFooter string,
	minInterval time.Duration,
	final bool,
) bool {
	if final || delivery.ReplyMessageRef == "" {
		return false
	}
	if !caps.SupportsEdit {
		return true
	}
	if b.clock.Now().Sub(st.lastEditAt) < minInterval {
		return true
	}
	return remaining == st.lastSentText && displayFooter == ""
}

func (b *Bridge) sendOrEditCard(
	ctx context.Context,
	binding *bizbot.BindingRecord,
	botRec *bizbot.Record,
	caps contract.Capabilities,
	delivery *TurnDelivery,
	st *turnRenderState,
	text string,
	footer string,
	mention string,
	forceSendIfNoEdit bool,
) error {
	kind := MessageKindMarkdownCard
	if !caps.SupportsInteractive {
		kind = MessageKindPlainText
	}
	if delivery.ReplyMessageRef == "" || (!caps.SupportsEdit && forceSendIfNoEdit) {
		msgRef, err := b.runtime.SendMessage(ctx, botRec.ID, &OutboundMessage{
			ChatID:            binding.ChatID,
			ReplyToMessageRef: delivery.TriggerMessageID,
			InThread:          delivery.TriggerThreadID != "",
			MentionSenderID:   mention,
			Kind:              kind,
			Text:              text,
			Footer:            footer,
		})
		if err != nil {
			return fmt.Errorf("send im reply card: %w", err)
		}
		delivery.ReplyMessageRef = msgRef
		delivery.Phase = "streaming"
		st.lastEditAt = b.clock.Now()
		st.lastSentText = text
		if err := b.tx.InTx(ctx, func(txCtx context.Context) error {
			return b.repo.UpdateTurnDeliveryReply(txCtx, delivery.TurnID, msgRef, "streaming", b.clock.Now())
		}); err != nil {
			return fmt.Errorf("record im reply card ref: %w", err)
		}
		return nil
	}
	if err := b.runtime.EditMessage(ctx, botRec.ID, &OutboundEdit{
		MessageRef:      delivery.ReplyMessageRef,
		MentionSenderID: mention,
		Kind:            kind,
		Text:            text,
		Footer:          footer,
	}); err != nil {
		return fmt.Errorf("edit im reply card: %w", err)
	}
	st.lastEditAt = b.clock.Now()
	st.lastSentText = text
	return nil
}

func (b *Bridge) dispatchNextPending(ctx context.Context, binding *bizbot.BindingRecord, botRec *bizbot.Record) error {
	var next PendingMessage
	var found bool
	err := b.tx.InReadTx(ctx, func(readCtx context.Context) error {
		var readErr error
		next, found, readErr = b.repo.PeekPendingMessage(readCtx, binding.ID)
		if readErr != nil {
			return fmt.Errorf("peek pending im message: %w", readErr)
		}
		return nil
	})
	if err != nil {
		return fmt.Errorf("load pending im message: %w", err)
	}
	if !found {
		return nil
	}
	var payload queuedPayload
	if unmarshalErr := json.Unmarshal([]byte(next.PayloadJSON), &payload); unmarshalErr != nil {
		b.logger.WarnContext(ctx, "dropping corrupt pending im message", "pending_id", next.ID, "error", unmarshalErr)
		if delErr := b.tx.InTx(ctx, func(txCtx context.Context) error {
			return b.repo.DeletePendingMessage(txCtx, next.ID)
		}); delErr != nil {
			b.logger.WarnContext(ctx, "delete corrupt pending im message", "pending_id", next.ID, "error", delErr)
		}
		return nil
	}
	turnID, busy, sendErr := b.sessions.Send(ctx, botRec.AgentID, binding.SessionID, payload.Text, payload.Files)
	if sendErr != nil {
		return fmt.Errorf("dispatch queued im message: %w", sendErr)
	}
	if busy {
		return nil
	}
	now := b.clock.Now()
	err = b.tx.InTx(ctx, func(txCtx context.Context) error {
		if err := b.repo.CreateTurnDelivery(txCtx, &TurnDelivery{
			TurnID:           turnID,
			BindingID:        binding.ID,
			TriggerMessageID: payload.TriggerMessageID,
			TriggerThreadID:  payload.TriggerThreadID,
			TriggerSenderID:  payload.TriggerSenderID,
			Phase:            "pending",
			CreatedAt:        now,
			UpdatedAt:        now,
		}); err != nil {
			return fmt.Errorf("create queued im turn delivery: %w", err)
		}
		return b.repo.DeletePendingMessage(txCtx, next.ID)
	})
	if err != nil {
		return fmt.Errorf("commit dispatched queued im turn: %w", err)
	}
	b.enqueueDrain(binding.ID)
	return nil
}

func (b *Bridge) renderState(turnID string) *turnRenderState {
	b.renderMu.Lock()
	defer b.renderMu.Unlock()
	st, ok := b.renders[turnID]
	if !ok {
		st = &turnRenderState{
			itemText:  make(map[string]string),
			itemKinds: make(map[string]string),
		}
		b.renders[turnID] = st
	}
	return st
}

func (b *Bridge) clearRenderState(turnID string) {
	b.renderMu.Lock()
	defer b.renderMu.Unlock()
	delete(b.renders, turnID)
}

func (s *turnRenderState) composeText() string {
	parts := make([]string, 0, len(s.segments)+1)
	for _, seg := range s.segments {
		if trimmed := strings.TrimSpace(seg); trimmed != "" {
			parts = append(parts, trimmed)
		}
	}
	if active := strings.TrimSpace(s.itemText[s.activeItemID]); active != "" {
		parts = append(parts, active)
	}
	return strings.Join(parts, "\n\n")
}

func buildInteractionCardView(inter *eventInteractionPayload) *InteractionCardView {
	if inter.Kind == "approval" {
		return buildApprovalCardView(inter)
	}
	return buildQuestionCardView(inter)
}

func buildApprovalCardView(inter *eventInteractionPayload) *InteractionCardView {
	var details approvalDetails
	if err := json.Unmarshal(inter.Request, &details); err != nil {
		details = approvalDetails{}
	}
	title := "Approval Required"
	if details.Tool != "" {
		title = "Approve " + details.Tool
	}
	var lines []string
	if details.Reason != "" {
		lines = append(lines, details.Reason)
	}
	if details.Command != "" {
		lines = append(lines, fmt.Sprintf("```sh\n%s\n```", details.Command))
	}
	if len(details.Paths) > 0 {
		lines = append(lines, "Paths: `"+strings.Join(details.Paths, "`, `")+"`")
	}
	return &InteractionCardView{
		InteractionID: inter.ID,
		Title:         title,
		Summary:       strings.Join(lines, "\n"),
		Options: []InteractionOptionView{
			{Label: "Approve Once", Value: "approved", Style: "primary"},
			{Label: "Approve Session", Value: "approved_session", Style: "default"},
			{Label: "Decline", Value: "declined", Style: "danger"},
		},
	}
}

func buildQuestionCardView(inter *eventInteractionPayload) *InteractionCardView {
	var details questionDetails
	if err := json.Unmarshal(inter.Request, &details); err != nil {
		details = questionDetails{}
	}
	title := "Question"
	var summaryParts []string
	var options []InteractionOptionView
	for _, q := range details.Questions {
		if q.Header != "" && title == "Question" {
			title = q.Header
		}
		if q.Text != "" {
			summaryParts = append(summaryParts, q.Text)
		}
		for _, opt := range q.Options {
			options = append(options, InteractionOptionView{
				Label:       opt.Label,
				Description: opt.Description,
				Value:       fmt.Sprintf("answer:%s:%s", q.ID, opt.Label),
				Style:       "primary",
			})
		}
	}
	options = append(options, InteractionOptionView{
		Label: "Cancel",
		Value: "cancelled",
		Style: "danger",
	})
	return &InteractionCardView{
		InteractionID: inter.ID,
		Title:         title,
		Summary:       strings.Join(summaryParts, "\n"),
		Options:       options,
	}
}

func groupMentionSender(binding *bizbot.BindingRecord, delivery *TurnDelivery) string {
	if binding.ChatType == string(ChatTypeGroup) {
		return delivery.TriggerSenderID
	}
	return ""
}

func sliceFromRuneOffset(text string, offset int) string {
	runes := []rune(text)
	if offset <= 0 {
		return text
	}
	if offset >= len(runes) {
		return ""
	}
	return string(runes[offset:])
}

func splitAtRuneLimit(text string, limit int) (string, string) {
	runes := []rune(text)
	if len(runes) <= limit {
		return text, ""
	}
	return string(runes[:limit]), string(runes[limit:])
}

func truncateText(s string, maxRunes int) string {
	runes := []rune(s)
	if len(runes) <= maxRunes {
		return s
	}
	return string(runes[:maxRunes]) + "…"
}
