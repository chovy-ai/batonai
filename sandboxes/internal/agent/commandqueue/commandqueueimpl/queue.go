package commandqueueimpl

import (
	"context"
	"errors"
	"log/slog"
	"strings"
	"sync"
	"sync/atomic"
	"time"

	"connectrpc.com/connect"

	"github.com/chovy-ai/batonai/sandboxes/internal/agent/commandqueue"
	"github.com/chovy-ai/batonai/sandboxes/internal/runtime"
	"github.com/chovy-ai/batonai/shared/envelope"
	"github.com/chovy-ai/batonai/shared/errs"
	agentsandboxv1 "github.com/chovy-ai/batonai/shared/gen/batonai/sandbox/agent/v1"
	"github.com/chovy-ai/batonai/shared/gen/batonai/sandbox/agent/v1/agentsandboxv1connect"
)

// Defaults for Options (C22, 7.2).
const (
	DefaultPullInterval  = 30 * time.Second
	DefaultRetryInterval = 2 * time.Second
	DefaultRetention     = 7 * 24 * time.Hour
	pullBatch            = 100
	headBatch            = 100
	purgeInterval        = time.Hour
)

// Options tunes the queue's timing.
type Options struct {
	PullInterval  time.Duration
	RetryInterval time.Duration
	Retention     time.Duration
	Now           func() time.Time
}

// Queue implements commandqueue.Queue over a SQLite Store.
type Queue struct {
	store    *Store
	server   commandqueue.ServerClient
	executor commandqueue.Executor
	logger   *slog.Logger
	opts     Options

	draining atomic.Bool

	wake           chan struct{}
	pull           chan struct{}
	registered     chan struct{}
	registeredOnce sync.Once
	mu             sync.Mutex
	cancel         context.CancelFunc
	wg             sync.WaitGroup
	closeOnce      sync.Once
}

var (
	_ commandqueue.Queue                               = (*Queue)(nil)
	_ agentsandboxv1connect.AgentCommandServiceHandler = (*Queue)(nil)
)

// New constructs a queue; Start begins pulling and running.
func New(store *Store, server commandqueue.ServerClient, executor commandqueue.Executor, opts Options, logger *slog.Logger) *Queue {
	if logger == nil {
		logger = slog.New(slog.DiscardHandler)
	}
	if opts.PullInterval <= 0 {
		opts.PullInterval = DefaultPullInterval
	}
	if opts.RetryInterval <= 0 {
		opts.RetryInterval = DefaultRetryInterval
	}
	if opts.Retention <= 0 {
		opts.Retention = DefaultRetention
	}
	if opts.Now == nil {
		opts.Now = time.Now
	}
	return &Queue{
		store:      store,
		server:     server,
		executor:   executor,
		logger:     logger.With("module", "commandqueue"),
		opts:       opts,
		wake:       make(chan struct{}, 1),
		pull:       make(chan struct{}, 1),
		registered: make(chan struct{}),
	}
}

// Route mounts AgentCommandService behind the sandbox control key. Storing does not need the
// executor, so the route is served before the sandbox is ready.
func (q *Queue) Route() runtime.Route {
	path, handler := agentsandboxv1connect.NewAgentCommandServiceHandler(q, envelope.JSONCodec())
	return runtime.Route{Pattern: path, Handler: handler, RequireReady: false}
}

