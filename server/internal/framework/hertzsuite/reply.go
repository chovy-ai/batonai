package hertzsuite

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"

	"github.com/cloudwego/hertz/pkg/app"
	"github.com/cloudwego/kitex/pkg/kerrors"
	"google.golang.org/protobuf/encoding/protojson"
	"google.golang.org/protobuf/proto"

	"github.com/chovy-ai/batonai/server/internal/framework/trace"
	"github.com/chovy-ai/batonai/shared/errs"
)

// envelope is the response body of every public endpoint (architecture §3.1).
type envelope struct {
	Code    int32           `json:"code"`
	Msg     string          `json:"msg"`
	TraceID string          `json:"trace_id"`
	Data    json.RawMessage `json:"data"`
}

var dataJSON = protojson.MarshalOptions{UseProtoNames: true, EmitUnpopulated: true}

func (s *Server) reply(ctx context.Context, c *app.RequestContext, resp proto.Message, err error) {
	env := envelope{Msg: "ok", TraceID: trace.ID(ctx)}
	if err == nil {
		env.Data, err = dataJSON.Marshal(resp)
	}
	if err != nil {
		env.Code, env.Msg = s.classify(ctx, err)
		env.Data = nil
	}
	body, marshalErr := json.Marshal(env)
	if marshalErr != nil {
		s.logger.ErrorContext(ctx, "encode response", "error", marshalErr, "trace_id", env.TraceID)
		c.AbortWithStatus(http.StatusInternalServerError)
		return
	}
	c.Data(http.StatusOK, "application/json; charset=utf-8", body)
}

// classify returns the code and message for err. Backend business errors were logged where they
// happened; gateway-side failures are logged here.
func (s *Server) classify(ctx context.Context, err error) (int32, string) {
	if be, ok := kerrors.FromBizStatusError(err); ok {
		return be.BizStatusCode(), be.BizMessage()
	}
	coded, ok := errs.Find(err)
	switch {
	case ok:
		s.logger.WarnContext(ctx, "request rejected", "error", err, "code", coded.Code(),
			"reason", coded.Reason(), "fields", coded.Fields(), "trace_id", trace.ID(ctx))
		return coded.Code(), coded.Error()
	case errors.Is(err, context.DeadlineExceeded) || errors.Is(err, kerrors.ErrRPCTimeout):
		coded = errs.ErrTimeout
	case errors.Is(err, context.Canceled):
		coded = errs.ErrCancelled
	case errors.Is(err, kerrors.ErrServiceDiscovery) || errors.Is(err, kerrors.ErrGetConnection) ||
		errors.Is(err, kerrors.ErrNoMoreInstance) || errors.Is(err, kerrors.ErrCircuitBreak) ||
		errors.Is(err, kerrors.ErrRemoteOrNetwork):
		coded = errs.ErrUnavailable
	default:
		coded = errs.ErrInternal
	}
	s.logger.ErrorContext(ctx, "request failed", "error", err, "code", coded.Code(), "trace_id", trace.ID(ctx))
	return coded.Code(), coded.Error()
}
