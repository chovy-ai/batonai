// Package route mounts every generated public endpoint on the gateway. Adding a public endpoint
// needs no change here; adding a backend service adds its client and one Mount line.
package route

import (
	"github.com/chovy-ai/batonai/server/gen/gateway/batonai/cloudsandbox/v1/cloudsandboxv1gateway"
	"github.com/chovy-ai/batonai/server/gen/gateway/batonai/conversation/v1/conversationv1gateway"
	"github.com/chovy-ai/batonai/server/gen/gateway/batonai/info/v1/infov1gateway"
	"github.com/chovy-ai/batonai/server/gen/gateway/batonai/resource/v1/resourcev1gateway"
	"github.com/chovy-ai/batonai/server/gen/kitex_gen/batonai/cloudsandbox/v1/cloudsandboxservice"
	"github.com/chovy-ai/batonai/server/gen/kitex_gen/batonai/conversation/v1/conversationservice"
	"github.com/chovy-ai/batonai/server/gen/kitex_gen/batonai/info/v1/infoservice"
	"github.com/chovy-ai/batonai/server/gen/kitex_gen/batonai/resource/v1/resourceservice"
	"github.com/chovy-ai/batonai/server/internal/framework/hertzsuite"
)

// Clients are the Kitex clients of the backend services, plus optional client WebSocket push.
type Clients struct {
	Info         infoservice.Client
	Resource     resourceservice.Client
	Sandbox      cloudsandboxservice.Client
	Conversation conversationservice.Client
	Push         hertzsuite.PushSubscriber
	Close        func()
}

// Register mounts the HTTP, WebSocket uplink, and client push endpoints on s.
func Register(s *hertzsuite.Server, clients *Clients) {
	s.Mount(infov1gateway.InfoServiceEndpoints(clients.Info)...)
	s.Mount(resourcev1gateway.ResourceServiceEndpoints(clients.Resource)...)
	if clients.Sandbox != nil {
		s.Mount(cloudsandboxv1gateway.CloudSandboxServiceEndpoints(clients.Sandbox)...)
	}
	if clients.Conversation != nil {
		s.Mount(conversationv1gateway.ConversationServiceEndpoints(clients.Conversation)...)
		s.MountUplink(conversationv1gateway.ConversationServiceUplinkEndpoints(clients.Conversation)...)
	}
	if clients.Push != nil {
		s.MountPush("/v1/stream", clients.Push)
	}
}
