package feishu

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"strings"
	"time"

	"github.com/chovy-ai/batonai/daemon/internal/infra/im"
	"github.com/chovy-ai/batonai/daemon/internal/infra/im/imimpl"
)

const (
	registrationPath           = "/oauth/v1/app/registration"
	registrationDefaultPollSec = 5
	registrationDefaultExpSec  = 600
	registrationMaxBodyBytes   = 64 * 1024
	registrationSourceName     = "batonai"
)

type registrationSession struct {
	adapter    *Adapter
	ticket     im.RegistrationTicket
	deviceCode string
	domain     string
	region     string
	interval   time.Duration
}

func (a *Adapter) beginRegistration(ctx context.Context, req im.BeginRegistrationRequest) (imimpl.RegistrationSession, error) {
	region := normalizeRegion(req.Region)
	domain := a.accountsBaseURL(region)
	form := url.Values{
		"action":            []string{"begin"},
		"archetype":         []string{"PersonalAgent"},
		"auth_method":       []string{"client_secret"},
		"request_user_info": []string{"open_id"},
	}
	var resp struct {
		DeviceCode              string `json:"device_code"`
		VerificationURIComplete string `json:"verification_uri_complete"`
		Interval                int    `json:"interval"`
		ExpiresIn               int    `json:"expires_in"`
		ExpireIn                int    `json:"expire_in"`
		Error                   string `json:"error"`
		ErrorDescription        string `json:"error_description"`
	}
	if err := a.doRegistrationForm(ctx, domain, form, &resp); err != nil {
		return nil, err
	}
	if resp.Error != "" {
		return nil, fmt.Errorf("%w: %s: %s", im.ErrRegistrationUpstream, resp.Error, resp.ErrorDescription)
	}
	if resp.DeviceCode == "" || resp.VerificationURIComplete == "" {
		return nil, fmt.Errorf("%w: incomplete begin response", im.ErrRegistrationUpstream)
	}
	qrURL, err := decorateQRCodeURL(resp.VerificationURIComplete, req.BotName)
	if err != nil {
		return nil, fmt.Errorf("%w: invalid verification_uri_complete: %w", im.ErrRegistrationUpstream, err)
	}
	intervalSec := registrationDefaultPollSec
	if resp.Interval > 0 {
		intervalSec = resp.Interval
	}
	expireSec := registrationDefaultExpSec
	if resp.ExpiresIn > 0 {
		expireSec = resp.ExpiresIn
	} else if resp.ExpireIn > 0 {
		expireSec = resp.ExpireIn
	}
	ticket := im.RegistrationTicket{
		RegistrationID:      req.RegistrationID,
		VerificationURI:     qrURL,
		ExpiresAt:           a.opts.Clock.Now().Add(time.Duration(expireSec) * time.Second),
		PollIntervalSeconds: int32(intervalSec),
	}
	return &registrationSession{
		adapter:    a,
		ticket:     ticket,
		deviceCode: resp.DeviceCode,
		domain:     domain,
		region:     region,
		interval:   time.Duration(intervalSec) * time.Second,
	}, nil
}

func (s *registrationSession) Ticket() im.RegistrationTicket { return s.ticket }

func (s *registrationSession) Poll(ctx context.Context, sink im.RegistrationSink) {
	if sink == nil {
		return
	}
	state := pollState{
		interval: s.interval,
		domain:   s.domain,
		region:   s.region,
	}
	for {
		if !s.adapter.opts.Clock.Now().Before(s.ticket.ExpiresAt) {
			sink.OnFailed(ctx, "expired", errors.New("feishu registration expired"))
			return
		}
		if !state.waitNext(ctx) {
			sink.OnFailed(ctx, "cancelled", ctx.Err())
			return
		}
		if done := s.stepPoll(ctx, sink, &state); done {
			return
		}
	}
}

type pollState struct {
	interval  time.Duration
	domain    string
	region    string
	immediate bool
}

func (p *pollState) waitNext(ctx context.Context) bool {
	if p.immediate {
		p.immediate = false
		return true
	}
	timer := time.NewTimer(p.interval)
	select {
	case <-ctx.Done():
		timer.Stop()
		return false
	case <-timer.C:
		return true
	}
}

func (s *registrationSession) stepPoll(ctx context.Context, sink im.RegistrationSink, state *pollState) bool {
	outcome, err := s.pollOnce(ctx, state.domain)
	if err != nil {
		if ctx.Err() != nil {
			sink.OnFailed(ctx, "cancelled", ctx.Err())
			return true
		}
		s.adapter.opts.Logger.WarnContext(ctx, "feishu registration poll transient error", "error", err)
		return false
	}
	if outcome.switchedRegion != "" {
		state.region = outcome.switchedRegion
		state.domain = s.adapter.accountsBaseURL(state.region)
		state.immediate = true
		return false
	}
	if outcome.slowDown {
		state.interval += 5 * time.Second
		return false
	}
	if outcome.pending {
		return false
	}
	if outcome.failReason != "" {
		sink.OnFailed(ctx, outcome.failReason, outcome.failErr)
		return true
	}
	s.finishSuccess(ctx, sink, state.region, outcome.clientID, outcome.clientSecret, outcome.installerOpenID)
	return true
}

type pollOutcome struct {
	pending         bool
	slowDown        bool
	switchedRegion  string
	clientID        string
	clientSecret    string
	installerOpenID string
	failReason      string
	failErr         error
}

