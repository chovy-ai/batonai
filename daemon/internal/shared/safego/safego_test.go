package safego

import (
	"errors"
	"strings"
	"testing"
)

func TestRecoveredKeepsPanicValue(t *testing.T) {
	t.Parallel()
	sentinel := errors.New("sentinel")
	if err := Recovered(sentinel); !errors.Is(err, sentinel) || len(err.Stack) == 0 {
		t.Fatalf("error panic not preserved: %v", err)
	}
	if err := Recovered("disk vanished"); !strings.Contains(err.Error(), "disk vanished") || len(err.Stack) == 0 {
		t.Fatalf("non-error panic value lost: %v", err)
	}
}
