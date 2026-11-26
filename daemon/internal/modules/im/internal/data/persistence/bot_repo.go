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
)

// BotRepo implements biz/bot.Repo against SQLite via sqlc.
type BotRepo struct {
	store store.Store
}

var _ bizbot.Repo = (*BotRepo)(nil)

// NewBotRepo constructs a BotRepo.
func NewBotRepo(storage store.Store) *BotRepo {
	return &BotRepo{store: storage}
}

// CreateBot inserts a new im_bot row.
func (r *BotRepo) CreateBot(ctx context.Context, rec *bizbot.Record) error {
	err := r.queries(ctx).CreateIMBot(ctx, CreateIMBotParams{
		ID:               rec.ID,
		AgentID:          rec.AgentID,
		Platform:         string(rec.Platform),
		Name:             rec.Name,
		Enabled:          boolInt(rec.Enabled),
		AppKey:           rec.AppKey,
		BotExternalID:    rec.BotExternalID,
		CredentialsEnc:   rec.CredentialsEnc,
		DefaultCwd:       rec.DefaultCwd,
		GroupTriggerMode: string(rec.GroupTriggerMode),
		CreatedAt:        rec.CreatedAt.UnixMilli(),
		UpdatedAt:        rec.UpdatedAt.UnixMilli(),
	})
	if err != nil {
		return fmt.Errorf("insert im_bot: %w", mapBotConstraintError(err))
	}
	return nil
}

// GetBot fetches one im_bot row by ID.
func (r *BotRepo) GetBot(ctx context.Context, botID string) (bizbot.Record, error) {
	row, err := r.queries(ctx).GetIMBot(ctx, botID)
	if errors.Is(err, sql.ErrNoRows) {
		return bizbot.Record{}, contract.ErrBotNotFound
	}
	if err != nil {
		return bizbot.Record{}, fmt.Errorf("select im_bot: %w", err)
	}
	return toBotRecord(&row), nil
}

// ListBots lists all bots or bots bound to a specific agent.
func (r *BotRepo) ListBots(ctx context.Context, agentID *string) ([]bizbot.Record, error) {
	var rows []ImBot
	var err error
	if agentID != nil && *agentID != "" {
		rows, err = r.queries(ctx).ListIMBotsByAgent(ctx, *agentID)
	} else {
		rows, err = r.queries(ctx).ListIMBots(ctx)
	}
	if err != nil {
		return nil, fmt.Errorf("list im_bot: %w", err)
	}
	out := make([]bizbot.Record, 0, len(rows))
	for i := range rows {
		out = append(out, toBotRecord(&rows[i]))
	}
	return out, nil
}

// ListEnabledBots returns all enabled bots.
func (r *BotRepo) ListEnabledBots(ctx context.Context) ([]bizbot.Record, error) {
	rows, err := r.queries(ctx).ListEnabledIMBots(ctx)
	if err != nil {
		return nil, fmt.Errorf("list enabled im_bot: %w", err)
	}
	out := make([]bizbot.Record, 0, len(rows))
	for i := range rows {
		out = append(out, toBotRecord(&rows[i]))
	}
	return out, nil
}

// UpdateBot updates editable fields on an im_bot row.
func (r *BotRepo) UpdateBot(ctx context.Context, rec *bizbot.Record) error {
	err := r.queries(ctx).UpdateIMBot(ctx, UpdateIMBotParams{
		AgentID:          rec.AgentID,
		Name:             rec.Name,
		AppKey:           rec.AppKey,
		BotExternalID:    rec.BotExternalID,
		CredentialsEnc:   rec.CredentialsEnc,
		DefaultCwd:       rec.DefaultCwd,
		GroupTriggerMode: string(rec.GroupTriggerMode),
		UpdatedAt:        rec.UpdatedAt.UnixMilli(),
		ID:               rec.ID,
	})
	if err != nil {
		return fmt.Errorf("update im_bot: %w", mapBotConstraintError(err))
	}
	return nil
}

