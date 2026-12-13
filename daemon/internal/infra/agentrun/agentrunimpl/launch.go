package agentrunimpl

import (
	"context"
	"crypto/sha256"
	"encoding/json"
	"fmt"

	"github.com/chovy-ai/batonai/daemon/internal/infra/agentrun"
	"github.com/chovy-ai/batonai/daemon/internal/infra/agentrun/adapterkit"
)

// ValidateLaunch implements agentrun.Service.
func (*Manager) ValidateLaunch(provider agentrun.Provider, launch *agentrun.Launch) error {
	if err := adapterkit.ValidateLaunch(provider, launch); err != nil {
		return fmt.Errorf("validate %s launch: %w", provider, err)
	}
	return nil
}

// RuntimeSkills implements agentrun.Service.
func (m *Manager) RuntimeSkills(ctx context.Context, provider agentrun.Provider) ([]agentrun.RuntimeSkill, error) {
	a, err := m.adapter(provider)
	if err != nil {
		return nil, err
	}
	if catalog, ok := a.(adapterkit.RuntimeSkillLister); ok {
		skills, err := catalog.RuntimeSkills(ctx)
		if err != nil {
			return nil, fmt.Errorf("read runtime skills: %w", err)
		}
		return skills, nil
	}
	return nil, nil
}

func launchFingerprint(launch *agentrun.Launch) ([32]byte, error) {
	if launch == nil {
		return [32]byte{}, nil
	}
	data, err := json.Marshal(launch)
	if err != nil {
		return [32]byte{}, fmt.Errorf("encode launch fingerprint: %w", err)
	}
	return sha256.Sum256(data), nil
}

// updateLaunch retires the connection before opening it with the new configuration.
// The caller owns the session operation lock and has reserved the next turn.
func (m *Manager) updateLaunch(ctx context.Context, s *session, launch *agentrun.Launch) error {
	launch, err := m.inheritMCPServers(ctx, &s.spec, launch)
	if err != nil {
		return err
	}
	next, err := launchFingerprint(launch)
	if err != nil {
		return err
	}
	m.mu.Lock()
	if next != s.launch {
		if s.conn != nil {
			s.retiring = s.conn
			s.conn = nil
			s.connection++
		}
		s.spec.Launch, s.launch = launch, next
	}
	c := s.retiring
	m.mu.Unlock()
	if c == nil {
		return nil
	}
	cctx, cancel := m.timeout(ctx, closeTimeout)
	defer cancel()
	if err := m.closeConn(cctx, c); err != nil {
		return err
	}
	m.mu.Lock()
	s.retiring = nil
	m.mu.Unlock()
	return nil
}
