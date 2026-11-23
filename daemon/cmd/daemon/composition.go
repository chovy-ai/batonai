package main

import (
	"github.com/chovy-ai/batonai/daemon/internal/app/agent"
	"github.com/chovy-ai/batonai/daemon/internal/app/agentconversation"
	"github.com/chovy-ai/batonai/daemon/internal/app/file"
	provider "github.com/chovy-ai/batonai/daemon/internal/app/provider"
	"github.com/chovy-ai/batonai/daemon/internal/app/server"
	"github.com/chovy-ai/batonai/daemon/internal/app/system"
	"github.com/chovy-ai/batonai/daemon/internal/app/ws"
	bizagentimpl "github.com/chovy-ai/batonai/daemon/internal/biz/agent/agentimpl"
	bizagentconversationimpl "github.com/chovy-ai/batonai/daemon/internal/biz/agentconversation/agentconversationimpl"
	"github.com/chovy-ai/batonai/daemon/internal/infra/clock"
	"github.com/chovy-ai/batonai/daemon/internal/infra/idgen"
	"github.com/chovy-ai/batonai/daemon/internal/infra/lifecycle"
	platformagentmemoryimpl "github.com/chovy-ai/batonai/daemon/internal/platform/agentmemory/agentmemoryimpl"
	"github.com/chovy-ai/batonai/daemon/internal/platform/agentrun/agentrunimpl"
	platformasyncjobqueueimpl "github.com/chovy-ai/batonai/daemon/internal/platform/asyncjobqueue/asyncjobqueueimpl"
	platformcredentialimpl "github.com/chovy-ai/batonai/daemon/internal/platform/credential/credentialimpl"
	"github.com/chovy-ai/batonai/daemon/internal/platform/httpserver/httpserverimpl"
	"github.com/chovy-ai/batonai/daemon/internal/platform/process/processimpl"
	"github.com/chovy-ai/batonai/daemon/internal/platform/store/storeimpl"
	"github.com/chovy-ai/batonai/daemon/internal/platform/stream/streamimpl"
	// new-module:imports
)

func provideRoutes(system *system.Handler, socket *ws.Handler, providers *provider.Handler, definitions *agent.Handler, conversations *agentconversation.Handler, files *file.Handler) *server.Routes {
	return &server.Routes{
		Connect: append([]server.Route{system.Route, providers.Route, definitions.AgentRoute, definitions.SkillRoute, definitions.MemoryRoute, definitions.SessionRoute, conversations.Route, files.Route}, devRoutes()...),
		Stream:  socket,
		Tools:   []server.Route{definitions.MemoryToolRoute, conversations.DelegationToolRoute},
		HTTP: []server.HTTPRoute{
			{Pattern: "POST /files", Handler: files.Upload},
			{Pattern: "GET /files/{id}", Handler: files.Read, FileKey: true},
		},
	}
}

func provideUnits(
	storage *storeimpl.Store,
	processes *processimpl.Manager,
	hub *streamimpl.Hub,
	agents *agentrunimpl.Manager,
	listener *httpserverimpl.Server,
	platformasyncjobqueue *platformasyncjobqueueimpl.Service,
	bizagentconversation *bizagentconversationimpl.Service,
	bizagent *bizagentimpl.Service,
	platformagentmemory *platformagentmemoryimpl.Service,
	platformcredential *platformcredentialimpl.Service,
	// new-module:parameters
) []lifecycle.Unit {
	units := []lifecycle.Unit{
		{Name: "store", Service: storage},
		{Name: "process", Service: processes},
		{Name: "stream", Service: hub},
		{Name: "agentrun", Service: agents},
		{Name: "platform/asyncjobqueue", Service: platformasyncjobqueue},
		{Name: "biz/agentconversation", Service: bizagentconversation},
		{Name: "platform/agentmemory", Service: platformagentmemory},
		{Name: "platform/credential", Service: platformcredential},
		{Name: "biz/agent", Service: bizagent},
		// new-module:units
	}
	return append(units, lifecycle.Unit{Name: "httpserver", Service: listener})
}

func provideClock() clock.Clock { return clock.System{} }

func provideIDs() idgen.Generator { return idgen.UUIDv7{} }
