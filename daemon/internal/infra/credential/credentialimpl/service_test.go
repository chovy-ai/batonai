package credentialimpl

import (
	"bytes"
	"errors"
	"os"
	"path/filepath"
	"testing"

	"github.com/chovy-ai/batonai/daemon/internal/infra/credential"
	"github.com/chovy-ai/batonai/daemon/internal/shared/home"
)

func TestCredentialKeyPersists(t *testing.T) {
	t.Parallel()
	paths := home.Paths{Root: t.TempDir()}
	if err := os.MkdirAll(paths.Data(), 0o700); err != nil {
		t.Fatal(err)
	}
	first, second := New(paths), New(paths)
	for _, s := range []*Service{first, second} {
		if err := s.Starting(t.Context()); err != nil {
			t.Fatal(err)
		}
	}
	info, err := os.Stat(filepath.Join(paths.Data(), keyFile))
	if err != nil {
		t.Fatal(err)
	}
	if info.Mode().Perm() != 0o600 {
		t.Fatalf("key mode: %v", info.Mode())
	}
	token := first.Sign("first-session")
	if !second.Verify("first-session", token) || second.Verify("other-session", token) || second.Verify("first-session", token+"a") {
		t.Fatal("token verification did not enforce persisted key and session binding")
	}
}

func TestCredentialSealOpen(t *testing.T) {
	t.Parallel()
	paths := home.Paths{Root: t.TempDir()}
	if err := os.MkdirAll(paths.Data(), 0o700); err != nil {
		t.Fatal(err)
	}
	first, second := New(paths), New(paths)
	for _, s := range []*Service{first, second} {
		if err := s.Starting(t.Context()); err != nil {
			t.Fatal(err)
		}
	}

	plaintext := []byte(`{"app_id":"cli_123","app_secret":"sec_456","region":"feishu"}`)
	purpose := "im_bot:bot-1"
	sealed, err := first.Seal(purpose, plaintext)
	if err != nil {
		t.Fatalf("seal failed: %v", err)
	}
	if bytes.Contains(sealed, []byte("sec_456")) {
		t.Fatal("sealed payload leaked plaintext")
	}

	// Second instance loaded from disk must decrypt identically.
	opened, err := second.Open(purpose, sealed)
	if err != nil {
		t.Fatalf("open failed: %v", err)
	}
	if !bytes.Equal(opened, plaintext) {
		t.Fatalf("plaintext mismatch: got %q want %q", opened, plaintext)
	}

	// Wrong purpose (AAD mismatch) must fail.
	if _, err := second.Open("im_bot:bot-2", sealed); !errors.Is(err, credential.ErrDecryptFailed) {
		t.Fatalf("expected ErrDecryptFailed on wrong purpose, got %v", err)
	}

	// Tampered ciphertext must fail.
	tampered := append([]byte(nil), sealed...)
	tampered[len(tampered)-1] ^= 0xff
	if _, err := second.Open(purpose, tampered); !errors.Is(err, credential.ErrDecryptFailed) {
		t.Fatalf("expected ErrDecryptFailed on tampered ciphertext, got %v", err)
	}

	// Wrong version byte must fail.
	badVersion := append([]byte(nil), sealed...)
	badVersion[0] = 2
	if _, err := second.Open(purpose, badVersion); !errors.Is(err, credential.ErrDecryptFailed) {
		t.Fatalf("expected ErrDecryptFailed on bad version, got %v", err)
	}

	// Truncated ciphertext must fail.
	if _, err := second.Open(purpose, sealed[:5]); !errors.Is(err, credential.ErrDecryptFailed) {
		t.Fatalf("expected ErrDecryptFailed on truncated ciphertext, got %v", err)
	}

	// Empty purpose must fail on both Seal and Open.
	if _, err := first.Seal("", plaintext); err == nil {
		t.Fatal("expected error for empty purpose on Seal")
	}
	if _, err := first.Open("", sealed); !errors.Is(err, credential.ErrDecryptFailed) {
		t.Fatalf("expected ErrDecryptFailed for empty purpose on Open, got %v", err)
	}
}
