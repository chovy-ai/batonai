package kitexsuite

import (
	"errors"
	"fmt"
	"log/slog"
	"net"
	"testing"

	"github.com/cloudwego/kitex/pkg/kerrors"

	"github.com/chovy-ai/batonai/shared/errs"
)

func TestToBizError(t *testing.T) {
	t.Parallel()
	logger := slog.New(slog.DiscardHandler)
	ctx := t.Context()
	if err := toBizError(ctx, logger, nil); err != nil {
		t.Fatalf("nil became %v", err)
	}
	for _, tc := range []struct {
		name string
		in   error
		code int32
		msg  string
	}{
		{"coded error keeps its code", fmt.Errorf("load thing: %w", errs.ErrInvalidArgument.With("thing_id", "t1")), errs.ErrInvalidArgument.Code(), errs.ErrInvalidArgument.Error()},
		{"uncoded error hides details", errors.New("pq: relation does not exist"), errs.ErrInternal.Code(), errs.ErrInternal.Error()},
		{"business error passes through", kerrors.NewBizStatusError(1, "x"), 1, "x"},
	} {
		be, ok := kerrors.FromBizStatusError(toBizError(ctx, logger, tc.in))
		if !ok || be.BizStatusCode() != tc.code || be.BizMessage() != tc.msg {
			t.Errorf("%s: got %v", tc.name, be)
		}
	}
}

func TestDNSResolver(t *testing.T) {
	t.Parallel()
	if _, err := newDNSResolver("no-port"); err == nil {
		t.Fatal("address without port was accepted")
	}
	r, err := newDNSResolver("localhost:8888")
	if err != nil {
		t.Fatal(err)
	}
	result, err := r.Resolve(t.Context(), r.Target(t.Context(), nil))
	if err != nil {
		t.Fatal(err)
	}
	if len(result.Instances) == 0 || !result.Cacheable || result.CacheKey != "localhost:8888" {
		t.Fatalf("got %+v", result)
	}
	for _, in := range result.Instances {
		if _, port, err := net.SplitHostPort(in.Address().String()); err != nil || port != "8888" {
			t.Errorf("instance %s lost the port", in.Address())
		}
	}
}
