package tlscertimpl

import (
	"encoding/pem"
	"os"
	"path/filepath"
	"runtime"
	"testing"
	"time"
)

func TestStoreLoadsRotatesAndRestrictsIdentity(t *testing.T) {
	t.Parallel()
	dir := filepath.Join(t.TempDir(), "tls")
	store := &Store{dir: dir}
	first, err := store.Load()
	if err != nil {
		t.Fatal(err)
	}
	again, err := store.Load()
	if err != nil || again.Fingerprint != first.Fingerprint {
		t.Fatalf("reuse: %v", err)
	}
	certFile := filepath.Join(dir, "cert.pem")
	public, err := os.ReadFile(certFile)
	if err != nil || string(public) != first.PEM {
		t.Fatalf("public certificate: %v", err)
	}
	if block, rest := pem.Decode(public); block == nil || block.Type != "CERTIFICATE" || len(rest) != 0 {
		t.Fatal("attach certificate contains unexpected PEM data")
	}
	path := filepath.Join(dir, "identity.pem")
	testIdentityPermissions(t, dir, path)
	active := first.Fingerprint
	other, err := generate(time.Now().UTC().Truncate(time.Second))
	if err != nil {
		t.Fatal(err)
	}
	_, unrelatedKey := pem.Decode(other)
	expiring, err := generate(time.Now().UTC().Truncate(time.Second).AddDate(-10, 0, 20))
	if err != nil {
		t.Fatal(err)
	}
	for name, bytes := range map[string][]byte{
		"corruption":      []byte("invalid"),
		"mismatch":        append([]byte(first.PEM), unrelatedKey...),
		"near expiration": expiring,
	} {
		if err := os.WriteFile(path, bytes, 0o600); err != nil {
			t.Fatal(err)
		}
		next, err := store.Load()
		if err != nil || next.Fingerprint == active {
			t.Fatalf("rotate after %s: %v", name, err)
		}
		active = next.Fingerprint
	}
}

func testIdentityPermissions(t *testing.T, dir, path string) {
	t.Helper()
	if runtime.GOOS != "windows" {
		for file, mode := range map[string]os.FileMode{dir: 0o700, path: 0o600} {
			stat, err := os.Stat(file)
			if err != nil {
				t.Fatal(err)
			}
			if stat.Mode().Perm() != mode {
				t.Fatalf("%s permissions %o; want %o", file, stat.Mode().Perm(), mode)
			}
		}
	}
}