// DeliverCommands stores pushed commands and returns the ids now in the local queue (C22).
func (q *Queue) DeliverCommands(
	ctx context.Context,
	req *connect.Request[agentsandboxv1.DeliverCommandsRequest],
) (*connect.Response[agentsandboxv1.DeliverCommandsResponse], error) {
	in := req.Msg.GetCommands()
	cmds := make([]commandqueue.Command, 0, len(in))
	for _, c := range in {
		cmds = append(cmds, commandqueue.Command{
			ID: c.GetId(), ConversationID: c.GetConversationId(), Seq: c.GetSeq(), Kind: c.GetKind(),
			TurnID: c.GetTurnId(), NativeSessionID: c.GetNativeSessionId(), Payload: c.GetPayload(),
		})
	}
	traceID := strings.TrimSpace(req.Header().Get(envelope.TraceHeader))
	res := &agentsandboxv1.DeliverCommandsResponse{}
	ids, err := q.Store(ctx, cmds)
	if err != nil {
		q.logger.ErrorContext(ctx, "store pushed commands failed", "error", err, "trace_id", traceID)
		envelope.Fill(res, errs.ErrInternal.Code(), errs.ErrInternal.Error(), traceID)
		return connect.NewResponse(res), nil
	}
	res.Data = &agentsandboxv1.DeliverCommandsData{StoredIds: ids}
	envelope.Fill(res, 0, "ok", traceID)
	return connect.NewResponse(res), nil
}

// Store saves commands and wakes the worker.
func (q *Queue) Store(ctx context.Context, cmds []commandqueue.Command) ([]string, error) {
	ids, err := q.store.Insert(ctx, cmds, q.opts.Now())
	if err != nil {
		return nil, err
	}
	if len(ids) > 0 {
		signal(q.wake)
	}
	return ids, nil
}

// Start runs the pull loop (start, executor ready, every PullInterval) and the worker.
func (q *Queue) Start(ctx context.Context) {
	q.mu.Lock()
	defer q.mu.Unlock()
	if q.cancel != nil {
		return
	}
	ctx, cancel := context.WithCancel(context.WithoutCancel(ctx))
	q.cancel = cancel
	q.wg.Add(2)
	go q.pullLoop(ctx)
	go q.workLoop(ctx)
	signal(q.pull)
}

// MarkRegistered lets the loops run; until then pushed commands are stored but nothing is pulled
// or run (C27).
func (q *Queue) MarkRegistered() {
	q.registeredOnce.Do(func() {
		close(q.registered)
		signal(q.wake)
	})
}

// NotifyExecutorReady pulls again and resumes queued work after the executor (re)starts.
func (q *Queue) NotifyExecutorReady() {
	signal(q.pull)
	signal(q.wake)
}

// SetDraining stops claiming new turns; control commands keep running.
func (q *Queue) SetDraining(draining bool) {
	q.draining.Store(draining)
	if !draining {
		signal(q.wake)
	}
}

// Stop ends the loops and closes the store; safe to call more than once or before Start.
func (q *Queue) Stop() {
	q.mu.Lock()
	cancel := q.cancel
	q.cancel = nil
	q.mu.Unlock()
	if cancel != nil {
		cancel()
		q.wg.Wait()
	}
	q.closeOnce.Do(func() {
		if err := q.store.Close(); err != nil {
			q.logger.Warn("close command queue failed", "error", err)
		}
	})
}

// RunOnce runs each conversation's queued commands in seq order until one has to wait. Commands
// of different conversations do not block each other.
func (q *Queue) RunOnce(ctx context.Context) {
	for ctx.Err() == nil {
		heads, err := q.store.Heads(ctx, headBatch)
		if err != nil {
			q.logger.ErrorContext(ctx, "load queued commands failed", "error", err)
			return
		}
		progressed := false
		for i := range heads {
			if q.process(ctx, &heads[i]) {
				progressed = true
			}
		}
		if !progressed {
			return
		}
	}
}

func (q *Queue) pullLoop(ctx context.Context) {
	defer q.wg.Done()
	if !q.waitRegistered(ctx) {
		return
	}
	ticker := time.NewTicker(q.opts.PullInterval)
	defer ticker.Stop()
	for {
		select {
		case <-ctx.Done():
			return
		case <-ticker.C:
		case <-q.pull:
		}
		q.pullOnce(ctx)
	}
}

