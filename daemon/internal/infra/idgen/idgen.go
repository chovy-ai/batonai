// Package idgen supplies ordered, unique identifiers to daemon modules.
//
// New returns an error because UUIDv7 generation reads system entropy, which can fail; callers
// must propagate it (architecture §9.3.14). Sequence is the deterministic generator for tests.
package idgen

import (
	"errors"
	"fmt"
	"sync"

	"github.com/google/uuid"
)

// ErrExhausted reports that a Sequence has no IDs left.
var ErrExhausted = errors.New("idgen: sequence exhausted")

// Generator creates an ID or returns an entropy failure.
type Generator interface{ New() (uuid.UUID, error) }

// UUIDv7 generates IDs ordered within the process.
type UUIDv7 struct{}

var _ Generator = UUIDv7{}

// New creates a UUIDv7.
func (UUIDv7) New() (uuid.UUID, error) {
	id, err := uuid.NewV7()
	if err != nil {
		return uuid.Nil, fmt.Errorf("generate UUIDv7: %w", err)
	}
	return id, nil
}

// Sequence returns fixed IDs in order and is safe for concurrent use.
type Sequence struct {
	mu  sync.Mutex
	ids []uuid.UUID
}

var _ Generator = (*Sequence)(nil)

// NewSequence returns a generator that yields ids in order, then ErrExhausted.
func NewSequence(ids ...uuid.UUID) *Sequence { return &Sequence{ids: ids} }

// New returns the next fixed ID.
func (s *Sequence) New() (uuid.UUID, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if len(s.ids) == 0 {
		return uuid.Nil, ErrExhausted
	}
	id := s.ids[0]
	s.ids = s.ids[1:]
	return id, nil
}