// SetBotEnabled toggles enabled on an im_bot row.
func (r *BotRepo) SetBotEnabled(ctx context.Context, botID string, enabled bool, updatedAt time.Time) error {
	err := r.queries(ctx).SetIMBotEnabled(ctx, SetIMBotEnabledParams{
		Enabled:   boolInt(enabled),
		UpdatedAt: updatedAt.UnixMilli(),
		ID:        botID,
	})
	if err != nil {
		return fmt.Errorf("set im_bot enabled: %w", mapBotConstraintError(err))
	}
	return nil
}

// UpdateBotExternalID updates the discovered platform bot_external_id.
func (r *BotRepo) UpdateBotExternalID(ctx context.Context, botID, externalID string, updatedAt time.Time) error {
	if err := r.queries(ctx).UpdateIMBotExternalID(ctx, UpdateIMBotExternalIDParams{
		BotExternalID: externalID,
		UpdatedAt:     updatedAt.UnixMilli(),
		ID:            botID,
	}); err != nil {
		return fmt.Errorf("update im_bot external id: %w", err)
	}
	return nil
}

// DeleteBot deletes an im_bot row and cascades its dependent rows.
func (r *BotRepo) DeleteBot(ctx context.Context, botID string) error {
	n, err := r.queries(ctx).DeleteIMBot(ctx, botID)
	if err != nil {
		return fmt.Errorf("delete im_bot: %w", err)
	}
	if n == 0 {
		return contract.ErrBotNotFound
	}
	return nil
}

// ListBindings lists bindings belonging to a bot.
func (r *BotRepo) ListBindings(ctx context.Context, botID string, includeArchived bool) ([]bizbot.BindingRecord, error) {
	rows, err := r.queries(ctx).ListIMBindingsByBot(ctx, ListIMBindingsByBotParams{
		BotID:   botID,
		Column2: boolInt(includeArchived),
	})
	if err != nil {
		return nil, fmt.Errorf("list im_binding by bot: %w", err)
	}
	out := make([]bizbot.BindingRecord, 0, len(rows))
	for i := range rows {
		out = append(out, toBindingRecord(&rows[i]))
	}
	return out, nil
}

// GetBinding fetches one binding by ID.
func (r *BotRepo) GetBinding(ctx context.Context, bindingID string) (bizbot.BindingRecord, error) {
	row, err := r.queries(ctx).GetIMBinding(ctx, bindingID)
	if errors.Is(err, sql.ErrNoRows) {
		return bizbot.BindingRecord{}, contract.ErrBindingNotFound
	}
	if err != nil {
		return bizbot.BindingRecord{}, fmt.Errorf("get im_binding: %w", err)
	}
	return toBindingRecord(&row), nil
}

// ArchiveBinding marks an active binding as archived.
func (r *BotRepo) ArchiveBinding(ctx context.Context, bindingID string, archivedAt time.Time) (bool, error) {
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

func toBotRecord(row *ImBot) bizbot.Record {
	return bizbot.Record{
		ID:               row.ID,
		AgentID:          row.AgentID,
		Platform:         contract.Platform(row.Platform),
		Name:             row.Name,
		Enabled:          row.Enabled != 0,
		AppKey:           row.AppKey,
		BotExternalID:    row.BotExternalID,
		CredentialsEnc:   row.CredentialsEnc,
		DefaultCwd:       row.DefaultCwd,
		GroupTriggerMode: contract.GroupTriggerMode(row.GroupTriggerMode),
		CreatedAt:        instant(row.CreatedAt),
		UpdatedAt:        instant(row.UpdatedAt),
	}
}

func (r *BotRepo) queries(ctx context.Context) *Queries {
	return New(r.store.DB(ctx))
}

func toBindingRecord(row *ImBinding) bizbot.BindingRecord {
	return bizbot.BindingRecord{
		ID:           row.ID,
		BotID:        row.BotID,
		ChatType:     row.ChatType,
		BindingKey:   row.BindingKey,
		ChatID:       row.ChatID,
		SessionID:    row.SessionID,
		DeliveredSeq: row.DeliveredSeq,
		ArchivedAt:   nullInstant(row.ArchivedAt),
		CreatedAt:    instant(row.CreatedAt),
		UpdatedAt:    instant(row.UpdatedAt),
	}
}
