package downstream

import (
	"context"
	"fmt"

	"github.com/chovy-ai/batonai/daemon/internal/modules/delegation/contract"
	bizdel "github.com/chovy-ai/batonai/daemon/internal/modules/delegation/internal/biz/delegation"
	providercontract "github.com/chovy-ai/batonai/daemon/internal/modules/provider/contract"
)

// ProviderACL reads installed providers and their model catalogs from modules/provider.
type ProviderACL struct {
	providers providercontract.Service
}

var _ bizdel.Providers = (*ProviderACL)(nil)

// NewProviderACL constructs a ProviderACL backed by provider.Service.
func NewProviderACL(providers providercontract.Service) *ProviderACL {
	return &ProviderACL{providers: providers}
}

// ListProviders lists providers together with their available model catalogs.
func (a *ProviderACL) ListProviders(ctx context.Context) ([]bizdel.ProviderSpec, error) {
	runtimes, err := a.providers.ListProviders(ctx)
	if err != nil {
		return nil, fmt.Errorf("list provider runtimes: %w", err)
	}
	out := make([]bizdel.ProviderSpec, 0, len(runtimes))
	for i := range runtimes {
		rt := &runtimes[i]
		spec := bizdel.ProviderSpec{
			ID:        string(rt.Provider),
			Name:      string(rt.Provider),
			Available: rt.Available,
		}
		if rt.Available {
			models, err := a.providers.ListModels(ctx, rt.Provider)
			if err == nil {
				spec.Models = mapModels(models)
			}
		}
		out = append(out, spec)
	}
	return out, nil
}

// ListModels reads the model catalog for one provider.
func (a *ProviderACL) ListModels(ctx context.Context, provider string) ([]contract.Model, error) {
	models, err := a.providers.ListModels(ctx, providercontract.Provider(provider))
	if err != nil {
		return nil, fmt.Errorf("list models for provider %q: %w", provider, err)
	}
	return mapModels(models), nil
}

func mapModels(in []providercontract.Model) []contract.Model {
	out := make([]contract.Model, 0, len(in))
	for i := range in {
		m := &in[i]
		efforts := make([]contract.ReasoningEffort, 0, len(m.ReasoningEfforts))
		for _, e := range m.ReasoningEfforts {
			efforts = append(efforts, contract.ReasoningEffort{ID: e.ID, Description: e.Description})
		}
		tiers := make([]contract.ServiceTier, 0, len(m.ServiceTiers))
		for _, t := range m.ServiceTiers {
			tiers = append(tiers, contract.ServiceTier{ID: t.ID, Name: t.Name, Description: t.Description})
		}
		out = append(out, contract.Model{
			ID:                     m.ID,
			Name:                   m.Name,
			Description:            m.Description,
			Default:                m.Default,
			ReasoningEfforts:       efforts,
			DefaultReasoningEffort: m.DefaultReasoningEffort,
			ServiceTiers:           tiers,
			DefaultServiceTier:     m.DefaultServiceTier,
		})
	}
	return out
}
