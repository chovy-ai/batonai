// Package agentconversation self-assembles the session module: every business session, its
// queue, turns, items, interactions, list and hooks (see contract/agentconversation.md).
package agentconversation

import (
	"log/slog"

	"github.com/chovy-ai/batonai/daemon/internal/infra/agentrun"
	"github.com/chovy-ai/batonai/daemon/internal/infra/asyncjobqueue"
	"github.com/chovy-ai/batonai/daemon/internal/infra/cloudresource"
	"github.com/chovy-ai/batonai/daemon/internal/infra/credential"
	"github.com/chovy-ai/batonai/daemon/internal/infra/filestore"
	"github.com/chovy-ai/batonai/daemon/internal/infra/httpserver"
	"github.com/chovy-ai/batonai/daemon/internal/infra/scheduler"
	"github.com/chovy-ai/batonai/daemon/internal/infra/store"
	"github.com/chovy-ai/batonai/daemon/internal/infra/stream"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/contract"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/internal/biz/conversation"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/internal/data/repository"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/internal/data/runtime"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/internal/service"
	"github.com/chovy-ai/batonai/daemon/internal/shared/clock"
	"github.com/chovy-ai/batonai/daemon/internal/shared/home"
	"github.com/chovy-ai/batonai/daemon/internal/shared/idgen"
	"github.com/chovy-ai/batonai/daemon/internal/shared/lifecycle"
	"github.com/chovy-ai/batonai/daemon/internal/shared/rpc/route"
)

// Deps lists the capabilities the module is assembled from. Executable is the daemon binary
// daemon-owned tool servers run; Providers lists the registered providers; MaxRunningTurns is
// agents.max_running_turns; Resources downloads message attachments from the cloud.
type Deps struct {
	Store           store.Store
	Clock           clock.Clock
	IDs             idgen.Generator
	Agents          agentrun.Service
	Files           filestore.Service
	Resources       cloudresource.Service
	Stream          stream.Hub
	Jobs            asyncjobqueue.Service
	Scheduler       scheduler.Service
	Credentials     credential.Service
	Listener        httpserver.Server
	Executable      string
	Paths           home.Paths
	Providers       []contract.Provider
	MaxRunningTurns int
	Logger          *slog.Logger
}

// Module exposes the module's contract surface and lifecycle units to the composition root.
// Recovery must start before any unit that sends provider work (it is a lifecycle.Starter).
type Module struct {
	Conversations contract.ConversationService
	Queue         contract.QueueService
	Sessions      contract.Sessions
	ConnectRoutes []route.Connect
	Recovery      lifecycle.Unit
}

// New assembles the module without IO. It registers the daily event purge (B21) with the
// scheduler; the purge runs on asyncjobqueue key "event-purge".
func New(deps *Deps) *Module {
	repo := repository.New(deps.Store)
	engine := conversation.New(&conversation.Deps{
		Tx: repo, Repo: repo, Clock: deps.Clock, IDs: deps.IDs,
		Runtime:   runtime.New(deps.Agents, deps.Credentials, deps.Listener, deps.Executable),
		Publisher: runtime.NewPublisher(deps.Stream, deps.Logger), Files: runtime.NewFiles(deps.Files),
		Attachments: runtime.NewAttachments(deps.Resources),
		Jobs:        deps.Jobs, MaxRunningTurns: deps.MaxRunningTurns, Providers: deps.Providers,
		Workspace: deps.Paths.DefaultWorkspace, Logger: deps.Logger,
	})
	deps.Scheduler.RegisterDaily("agentconversation-event-purge", nil, engine.SchedulePurge)
	svc := service.NewConversationService(engine)
	return &Module{
		Conversations: engine, Queue: engine, Sessions: engine,
		ConnectRoutes: []route.Connect{svc.Route},
		Recovery:      lifecycle.Unit{Name: "agentconversation-recovery", Service: lifecycle.StarterFunc(engine.Recover)},
	}
}
