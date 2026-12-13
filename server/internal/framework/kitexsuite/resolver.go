package kitexsuite

import (
	"context"
	"fmt"
	"net"

	"github.com/cloudwego/kitex/pkg/discovery"
	"github.com/cloudwego/kitex/pkg/rpcinfo"
)

// dnsResolver resolves a k8s headless Service name to all ready pod IPs. Kitex caches the result
// and re-resolves it periodically, so pods joining or leaving the EndpointSlice are picked up.
type dnsResolver struct {
	host, port string
}

func newDNSResolver(address string) (*dnsResolver, error) {
	host, port, err := net.SplitHostPort(address)
	if err != nil {
		return nil, fmt.Errorf("parse service address %q: %w", address, err)
	}
	return &dnsResolver{host: host, port: port}, nil
}

func (r *dnsResolver) Target(context.Context, rpcinfo.EndpointInfo) string {
	return net.JoinHostPort(r.host, r.port)
}

func (r *dnsResolver) Resolve(ctx context.Context, desc string) (discovery.Result, error) {
	addrs, err := net.DefaultResolver.LookupHost(ctx, r.host)
	if err != nil {
		return discovery.Result{}, fmt.Errorf("resolve %s: %w", r.host, err)
	}
	instances := make([]discovery.Instance, 0, len(addrs))
	for _, addr := range addrs {
		instances = append(instances, discovery.NewInstance("tcp", net.JoinHostPort(addr, r.port), discovery.DefaultWeight, nil))
	}
	return discovery.Result{Cacheable: true, CacheKey: desc, Instances: instances}, nil
}

func (r *dnsResolver) Diff(cacheKey string, prev, next discovery.Result) (discovery.Change, bool) {
	return discovery.DefaultDiff(cacheKey, prev, next)
}

func (r *dnsResolver) Name() string { return "dns" }
