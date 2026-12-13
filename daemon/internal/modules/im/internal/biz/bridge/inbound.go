package bridge

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"strings"

	"github.com/chovy-ai/batonai/daemon/internal/modules/im/contract"
	bizbot "github.com/chovy-ai/batonai/daemon/internal/modules/im/internal/biz/bot"
)

type queuedPayload struct {
	Text             string           `json:"text"`
	Files            []SessionFileRef `json:"files,omitempty"`
	TriggerMessageID string           `json:"trigger_message_id"`
	TriggerThreadID  string           `json:"trigger_thread_id"`
	TriggerSenderID  string           `json:"trigger_sender_id"`
}

// OnInboundMessage performs a fast two-phase dedup claim and enqueues serialized inbound processing
// so platform WS callbacks return well within Feishu's 3-second ACK budget.
func (b *Bridge) OnInboundMessage(ctx context.Context, msg *InboundMessage) error {
	if msg == nil || msg.BotID == "" || msg.ExternalMessageID == "" || msg.ChatID == "" {
		return nil
	}
	claimUUID, err := b.ids.New()
	if err != nil {
		return fmt.Errorf("generate im claim token: %w", err)
	}
	claimToken := claimUUID.String()
	now := b.clock.Now()
	staleBefore := now.Add(-StaleClaimTTL)
	var claimed bool
	err = b.tx.InTx(ctx, func(txCtx context.Context) error {
		var claimErr error
		claimed, claimErr = b.repo.ClaimInboundDedup(txCtx, msg.BotID, msg.ExternalMessageID, claimToken, now, staleBefore)
		if claimErr != nil {
			return fmt.Errorf("claim inbound dedup row: %w", claimErr)
		}
		return nil
	})
	if err != nil {
		return fmt.Errorf("claim im inbound dedup: %w", err)
	}
	if !claimed {
		return nil
	}
	msgCopy := *msg
	bindingKey := computeBindingKey(msgCopy.ChatType, msgCopy.ChatID, msgCopy.ThreadID)
	b.jobs.Enqueue("im-in:"+msgCopy.BotID+":"+bindingKey, func(jobCtx context.Context) error {
		return b.processInbound(jobCtx, &msgCopy, claimToken)
	})
	return nil
}

// OnInboundAction validates a card callback synchronously (enforcing chat_id match to prevent cross-chat forgery),
// enqueues async AnswerInteraction execution, and returns an immediate toast/card ACK.
func (b *Bridge) OnInboundAction(ctx context.Context, action *InboundAction) (ActionAck, error) {
	if action == nil || action.InteractionID == "" || action.ActionValue == "" {
		return ActionAck{Toast: "Invalid action", ToastType: "error"}, nil
	}
	var rec InteractionMsg
	var binding bizbot.BindingRecord
	var found bool
	err := b.tx.InReadTx(ctx, func(readCtx context.Context) error {
		var readErr error
		rec, found, readErr = b.repo.GetInteractionMsg(readCtx, action.InteractionID)
		if readErr != nil {
			return fmt.Errorf("get interaction msg: %w", readErr)
		}
		if !found {
			return nil
		}
		binding, readErr = b.repo.GetBinding(readCtx, rec.BindingID)
		if readErr != nil {
			return fmt.Errorf("get interaction binding: %w", readErr)
		}
		return nil
	})
	if err != nil {
		return ActionAck{Toast: "Internal error", ToastType: "error"}, fmt.Errorf("read interaction for card action: %w", err)
	}
	if !found {
		return ActionAck{Toast: "Interaction not found", ToastType: "warning"}, nil
	}
	if action.ChatID != "" && binding.ChatID != action.ChatID {
		b.logger.WarnContext(ctx, "rejected cross-chat card action", "interaction_id", action.InteractionID, "expected_chat", binding.ChatID, "actual_chat", action.ChatID)
		return ActionAck{Toast: "Action not allowed in this chat", ToastType: "error"}, contract.ErrActionForbidden
	}
	if rec.ResolvedAt != nil {
		return ActionAck{Toast: "Already resolved", ToastType: "info"}, nil
	}

	actionCopy := *action
	b.jobs.Enqueue("im-act:"+actionCopy.InteractionID, func(jobCtx context.Context) error {
		return b.processAction(jobCtx, &binding, &rec, &actionCopy)
	})
	return ActionAck{
		Toast:     "Submitted",
		ToastType: "info",
		UpdatedCard: &InteractionCardView{
			InteractionID: action.InteractionID,
			Title:         "Action Submitted",
			StatusNote:    "Processing decision: " + humanActionLabel(action.ActionValue),
			Resolved:      true,
		},
	}, nil
}

