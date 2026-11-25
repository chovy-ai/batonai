package reply

import (
	"encoding/json"
	"fmt"
	"net/http"

	"github.com/chovy-ai/batonai/daemon/internal/shared/rpc/errmap"
	"github.com/chovy-ai/batonai/daemon/internal/shared/trace"
)

type httpEnvelope struct {
	Code    int32  `json:"code"`
	Msg     string `json:"msg"`
	TraceID string `json:"trace_id"`
	Data    any    `json:"data,omitempty"`
}

// HTTP writes the same business envelope as a Connect response.
func HTTP(w http.ResponseWriter, r *http.Request, status int, data any, err error) error {
	ctx := r.Context()
	body := httpEnvelope{Msg: "ok", TraceID: trace.ID(ctx), Data: data}
	if err != nil {
		coded := errmap.Classify(err)
		body.Code, body.Msg, body.Data = coded.Code(), coded.Error(), nil
		if result, ok := ctx.Value(resultKey{}).(*Result); ok {
			result.Err, result.Coded = err, coded
		}
	}
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	if err := json.NewEncoder(w).Encode(body); err != nil {
		return fmt.Errorf("encode HTTP envelope: %w", err)
	}
	return nil
}
