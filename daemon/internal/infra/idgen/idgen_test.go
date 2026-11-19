package idgen

import (
	"errors"
	"testing"

	"github.com/google/uuid"
)

func TestSequence(t *testing.T) {
	t.Parallel()
	first, second := uuid.MustParse("00000000-0000-7000-8000-000000000001"), uuid.MustParse("00000000-0000-7000-8000-000000000002")
	s := NewSequence(first, second)
	for _, want := range []uuid.UUID{first, second} {
		if got, err := s.New(); err != nil || got != want {
			t.Fatalf("New() = %v, %v; want %v", got, err, want)
		}
	}
	if _, err := s.New(); !errors.Is(err, ErrExhausted) {
		t.Fatalf("want ErrExhausted, got %v", err)
	}
}
