package main

import (
	"bytes"
	"crypto/hmac"
	"crypto/sha256"
	"encoding/base64"
	"encoding/json"
	"strings"
	"testing"
	"time"
)

func TestSignTokenMatchesServerFormat(t *testing.T) {
	t.Parallel()
	var out bytes.Buffer
	now := time.Date(2026, 12, 14, 0, 0, 0, 0, time.UTC)
	if err := signToken([]string{"--kind", "sandbox", "--sandbox", "sb-1", "--secret", "s3cret"}, &out, now); err != nil {
		t.Fatalf("signToken: %v", err)
	}
	var res struct {
		Token string `json:"token"`
	}
	if err := json.Unmarshal(out.Bytes(), &res); err != nil {
		t.Fatalf("decode output: %v", err)
	}
	payload, sig, ok := strings.Cut(res.Token, ".")
	if !ok {
		t.Fatalf("token %q has no signature", res.Token)
	}
	mac := hmac.New(sha256.New, []byte("s3cret"))
	mac.Write([]byte(payload))
	if base64.RawURLEncoding.EncodeToString(mac.Sum(nil)) != sig {
		t.Fatal("signature does not match HMAC-SHA256 of the payload")
	}
	raw, err := base64.RawURLEncoding.DecodeString(payload)
	if err != nil {
		t.Fatalf("decode payload: %v", err)
	}
	var p tokenPrincipal
	if err := json.Unmarshal(raw, &p); err != nil {
		t.Fatalf("decode principal: %v", err)
	}
	if p.Kind != "sandbox" || p.SandboxID != "sb-1" || !p.ExpiresAt.Equal(now.Add(24*time.Hour)) {
		t.Fatalf("unexpected principal: %+v", p)
	}
}

func TestSignTokenRequiresUserForUserKind(t *testing.T) {
	t.Parallel()
	err := signToken([]string{"--secret", "x"}, &bytes.Buffer{}, time.Now())
	if err == nil || !strings.Contains(err.Error(), "--user") {
		t.Fatalf("err = %v, want missing --user", err)
	}
}
