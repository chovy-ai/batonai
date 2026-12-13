// Package githubimpl implements passive gh CLI auth and GitHub REST/GraphQL API access.
package githubimpl

import (
	"log/slog"
	"net/http"
	"regexp"
	"sync"
	"time"

	"github.com/goforj/wire"

	"github.com/chovy-ai/batonai/daemon/internal/infra/github"
	"github.com/chovy-ai/batonai/daemon/internal/infra/process"
	"github.com/chovy-ai/batonai/daemon/internal/shared/clock"
	"github.com/chovy-ai/batonai/daemon/internal/shared/idgen"
)

const (
	defaultTokenTTL            = 5 * time.Minute
	defaultHTTPTimeout         = 30 * time.Second
	defaultLogHTTPTimeout      = 60 * time.Second
	defaultGHTimeout           = 30 * time.Second
	defaultLoginStartupTTL     = 15 * time.Second
	defaultLoginSessionTTL     = 15 * time.Minute
	defaultMaxDiffBytes        = 5 << 20
	defaultMaxLogBytes         = 2 << 20
	defaultMaxFileContentBytes = 1 << 20
	maxFileContentBytes        = 4 << 20
	defaultPerPage             = 30
	maxPerPage                 = 100
)

type tokenEntry struct {
	token     string
	expiresAt time.Time
}

type tokenInFlight struct {
	done  chan struct{}
	token string
	err   error
}

type activeLogin struct {
	session     github.LoginSession
	executionID string
	cancel      func()
	onUpdate    func(github.LoginSession)
}

// Service implements github.Service without SQLite tables or background polling loops.
type Service struct {
	processes process.Manager
	clock     clock.Clock
	ids       idgen.Generator
	logger    *slog.Logger

	httpClient    *http.Client
	logHTTPClient *http.Client

	ghBinOverride      string
	restBaseOverride   string
	graphqlURLOverride string
	loginStartupTTL    time.Duration
	loginSessionTTL    time.Duration

	codeRe *regexp.Regexp
	urlRe  *regexp.Regexp

	tokenMu     sync.Mutex
	tokens      map[string]tokenEntry
	tokenFlight map[string]*tokenInFlight

	loginMu      sync.Mutex
	logins       map[string]*activeLogin
	activeByHost map[string]string

	ghesCapsMu        sync.Mutex
	noIsRequiredHosts map[string]bool
}

var _ github.Service = (*Service)(nil)

// ProviderSet binds the GitHub infra implementation for Wire.
var ProviderSet = wire.NewSet(New, wire.Bind(new(github.Service), new(*Service)))

// New constructs a passive GitHub infra service.
func New(processes process.Manager, clk clock.Clock, ids idgen.Generator, logger *slog.Logger) *Service {
	return newService(processes, clk, ids, logger, nil)
}

type serviceOptions struct {
	ghBin           string
	restBaseURL     string
	graphqlURL      string
	httpClient      *http.Client
	logHTTPClient   *http.Client
	loginStartupTTL time.Duration
	loginSessionTTL time.Duration
}

func newService(processes process.Manager, clk clock.Clock, ids idgen.Generator, logger *slog.Logger, opts *serviceOptions) *Service {
	if opts == nil {
		opts = &serviceOptions{}
	}
	if logger == nil {
		logger = slog.Default()
	}
	httpClient := opts.httpClient
	if httpClient == nil {
		httpClient = &http.Client{Timeout: defaultHTTPTimeout}
	}
	logClient := opts.logHTTPClient
	if logClient == nil {
		logClient = newLogHTTPClient(defaultLogHTTPTimeout)
	}
	startupTTL := opts.loginStartupTTL
	if startupTTL <= 0 {
		startupTTL = defaultLoginStartupTTL
	}
	sessionTTL := opts.loginSessionTTL
	if sessionTTL <= 0 {
		sessionTTL = defaultLoginSessionTTL
	}
	return &Service{
		processes:          processes,
		clock:              clk,
		ids:                ids,
		logger:             logger,
		httpClient:         httpClient,
		logHTTPClient:      logClient,
		ghBinOverride:      opts.ghBin,
		restBaseOverride:   opts.restBaseURL,
		graphqlURLOverride: opts.graphqlURL,
		loginStartupTTL:    startupTTL,
		loginSessionTTL:    sessionTTL,
		codeRe:             regexp.MustCompile(`\b[A-Z0-9]{4}-[A-Z0-9]{4}\b`),
		urlRe:              regexp.MustCompile(`https?://[^\s"'<>]+`),
		tokens:             make(map[string]tokenEntry),
		tokenFlight:        make(map[string]*tokenInFlight),
		logins:             make(map[string]*activeLogin),
		activeByHost:       make(map[string]string),
		noIsRequiredHosts:  make(map[string]bool),
	}
}
