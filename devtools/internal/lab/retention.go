package lab

import (
	"context"
	"errors"
	"fmt"
	"io/fs"
	"os"
	"path/filepath"
	"slices"
	"time"

	"connectrpc.com/connect"

	labv1 "github.com/chovy-ai/batonai/shared/gen/batonai/lab/v1"
	"github.com/chovy-ai/batonai/shared/handshake"
)

// CollectGarbage applies the requested retention thresholds immediately.
func (s *Service) CollectGarbage(ctx context.Context, _ *connect.Request[labv1.CollectGarbageRequest]) (*connect.Response[labv1.CollectGarbageResponse], error) {
	removed, err := s.collect(ctx, time.Now())
	if err != nil {
		return nil, rpcError(connect.CodeInternal, err)
	}
	return connect.NewResponse(&labv1.CollectGarbageResponse{Removed: removed}), nil
}

func (s *Service) collectPeriodically(ctx context.Context) {
	timer := time.NewTicker(time.Second)
	defer timer.Stop()
	for {
		select {
		case <-ctx.Done():
			return
		case now := <-timer.C:
			if _, err := s.collect(ctx, now); err != nil {
				s.logger.WarnContext(ctx, "collect instance data failed", "error", err)
			}
		}
	}
}

func (s *Service) collect(ctx context.Context, now time.Time) ([]string, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	var inactive []*instance
	var failure error
	for _, value := range s.instances {
		if value.Permanent {
			continue
		}
		if value.process == nil {
			inactive = append(inactive, value)
			continue
		}
		if !value.requested && !now.Before(value.expires) {
			value.expired, value.requested, value.keep = true, true, true
			go s.stopWithinBudget(context.WithoutCancel(ctx), value.ID, value.process)
		}
	}
	slices.SortFunc(inactive, func(a, b *instance) int { return a.Finished.Compare(b.Finished) })
	removed, err := s.trim(inactive, now)
	return removed, errors.Join(failure, err)
}

func (s *Service) stopWithinBudget(ctx context.Context, id string, child interface{ Stop(context.Context) error }) {
	ctx, cancel := context.WithTimeout(ctx, handshake.ExitBudget)
	defer cancel()
	if err := child.Stop(ctx); err != nil {
		s.logger.WarnContext(ctx, "stop instance failed", "instance_id", id, "error", err)
	}
}

func (s *Service) trim(inactive []*instance, now time.Time) ([]string, error) {
	const limitBytes = 5 * 1024 * 1024 * 1024
	const limitCount = 20
	var total int64
	sizes := make(map[string]int64, len(inactive))
	var failure error
	for _, value := range inactive {
		size, err := directorySize(value.Home)
		if err != nil {
			failure = errors.Join(failure, err)
		}
		sizes[value.ID] = size
		total += size
	}
	var removed []string
	for index, value := range inactive {
		if now.Sub(value.Finished) <= 24*time.Hour && len(inactive)-index <= limitCount && total <= limitBytes {
			break
		}
		if err := s.remove(value); err != nil {
			failure = errors.Join(failure, err)
			continue
		}
		total -= sizes[value.ID]
		removed = append(removed, value.ID)
	}
	return removed, failure
}

func directorySize(dir string) (int64, error) {
	var size int64
	err := filepath.WalkDir(dir, func(_ string, entry fs.DirEntry, err error) error {
		if errors.Is(err, os.ErrNotExist) {
			return nil
		}
		if err != nil {
			return err
		}
		if !entry.Type().IsRegular() {
			return nil
		}
		info, err := entry.Info()
		if err != nil {
			return fmt.Errorf("read retained file size: %w", err)
		}
		size += info.Size()
		return nil
	})
	if err != nil {
		return 0, fmt.Errorf("count retained evidence bytes: %w", err)
	}
	return size, nil
}
