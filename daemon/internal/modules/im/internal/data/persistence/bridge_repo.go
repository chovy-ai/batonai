package persistence

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"time"

	"github.com/chovy-ai/batonai/daemon/internal/infra/store"
	"github.com/chovy-ai/batonai/daemon/internal/modules/im/contract"
	bizbot "github.com/chovy-ai/batonai/daemon/internal/modules/im/internal/biz/bot"
	bizbridge "github.com/chovy-ai/batonai/daemon/internal/modules/im/internal/biz/bridge"
)

// BridgeRepo implements biz/bridge.Repo against SQLite via sqlc.
type BridgeRepo struct {
	store store.Store
}

var _ bizbridge.Repo = (*BridgeRepo)(nil)

// NewBridgeRepo constructs a BridgeRepo.
func NewBridgeRepo(storage store.Store) *BridgeRepo {
	return &BridgeRepo{store: storage}
}

// CreateBinding inserts a new active im_binding row.
func (r *BridgeRepo) CreateBinding(ctx context.Context, rec *bizbot.BindingRecord) error {
	if err := r.queries(ctx).CreateIMBinding(ctx, CreateIMBindingParams{
		ID:           rec.ID,
		BotID:        rec.BotID,
		ChatType:     rec.ChatType,
		BindingKey:   rec.BindingKey,
		ChatID:       rec.ChatID,
		SessionID:    rec.SessionID,
		DeliveredSeq: rec.DeliveredSeq,
		CreatedAt:    rec.CreatedAt.UnixMilli(),
		UpdatedAt:    rec.UpdatedAt.UnixMilli(),
	}); err != nil {
		return fmt.Errorf("insert im_binding: %w", err)
	}
	return nil
}

// GetBinding fetches one binding by ID.
func (r *BridgeRepo) GetBinding(ctx context.Context, bindingID string) (bizbot.BindingRecord, error) {
	row, err := r.queries(ctx).GetIMBinding(ctx, bindingID)
	if errors.Is(err, sql.ErrNoRows) {
		return bizbot.BindingRecord{}, contract.ErrBindingNotFound
	}
	if err != nil {
		return bizbot.BindingRecord{}, fmt.Errorf("get im_binding: %w", err)
	}
	return toBindingRecord(&row), nil
}

// GetActiveBindingByRoute fetches the active binding for (bot_id, binding_key).
func (r *BridgeRepo) GetActiveBindingByRoute(ctx context.Context, botID, bindingKey string) (bizbot.BindingRecord, bool, error) {
	row, err := r.queries(ctx).GetActiveIMBindingByRoute(ctx, GetActiveIMBindingByRouteParams{
		BotID:      botID,
		BindingKey: bindingKey,
	})
	if errors.Is(err, sql.ErrNoRows) {
		return bizbot.BindingRecord{}, false, nil
	}
	if err != nil {
		return bizbot.BindingRecord{}, false, fmt.Errorf("get active im_binding by route: %w", err)
	}
	return toBindingRecord(&row), true, nil
}

// GetBindingBySession fetches the binding mapped to an agent session ID.
func (r *BridgeRepo) GetBindingBySession(ctx context.Context, sessionID string) (bizbot.BindingRecord, bool, error) {
	row, err := r.queries(ctx).GetIMBindingBySession(ctx, sessionID)
	if errors.Is(err, sql.ErrNoRows) {
		return bizbot.BindingRecord{}, false, nil
	}
	if err != nil {
		return bizbot.BindingRecord{}, false, fmt.Errorf("get im_binding by session: %w", err)
	}
	return toBindingRecord(&row), true, nil
}

// ListActiveBindings returns all non-archived bindings.
func (r *BridgeRepo) ListActiveBindings(ctx context.Context) ([]bizbot.BindingRecord, error) {
	rows, err := r.queries(ctx).ListActiveIMBindings(ctx)
	if err != nil {
		return nil, fmt.Errorf("list active im_binding: %w", err)
	}
	out := make([]bizbot.BindingRecord, 0, len(rows))
	for i := range rows {
		out = append(out, toBindingRecord(&rows[i]))
	}
	return out, nil
}

