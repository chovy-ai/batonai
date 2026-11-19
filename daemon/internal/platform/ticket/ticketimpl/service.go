// Package ticketimpl issues and consumes one-time stream credentials.
package ticketimpl

import (
	"crypto/rand"
	"encoding/base64"
	"fmt"
	"sync"
	"time"

	"github.com/goforj/wire"

	"github.com/chovy-ai/batonai/daemon/internal/platform/ticket"
)

const lifetime = 30 * time.Second

// Service holds one-time credentials in memory for a running daemon.
type Service struct {
	mu      sync.Mutex
	expires map[string]time.Time
	now     func() time.Time
}

var _ ticket.Service = (*Service)(nil)

// New constructs an empty ticket store.
func New() *Service { return &Service{expires: make(map[string]time.Time), now: time.Now} }

// ProviderSet binds the ticket service contract.
var ProviderSet = wire.NewSet(New, wire.Bind(new(ticket.Service), new(*Service)))

// Issue creates one random credential and reclaims expired entries.
func (s *Service) Issue() (string, error) {
	var bytes [32]byte
	if _, err := rand.Read(bytes[:]); err != nil {
		return "", fmt.Errorf("generate stream credential: %w", err)
	}
	credential := base64.RawURLEncoding.EncodeToString(bytes[:])
	s.mu.Lock()
	defer s.mu.Unlock()
	now := s.now()
	for value, until := range s.expires {
		if !now.Before(until) {
			delete(s.expires, value)
		}
	}
	s.expires[credential] = now.Add(lifetime)
	return credential, nil
}

// Consume checks expiry and deletes the credential in one critical section.
func (s *Service) Consume(value string) bool {
	if len(value) != base64.RawURLEncoding.EncodedLen(32) {
		return false
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	until, exists := s.expires[value]
	delete(s.expires, value)
	return exists && s.now().Before(until)
}
