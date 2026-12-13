package session

import (
	"errors"
	"strings"
	"testing"

	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/contract"
	"github.com/chovy-ai/batonai/shared/errs"
)

func TestReceipt(t *testing.T) {
	t.Parallel()
	empty, err := NewReceipt("", CreatePayload{})
	if err != nil || empty.Valid() {
		t.Fatalf("empty receipt = %+v, %v", empty, err)
	}
	if _, err := NewReceipt(strings.Repeat("x", contract.MaxRequestID+1), nil); !errors.Is(err, errs.ErrInvalidArgument) {
		t.Fatalf("long ID error = %v", err)
	}
	payload := CreatePayload{Provider: contract.ProviderCodex, Settings: DefaultSettings()}
	first, err := NewReceipt("req", payload)
	if err != nil || !first.Valid() || len(first.Fingerprint) != 64 {
		t.Fatalf("receipt = %+v, %v", first, err)
	}
	same, err := NewReceipt("req", payload)
	if err != nil {
		t.Fatal(err)
	}
	if err := same.Verify(first.Fingerprint); err != nil {
		t.Fatalf("same payload: %v", err)
	}
	payload.First = &contract.SubmitItem{Text: "hi"}
	other, err := NewReceipt("req", payload)
	if err != nil {
		t.Fatal(err)
	}
	if err := other.Verify(first.Fingerprint); !errors.Is(err, errs.ErrInvalidArgument) {
		t.Fatalf("different payload error = %v", err)
	}
}
