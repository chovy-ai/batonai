package conversation

import (
	"errors"
	"strings"
	"testing"

	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/contract"
	"github.com/chovy-ai/batonai/shared/errs"
)

func TestReceiptValidationAndFingerprint(t *testing.T) {
	t.Parallel()
	empty, err := NewReceipt("", map[string]string{"a": "1"})
	if err != nil || empty.Valid() {
		t.Fatalf("empty receipt = %+v, %v", empty, err)
	}
	if _, err := NewReceipt(strings.Repeat("x", 129), "x"); !errors.Is(err, errs.ErrInvalidArgument) {
		t.Fatalf("oversized request ID err = %v, want ErrInvalidArgument", err)
	}
	r1, err := NewReceipt("req-1", map[string]string{"a": "1"})
	if err != nil || !r1.Valid() {
		t.Fatalf("r1 = %+v, %v", r1, err)
	}
	r2, err := NewReceipt("req-1", map[string]string{"a": "2"})
	if err != nil {
		t.Fatalf("r2: %v", err)
	}
	if err := r1.Verify(r1.Fingerprint); err != nil {
		t.Fatalf("same fingerprint rejected: %v", err)
	}
	if err := r1.Verify(r2.Fingerprint); !errors.Is(err, errs.ErrInvalidArgument) {
		t.Fatalf("mismatch err = %v, want ErrInvalidArgument", err)
	}
}

func TestValidateReferencesAndPrefixResolution(t *testing.T) {
	t.Parallel()
	mgr, repo, rt, _, _, _ := newTestManager()
	created, err := mgr.CreateConversation(t.Context(), &contract.CreateInput{Provider: contract.ProviderClaude, Cwd: "/repo"})
	if err != nil {
		t.Fatal(err)
	}
	row := repo.rows[created.ID]
	rt.refHistories[row.SessionID] = contract.ReferenceHistory{Messages: []contract.ReferenceMessage{{Role: "user", Text: "hi"}}}

	invalid := &contract.SubmitItem{Text: "hello", References: []contract.Reference{{Kind: "other", ID: "c1", Offset: 0}}}
	if err := ValidateReferences(invalid); !errors.Is(err, contract.ErrInvalidItem) {
		t.Fatalf("invalid kind err = %v, want ErrInvalidItem", err)
	}

	prefix, err := mgr.ReferencePrefix(t.Context(), []contract.Reference{
		{Kind: "session", ID: created.ID, Offset: 0},
		{Kind: "session", ID: "missing-conv", Offset: 1},
	})
	if err != nil {
		t.Fatalf("ReferencePrefix: %v", err)
	}
	if !strings.Contains(prefix, created.ID) || !strings.Contains(prefix, `"unavailable":true`) {
		t.Fatalf("unexpected reference prefix: %s", prefix)
	}
}
