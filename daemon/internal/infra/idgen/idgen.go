// Package idgen supplies ordered, unique identifiers to daemon modules.
package idgen

import (
	"fmt"

	"github.com/google/uuid"
)

// Generator creates an ID or returns an entropy failure.
type Generator interface{ New() (uuid.UUID, error) }

// UUIDv7 generates IDs ordered within the process.
type UUIDv7 struct{}

// New creates a UUIDv7.
func (UUIDv7) New() (uuid.UUID, error) {
	id, err := uuid.NewV7()
	if err != nil {
		return uuid.Nil, fmt.Errorf("generate UUIDv7: %w", err)
	}
	return id, nil
}
