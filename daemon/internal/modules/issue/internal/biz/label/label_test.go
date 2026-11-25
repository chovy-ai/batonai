package label_test

import (
	"context"
	"errors"
	"testing"

	"github.com/chovy-ai/batonai/daemon/internal/modules/issue/contract"
	"github.com/chovy-ai/batonai/daemon/internal/modules/issue/internal/biz/label"
	"github.com/chovy-ai/batonai/daemon/internal/shared/clock"
	"github.com/chovy-ai/batonai/daemon/internal/shared/idgen"
)

func TestLabelManagerCRUDAndProjectValidation(t *testing.T) {
	t.Parallel()
	ctx := t.Context()
	repo := newMemLabelRepo()
	projects := &fakeProjects{existing: map[string]bool{"proj-1": true}}
	mgr := label.New(repo, projects, memTx{}, clock.System{}, idgen.UUIDv7{})

	// Create global label with default color.
	globalLbl, err := mgr.CreateLabel(ctx, contract.CreateLabelInput{Name: "  Bug  "})
	if err != nil {
		t.Fatalf("create global label: %v", err)
	}
	if globalLbl.Name != "Bug" || globalLbl.Color == "" || globalLbl.ProjectID != "" {
		t.Fatalf("unexpected global label: %+v", globalLbl)
	}

	// Create project-scoped label.
	pid := "proj-1"
	projLbl, err := mgr.CreateLabel(ctx, contract.CreateLabelInput{
		ProjectID:   &pid,
		Name:        "Backend",
		Color:       "#10b981",
		Description: "Go services",
	})
	if err != nil {
		t.Fatalf("create project label: %v", err)
	}
	if projLbl.ProjectID != pid || projLbl.Color != "#10b981" {
		t.Fatalf("unexpected project label: %+v", projLbl)
	}

	// Reject unknown project.
	badPID := "missing-proj"
	if _, err := mgr.CreateLabel(ctx, contract.CreateLabelInput{ProjectID: &badPID, Name: "X"}); !errors.Is(err, errProjectNotFound) {
		t.Fatalf("expected project not found error, got %v", err)
	}

	// Reject empty name.
	if _, err := mgr.CreateLabel(ctx, contract.CreateLabelInput{Name: "   "}); !errors.Is(err, contract.ErrInvalidIssueTitle) {
		t.Fatalf("expected ErrInvalidIssueTitle, got %v", err)
	}

	// List scoped labels returns global + project labels.
	items, err := mgr.ListLabels(ctx, &pid)
	if err != nil {
		t.Fatalf("list labels: %v", err)
	}
	if len(items) != 2 {
		t.Fatalf("expected 2 labels, got %d", len(items))
	}

	// Update label name & color.
	newName := "Critical Bug"
	newColor := "#ef4444"
	updated, err := mgr.UpdateLabel(ctx, globalLbl.ID, contract.UpdateLabelPatch{Name: &newName, Color: &newColor})
	if err != nil {
		t.Fatalf("update label: %v", err)
	}
	if updated.Name != newName || updated.Color != newColor {
		t.Fatalf("unexpected updated label: %+v", updated)
	}

	// Delete label and verify missing delete returns ErrIssueLabelNotFound.
	if err := mgr.DeleteLabel(ctx, projLbl.ID); err != nil {
		t.Fatalf("delete label: %v", err)
	}
	if err := mgr.DeleteLabel(ctx, projLbl.ID); !errors.Is(err, contract.ErrIssueLabelNotFound) {
		t.Fatalf("expected ErrIssueLabelNotFound, got %v", err)
	}
}

var errProjectNotFound = errors.New("project not found")

type memTx struct{}

func (memTx) InTx(ctx context.Context, fn func(context.Context) error) error     { return fn(ctx) }
func (memTx) InReadTx(ctx context.Context, fn func(context.Context) error) error { return fn(ctx) }

type fakeProjects struct {
	existing map[string]bool
}

func (p *fakeProjects) VerifyProjectExists(_ context.Context, projectID string) error {
	if !p.existing[projectID] {
		return errProjectNotFound
	}
	return nil
}

type memLabelRepo struct {
	items map[string]contract.IssueLabel
}

func newMemLabelRepo() *memLabelRepo {
	return &memLabelRepo{items: make(map[string]contract.IssueLabel)}
}

func (r *memLabelRepo) ListLabels(_ context.Context, projectID *string) ([]contract.IssueLabel, error) {
	var out []contract.IssueLabel
	for id := range r.items {
		lbl := r.items[id]
		if lbl.ProjectID == "" || (projectID != nil && lbl.ProjectID == *projectID) {
			out = append(out, lbl)
		}
	}
	return out, nil
}

func (r *memLabelRepo) GetLabel(_ context.Context, labelID string) (contract.IssueLabel, error) {
	lbl, ok := r.items[labelID]
	if !ok {
		return contract.IssueLabel{}, contract.ErrIssueLabelNotFound
	}
	return lbl, nil
}

func (r *memLabelRepo) CreateLabel(_ context.Context, item *contract.IssueLabel) (contract.IssueLabel, error) {
	r.items[item.ID] = *item
	return *item, nil
}

func (r *memLabelRepo) UpdateLabel(_ context.Context, item *contract.IssueLabel) (contract.IssueLabel, error) {
	r.items[item.ID] = *item
	return *item, nil
}

func (r *memLabelRepo) DeleteLabel(_ context.Context, labelID string) (bool, error) {
	if _, ok := r.items[labelID]; !ok {
		return false, nil
	}
	delete(r.items, labelID)
	return true, nil
}