func (b *Bridge) processInbound(ctx context.Context, msg *InboundMessage, claimToken string) error {
	botRec, err := b.bots.GetBotRecord(ctx, msg.BotID)
	if err != nil {
		if errors.Is(err, contract.ErrBotNotFound) {
			b.markProcessed(ctx, msg.BotID, msg.ExternalMessageID, claimToken)
			return nil
		}
		b.releaseClaim(ctx, msg.BotID, msg.ExternalMessageID, claimToken)
		return fmt.Errorf("load im bot for inbound message: %w", err)
	}
	if !botRec.Enabled {
		b.markProcessed(ctx, msg.BotID, msg.ExternalMessageID, claimToken)
		return nil
	}

	if msg.ChatType == ChatTypeGroup && botRec.GroupTriggerMode == contract.GroupTriggerMentionOnly && !msg.MentionedBot {
		b.markProcessed(ctx, msg.BotID, msg.ExternalMessageID, claimToken)
		return nil
	}

	if agentErr := b.sessions.EnsureActiveAgent(ctx, botRec.AgentID); agentErr != nil {
		b.logger.WarnContext(ctx, "bound agent unavailable for inbound im message", "bot_id", botRec.ID, "agent_id", botRec.AgentID, "error", agentErr)
		b.sendQuickNotice(ctx, &botRec, msg, "Agent Unavailable", "The bound agent is archived or no longer exists.")
		b.markProcessed(ctx, msg.BotID, msg.ExternalMessageID, claimToken)
		return nil
	}

	bindingKey := computeBindingKey(msg.ChatType, msg.ChatID, msg.ThreadID)
	rawText := strings.TrimSpace(msg.Text)
	if strings.HasPrefix(rawText, "/") {
		if handled := b.handleSlashCommand(ctx, &botRec, bindingKey, msg, rawText); handled {
			b.markProcessed(ctx, msg.BotID, msg.ExternalMessageID, claimToken)
			return nil
		}
	}

	binding, err := b.resolveOrCreateBinding(ctx, &botRec, bindingKey, msg.ChatType, msg.ChatID)
	if err != nil {
		b.releaseClaim(ctx, msg.BotID, msg.ExternalMessageID, claimToken)
		return err
	}

	// Best-effort inbound acknowledgement reaction.
	if reactErr := b.runtime.AddReaction(ctx, botRec.ID, msg.ExternalMessageID, "THUMBSUP"); reactErr != nil {
		b.logger.DebugContext(ctx, "add inbound im reaction", "bot_id", botRec.ID, "error", reactErr)
	}

	files := b.downloadInboundMedia(ctx, botRec.ID, msg.Media)
	promptText := formatPromptText(msg)
	if promptText == "" && len(files) == 0 {
		b.markProcessed(ctx, msg.BotID, msg.ExternalMessageID, claimToken)
		return nil
	}

	b.beginBindingSend(binding.ID)
	turnID, busy, err := b.sessions.Send(ctx, botRec.AgentID, binding.SessionID, promptText, files)
	if err != nil {
		b.endBindingSend(binding.ID)
		b.releaseClaim(ctx, msg.BotID, msg.ExternalMessageID, claimToken)
		return fmt.Errorf("send im message to agent session: %w", err)
	}
	if busy {
		b.endBindingSend(binding.ID)
		return b.handleBusyMessage(ctx, &botRec, &binding, msg, promptText, files, claimToken)
	}

	if err := b.recordTurnAndMark(ctx, &binding, turnID, msg, claimToken); err != nil {
		b.endBindingSend(binding.ID)
		return err
	}
	b.endBindingSend(binding.ID)
	b.enqueueDrain(binding.ID)
	return nil
}

