// Package credentialimpl owns the daemon-local HMAC and sealing keys.
package credentialimpl

import (
	"context"
	"crypto/aes"
	"crypto/cipher"
	"crypto/hkdf"
	"crypto/hmac"
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"errors"
	"fmt"
	"os"

	"github.com/goforj/wire"

	"github.com/chovy-ai/batonai/daemon/internal/infra/credential"
	"github.com/chovy-ai/batonai/daemon/internal/shared/home"
	"github.com/chovy-ai/batonai/daemon/internal/shared/lifecycle"
)

const (
	keyFile           = "credential.key"
	sealVersion  byte = 1
	sealHKDFInfo      = "batonai-credential-seal-v1"
)

// Service loads a private credential key at startup.
type Service struct {
	data    string
	key     [sha256.Size]byte
	sealKey [sha256.Size]byte
}

var (
	_ credential.Service = (*Service)(nil)
	_ lifecycle.Starter  = (*Service)(nil)
)

// ProviderSet binds the credential service.
var ProviderSet = wire.NewSet(
	New,
	wire.Bind(new(credential.Service), new(*Service)),
	wire.Bind(new(credential.Sealer), new(*Service)),
)

// New prepares the credential service without touching the key.
func New(paths home.Paths) *Service { return &Service{data: paths.Data()} }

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
		if err := s.createKey(root); err != nil {
			return err
		}
		return s.deriveSealKey()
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
	return s.deriveSealKey()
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

// Seal encrypts plaintext with AES-256-GCM using a derived key and binds purpose as AAD.
func (s *Service) Seal(purpose string, plaintext []byte) ([]byte, error) {
	if purpose == "" {
		return nil, errors.New("credential seal: purpose is required")
	}
	gcm, err := s.gcm()
	if err != nil {
		return nil, err
	}
	nonce := make([]byte, gcm.NonceSize())
	if _, err := rand.Read(nonce); err != nil {
		return nil, fmt.Errorf("generate credential seal nonce: %w", err)
	}
	out := make([]byte, 0, 1+len(nonce)+len(plaintext)+gcm.Overhead())
	out = append(out, sealVersion)
	out = append(out, nonce...)
	out = gcm.Seal(out, nonce, plaintext, []byte(purpose))
	return out, nil
}

// Open authenticates and decrypts ciphertext produced by Seal for the exact same purpose.
func (s *Service) Open(purpose string, ciphertext []byte) ([]byte, error) {
	if purpose == "" {
		return nil, fmt.Errorf("open credential payload: %w", credential.ErrDecryptFailed)
	}
	gcm, err := s.gcm()
	if err != nil {
		return nil, err
	}
	headerLen := 1 + gcm.NonceSize()
	if len(ciphertext) < headerLen+gcm.Overhead() || ciphertext[0] != sealVersion {
		return nil, fmt.Errorf("open credential payload: %w", credential.ErrDecryptFailed)
	}
	nonce := ciphertext[1:headerLen]
	payload := ciphertext[headerLen:]
	plaintext, err := gcm.Open(nil, nonce, payload, []byte(purpose))
	if err != nil {
		return nil, fmt.Errorf("open credential payload: %w: %w", credential.ErrDecryptFailed, err)
	}
	return plaintext, nil
}

func (s *Service) createKey(root *os.Root) error {
	if _, err := rand.Read(s.key[:]); err != nil {
		return fmt.Errorf("generate credential key: %w", err)
	}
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

func (s *Service) deriveSealKey() error {
	derived, err := hkdf.Key(sha256.New, s.key[:], nil, sealHKDFInfo, sha256.Size)
	if err != nil {
		return fmt.Errorf("derive credential seal key: %w", err)
	}
	copy(s.sealKey[:], derived)
	return nil
}

func (s *Service) gcm() (cipher.AEAD, error) {
	block, err := aes.NewCipher(s.sealKey[:])
	if err != nil {
		return nil, fmt.Errorf("init credential cipher: %w", err)
	}
	gcm, err := cipher.NewGCM(block)
	if err != nil {
		return nil, fmt.Errorf("init credential gcm: %w", err)
	}
	return gcm, nil
}

func (s *Service) digest(subject string) []byte {
	mac := hmac.New(sha256.New, s.key[:])
	mac.Write([]byte(subject))
	return mac.Sum(nil)
}
