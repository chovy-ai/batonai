package errmap

import (
	"context"
	"errors"
	"fmt"
	"testing"

	"connectrpc.com/connect"

	"github.com/chovy-ai/batonai/daemon/internal/biz/example"
	"github.com/chovy-ai/batonai/daemon/internal/infra/store/sqlite"
)

func TestClassify(t *testing.T) {
	t.Parallel()
	for _, tc := range []struct {
		err    error
		code   connect.Code
		reason string
	}{
		{fmt.Errorf("read record: %w", example.ErrNotFound), connect.CodeNotFound, "example_not_found"},
		{fmt.Errorf("save record: %w", sqlite.ErrBusy), connect.CodeUnavailable, "database_busy"},
		{fmt.Errorf("call: %w", context.DeadlineExceeded), connect.CodeDeadlineExceeded, "request_deadline_exceeded"},
		{fmt.Errorf("call: %w", context.Canceled), connect.CodeCanceled, "request_canceled"},
		{errors.New("unexpected"), connect.CodeInternal, "internal"},
	} {
		if code, reason := classify(tc.err); code != tc.code || reason != tc.reason {
			t.Errorf("classify(%v) = %s, %s; want %s, %s", tc.err, code, reason, tc.code, tc.reason)
		}
	}
}