// AdvanceBindingDeliveredSeq monotonically advances a binding's delivered_seq cursor.
func (r *BridgeRepo) AdvanceBindingDeliveredSeq(ctx context.Context, bindingID string, seq int64, updatedAt time.Time) error {
	if err := r.queries(ctx).AdvanceIMBindingDeliveredSeq(ctx, AdvanceIMBindingDeliveredSeqParams{
		DeliveredSeq:   seq,
		DeliveredSeq_2: seq,
		UpdatedAt:      updatedAt.UnixMilli(),
		ID:             bindingID,
	}); err != nil {
		return fmt.Errorf("advance im_binding delivered_seq: %w", err)
	}
	return nil
}

// ArchiveBinding marks an active binding as archived.
func (r *BridgeRepo) ArchiveBinding(ctx context.Context, bindingID string, archivedAt time.Time) (bool, error) {
	ms := archivedAt.UnixMilli()
	n, err := r.queries(ctx).ArchiveIMBinding(ctx, ArchiveIMBindingParams{
		ArchivedAt: sql.NullInt64{Int64: ms, Valid: true},
		UpdatedAt:  ms,
		ID:         bindingID,
	})
	if err != nil {
		return false, fmt.Errorf("archive im_binding: %w", err)
	}
	return n > 0, nil
}

// ClaimInboundDedup atomically claims a new message or takes over a stale unprocessed claim.
func (r *BridgeRepo) ClaimInboundDedup(
	ctx context.Context,
	botID, externalMsgID, claimToken string,
	now, staleBefore time.Time,
) (bool, error) {
	q := r.queries(ctx)
	n, err := q.InsertIMInboundDedupIgnore(ctx, InsertIMInboundDedupIgnoreParams{
		BotID:             botID,
		ExternalMessageID: externalMsgID,
		ClaimToken:        claimToken,
		ReceivedAt:        now.UnixMilli(),
	})
	if err != nil {
		return false, fmt.Errorf("insert im_inbound_dedup claim: %w", err)
	}
	if n > 0 {
		return true, nil
	}
	taken, err := q.TakeoverStaleIMInboundDedup(ctx, TakeoverStaleIMInboundDedupParams{
		ClaimToken:        claimToken,
		ReceivedAt:        now.UnixMilli(),
		BotID:             botID,
		ExternalMessageID: externalMsgID,
		ReceivedAt_2:      staleBefore.UnixMilli(),
	})
	if err != nil {
		return false, fmt.Errorf("takeover stale im_inbound_dedup claim: %w", err)
	}
	return taken > 0, nil
}

// MarkInboundDedupProcessed finalizes a dedup claim once processing has reached a durable terminal outcome.
func (r *BridgeRepo) MarkInboundDedupProcessed(
	ctx context.Context,
	botID, externalMsgID, claimToken string,
	processedAt time.Time,
) error {
	if err := r.queries(ctx).MarkIMInboundDedupProcessed(ctx, MarkIMInboundDedupProcessedParams{
		ProcessedAt:       sql.NullInt64{Int64: processedAt.UnixMilli(), Valid: true},
		BotID:             botID,
		ExternalMessageID: externalMsgID,
		ClaimToken:        claimToken,
	}); err != nil {
		return fmt.Errorf("mark im_inbound_dedup processed: %w", err)
	}
	return nil
}

// ReleaseInboundDedup removes an unprocessed claim on transient failure so retries can re-claim immediately.
func (r *BridgeRepo) ReleaseInboundDedup(ctx context.Context, botID, externalMsgID, claimToken string) error {
	if err := r.queries(ctx).ReleaseIMInboundDedup(ctx, ReleaseIMInboundDedupParams{
		BotID:             botID,
		ExternalMessageID: externalMsgID,
		ClaimToken:        claimToken,
	}); err != nil {
		return fmt.Errorf("release im_inbound_dedup: %w", err)
	}
	return nil
}

// PruneInboundDedup deletes dedup records older than the retention cutoff.
func (r *BridgeRepo) PruneInboundDedup(ctx context.Context, before time.Time) error {
	if err := r.queries(ctx).PruneIMInboundDedup(ctx, before.UnixMilli()); err != nil {
		return fmt.Errorf("prune im_inbound_dedup: %w", err)
	}
	return nil
}

// CountPendingMessages returns the number of queued messages waiting on a binding.
func (r *BridgeRepo) CountPendingMessages(ctx context.Context, bindingID string) (int64, error) {
	n, err := r.queries(ctx).CountIMPendingMessages(ctx, bindingID)
	if err != nil {
		return 0, fmt.Errorf("count im_pending_message: %w", err)
	}
	return n, nil
}

