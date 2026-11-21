// Package credentialimpl owns the daemon-local HMAC key.
package credentialimpl

import (
	"context"
	"crypto/hmac"
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"errors"
	"fmt"
	"os"

	"github.com/goforj/wire"

	"github.com/chovy-ai/batonai/daemon/internal/infra/home"
	"github.com/chovy-ai/batonai/daemon/internal/infra/lifecycle"
	"github.com/chovy-ai/batonai/daemon/internal/platform/credential"
)

// Service loads a private credential key at startup.
type Service struct {
	data string
	key  [sha256.Size]byte
}

var (
	_ credential.Service = (*Service)(nil)
	_ lifecycle.Starter  = (*Service)(nil)
)

// ProviderSet binds the credential service.
var ProviderSet = wire.NewSet(New, wire.Bind(new(credential.Service), new(*Service)))

// New prepares the credential service without touching the key.
func New(paths home.Paths) *Service { return &Service{data: paths.Data()} }

const keyFile = "credential.key"

// Starting loads the existing key or creates one in the locked daemon directory.
func (s *Service) Starting(_ context.Context) (err error) {
	root, err := os.OpenRoot(s.data)
	if err != nil {
		return fmt.Errorf("open credential directory: %w", err)
	}
	defer func() {
		if closeErr := root.Close(); closeErr != nil {
			err = errors.Join(err, fmt.Errorf("close credential directory: %w", closeErr))
		}
	}()
	info, err := root.Lstat(keyFile)
	if errors.Is(err, os.ErrNotExist) {
		return s.createKey(root)
	}
	if err != nil {
		return fmt.Errorf("inspect credential key: %w", err)
	}
	if !info.Mode().IsRegular() || info.Mode().Perm() != 0o600 || info.Size() != sha256.Size {
		return errors.New("credential key must be a 0600 regular file with a valid size")
	}
	data, err := root.ReadFile(keyFile)
	if err != nil {
		return fmt.Errorf("read credential key: %w", err)
	}
	copy(s.key[:], data)
	return nil
}

// Sign returns the URL-safe HMAC-SHA256 of the subject.
func (s *Service) Sign(subject string) string {
	return base64.RawURLEncoding.EncodeToString(s.digest(subject))
}

// Verify checks a token without comparing secret bytes in variable time.
func (s *Service) Verify(subject, token string) bool {
	signature, err := base64.RawURLEncoding.Strict().DecodeString(token)
	return err == nil && hmac.Equal(signature, s.digest(subject))
}

func (s *Service) createKey(root *os.Root) error {
	rand.Read(s.key[:])
	file, err := root.OpenFile(keyFile, os.O_WRONLY|os.O_CREATE|os.O_EXCL, 0o600)
	if err != nil {
		return fmt.Errorf("create credential key: %w", err)
	}
	_, writeErr := file.Write(s.key[:])
	if err := errors.Join(writeErr, file.Sync(), file.Close()); err != nil {
		return fmt.Errorf("persist credential key: %w", errors.Join(err, root.Remove(keyFile)))
	}
	return nil
}

func (s *Service) digest(subject string) []byte {
	mac := hmac.New(sha256.New, s.key[:])
	mac.Write([]byte(subject))
	return mac.Sum(nil)
}
