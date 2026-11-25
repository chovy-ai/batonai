package credentialimpl

import (
	"os"
	"path/filepath"
	"testing"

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
