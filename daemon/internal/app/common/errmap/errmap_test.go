package errmap

import (
	"context"
	"errors"
	"fmt"
	"testing"

	"github.com/chovy-ai/batonai/daemon/internal/biz/example"
	"github.com/chovy-ai/batonai/daemon/internal/infra/store/sqlite"
	"github.com/chovy-ai/batonai/shared/errs"
)

func TestClassify(t *testing.T) {
	t.Parallel()
	outer := example.ErrNotFound.With("id", "example")
	for _, tc := range []struct {
		err  error
		want *errs.Error
	}{
		{fmt.Errorf("read record: %w: %w", outer, context.Canceled), outer},
		{fmt.Errorf("save record: %w", sqlite.ErrBusy), sqlite.ErrBusy},
		{fmt.Errorf("call: %w", context.DeadlineExceeded), errs.ErrTimeout},
		{fmt.Errorf("call: %w", context.Canceled), errs.ErrCancelled},
		{errors.New("unexpected"), errs.ErrInternal},
	} {
		if got := Classify(tc.err); got != tc.want {
			t.Errorf("classify(%v) = %d; want %d", tc.err, got.Code(), tc.want.Code())
		}
	}
}
