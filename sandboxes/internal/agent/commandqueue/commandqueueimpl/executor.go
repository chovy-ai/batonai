package commandqueueimpl

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"

	"connectrpc.com/connect"
	"google.golang.org/protobuf/encoding/protojson"
	"google.golang.org/protobuf/proto"

	"github.com/chovy-ai/batonai/sandboxes/internal/agent/commandqueue"
	"github.com/chovy-ai/batonai/sandboxes/internal/agent/daemonprocess"
	executorv1 "github.com/chovy-ai/batonai/shared/gen/batonai/executor/v1"
	"github.com/chovy-ai/batonai/shared/gen/batonai/executor/v1/executorv1connect"
)

// InstanceProvider supplies the running executor instance, or nil.
type InstanceProvider interface {
	Current() *daemonprocess.Instance
}

// Executor runs commands against the local executor's ExecutorService (socket pair, instance token).
type Executor struct {
	provider InstanceProvider
}

var _ commandqueue.Executor = (*Executor)(nil)

// NewExecutor constructs the executor runner.
func NewExecutor(provider InstanceProvider) *Executor {
	return &Executor{provider: provider}
}

// InstanceID returns the running executor instance id, or "".
func (e *Executor) InstanceID() string {
	if inst := e.provider.Current(); inst != nil {
		return inst.InstanceID
	}
	return ""
}

// maxReplyBytes bounds one reply from the executor. It runs as the agent user, so its replies are
// external input (architecture §9.11.10); command replies carry little more than a status.
const maxReplyBytes = 1 << 20

type replyEnvelope interface {
	GetCode() int32
	GetMsg() string
}

// Run decodes the payload into the executor request(s) for cmd.Kind and calls the executor.
func (e *Executor) Run(ctx context.Context, cmd *commandqueue.Command) error {
	inst := e.provider.Current()
	if inst == nil {
		return commandqueue.ErrExecutorUnavailable
	}
	client := executorv1connect.NewExecutorServiceClient(inst.HTTPClient, inst.BaseURL, connect.WithReadMaxBytes(maxReplyBytes))
	run := &call{ctx: ctx, client: client, token: inst.Token, native: cmd.NativeSessionID}
	switch cmd.Kind {
	case commandqueue.KindTurn:
		return run.turn(cmd.Payload)
	case commandqueue.KindSteer:
		req := &executorv1.SteerRequest{}
		return run.unary(cmd.Payload, req, func() { req.NativeSessionId = run.native }, func() (replyEnvelope, error) {
			return msgOf(client.Steer(ctx, authed(req, run.token)))
		})
	case commandqueue.KindRespond:
		req := &executorv1.RespondRequest{}
		return run.unary(cmd.Payload, req, func() { req.NativeSessionId = run.native }, func() (replyEnvelope, error) {
			return msgOf(client.Respond(ctx, authed(req, run.token)))
		})
	case commandqueue.KindInterrupt:
		req := &executorv1.InterruptRequest{}
		return run.unary(cmd.Payload, req, func() { req.NativeSessionId = run.native }, func() (replyEnvelope, error) {
			return msgOf(client.Interrupt(ctx, authed(req, run.token)))
		})
	case commandqueue.KindSetPermissionMode:
		req := &executorv1.SetPermissionModeRequest{}
		return run.unary(cmd.Payload, req, func() { req.NativeSessionId = run.native }, func() (replyEnvelope, error) {
			return msgOf(client.SetPermissionMode(ctx, authed(req, run.token)))
		})
	case commandqueue.KindStopBackgroundTasks:
		req := &executorv1.StopBackgroundTasksRequest{}
		return run.unary(cmd.Payload, req, func() { req.NativeSessionId = run.native }, func() (replyEnvelope, error) {
			return msgOf(client.StopBackgroundTasks(ctx, authed(req, run.token)))
		})
	case commandqueue.KindClose:
		req := &executorv1.CloseRequest{}
		return run.unary(cmd.Payload, req, func() { req.NativeSessionId = run.native }, func() (replyEnvelope, error) {
			return msgOf(client.Close(ctx, authed(req, run.token)))
		})
	default:
		return fmt.Errorf("run command: unknown kind %q", cmd.Kind)
	}
}

type call struct {
	ctx    context.Context
	client executorv1connect.ExecutorServiceClient
	token  string
	native string
}

// turn runs Open (idempotent) then Send (deduplicated by turn_id).
func (c *call) turn(payload string) error {
	var parts struct {
		Open json.RawMessage `json:"open"`
		Send json.RawMessage `json:"send"`
	}
	if err := json.Unmarshal([]byte(payload), &parts); err != nil {
		return fmt.Errorf("decode turn payload: %w", err)
	}
	open := &executorv1.OpenRequest{}
	if err := c.unaryRaw(parts.Open, open, func() { open.NativeSessionId = c.native }, func() (replyEnvelope, error) {
		return msgOf(c.client.Open(c.ctx, authed(open, c.token)))
	}); err != nil {
		return err
	}
	send := &executorv1.SendRequest{}
	return c.unaryRaw(parts.Send, send, func() { send.NativeSessionId = c.native }, func() (replyEnvelope, error) {
		return msgOf(c.client.Send(c.ctx, authed(send, c.token)))
	})
}

func (c *call) unary(payload string, req proto.Message, bind func(), invoke func() (replyEnvelope, error)) error {
	return c.unaryRaw([]byte(payload), req, bind, invoke)
}

func (c *call) unaryRaw(payload []byte, req proto.Message, bind func(), invoke func() (replyEnvelope, error)) error {
	if len(payload) > 0 {
		if err := (protojson.UnmarshalOptions{DiscardUnknown: true}).Unmarshal(payload, req); err != nil {
			return fmt.Errorf("decode %T: %w", req, err)
		}
	}
	bind()
	res, err := invoke()
	if err != nil {
		return fmt.Errorf("call executor: %w: %w", commandqueue.ErrExecutorUnavailable, err)
	}
	if res.GetCode() != 0 {
		return &commandqueue.RejectedError{Code: int64(res.GetCode()), Msg: res.GetMsg()}
	}
	return nil
}

// authed wraps msg in a Connect request carrying the executor instance token.
func authed[T any](msg *T, token string) *connect.Request[T] {
	req := connect.NewRequest(msg)
	req.Header().Set("Authorization", "Bearer "+token)
	return req
}

func msgOf[T any](res *connect.Response[T], err error) (replyEnvelope, error) {
	if err != nil {
		return nil, err
	}
	env, ok := any(res.Msg).(replyEnvelope)
	if !ok {
		return nil, errors.New("executor reply has no envelope")
	}
	return env, nil
}
