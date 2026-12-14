// Package conversation assembles the cloud conversation domain module (docs/domains/cloud-agent-design.md §7).
package conversation

import (
	"fmt"
	"log/slog"
	"time"

	"github.com/google/uuid"

	"github.com/chovy-ai/batonai/server/internal/core/modules/conversation/contract"
	"github.com/chovy-ai/batonai/server/internal/core/modules/conversation/internal/biz"
	"github.com/chovy-ai/batonai/server/internal/core/modules/conversation/internal/data/persistence"
	"github.com/chovy-ai/batonai/server/internal/core/modules/conversation/internal/data/pusher"
	"github.com/chovy-ai/batonai/server/internal/core/modules/conversation/internal/data/streamstate"
	"github.com/chovy-ai/batonai/server/internal/infra/outbox"
	"github.com/chovy-ai/batonai/server/internal/infra/redis"
	"github.com/chovy-ai/batonai/server/internal/infra/store"
)

// Deps lists infrastructure dependencies required to assemble the conversation module.
type Deps struct {
	Store  store.Service
	Redis  redis.Service // optional; falls back to in-memory stream state when nil
	Outbox outbox.Writer // optional
	Logger *slog.Logger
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

// New assembles the conversation module and returns only its contract.Service.
func New(deps *Deps) contract.Service {
	repo := persistence.NewRepository(deps.Store, deps.Outbox)
	var ss biz.StreamState
	var p biz.Pusher
	if deps.Redis != nil {
		ss = streamstate.NewRedis(deps.Redis)
		p = pusher.NewRedis(deps.Redis)
	} else {
		ss = streamstate.NewMemory()
	}
	return biz.NewManager(repo, ss, p, uuidv7Gen{}, realClock{}, deps.Logger)
}
