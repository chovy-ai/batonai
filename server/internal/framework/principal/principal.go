// Package principal defines authenticated caller identities and Kitex metainfo propagation
// (docs/server-design.md §8, §9.1, S23).
package principal

import (
	"context"
	"crypto/hmac"
	"crypto/sha256"
	"encoding/base64"
	"encoding/json"
	"fmt"
	"strings"
	"time"

	"github.com/bytedance/gopkg/cloud/metainfo"

	"github.com/chovy-ai/batonai/shared/errs"
)

// Kind identifies what class of caller holds a Principal.
type Kind string

// Supported Principal kinds (docs/server-design.md §9.1).
const (
	KindUser    Kind = "user"
	KindSandbox Kind = "sandbox"
	KindService Kind = "service"
	KindTool    Kind = "tool"
)

const metainfoKey = "BATONAI_PRINCIPAL"

type ctxKey struct{}

// Principal is the authenticated identity carried from the gateway to backend handlers.
// Modules and flow never import this package; entries extract explicit fields (S23).
type Principal struct {
	Kind        Kind      `json:"kind"`
	WorkspaceID string    `json:"workspace_id,omitempty"`
	UserID      string    `json:"user_id,omitempty"`
	SandboxID   string    `json:"sandbox_id,omitempty"`
	SessionID   string    `json:"session_id,omitempty"`
	Subject     string    `json:"subject,omitempty"`
	ExpiresAt   time.Time `json:"exp,omitzero"`
}

// WithPrincipal attaches p to ctx and propagates it across Kitex persistent metainfo.
func WithPrincipal(ctx context.Context, p *Principal) context.Context {
	if p == nil {
		return ctx
	}
	cp := *p
	ctx = context.WithValue(ctx, ctxKey{}, cp)
	if raw, err := json.Marshal(&cp); err == nil {
		ctx = metainfo.WithPersistentValue(ctx, metainfoKey, string(raw))
	}
	return ctx
}

// FromContext extracts the caller Principal from ctx or incoming Kitex metainfo.
func FromContext(ctx context.Context) (Principal, bool) {
	if p, ok := ctx.Value(ctxKey{}).(Principal); ok && p.Kind != "" {
		return p, true
	}
	raw, ok := metainfo.GetPersistentValue(ctx, metainfoKey)
	if !ok || raw == "" {
		return Principal{}, false
	}
	var p Principal
	if err := json.Unmarshal([]byte(raw), &p); err != nil || p.Kind == "" {
		return Principal{}, false
	}
	return p, true
}

// Signer issues and verifies compact HMAC-SHA256 tokens carrying a Principal payload.
type Signer struct {
	secret []byte
}

// NewSigner creates a Signer using the shared signing secret.
func NewSigner(secret string) *Signer {
	return &Signer{secret: []byte(secret)}
}

// Sign encodes and signs p into `<payload>.<sig>` using URL-safe base64 without padding.
func (s *Signer) Sign(p *Principal) (string, error) {
	if len(s.secret) == 0 {
		return "", fmt.Errorf("sign principal token: %w", errs.ErrInternal)
	}
	if p == nil || p.Kind == "" {
		return "", fmt.Errorf("sign principal token: missing kind: %w", errs.ErrInvalidArgument)
	}
	raw, err := json.Marshal(p)
	if err != nil {
		return "", fmt.Errorf("marshal principal: %w", err)
	}
	payload := base64.RawURLEncoding.EncodeToString(raw)
	sig := s.computeMAC(payload)
	return payload + "." + base64.RawURLEncoding.EncodeToString(sig), nil
}

// Verify validates a token's signature and expiration time.
func (s *Signer) Verify(token string, now time.Time) (Principal, error) {
	if len(s.secret) == 0 {
		return Principal{}, fmt.Errorf("verify principal token: %w", errs.ErrUnauthenticated)
	}
	payload, sigPart, ok := strings.Cut(strings.TrimSpace(token), ".")
	if !ok || payload == "" || sigPart == "" {
		return Principal{}, fmt.Errorf("verify principal token: malformed token: %w", errs.ErrUnauthenticated)
	}
	gotSig, err := base64.RawURLEncoding.DecodeString(sigPart)
	if err != nil {
		return Principal{}, fmt.Errorf("verify principal token: decode signature: %w", errs.ErrUnauthenticated)
	}
	wantSig := s.computeMAC(payload)
	if !hmac.Equal(gotSig, wantSig) {
		return Principal{}, fmt.Errorf("verify principal token: invalid signature: %w", errs.ErrUnauthenticated)
	}
	raw, err := base64.RawURLEncoding.DecodeString(payload)
	if err != nil {
		return Principal{}, fmt.Errorf("verify principal token: decode payload: %w", errs.ErrUnauthenticated)
	}
	var p Principal
	if err := json.Unmarshal(raw, &p); err != nil || p.Kind == "" {
		return Principal{}, fmt.Errorf("verify principal token: decode principal: %w", errs.ErrUnauthenticated)
	}
	if !p.ExpiresAt.IsZero() && now.After(p.ExpiresAt) {
		return Principal{}, fmt.Errorf("verify principal token: token expired: %w", errs.ErrUnauthenticated)
	}
	return p, nil
}

func (s *Signer) computeMAC(payload string) []byte {
	mac := hmac.New(sha256.New, s.secret)
	if _, err := mac.Write([]byte(payload)); err != nil {
		return nil
	}
	return mac.Sum(nil)
}