// EnqueuePendingMessage appends a message to a binding's FIFO queue.
func (r *BridgeRepo) EnqueuePendingMessage(ctx context.Context, msg *bizbridge.PendingMessage) error {
	if err := r.queries(ctx).EnqueueIMPendingMessage(ctx, EnqueueIMPendingMessageParams{
		ID:          msg.ID,
		BindingID:   msg.BindingID,
		PayloadJson: msg.PayloadJSON,
		CreatedAt:   msg.CreatedAt.UnixMilli(),
	}); err != nil {
		return fmt.Errorf("enqueue im_pending_message: %w", err)
	}
	return nil
}

// PeekPendingMessage returns the oldest queued message for a binding.
func (r *BridgeRepo) PeekPendingMessage(ctx context.Context, bindingID string) (bizbridge.PendingMessage, bool, error) {
	row, err := r.queries(ctx).PeekIMPendingMessage(ctx, bindingID)
	if errors.Is(err, sql.ErrNoRows) {
		return bizbridge.PendingMessage{}, false, nil
	}
	if err != nil {
		return bizbridge.PendingMessage{}, false, fmt.Errorf("peek im_pending_message: %w", err)
	}
	return bizbridge.PendingMessage{
		ID:          row.ID,
		BindingID:   row.BindingID,
		PayloadJSON: row.PayloadJson,
		CreatedAt:   instant(row.CreatedAt),
	}, true, nil
}

// DeletePendingMessage deletes one pending message by ID.
func (r *BridgeRepo) DeletePendingMessage(ctx context.Context, id string) error {
	if err := r.queries(ctx).DeleteIMPendingMessage(ctx, id); err != nil {
		return fmt.Errorf("delete im_pending_message: %w", err)
	}
	return nil
}

// ClearPendingMessages deletes all queued messages for a binding.
func (r *BridgeRepo) ClearPendingMessages(ctx context.Context, bindingID string) error {
	if err := r.queries(ctx).ClearIMPendingMessages(ctx, bindingID); err != nil {
		return fmt.Errorf("clear im_pending_message: %w", err)
	}
	return nil
}

// CreateTurnDelivery records an IM-originated turn.
func (r *BridgeRepo) CreateTurnDelivery(ctx context.Context, rec *bizbridge.TurnDelivery) error {
	if err := r.queries(ctx).CreateIMTurnDelivery(ctx, CreateIMTurnDeliveryParams{
		TurnID:           rec.TurnID,
		BindingID:        rec.BindingID,
		TriggerMessageID: rec.TriggerMessageID,
		TriggerThreadID:  rec.TriggerThreadID,
		TriggerSenderID:  rec.TriggerSenderID,
		ReplyMessageRef:  rec.ReplyMessageRef,
		Phase:            rec.Phase,
		CreatedAt:        rec.CreatedAt.UnixMilli(),
		UpdatedAt:        rec.UpdatedAt.UnixMilli(),
	}); err != nil {
		return fmt.Errorf("insert im_turn_delivery: %w", err)
	}
	return nil
}

// GetTurnDelivery looks up a turn delivery row by turn_id.
func (r *BridgeRepo) GetTurnDelivery(ctx context.Context, turnID string) (bizbridge.TurnDelivery, bool, error) {
	row, err := r.queries(ctx).GetIMTurnDelivery(ctx, turnID)
	if errors.Is(err, sql.ErrNoRows) {
		return bizbridge.TurnDelivery{}, false, nil
	}
	if err != nil {
		return bizbridge.TurnDelivery{}, false, fmt.Errorf("get im_turn_delivery: %w", err)
	}
	return toTurnDelivery(&row), true, nil
}

// UpdateTurnDeliveryReply updates the reply message ref and streaming phase of a turn delivery.
func (r *BridgeRepo) UpdateTurnDeliveryReply(ctx context.Context, turnID, replyRef, phase string, updatedAt time.Time) error {
	if err := r.queries(ctx).UpdateIMTurnDeliveryReply(ctx, UpdateIMTurnDeliveryReplyParams{
		ReplyMessageRef: replyRef,
		Phase:           phase,
		UpdatedAt:       updatedAt.UnixMilli(),
		TurnID:          turnID,
	}); err != nil {
		return fmt.Errorf("update im_turn_delivery reply: %w", err)
	}
	return nil
}

