package errs_test

import (
	"errors"
	"fmt"
	"reflect"
	"strings"
	"testing"

	"github.com/chovy-ai/batonai/shared/errs"
)

func TestErrorIdentity(t *testing.T) {
	t.Parallel()
	occurrence := errs.ErrInvalidArgument.With("id", "record")
	for _, err := range []error{
		errs.ErrInvalidArgument,
		fmt.Errorf("read: %w", errs.ErrInvalidArgument),
		fmt.Errorf("read: %w", occurrence),
	} {
		if !errors.Is(err, errs.ErrInvalidArgument) || errors.Is(err, errs.ErrInternal) {
			t.Fatalf("unexpected identity for %v", err)
		}
	}
	coded, ok := errs.Find(fmt.Errorf("read: %w: %w", occurrence, errs.ErrInternal))
	if !ok || coded != occurrence {
		t.Fatalf("Find = %v, %t", coded, ok)
	}
	if found, ok := errs.Find(errors.New("plain error")); found != nil || ok {
		t.Fatal("plain error has a code")
	}
	if occurrence.Source() != "shared/errs" || !strings.Contains(occurrence.At(), "error_test.go:") {
		t.Fatalf("source = %q, at = %q", occurrence.Source(), occurrence.At())
	}
	fields := occurrence.Fields()
	if !reflect.DeepEqual(fields, []any{"id", "record"}) {
		t.Fatalf("fields = %v", fields)
	}
	fields[1] = "modified"
	if occurrence.Fields()[1] != "record" || errs.ErrInvalidArgument.At() != "" || len(errs.ErrInvalidArgument.Fields()) != 0 {
		t.Fatal("sentinel or occurrence was mutated")
	}
}