// pullOnce pulls until the server has no more pending commands, storing and acking each batch.
func (q *Queue) pullOnce(ctx context.Context) {
	for ctx.Err() == nil {
		cmds, err := q.server.Pull(ctx, pullBatch)
		if err != nil {
			q.logger.WarnContext(ctx, "pull commands failed", "error", err)
			return
		}
		if len(cmds) == 0 {
			return
		}
		ids, err := q.Store(ctx, cmds)
		if err != nil {
			q.logger.ErrorContext(ctx, "store pulled commands failed", "error", err)
			return
		}
		// A lost ack only means the same commands are pulled again and deduplicated.
		if err := q.server.Ack(ctx, ids); err != nil {
			q.logger.WarnContext(ctx, "ack commands failed", "error", err)
			return
		}
		if len(cmds) < pullBatch {
			return
		}
	}
}

func (q *Queue) workLoop(ctx context.Context) {
	defer q.wg.Done()
	if !q.waitRegistered(ctx) {
		return
	}
	retry := time.NewTicker(q.opts.RetryInterval)
	defer retry.Stop()
	lastPurge := q.opts.Now()
	for {
		select {
		case <-ctx.Done():
			return
		case <-q.wake:
		case <-retry.C:
		}
		q.RunOnce(ctx)
		if now := q.opts.Now(); now.Sub(lastPurge) >= purgeInterval {
			lastPurge = now
			if _, err := q.store.PurgeFinished(ctx, now.Add(-q.opts.Retention)); err != nil {
				q.logger.WarnContext(ctx, "purge finished commands failed", "error", err)
			}
		}
	}
}

// process runs one command and reports whether it finished (false: retry later).
func (q *Queue) process(ctx context.Context, cmd *commandqueue.Command) bool {
	log := q.logger.With("command_id", cmd.ID, "conversation_id", cmd.ConversationID, "seq", cmd.Seq, "kind", cmd.Kind)
	instanceID := q.executor.InstanceID()
	if instanceID == "" {
		return false
	}
	if cmd.Kind == commandqueue.KindTurn {
		if q.draining.Load() {
			return false
		}
		result, err := q.server.Claim(ctx, cmd.ID, instanceID)
		if err != nil {
			log.WarnContext(ctx, "claim turn command failed", "error", err)
			return false
		}
		if result != commandqueue.ClaimExecute {
			return q.finish(ctx, cmd, statusDropped, "claim "+result)
		}
	}
	err := q.executor.Run(ctx, cmd)
	switch {
	case err == nil:
		return q.finish(ctx, cmd, statusDone, "")
	case errors.Is(err, commandqueue.ErrExecutorUnavailable):
		log.WarnContext(ctx, "executor unavailable; command stays queued", "error", err)
		return false
	}
	log.WarnContext(ctx, "command failed", "error", err)
	if cmd.Kind == commandqueue.KindTurn {
		code, msg := int64(0), err.Error()
		if rejected, ok := errors.AsType[*commandqueue.RejectedError](err); ok {
			code, msg = rejected.Code, rejected.Msg
		}
		// No execution event will come for this turn; the server ends it. On error the command
		// stays queued: the next claim (same instance, turn still running) retries the report.
		if failErr := q.server.Fail(ctx, cmd.ID, code, msg); failErr != nil {
			log.WarnContext(ctx, "report turn failure failed", "error", failErr)
			return false
		}
	}
	return q.finish(ctx, cmd, statusFailed, err.Error())
}

func (q *Queue) finish(ctx context.Context, cmd *commandqueue.Command, status, errMsg string) bool {
	if err := q.store.Finish(ctx, cmd.ID, status, errMsg, q.opts.Now()); err != nil {
		q.logger.ErrorContext(ctx, "record command result failed", "command_id", cmd.ID, "error", err)
		return false
	}
	return true
}

func (q *Queue) waitRegistered(ctx context.Context) bool {
	select {
	case <-ctx.Done():
		return false
	case <-q.registered:
		return true
	}
}

func signal(ch chan struct{}) {
	select {
	case ch <- struct{}{}:
	default:
	}
}
