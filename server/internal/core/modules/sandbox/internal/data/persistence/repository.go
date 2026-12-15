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
	"github.com/chovy-ai/batonai/server/internal/infra/outbox"
	"github.com/chovy-ai/batonai/server/internal/infra/store"
)

// Repository implements biz.Store over PostgreSQL via sqlc.
type Repository struct {
	store  store.Service
	q      *Queries
	outbox outbox.Writer
}

var _ biz.Store = (*Repository)(nil)

// NewRepository constructs a PostgreSQL sandbox repository.
func NewRepository(st store.Service, ob outbox.Writer) *Repository {
	return &Repository{store: st, q: New(st.Pool()), outbox: ob}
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
		Template:          sb.Template,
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
		DiskID:            rec.DiskID,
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

// UpdateRegistration records the version and disk a sandbox announced and the server-decided state.
// A disk_id different from a recorded non-empty one also writes OutboxTopicDiskLost (C27).
func (r *Repository) UpdateRegistration(ctx context.Context, id, version, diskID, state string, reportedAt time.Time) (bool, error) {
	replaced := false
	err := r.store.InTx(ctx, func(ctx context.Context, tx pgx.Tx) error {
		q := r.q.WithTx(tx)
		recorded, err := q.LockSandboxDisk(ctx, id)
		if err != nil {
			return fmt.Errorf("lock sandbox disk: %w", err)
		}
		if diskID == "" {
			diskID = recorded
		}
		replaced = recorded != "" && diskID != recorded
		ts := reportedAt
		if err := q.UpdateSandboxRegistration(ctx, UpdateSandboxRegistrationParams{
			ID:         id,
			Version:    version,
			State:      state,
			DiskID:     diskID,
			ReportedAt: &ts,
		}); err != nil {
			return fmt.Errorf("update registration: %w", err)
		}
		if !replaced {
			return nil
		}
		return r.enqueueDiskLostTx(ctx, tx, id, contract.DiskLostReasonDiskReplaced, reportedAt)
	})
	if err != nil {
		return false, fmt.Errorf("update sandbox registration: %w", err)
	}
	return replaced, nil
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

// ReplaceVendorInstance points the sandbox at a new vendor instance and writes OutboxTopicDiskLost
// in the same transaction (C27).
func (r *Repository) ReplaceVendorInstance(ctx context.Context, id string, inst biz.VendorInstance, controlKey, state string, at time.Time) error {
	err := r.store.InTx(ctx, func(ctx context.Context, tx pgx.Tx) error {
		if err := r.q.WithTx(tx).ReplaceSandboxVendorInstance(ctx, ReplaceSandboxVendorInstanceParams{
			ID:               id,
			VendorInstanceID: inst.VendorInstanceID,
			EndpointUrl:      inst.EndpointURL,
			ControlKey:       controlKey,
			State:            state,
			UpdatedAt:        at,
		}); err != nil {
			return fmt.Errorf("update vendor instance: %w", err)
		}
		return r.enqueueDiskLostTx(ctx, tx, id, contract.DiskLostReasonInstanceReplaced, at)
	})
	if err != nil {
		return fmt.Errorf("replace sandbox vendor instance: %w", err)
	}
	return nil
}

// MarkDeleted soft-deletes the sandbox and writes OutboxTopicDiskLost in the same transaction.
func (r *Repository) MarkDeleted(ctx context.Context, id string, at time.Time) error {
	err := r.store.InTx(ctx, func(ctx context.Context, tx pgx.Tx) error {
		if err := r.q.WithTx(tx).UpdateSandboxState(ctx, UpdateSandboxStateParams{ID: id, State: contract.StateDeleted, UpdatedAt: at}); err != nil {
			return fmt.Errorf("update sandbox state: %w", err)
		}
		return r.enqueueDiskLostTx(ctx, tx, id, contract.DiskLostReasonDeleted, at)
	})
	if err != nil {
		return fmt.Errorf("mark sandbox deleted: %w", err)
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

func (r *Repository) enqueueDiskLostTx(ctx context.Context, tx pgx.Tx, id, reason string, at time.Time) error {
	ev := contract.DiskLostEvent{SandboxID: id, Reason: reason, At: at}
	if err := r.outbox.EnqueueTx(ctx, tx, contract.OutboxTopicDiskLost, id+"/"+at.Format(time.RFC3339Nano), ev); err != nil {
		return fmt.Errorf("enqueue sandbox disk lost: %w", err)
	}
	return nil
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
			Template:          row.Template,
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
		DiskID:     row.DiskID,
	}
}
