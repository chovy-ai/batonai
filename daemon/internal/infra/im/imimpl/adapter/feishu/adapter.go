// Package feishu implements the Feishu / Lark international IM adapter using oapi-sdk-go/v3.
package feishu

import (
	"context"
	"encoding/json"
	"fmt"
	"log/slog"
	"net/http"
	"strings"
	"time"

	lark "github.com/larksuite/oapi-sdk-go/v3"
	larkcore "github.com/larksuite/oapi-sdk-go/v3/core"

	"github.com/chovy-ai/batonai/daemon/internal/infra/im"
	"github.com/chovy-ai/batonai/daemon/internal/infra/im/imimpl"
	"github.com/chovy-ai/batonai/daemon/internal/shared/clock"
)

const (
	// RegionFeishu targets the mainland China Feishu open platform.
	RegionFeishu = "feishu"
	// RegionLark targets the international Lark open platform.
	RegionLark = "lark"

	defaultFeishuAccountsURL = "https://accounts.feishu.cn"
	defaultLarkAccountsURL   = "https://accounts.larksuite.com"
	defaultMaxMessageChars   = 8000
	defaultEditMinIntervalMS = 1000
	httpClientTimeout        = 30 * time.Second
)

// Credentials holds decrypted Feishu app credentials stored in im_bot.credentials_enc.
type Credentials struct {
	AppID     string `json:"app_id"`
	AppSecret string `json:"app_secret"`
	Region    string `json:"region"`
}

// Options configures endpoints and collaborators for testing or custom deployments.
type Options struct {
	FeishuOpenBaseURL string
	LarkOpenBaseURL   string
	FeishuAccountsURL string
	LarkAccountsURL   string
	HTTPClient        *http.Client
	Clock             clock.Clock
	Logger            *slog.Logger
}

// Adapter implements imimpl.Adapter for Feishu and international Lark.
type Adapter struct {
	opts Options
}

var _ imimpl.Adapter = (*Adapter)(nil)

// New constructs a Feishu adapter with production defaults.
func New(clk clock.Clock, logger *slog.Logger) *Adapter {
	return NewWithOptions(&Options{Clock: clk, Logger: logger})
}

// NewWithOptions constructs a Feishu adapter with customizable endpoints for tests.
func NewWithOptions(opts *Options) *Adapter {
	var cfg Options
	if opts != nil {
		cfg = *opts
	}
	if cfg.FeishuOpenBaseURL == "" {
		cfg.FeishuOpenBaseURL = lark.FeishuBaseUrl
	}
	if cfg.LarkOpenBaseURL == "" {
		cfg.LarkOpenBaseURL = lark.LarkBaseUrl
	}
	if cfg.FeishuAccountsURL == "" {
		cfg.FeishuAccountsURL = defaultFeishuAccountsURL
	}
	if cfg.LarkAccountsURL == "" {
		cfg.LarkAccountsURL = defaultLarkAccountsURL
	}
	if cfg.HTTPClient == nil {
		cfg.HTTPClient = &http.Client{Timeout: httpClientTimeout}
	}
	if cfg.Clock == nil {
		cfg.Clock = clock.System{}
	}
	if cfg.Logger == nil {
		cfg.Logger = slog.New(slog.DiscardHandler)
	} else {
		cfg.Logger = cfg.Logger.With("module", "infra/im/feishu")
	}
	return &Adapter{opts: cfg}
}

// Info describes Feishu capabilities.
func (a *Adapter) Info() im.PlatformInfo {
	return im.PlatformInfo{
		Platform:    im.PlatformFeishu,
		DisplayName: "Feishu / Lark",
		Capabilities: im.Capabilities{
			SupportsQRRegister:  true,
			SupportsThread:      true,
			SupportsEdit:        true,
			SupportsInteractive: true,
			SupportsReaction:    true,
			MaxMessageChars:     defaultMaxMessageChars,
			EditMinIntervalMS:   defaultEditMinIntervalMS,
		},
	}
}

// TestBot validates Feishu credentials by calling GET /open-apis/bot/v3/info.
func (a *Adapter) TestBot(ctx context.Context, cfg im.BotConfig) (im.ProbeResult, error) {
	creds, err := parseCredentials(cfg.CredentialsJSON)
	if err != nil {
		return im.ProbeResult{}, err
	}
	client := a.newOpenAPIClient(creds)
	return a.probeBotInfo(ctx, client, creds.AppID)
}

