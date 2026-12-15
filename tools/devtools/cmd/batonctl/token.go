package main

import (
	"crypto/hmac"
	"crypto/sha256"
	"encoding/base64"
	"encoding/json"
	"flag"
	"fmt"
	"io"
	"os"
	"time"
)

// tokenPrincipal mirrors server/internal/framework/principal.Principal (the token payload).
type tokenPrincipal struct {
	Kind        string    `json:"kind"`
	WorkspaceID string    `json:"workspace_id,omitempty"`
	UserID      string    `json:"user_id,omitempty"`
	SandboxID   string    `json:"sandbox_id,omitempty"`
	ExpiresAt   time.Time `json:"exp,omitzero"`
}

// signToken prints a development bearer token in the server's `<payload>.<sig>` format, signed
// with BATONAI_AUTH_SECRET (or --secret). It needs no lab.
func signToken(args []string, out io.Writer, now time.Time) error {
	flags := flag.NewFlagSet("token", flag.ContinueOnError)
	flags.SetOutput(io.Discard)
	kind := flags.String("kind", "user", "principal kind: user, sandbox, service or tool")
	workspace := flags.String("workspace", "default", "workspace id")
	user := flags.String("user", "", "user id (kind=user)")
	sandbox := flags.String("sandbox", "", "sandbox id (kind=sandbox)")
	secret := flags.String("secret", os.Getenv("BATONAI_AUTH_SECRET"), "signing secret, defaults to BATONAI_AUTH_SECRET")
	ttl := flags.Duration("ttl", 24*time.Hour, "token lifetime; 0 never expires")
	if err := flags.Parse(args); err != nil {
		return &usageError{"token: " + err.Error()}
	}
	if *secret == "" {
		return &usageError{"token: set BATONAI_AUTH_SECRET or --secret"}
	}
	p := tokenPrincipal{Kind: *kind, WorkspaceID: *workspace, UserID: *user, SandboxID: *sandbox}
	switch p.Kind {
	case "user":
		if p.UserID == "" {
			return &usageError{"token: kind=user needs --user"}
		}
	case "sandbox":
		if p.SandboxID == "" {
			return &usageError{"token: kind=sandbox needs --sandbox"}
		}
	case "service", "tool":
	default:
		return &usageError{"token: unknown kind " + p.Kind}
	}
	if *ttl > 0 {
		p.ExpiresAt = now.Add(*ttl).UTC()
	}
	token, err := principalToken(&p, *secret)
	if err != nil {
		return err
	}
	return (&cli{out: out}).json(map[string]string{"token": token})
}

func principalToken(p *tokenPrincipal, secret string) (string, error) {
	raw, err := json.Marshal(p)
	if err != nil {
		return "", fmt.Errorf("marshal principal: %w", err)
	}
	payload := base64.RawURLEncoding.EncodeToString(raw)
	mac := hmac.New(sha256.New, []byte(secret))
	mac.Write([]byte(payload))
	return payload + "." + base64.RawURLEncoding.EncodeToString(mac.Sum(nil)), nil
}