func (s *registrationSession) pollOnce(ctx context.Context, domain string) (pollOutcome, error) {
	form := url.Values{
		"action":      []string{"poll"},
		"device_code": []string{s.deviceCode},
	}
	var resp struct {
		ClientID     string `json:"client_id"`
		ClientSecret string `json:"client_secret"`
		UserInfo     *struct {
			OpenID      string `json:"open_id"`
			TenantBrand string `json:"tenant_brand"`
		} `json:"user_info"`
		Error            string `json:"error"`
		ErrorDescription string `json:"error_description"`
	}
	if err := s.adapter.doRegistrationForm(ctx, domain, form, &resp); err != nil {
		return pollOutcome{}, err
	}
	if resp.UserInfo != nil {
		if target := switchedRegion(domain, s.adapter.opts.FeishuAccountsURL, s.adapter.opts.LarkAccountsURL, resp.UserInfo.TenantBrand); target != "" {
			return pollOutcome{switchedRegion: target}, nil
		}
	}
	if resp.ClientID != "" && resp.ClientSecret != "" {
		openID := ""
		if resp.UserInfo != nil {
			openID = resp.UserInfo.OpenID
		}
		return pollOutcome{
			clientID:        resp.ClientID,
			clientSecret:    resp.ClientSecret,
			installerOpenID: openID,
		}, nil
	}
	switch resp.Error {
	case "", "authorization_pending":
		return pollOutcome{pending: true}, nil
	case "slow_down":
		return pollOutcome{pending: true, slowDown: true}, nil
	case "access_denied":
		return pollOutcome{failReason: "denied", failErr: errors.New("feishu registration denied by user")}, nil
	case "expired_token":
		return pollOutcome{failReason: "expired", failErr: errors.New("feishu registration token expired")}, nil
	default:
		return pollOutcome{
			failReason: "failed",
			failErr:    fmt.Errorf("%w: %s: %s", im.ErrRegistrationUpstream, resp.Error, resp.ErrorDescription),
		}, nil
	}
}

func (s *registrationSession) finishSuccess(ctx context.Context, sink im.RegistrationSink, region, clientID, clientSecret, installerOpenID string) {
	creds := Credentials{
		AppID:     clientID,
		AppSecret: clientSecret,
		Region:    region,
	}
	rawCreds, err := json.Marshal(creds)
	if err != nil {
		sink.OnFailed(ctx, "failed", fmt.Errorf("marshal feishu credentials: %w", err))
		return
	}
	probe, err := s.adapter.probeBotInfo(ctx, s.adapter.newOpenAPIClient(creds), clientID)
	if err != nil {
		sink.OnFailed(ctx, "failed", fmt.Errorf("probe registered feishu bot: %w", err))
		return
	}
	sink.OnCompleted(ctx, &im.RegistrationResult{
		Platform:        im.PlatformFeishu,
		AppKey:          clientID,
		BotExternalID:   probe.BotExternalID,
		BotDisplayName:  probe.BotDisplayName,
		Region:          region,
		CredentialsJSON: rawCreds,
		InstallerOpenID: installerOpenID,
	})
}

func (a *Adapter) doRegistrationForm(ctx context.Context, domain string, form url.Values, out any) error {
	endpoint := strings.TrimRight(domain, "/") + registrationPath
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, endpoint, strings.NewReader(form.Encode()))
	if err != nil {
		return fmt.Errorf("%w: build registration request: %w", im.ErrRegistrationUpstream, err)
	}
	req.Header.Set("Content-Type", "application/x-www-form-urlencoded")
	resp, err := a.opts.HTTPClient.Do(req)
	if err != nil {
		return fmt.Errorf("%w: request registration endpoint: %w", im.ErrRegistrationUpstream, err)
	}
	defer func() {
		if closeErr := resp.Body.Close(); closeErr != nil {
			a.opts.Logger.DebugContext(ctx, "close registration response body", "error", closeErr)
		}
	}()
	body, err := io.ReadAll(io.LimitReader(resp.Body, registrationMaxBodyBytes))
	if err != nil {
		return fmt.Errorf("%w: read registration response: %w", im.ErrRegistrationUpstream, err)
	}
	if err := json.Unmarshal(body, out); err != nil {
		return fmt.Errorf("%w: decode registration response (http %d): %w", im.ErrRegistrationUpstream, resp.StatusCode, err)
	}
	return nil
}

func switchedRegion(currentDomain, feishuDomain, larkDomain, brand string) string {
	switch strings.ToLower(strings.TrimSpace(brand)) {
	case RegionLark:
		if !strings.HasPrefix(currentDomain, larkDomain) {
			return RegionLark
		}
	case RegionFeishu:
		if !strings.HasPrefix(currentDomain, feishuDomain) {
			return RegionFeishu
		}
	}
	return ""
}

func decorateQRCodeURL(raw, namePreset string) (string, error) {
	u, err := url.Parse(raw)
	if err != nil {
		return "", fmt.Errorf("parse url: %w", err)
	}
	q := u.Query()
	q.Set("from", "sdk")
	q.Set("tp", "sdk")
	q.Set("source", "go-sdk/"+registrationSourceName)
	if trimmed := strings.TrimSpace(namePreset); trimmed != "" {
		q.Set("name", trimmed)
	}
	u.RawQuery = q.Encode()
	return u.String(), nil
}
