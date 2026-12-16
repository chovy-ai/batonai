package principal

import (
	"errors"
	"testing"
	"time"

	"github.com/chovy-ai/batonai/shared/errs"
)

func TestSignerRoundTripAndExpiration(t *testing.T) {
	t.Parallel()
	signer := NewSigner("test-secret-key")
	now := time.Now().UTC().Truncate(time.Second)

	want := Principal{
		Kind:        KindSandbox,
		WorkspaceID: "ws-1",
		SandboxID:   "sb-1",
		ExpiresAt:   now.Add(time.Hour),
	}
	token, err := signer.Sign(&want)
	if err != nil {
		t.Fatalf("Sign: %v", err)
	}

	got, err := signer.Verify(token, now)
	if err != nil {
		t.Fatalf("Verify: %v", err)
	}
	if got.Kind != want.Kind || got.WorkspaceID != want.WorkspaceID || got.SandboxID != want.SandboxID {
		t.Fatalf("got %+v, want %+v", got, want)
	}

	if _, err := signer.Verify(token, now.Add(2*time.Hour)); !errors.Is(err, errs.ErrUnauthenticated) {
		t.Fatalf("expired token err = %v, want ErrUnauthenticated", err)
	}
	if _, err := signer.Verify(token+"x", now); !errors.Is(err, errs.ErrUnauthenticated) {
		t.Fatalf("tampered token err = %v, want ErrUnauthenticated", err)
	}
}

func TestSignerTokenWithoutExpiryNeverExpires(t *testing.T) {
	t.Parallel()
	signer := NewSigner("test-secret-key")
	token, err := signer.Sign(&Principal{Kind: KindSandbox, WorkspaceID: "ws-1", SandboxID: "sb-1"})
	if err != nil {
		t.Fatalf("Sign: %v", err)
	}
	got, err := signer.Verify(token, time.Now().AddDate(50, 0, 0))
	if err != nil {
		t.Fatalf("Verify far in the future: %v", err)
	}
	if !got.ExpiresAt.IsZero() || got.SandboxID != "sb-1" {
		t.Fatalf("got %+v, want sb-1 without expiry", got)
	}
}

func TestContextPropagation(t *testing.T) {
	t.Parallel()
	want := Principal{Kind: KindUser, WorkspaceID: "ws-2", UserID: "u-9"}
	ctx := WithPrincipal(t.Context(), &want)
	got, ok := FromContext(ctx)
	if !ok || got.UserID != want.UserID || got.WorkspaceID != want.WorkspaceID {
		t.Fatalf("FromContext = %+v, %v", got, ok)
	}
}
