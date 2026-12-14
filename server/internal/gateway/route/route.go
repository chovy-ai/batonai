// Package route mounts every generated public endpoint on the gateway. Adding a public endpoint
// needs no change here; adding a backend service adds its client and one Mount line.
package route

import (
	"github.com/chovy-ai/batonai/server/gen/gateway/batonai/info/v1/infov1gateway"
	"github.com/chovy-ai/batonai/server/gen/gateway/batonai/resource/v1/resourcev1gateway"
	"github.com/chovy-ai/batonai/server/gen/kitex_gen/batonai/info/v1/infoservice"
	"github.com/chovy-ai/batonai/server/gen/kitex_gen/batonai/resource/v1/resourceservice"
	"github.com/chovy-ai/batonai/server/internal/framework/hertzsuite"
)

// Clients are the Kitex clients of the backend services, one per Kitex service.
type Clients struct {
	Info     infoservice.Client
	Resource resourceservice.Client
}

// Register mounts the endpoints of every service on s.
func Register(s *hertzsuite.Server, clients Clients) {
	s.Mount(infov1gateway.InfoServiceEndpoints(clients.Info)...)
	s.Mount(resourcev1gateway.ResourceServiceEndpoints(clients.Resource)...)
}
