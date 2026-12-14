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
	"github.com/chovy-ai/batonai/server/internal/infra/store"
)

// Config holds external runtime settings for the sandbox module.
type Config struct {
	ServerPublicURL     string
	ControlKeyMasterKey string
	Agent37BaseURL      string
	Agent37APIKey       string
	Agent37TemplateName string
	SandboxTokenTTL     time.Duration
}

// TokenSigner signs sandbox Bearer tokens passed into newly created sandboxes.
type TokenSigner = biz.TokenSigner

// Deps lists infrastructure dependencies required to assemble the sandbox module.
type Deps struct {
	Store  store.Service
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

// New assembles the sandbox module and returns only its contract.Service.
func New(deps *Deps) contract.Service {
	repo := persistence.NewRepository(deps.Store)
	var vendor biz.Vendor
	if deps.Config.Agent37APIKey != "" {
		vendor = agent37.New(agent37.Config{
			BaseURL:         deps.Config.Agent37BaseURL,
			APIKey:          deps.Config.Agent37APIKey,
			DefaultTemplate: deps.Config.Agent37TemplateName,
		})
	}
	client := sandboxapi.New(nil, deps.Config.Agent37APIKey)
	sealer := biz.NewKeySealer(deps.Config.ControlKeyMasterKey)
	return biz.NewManager(repo, vendor, client, sealer, deps.Signer, uuidv7Gen{}, realClock{}, biz.ManagerConfig{
		ServerPublicURL: deps.Config.ServerPublicURL,
		DefaultTemplate: deps.Config.Agent37TemplateName,
		TokenTTL:        deps.Config.SandboxTokenTTL,
	})
}
