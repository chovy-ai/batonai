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
	q *Queries
}

var _ biz.Store = (*Repository)(nil)

// NewRepository constructs a PostgreSQL sandbox repository.
func NewRepository(st store.Service) *Repository {
	return &Repository{q: New(st.Pool())}
}

// Insert persists a new sandbox record.
func (r *Repository) Insert(ctx context.Context, rec *biz.Record) error {
	sb := &rec.Sandbox
	err := r.q.InsertSandbox(ctx, InsertSandboxParams{
		ID:                sb.ID,
		WorkspaceID:       sb.WorkspaceID,
		UserID:            sb.UserID,
		Kind:              sb.Kind,
		Vendor:            sb.Vendor,
		VendorInstanceID:  sb.VendorInstanceID,
		EndpointUrl:       sb.EndpointURL,
		ControlKey:        rec.ControlKey,
		State:             sb.State,
		Status:            sb.Status,
		Idle:              sb.Idle,
		Reason:            sb.Reason,
		Version:           sb.Version,
		ReportedAt:        sb.ReportedAt,
		InstanceID:        sb.InstanceID,
		InstanceStartedAt: sb.InstanceStartedAt,
		CreatedAt:         sb.CreatedAt,
		UpdatedAt:         sb.UpdatedAt,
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
	return fromRows(rows), nil
}

// ListByUser returns all sandbox records created by a user ordered newest first.
func (r *Repository) ListByUser(ctx context.Context, userID string) ([]biz.Record, error) {
	rows, err := r.q.ListSandboxesByUser(ctx, userID)
	if err != nil {
		return nil, fmt.Errorf("select user sandboxes: %w", err)
	}
	return fromRows(rows), nil
}

// UpdateRegistration records the version a sandbox announced and the server-decided state.
func (r *Repository) UpdateRegistration(ctx context.Context, id, version, state string, reportedAt time.Time) error {
	ts := reportedAt
	if err := r.q.UpdateSandboxRegistration(ctx, UpdateSandboxRegistrationParams{
		ID:         id,
		Version:    version,
		State:      state,
		ReportedAt: &ts,
	}); err != nil {
		return fmt.Errorf("update sandbox registration: %w", err)
	}
	return nil
}

// UpdateStatus overwrites the reported status snapshot (status, idle, reason) as one unit.
func (r *Repository) UpdateStatus(ctx context.Context, id, status string, idle bool, reason string, reportedAt time.Time) error {
	ts := reportedAt
	if err := r.q.UpdateSandboxStatus(ctx, UpdateSandboxStatusParams{
		ID:         id,
		Status:     status,
		Idle:       idle,
		Reason:     reason,
		ReportedAt: &ts,
	}); err != nil {
		return fmt.Errorf("update sandbox status: %w", err)
	}
	return nil
}

// UpdateEndpointAndState updates endpoint_url and the server-decided state after waking a sandbox.
func (r *Repository) UpdateEndpointAndState(ctx context.Context, id, endpointURL, state string, updatedAt time.Time) error {
	if err := r.q.UpdateSandboxEndpointAndState(ctx, UpdateSandboxEndpointAndStateParams{
		ID:          id,
		EndpointUrl: endpointURL,
		State:       state,
		UpdatedAt:   updatedAt,
	}); err != nil {
		return fmt.Errorf("update sandbox endpoint: %w", err)
	}
	return nil
}

// UpdateState sets the server-decided lifecycle state.
func (r *Repository) UpdateState(ctx context.Context, id, state string, updatedAt time.Time) error {
	if err := r.q.UpdateSandboxState(ctx, UpdateSandboxStateParams{ID: id, State: state, UpdatedAt: updatedAt}); err != nil {
		return fmt.Errorf("update sandbox state: %w", err)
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

func fromRows(rows []SandboxSandbox) []biz.Record {
	out := make([]biz.Record, 0, len(rows))
	for i := range rows {
		out = append(out, fromRow(&rows[i]))
	}
	return out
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
			State:             row.State,
			Status:            row.Status,
			Idle:              row.Idle,
			Reason:            row.Reason,
			Version:           row.Version,
			ReportedAt:        row.ReportedAt,
			InstanceID:        row.InstanceID,
			InstanceStartedAt: row.InstanceStartedAt,
			CreatedAt:         row.CreatedAt,
			UpdatedAt:         row.UpdatedAt,
		},
		ControlKey: row.ControlKey,
	}
}
