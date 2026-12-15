package hertzsuite

import (
	"context"
	"encoding/json"
	"log/slog"
	"net/http"
	"testing"
	"time"

	"github.com/cloudwego/hertz/pkg/app"
	"github.com/cloudwego/hertz/pkg/common/ut"
	"google.golang.org/protobuf/proto"
	"google.golang.org/protobuf/types/descriptorpb"

	"github.com/chovy-ai/batonai/server/internal/framework/principal"
	"github.com/chovy-ai/batonai/shared/errs"
)

func TestAuthMiddlewareBearerAndQueryToken(t *testing.T) {
	t.Parallel()
	signer := principal.NewSigner("test-secret")
	var gotPrincipal principal.Principal
	s := New(Config{
		Address:        "127.0.0.1:0",
		MaxBodyBytes:   1 << 20,
		RequestTimeout: time.Second,
		ExitWait:       time.Second,
		Logger:         slog.New(slog.DiscardHandler),
		Auth: &AuthConfig{
			Verifier:    func(token string) (principal.Principal, error) { return signer.Verify(token, time.Now()) },
			PublicPaths: []string{"/v1/public"},
		},
	})
	s.Mount(
		Endpoint{
			Method: "GET", Path: "/v1/private",
			New: func() proto.Message { return new(descriptorpb.FieldDescriptorProto) },
			Call: func(ctx context.Context, req proto.Message) (proto.Message, error) {
				if p, ok := principal.FromContext(ctx); ok {
					gotPrincipal = p
				}
				return req, nil
			},
		},
		echo("GET", "/v1/public", nil, false),
	)

	// Unauthenticated private route -> business envelope ErrUnauthenticated.
	rUnauth := perform(t, s, "GET", "/v1/private", "")
	if rUnauth.Code != errs.ErrUnauthenticated.Code() {
		t.Fatalf("unauthenticated code = %d, want %d", rUnauth.Code, errs.ErrUnauthenticated.Code())
	}

	// Public route bypasses auth -> code 0.
	rPub := perform(t, s, "GET", "/v1/public", "")
	if rPub.Code != 0 {
		t.Fatalf("public code = %d, want 0", rPub.Code)
	}

	// Signed Bearer token -> code 0 and principal propagated into context.
	tok, err := signer.Sign(&principal.Principal{
		Kind:        principal.KindUser,
		WorkspaceID: "ws-1",
		UserID:      "u-1",
		ExpiresAt:   time.Now().Add(time.Hour),
	})
	if err != nil {
		t.Fatalf("sign token: %v", err)
	}
	wAuth := ut.PerformRequest(s.hertz.Engine, "GET", "/v1/private", nil, ut.Header{Key: "Authorization", Value: "Bearer " + tok})
	var rAuth reply
	if err := json.Unmarshal(wAuth.Result().Body(), &rAuth); err != nil {
		t.Fatalf("decode bearer response: %v", err)
	}
	if rAuth.Code != 0 {
		t.Fatalf("bearer auth code = %d, want 0", rAuth.Code)
	}
	if gotPrincipal.WorkspaceID != "ws-1" || gotPrincipal.UserID != "u-1" {
		t.Fatalf("unexpected principal: %+v", gotPrincipal)
	}

	// Query ?token= fallback (for browser WebSocket upgrades like /v1/stream) also authenticates.
	var wsPrincipal principal.Principal
	s.hertz.GET("/v1/ws-auth", func(ctx context.Context, c *app.RequestContext) {
		if p, ok := principal.FromContext(ctx); ok {
			wsPrincipal = p
		}
		c.SetStatusCode(http.StatusOK)
	})
	wQuery := ut.PerformRequest(s.hertz.Engine, "GET", "/v1/ws-auth?token="+tok, nil)
	if wQuery.Result().StatusCode() != http.StatusOK {
		t.Fatalf("query token status = %d, want 200", wQuery.Result().StatusCode())
	}
	if wsPrincipal.WorkspaceID != "ws-1" || wsPrincipal.UserID != "u-1" {
		t.Fatalf("unexpected ws principal: %+v", wsPrincipal)
	}

	// CORS preflight OPTIONS bypasses auth and returns CORS headers.
	wOpt := ut.PerformRequest(s.hertz.Engine, "OPTIONS", "/v1/private", nil, ut.Header{Key: "Origin", Value: "http://127.0.0.1:5173"})
	if wOpt.Result().StatusCode() != http.StatusNoContent {
		t.Fatalf("preflight status = %d, want 204", wOpt.Result().StatusCode())
	}
	if got := string(wOpt.Result().Header.Peek("Access-Control-Allow-Origin")); got != "http://127.0.0.1:5173" {
		t.Fatalf("allow-origin = %q, want http://127.0.0.1:5173", got)
	}
}
