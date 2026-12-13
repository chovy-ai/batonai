package process_test

import (
	"testing"
	"time"

	"github.com/chovy-ai/batonai/server/internal/core/modules/info/contract"
	"github.com/chovy-ai/batonai/server/internal/core/modules/info/internal/biz/process"
)

func TestGetReturnsSnapshot(t *testing.T) {
	t.Parallel()
	want := contract.Snapshot{Version: "v1.2.3", StartedAt: time.Date(2026, 12, 13, 8, 0, 0, 0, time.UTC)}
	if got := process.New(want).Get(); got != want {
		t.Fatalf("Get() = %+v, want %+v", got, want)
	}
}