// SettleTurnDelivery marks a turn delivery as settled.
func (r *BridgeRepo) SettleTurnDelivery(ctx context.Context, turnID, replyRef string, updatedAt time.Time) error {
	if err := r.queries(ctx).SettleIMTurnDelivery(ctx, SettleIMTurnDeliveryParams{
		Column1:         replyRef,
		ReplyMessageRef: replyRef,
		UpdatedAt:       updatedAt.UnixMilli(),
		TurnID:          turnID,
	}); err != nil {
		return fmt.Errorf("settle im_turn_delivery: %w", err)
	}
	return nil
}

// ListUnsettledTurnDeliveries returns non-settled turns for a binding.
func (r *BridgeRepo) ListUnsettledTurnDeliveries(ctx context.Context, bindingID string) ([]bizbridge.TurnDelivery, error) {
	rows, err := r.queries(ctx).ListUnsettledIMTurnDeliveriesByBinding(ctx, bindingID)
	if err != nil {
		return nil, fmt.Errorf("list unsettled im_turn_delivery: %w", err)
	}
	out := make([]bizbridge.TurnDelivery, 0, len(rows))
	for i := range rows {
		out = append(out, toTurnDelivery(&rows[i]))
	}
	return out, nil
}

// CreateInteractionMsg records a sent interactive approval/question card.
func (r *BridgeRepo) CreateInteractionMsg(ctx context.Context, rec *bizbridge.InteractionMsg) error {
	if err := r.queries(ctx).CreateIMInteractionMsg(ctx, CreateIMInteractionMsgParams{
		InteractionID:      rec.InteractionID,
		BindingID:          rec.BindingID,
		ExternalMessageRef: rec.ExternalMessageRef,
		CreatedAt:          rec.CreatedAt.UnixMilli(),
	}); err != nil {
		return fmt.Errorf("insert im_interaction_msg: %w", err)
	}
	return nil
}

// GetInteractionMsg looks up an interaction card mapping by interaction_id.
func (r *BridgeRepo) GetInteractionMsg(ctx context.Context, interactionID string) (bizbridge.InteractionMsg, bool, error) {
	row, err := r.queries(ctx).GetIMInteractionMsg(ctx, interactionID)
	if errors.Is(err, sql.ErrNoRows) {
		return bizbridge.InteractionMsg{}, false, nil
	}
	if err != nil {
		return bizbridge.InteractionMsg{}, false, fmt.Errorf("get im_interaction_msg: %w", err)
	}
	return bizbridge.InteractionMsg{
		InteractionID:      row.InteractionID,
		BindingID:          row.BindingID,
		ExternalMessageRef: row.ExternalMessageRef,
		ResolvedAt:         nullInstant(row.ResolvedAt),
		CreatedAt:          instant(row.CreatedAt),
	}, true, nil
}

// ResolveInteractionMsg marks an interaction card as resolved.
func (r *BridgeRepo) ResolveInteractionMsg(ctx context.Context, interactionID string, resolvedAt time.Time) error {
	if err := r.queries(ctx).ResolveIMInteractionMsg(ctx, ResolveIMInteractionMsgParams{
		ResolvedAt:    sql.NullInt64{Int64: resolvedAt.UnixMilli(), Valid: true},
		InteractionID: interactionID,
	}); err != nil {
		return fmt.Errorf("resolve im_interaction_msg: %w", err)
	}
	return nil
}

func (r *BridgeRepo) queries(ctx context.Context) *Queries {
	return New(r.store.DB(ctx))
}

func toTurnDelivery(row *ImTurnDelivery) bizbridge.TurnDelivery {
	return bizbridge.TurnDelivery{
		TurnID:           row.TurnID,
		BindingID:        row.BindingID,
		TriggerMessageID: row.TriggerMessageID,
		TriggerThreadID:  row.TriggerThreadID,
		TriggerSenderID:  row.TriggerSenderID,
		ReplyMessageRef:  row.ReplyMessageRef,
		Phase:            row.Phase,
		CreatedAt:        instant(row.CreatedAt),
		UpdatedAt:        instant(row.UpdatedAt),
	}
}