func (b *Bridge) handleSlashCommand(
	ctx context.Context,
	botRec *bizbot.Record,
	bindingKey string,
	msg *InboundMessage,
	rawText string,
) bool {
	fields := strings.Fields(rawText)
	if len(fields) == 0 {
		return false
	}
	switch strings.ToLower(fields[0]) {
	case "/new":
		b.cmdNew(ctx, botRec, bindingKey, msg)
		return true
	case "/stop":
		b.cmdStop(ctx, botRec, bindingKey, msg)
		return true
	case "/status":
		b.cmdStatus(ctx, botRec, bindingKey, msg)
		return true
	case "/help":
		b.sendQuickNotice(ctx, botRec, msg, "Available Commands", "`/new` — Start a fresh conversation session\n`/stop` — Interrupt the current turn and clear queued messages\n`/status` — Show current session and queue status\n`/help` — Show this help")
		return true
	default:
		return false
	}
}

func (b *Bridge) cmdNew(ctx context.Context, botRec *bizbot.Record, bindingKey string, msg *InboundMessage) {
	var archived *contract.Binding
	var oldSessionID string
	err := b.tx.InTx(ctx, func(txCtx context.Context) error {
		rec, found, err := b.repo.GetActiveBindingByRoute(txCtx, botRec.ID, bindingKey)
		if err != nil {
			return fmt.Errorf("get active binding for /new: %w", err)
		}
		if !found {
			return nil
		}
		now := b.clock.Now()
		if _, err := b.repo.ArchiveBinding(txCtx, rec.ID, now); err != nil {
			return fmt.Errorf("archive binding for /new: %w", err)
		}
		if err := b.repo.ClearPendingMessages(txCtx, rec.ID); err != nil {
			return fmt.Errorf("clear pending messages for /new: %w", err)
		}
		rec.ArchivedAt = &now
		rec.UpdatedAt = now
		view := bindingToContract(&rec, botRec.AgentID)
		archived = &view
		oldSessionID = rec.SessionID
		return nil
	})
	if err != nil {
		b.logger.WarnContext(ctx, "archive binding on /new", "bot_id", botRec.ID, "error", err)
	}
	if oldSessionID != "" {
		b.OnBindingReset(oldSessionID)
	}
	if archived != nil {
		b.publisher.PublishBindingUpdated(ctx, archived)
	}
	b.sendQuickNotice(ctx, botRec, msg, "New Session Ready", "Previous conversation archived. Send a message to start a fresh session.")
}

func (b *Bridge) cmdStop(ctx context.Context, botRec *bizbot.Record, bindingKey string, msg *InboundMessage) {
	rec, found, err := b.findActiveBinding(ctx, botRec.ID, bindingKey)
	if err != nil || !found {
		b.sendQuickNotice(ctx, botRec, msg, "No Active Session", "Nothing is currently running in this chat.")
		return
	}
	info, err := b.sessions.GetSession(ctx, botRec.AgentID, rec.SessionID)
	if err == nil && info.ActiveTurnID != "" {
		if intErr := b.sessions.Interrupt(ctx, botRec.AgentID, rec.SessionID, info.ActiveTurnID); intErr != nil {
			b.logger.WarnContext(ctx, "interrupt session on /stop", "session_id", rec.SessionID, "error", intErr)
		}
	}
	if clrErr := b.tx.InTx(ctx, func(txCtx context.Context) error {
		return b.repo.ClearPendingMessages(txCtx, rec.ID)
	}); clrErr != nil {
		b.logger.WarnContext(ctx, "clear pending messages on /stop", "binding_id", rec.ID, "error", clrErr)
	}
	b.sendQuickNotice(ctx, botRec, msg, "Stopped", "Interrupted active turn and cleared queued messages.")
}

func (b *Bridge) cmdStatus(ctx context.Context, botRec *bizbot.Record, bindingKey string, msg *InboundMessage) {
	rec, found, err := b.findActiveBinding(ctx, botRec.ID, bindingKey)
	if err != nil || !found {
		b.sendQuickNotice(ctx, botRec, msg, "Status", fmt.Sprintf("Bot: **%s**\nSession: none yet (idle)", botRec.Name))
		return
	}
	var pending int64
	if countErr := b.tx.InReadTx(ctx, func(readCtx context.Context) error {
		var err error
		pending, err = b.repo.CountPendingMessages(readCtx, rec.ID)
		if err != nil {
			return fmt.Errorf("count pending messages for /status: %w", err)
		}
		return nil
	}); countErr != nil {
		b.logger.WarnContext(ctx, "count pending messages on /status", "binding_id", rec.ID, "error", countErr)
	}
	state := "idle"
	if info, getErr := b.sessions.GetSession(ctx, botRec.AgentID, rec.SessionID); getErr == nil && info.ActiveTurnID != "" {
		state = "running"
	}
	body := fmt.Sprintf("Bot: **%s**\nSession: %#q\nState: **%s**\nQueued messages: %d", botRec.Name, rec.SessionID, state, pending)
	b.sendQuickNotice(ctx, botRec, msg, "Status", body)
}

