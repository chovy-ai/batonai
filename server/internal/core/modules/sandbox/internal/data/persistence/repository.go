// Package persistence implements PostgreSQL storage for the sandbox module.
package persistence

import (
	"context"
	"errors"
	"fmt"
	"time"

	"github.com/jackc/pgx/v5"

	"github.com/chovy-ai/batonai/server/internal/core/modules/sandbox/contract"
	"github.com/chovy-ai/batonai/server/internal/core/modules/sandbox/internal/biz"
	"github.com/chovy-ai/batonai/server/internal/infra/store"
)

// Repository implements biz.Store over PostgreSQL via sqlc.
type Repository struct {
	store store.Service
	q     *Queries
}

var _ biz.Store = (*Repository)(nil)

// NewRepository constructs a PostgreSQL sandbox repository.
func NewRepository(st store.Service) *Repository {
	return &Repository{store: st, q: New(st.Pool())}
}

// Insert persists a new sandbox record.
func (r *Repository) Insert(ctx context.Context, rec *biz.Record) error {
	sb := &rec.Sandbox
	err := r.q.InsertSandbox(ctx, InsertSandboxParams{
		ID:                   sb.ID,
		WorkspaceID:          sb.WorkspaceID,
		UserID:               sb.UserID,
		Kind:                 sb.Kind,
		Vendor:               sb.Vendor,
		VendorInstanceID:     sb.VendorInstanceID,
		EndpointUrl:          sb.EndpointURL,
		ControlKeyCiphertext: rec.ControlKeyCiphertext,
		Status:               sb.Status,
		Idle:                 sb.Idle,
		Reason:               sb.Reason,
		Version:              sb.Version,
		InstanceID:           sb.InstanceID,
		InstanceStartedAt:    sb.InstanceStartedAt,
		CreatedAt:            sb.CreatedAt,
		UpdatedAt:            sb.UpdatedAt,
	})
	if err != nil {
		return fmt.Errorf("insert sandbox: %w", err)
	}
	return nil
}

// Get loads one sandbox record by ID.
func (r *Repository) Get(ctx context.Context, id string) (biz.Record, error) {
	row, err := r.q.GetSandbox(ctx, id)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return biz.Record{}, biz.ErrRecordNotFound
		}
		return biz.Record{}, fmt.Errorf("select sandbox: %w", err)
	}
	return fromRow(&row), nil
}

// ListByWorkspace returns all sandbox records in a workspace ordered newest first.
func (r *Repository) ListByWorkspace(ctx context.Context, workspaceID string) ([]biz.Record, error) {
	rows, err := r.q.ListSandboxesByWorkspace(ctx, workspaceID)
	if err != nil {
		return nil, fmt.Errorf("select workspace sandboxes: %w", err)
	}
	out := make([]biz.Record, 0, len(rows))
	for i := range rows {
		out = append(out, fromRow(&rows[i]))
	}
	return out, nil
}

// UpdateRegistration updates sandbox build version on startup registration.
func (r *Repository) UpdateRegistration(ctx context.Context, id, version string, updatedAt time.Time) error {
	if err := r.q.UpdateSandboxRegistration(ctx, UpdateSandboxRegistrationParams{
		ID:        id,
		Version:   version,
		UpdatedAt: updatedAt,
	}); err != nil {
		return fmt.Errorf("update sandbox registration: %w", err)
	}
	return nil
}

// UpdateStatus persists reported status, idle flag, and failure reason.
func (r *Repository) UpdateStatus(ctx context.Context, id, status string, idle bool, reason string, updatedAt time.Time) error {
	if err := r.q.UpdateSandboxStatus(ctx, UpdateSandboxStatusParams{
		ID:        id,
		Status:    status,
		Idle:      idle,
		Reason:    reason,
		UpdatedAt: updatedAt,
	}); err != nil {
		return fmt.Errorf("update sandbox status: %w", err)
	}
	return nil
}

// UpdateEndpointAndStatus updates endpoint_url and status after waking a sandbox.
func (r *Repository) UpdateEndpointAndStatus(ctx context.Context, id, endpointURL, status string, updatedAt time.Time) error {
	if err := r.q.UpdateSandboxEndpointAndStatus(ctx, UpdateSandboxEndpointAndStatusParams{
		ID:          id,
		EndpointUrl: endpointURL,
		Status:      status,
		UpdatedAt:   updatedAt,
	}); err != nil {
		return fmt.Errorf("update sandbox endpoint: %w", err)
	}
	return nil
}

// UpdateInstanceIfNewer atomically advances instance_id only when startedAt is strictly newer (C19).
func (r *Repository) UpdateInstanceIfNewer(ctx context.Context, id, instanceID string, startedAt, updatedAt time.Time) (biz.Record, bool, error) {
	ts := startedAt
	row, err := r.q.UpdateSandboxInstanceIfNewer(ctx, UpdateSandboxInstanceIfNewerParams{
		ID:                id,
		InstanceID:        instanceID,
		InstanceStartedAt: &ts,
		UpdatedAt:         updatedAt,
	})
	if err == nil {
		return fromRow(&row), true, nil
	}
	if !errors.Is(err, pgx.ErrNoRows) {
		return biz.Record{}, false, fmt.Errorf("update sandbox instance: %w", err)
	}
	rec, getErr := r.Get(ctx, id)
	if getErr != nil {
		return biz.Record{}, false, getErr
	}
	return rec, false, nil
}

// MarkDeleted soft-deletes a sandbox record.
func (r *Repository) MarkDeleted(ctx context.Context, id string, updatedAt time.Time) error {
	if err := r.q.MarkSandboxDeleted(ctx, MarkSandboxDeletedParams{
		ID:        id,
		Status:    contract.StatusDeleted,
		UpdatedAt: updatedAt,
	}); err != nil {
		return fmt.Errorf("mark sandbox deleted: %w", err)
	}
	return nil
}

func fromRow(row *SandboxSandbox) biz.Record {
	return biz.Record{
		Sandbox: contract.Sandbox{
			ID:                row.ID,
			WorkspaceID:       row.WorkspaceID,
			UserID:            row.UserID,
			Kind:              row.Kind,
			Vendor:            row.Vendor,
			VendorInstanceID:  row.VendorInstanceID,
			EndpointURL:       row.EndpointUrl,
			Status:            row.Status,
			Idle:              row.Idle,
			Reason:            row.Reason,
			Version:           row.Version,
			InstanceID:        row.InstanceID,
			InstanceStartedAt: row.InstanceStartedAt,
			CreatedAt:         row.CreatedAt,
			UpdatedAt:         row.UpdatedAt,
		},
		ControlKeyCiphertext: row.ControlKeyCiphertext,
	}
}