// OpenBot prepares a Feishu long-connection + OpenAPI bot transport.
func (a *Adapter) OpenBot(cfg im.BotConfig, sink im.BotSink) (imimpl.BotConnection, error) {
	creds, err := parseCredentials(cfg.CredentialsJSON)
	if err != nil {
		return nil, err
	}
	return newBotConn(a, cfg.BotID, creds, cfg.BotExternalID, sink), nil
}

// BeginRegistration initiates an RFC 8628 PersonalAgent QR registration flow.
func (a *Adapter) BeginRegistration(ctx context.Context, req im.BeginRegistrationRequest) (imimpl.RegistrationSession, error) {
	return a.beginRegistration(ctx, req)
}

func (a *Adapter) openBaseURL(region string) string {
	if normalizeRegion(region) == RegionLark {
		return a.opts.LarkOpenBaseURL
	}
	return a.opts.FeishuOpenBaseURL
}

func (a *Adapter) accountsBaseURL(region string) string {
	if normalizeRegion(region) == RegionLark {
		return a.opts.LarkAccountsURL
	}
	return a.opts.FeishuAccountsURL
}

func (a *Adapter) newOpenAPIClient(creds Credentials) *lark.Client {
	return lark.NewClient(
		creds.AppID,
		creds.AppSecret,
		lark.WithOpenBaseUrl(a.openBaseURL(creds.Region)),
		lark.WithHttpClient(a.opts.HTTPClient),
	)
}

func (a *Adapter) probeBotInfo(ctx context.Context, client *lark.Client, appID string) (im.ProbeResult, error) {
	apiReq := &larkcore.ApiReq{
		HttpMethod:                http.MethodGet,
		ApiPath:                   "/open-apis/bot/v3/info",
		SupportedAccessTokenTypes: []larkcore.AccessTokenType{larkcore.AccessTokenTypeTenant},
	}
	resp, err := client.Do(ctx, apiReq)
	if err != nil {
		return im.ProbeResult{}, classifyAPIError(err, im.ErrCredentialsInvalid)
	}
	if resp == nil {
		return im.ProbeResult{}, fmt.Errorf("%w: empty bot info response", im.ErrCredentialsInvalid)
	}
	if resp.StatusCode == http.StatusTooManyRequests {
		return im.ProbeResult{}, im.ErrRateLimited
	}
	var payload struct {
		Code int    `json:"code"`
		Msg  string `json:"msg"`
		Bot  *struct {
			OpenID  string `json:"open_id"`
			AppName string `json:"app_name"`
		} `json:"bot"`
	}
	if err := json.Unmarshal(resp.RawBody, &payload); err != nil {
		return im.ProbeResult{}, fmt.Errorf("%w: decode bot info: %w", im.ErrCredentialsInvalid, err)
	}
	if payload.Code != 0 || payload.Bot == nil || payload.Bot.OpenID == "" {
		return im.ProbeResult{}, fmt.Errorf("%w: feishu code=%d msg=%s", im.ErrCredentialsInvalid, payload.Code, payload.Msg)
	}
	return im.ProbeResult{
		BotExternalID:  payload.Bot.OpenID,
		BotDisplayName: payload.Bot.AppName,
		AppKey:         appID,
	}, nil
}

func parseCredentials(raw []byte) (Credentials, error) {
	var creds Credentials
	if err := json.Unmarshal(raw, &creds); err != nil {
		return Credentials{}, fmt.Errorf("%w: decode feishu credentials: %w", im.ErrCredentialsInvalid, err)
	}
	creds.AppID = strings.TrimSpace(creds.AppID)
	creds.AppSecret = strings.TrimSpace(creds.AppSecret)
	creds.Region = normalizeRegion(creds.Region)
	if creds.AppID == "" || creds.AppSecret == "" {
		return Credentials{}, fmt.Errorf("%w: app_id and app_secret are required", im.ErrCredentialsInvalid)
	}
	return creds, nil
}

func normalizeRegion(region string) string {
	if strings.EqualFold(strings.TrimSpace(region), RegionLark) {
		return RegionLark
	}
	return RegionFeishu
}

func classifyAPIError(err error, fallback error) error {
	if err == nil {
		return nil
	}
	msg := strings.ToLower(err.Error())
	if strings.Contains(msg, "429") || strings.Contains(msg, "rate limit") || strings.Contains(msg, "too many requests") {
		return fmt.Errorf("%w: %w", im.ErrRateLimited, err)
	}
	if strings.Contains(msg, "app_secret") || strings.Contains(msg, "app_id") || strings.Contains(msg, "invalid secret") || strings.Contains(msg, "10003") || strings.Contains(msg, "10014") {
		return fmt.Errorf("%w: %w", im.ErrCredentialsInvalid, err)
	}
	return fmt.Errorf("%w: %w", fallback, err)
}
