// Package sandbox assembles the core sandbox domain module (docs/server-design.md §6.6).
package sandbox

import (
	"fmt"
	"time"

	"github.com/google/uuid"

	"github.com/chovy-ai/batonai/server/internal/core/modules/sandbox/contract"
	"github.com/chovy-ai/batonai/server/internal/core/modules/sandbox/internal/biz"
	"github.com/chovy-ai/batonai/server/internal/core/modules/sandbox/internal/data/persistence"
	"github.com/chovy-ai/batonai/server/internal/core/modules/sandbox/internal/data/provider/agent37"
	"github.com/chovy-ai/batonai/server/internal/core/modules/sandbox/internal/data/sandboxapi"
	"github.com/chovy-ai/batonai/server/internal/core/modules/sandbox/internal/data/templatecfg"
	"github.com/chovy-ai/batonai/server/internal/infra/outbox"
	"github.com/chovy-ai/batonai/server/internal/infra/store"
)

// Config holds external runtime settings for the sandbox module.
type Config struct {
	ServerPublicURL        string
	Agent37BaseURL         string
	Agent37APIKey          string
	Agent37TemplateName    string
	SandboxTemplatesDir    string
	SandboxTemplatesJSON   string
	SandboxDefaultTemplate string
	SandboxTokenTTL        time.Duration
}

// Service aliases the sandbox module's public contract for composition roots.
type Service = contract.Service

// TokenSigner signs sandbox Bearer tokens passed into newly created sandboxes.
type TokenSigner = biz.TokenSigner

// Deps lists infrastructure dependencies required to assemble the sandbox module.
type Deps struct {
	Store  store.Service
	Outbox outbox.Writer
	Signer TokenSigner
	Config Config
}

type uuidv7Gen struct{}

func (uuidv7Gen) NewID() (string, error) {
	id, err := uuid.NewV7()
	if err != nil {
		return "", fmt.Errorf("generate uuid v7: %w", err)
	}
	return id.String(), nil
}

type realClock struct{}

func (realClock) Now() time.Time { return time.Now().UTC() }

// New assembles the sandbox module, loading and validating its template catalog, and returns only contract.Service.
func New(deps *Deps) (contract.Service, error) {
	templates, err := templatecfg.Load(templatecfg.LoadOptions{
		Dir:                   deps.Config.SandboxTemplatesDir,
		TemplatesJSON:         deps.Config.SandboxTemplatesJSON,
		DefaultTemplate:       deps.Config.SandboxDefaultTemplate,
		LegacyAgent37Template: deps.Config.Agent37TemplateName,
	})
	if err != nil {
		return nil, fmt.Errorf("load sandbox template catalog: %w", err)
	}
	defaultVendorTemplate := deps.Config.Agent37TemplateName
	for i := range templates {
		if templates[i].IsDefault {
			defaultVendorTemplate = templates[i].VendorTemplateName
			break
		}
	}

	repo := persistence.NewRepository(deps.Store, deps.Outbox)
	var vendor biz.Vendor
	if deps.Config.Agent37APIKey != "" {
		vendor = agent37.New(agent37.Config{
			BaseURL:         deps.Config.Agent37BaseURL,
			APIKey:          deps.Config.Agent37APIKey,
			DefaultTemplate: defaultVendorTemplate,
		})
	}
	client := sandboxapi.New(nil, deps.Config.Agent37APIKey)
	return biz.NewManager(repo, vendor, client, deps.Signer, uuidv7Gen{}, realClock{}, biz.ManagerConfig{
		ServerPublicURL: deps.Config.ServerPublicURL,
		DefaultTemplate: defaultVendorTemplate,
		Templates:       templates,
		TokenTTL:        deps.Config.SandboxTokenTTL,
	}), nil
}
