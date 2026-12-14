package daemonapi

import (
	"encoding/json"
	"net/http"

	"github.com/chovy-ai/batonai/shared/errs"
)

// CallError is a failure reported by the daemon, either in an envelope or at the HTTP boundary.
type CallError struct {
	Code    int32  `json:"code"`
	Message string `json:"msg"`
	TraceID string `json:"trace_id"`
}

func (e *CallError) Error() string { return e.Message }

func decodeError(status int, statusLine, traceID string, data []byte) *CallError {
	msg := statusLine
	var wire struct{ Message string }
	if err := json.Unmarshal(data, &wire); err == nil && wire.Message != "" {
		msg = wire.Message
	}
	return &CallError{Code: statusCode(status).Code(), Message: msg, TraceID: traceID}
}

func statusCode(status int) *errs.Error {
	switch status {
	case http.StatusBadRequest:
		return errs.ErrInvalidArgument
	case http.StatusUnauthorized:
		return errs.ErrUnauthenticated
	case http.StatusForbidden:
		return errs.ErrForbidden
	case http.StatusNotFound, http.StatusNotImplemented:
		return errs.ErrMethodNotFound
	case http.StatusRequestTimeout:
		return errs.ErrTimeout
	case http.StatusTooManyRequests, http.StatusBadGateway, http.StatusServiceUnavailable, http.StatusGatewayTimeout:
		return errs.ErrUnavailable
	default:
		return errs.ErrInternal
	}
}