func (b *Bridge) resolveOrCreateBinding(
	ctx context.Context,
	botRec *bizbot.Record,
	bindingKey string,
	chatType ChatType,
	chatID string,
) (bizbot.BindingRecord, error) {
	if existing, found, err := b.findActiveBinding(ctx, botRec.ID, bindingKey); err != nil {
		return bizbot.BindingRecord{}, err
	} else if found {
		b.indexSession(existing.SessionID, existing.ID)
		return existing, nil
	}

	sess, err := b.sessions.CreateSession(ctx, botRec.AgentID, botRec.DefaultCwd, chatType == ChatTypeGroup)
	if err != nil {
		return bizbot.BindingRecord{}, fmt.Errorf("create agent session for im binding: %w", err)
	}
	bindingUUID, err := b.ids.New()
	if err != nil {
		return bizbot.BindingRecord{}, fmt.Errorf("generate im binding id: %w", err)
	}
	now := b.clock.Now()
	rec := bizbot.BindingRecord{
		ID:         bindingUUID.String(),
		BotID:      botRec.ID,
		ChatType:   string(chatType),
		BindingKey: bindingKey,
		ChatID:     chatID,
		SessionID:  sess.SessionID,
		CreatedAt:  now,
		UpdatedAt:  now,
	}
	err = b.tx.InTx(ctx, func(txCtx context.Context) error {
		if createErr := b.repo.CreateBinding(txCtx, &rec); createErr != nil {
			return fmt.Errorf("create im binding row: %w", createErr)
		}
		view := bindingToContract(&rec, botRec.AgentID)
		b.tx.AfterCommit(txCtx, func(postCtx context.Context) {
			b.indexSession(rec.SessionID, rec.ID)
			b.publisher.PublishBindingUpdated(postCtx, &view)
		})
		return nil
	})
	if err != nil {
		if existing, found, readErr := b.findActiveBinding(ctx, botRec.ID, bindingKey); readErr == nil && found {
			b.indexSession(existing.SessionID, existing.ID)
			return existing, nil
		}
		return bizbot.BindingRecord{}, fmt.Errorf("persist im binding: %w", err)
	}
	return rec, nil
}

func (b *Bridge) findActiveBinding(ctx context.Context, botID, bindingKey string) (bizbot.BindingRecord, bool, error) {
	var rec bizbot.BindingRecord
	var found bool
	err := b.tx.InReadTx(ctx, func(readCtx context.Context) error {
		var readErr error
		rec, found, readErr = b.repo.GetActiveBindingByRoute(readCtx, botID, bindingKey)
		if readErr != nil {
			return fmt.Errorf("query active im binding: %w", readErr)
		}
		return nil
	})
	if err != nil {
		return bizbot.BindingRecord{}, false, fmt.Errorf("find active im binding: %w", err)
	}
	return rec, found, nil
}

func (b *Bridge) handleBusyMessage(
	ctx context.Context,
	botRec *bizbot.Record,
	binding *bizbot.BindingRecord,
	msg *InboundMessage,
	promptText string,
	files []SessionFileRef,
	claimToken string,
) error {
	payloadBytes, err := json.Marshal(queuedPayload{
		Text:             promptText,
		Files:            files,
		TriggerMessageID: msg.ExternalMessageID,
		TriggerThreadID:  msg.ThreadID,
		TriggerSenderID:  msg.SenderID,
	})
	if err != nil {
		b.releaseClaim(ctx, msg.BotID, msg.ExternalMessageID, claimToken)
		return fmt.Errorf("marshal pending im message: %w", err)
	}

	var queuePos int64
	var full bool
	now := b.clock.Now()
	err = b.tx.InTx(ctx, func(txCtx context.Context) error {
		count, countErr := b.repo.CountPendingMessages(txCtx, binding.ID)
		if countErr != nil {
			return fmt.Errorf("count pending im messages: %w", countErr)
		}
		if count >= MaxPendingPerBinding {
			full = true
			return b.repo.MarkInboundDedupProcessed(txCtx, msg.BotID, msg.ExternalMessageID, claimToken, now)
		}
		pendingUUID, idErr := b.ids.New()
		if idErr != nil {
			return fmt.Errorf("generate im pending id: %w", idErr)
		}
		if enqErr := b.repo.EnqueuePendingMessage(txCtx, &PendingMessage{
			ID:          pendingUUID.String(),
			BindingID:   binding.ID,
			PayloadJSON: string(payloadBytes),
			CreatedAt:   now,
		}); enqErr != nil {
			return fmt.Errorf("enqueue pending im message: %w", enqErr)
		}
		queuePos = count + 1
		return b.repo.MarkInboundDedupProcessed(txCtx, msg.BotID, msg.ExternalMessageID, claimToken, now)
	})
	if err != nil {
		b.releaseClaim(ctx, msg.BotID, msg.ExternalMessageID, claimToken)
		return fmt.Errorf("queue busy im message: %w", err)
	}
	if full {
		b.sendQuickNotice(ctx, botRec, msg, "Queue Full", fmt.Sprintf("Too many queued messages (max %d). Send `/stop` to clear or wait for the current turn to finish.", MaxPendingPerBinding))
		return nil
	}
	b.sendQuickNotice(ctx, botRec, msg, "Queued", fmt.Sprintf("Session is busy — your message is queued (#%d).", queuePos))
	// Re-check drain in case the active turn finished just before queueing.
	b.enqueueDrain(binding.ID)
	return nil
}

func (b *Bridge) recordTurnAndMark(
	ctx context.Context,
	binding *bizbot.BindingRecord,
	turnID string,
	msg *InboundMessage,
	claimToken string,
) error {
	now := b.clock.Now()
	err := b.tx.InTx(ctx, func(txCtx context.Context) error {
		if err := b.repo.CreateTurnDelivery(txCtx, &TurnDelivery{
			TurnID:           turnID,
			BindingID:        binding.ID,
			TriggerMessageID: msg.ExternalMessageID,
			TriggerThreadID:  msg.ThreadID,
			TriggerSenderID:  msg.SenderID,
			Phase:            "pending",
			CreatedAt:        now,
			UpdatedAt:        now,
		}); err != nil {
			return fmt.Errorf("create im turn delivery: %w", err)
		}
		return b.repo.MarkInboundDedupProcessed(txCtx, msg.BotID, msg.ExternalMessageID, claimToken, now)
	})
	if err != nil {
		return fmt.Errorf("record im turn delivery: %w", err)
	}
	return nil
}

func (b *Bridge) processAction(
	ctx context.Context,
	binding *bizbot.BindingRecord,
	rec *InteractionMsg,
	action *InboundAction,
) error {
	botRec, err := b.bots.GetBotRecord(ctx, binding.BotID)
	if err != nil {
		return fmt.Errorf("load bot for im card action: %w", err)
	}
	status, answerJSON := parseCardActionAnswer(action.ActionValue)
	if err := b.sessions.AnswerInteraction(ctx, botRec.AgentID, binding.SessionID, rec.InteractionID, status, answerJSON); err != nil {
		b.logger.WarnContext(ctx, "answer interaction from im card", "interaction_id", rec.InteractionID, "error", err)
		return fmt.Errorf("answer interaction from im card: %w", err)
	}
	if err := b.tx.InTx(ctx, func(txCtx context.Context) error {
		return b.repo.ResolveInteractionMsg(txCtx, rec.InteractionID, b.clock.Now())
	}); err != nil {
		b.logger.WarnContext(ctx, "mark interaction card resolved", "interaction_id", rec.InteractionID, "error", err)
	}
	b.enqueueDrain(binding.ID)
	return nil
}

func (b *Bridge) downloadInboundMedia(ctx context.Context, botID string, refs []MediaRef) []SessionFileRef {
	if len(refs) == 0 || b.files == nil {
		return nil
	}
	out := make([]SessionFileRef, 0, len(refs))
	for i := range refs {
		ref := &refs[i]
		stream, err := b.runtime.DownloadMedia(ctx, botID, ref)
		if err != nil {
			b.logger.WarnContext(ctx, "download inbound im media", "bot_id", botID, "resource_id", ref.ResourceID, "error", err)
			continue
		}
		stored, putErr := b.files.Put(ctx, stream.Body, stream.FileName, stream.MimeType, MaxInboundMediaBytes)
		if closeErr := stream.Body.Close(); closeErr != nil {
			b.logger.DebugContext(ctx, "close inbound im media stream", "bot_id", botID, "resource_id", ref.ResourceID, "error", closeErr)
		}
		if putErr != nil {
			b.logger.WarnContext(ctx, "store inbound im media", "bot_id", botID, "resource_id", ref.ResourceID, "error", putErr)
			continue
		}
		out = append(out, stored)
	}
	return out
}

func (b *Bridge) sendQuickNotice(ctx context.Context, botRec *bizbot.Record, msg *InboundMessage, title, body string) {
	mention := ""
	if msg.ChatType == ChatTypeGroup {
		mention = msg.SenderID
	}
	if _, err := b.runtime.SendMessage(ctx, botRec.ID, &OutboundMessage{
		ChatID:            msg.ChatID,
		ReplyToMessageRef: msg.ExternalMessageID,
		InThread:          msg.ThreadID != "",
		MentionSenderID:   mention,
		Kind:              MessageKindMarkdownCard,
		Title:             title,
		Text:              body,
	}); err != nil {
		b.logger.WarnContext(ctx, "send im quick notice", "bot_id", botRec.ID, "error", err)
	}
}

func (b *Bridge) markProcessed(ctx context.Context, botID, msgID, claimToken string) {
	if err := b.tx.InTx(ctx, func(txCtx context.Context) error {
		return b.repo.MarkInboundDedupProcessed(txCtx, botID, msgID, claimToken, b.clock.Now())
	}); err != nil {
		b.logger.WarnContext(ctx, "mark im inbound dedup processed", "bot_id", botID, "message_id", msgID, "error", err)
	}
}

func (b *Bridge) releaseClaim(ctx context.Context, botID, msgID, claimToken string) {
	if err := b.tx.InTx(ctx, func(txCtx context.Context) error {
		return b.repo.ReleaseInboundDedup(txCtx, botID, msgID, claimToken)
	}); err != nil {
		b.logger.WarnContext(ctx, "release im inbound dedup claim", "bot_id", botID, "message_id", msgID, "error", err)
	}
}

func formatPromptText(msg *InboundMessage) string {
	text := strings.TrimSpace(msg.Text)
	if text == "" {
		return ""
	}
	if msg.ChatType == ChatTypeGroup && msg.SenderID != "" {
		sender := msg.SenderName
		if sender == "" {
			sender = msg.SenderID
		}
		return fmt.Sprintf("[%s] %s", sender, text)
	}
	return text
}

func parseCardActionAnswer(actionValue string) (string, string) {
	switch {
	case actionValue == "approved":
		return "approved", `{"scope":"once"}`
	case actionValue == "approved_session":
		return "approved", `{"scope":"session"}`
	case actionValue == "declined":
		return "declined", `{"msg":"Declined from IM"}`
	case actionValue == "cancelled":
		return "cancelled", `{}`
	case strings.HasPrefix(actionValue, "answer:"):
		rest := strings.TrimPrefix(actionValue, "answer:")
		qID, label, ok := strings.Cut(rest, ":")
		if ok && qID != "" && label != "" {
			payload, err := json.Marshal(map[string]any{
				"answers": map[string][]string{qID: {label}},
			})
			if err == nil {
				return "answered", string(payload)
			}
		}
		return "cancelled", `{}`
	default:
		return "declined", `{"msg":"Unsupported IM action"}`
	}
}

func humanActionLabel(actionValue string) string {
	switch {
	case actionValue == "approved":
		return "Approved (Once)"
	case actionValue == "approved_session":
		return "Approved (Session)"
	case actionValue == "declined":
		return "Declined"
	case actionValue == "cancelled":
		return "Cancelled"
	case strings.HasPrefix(actionValue, "answer:"):
		parts := strings.SplitN(actionValue, ":", 3)
		if len(parts) == 3 {
			return parts[2]
		}
		return "Answered"
	default:
		return actionValue
	}
}
