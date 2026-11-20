package envelope

import (
	"testing"

	daemonv1 "github.com/chovy-ai/batonai/shared/gen/batonai/daemon/v1"
)

func TestJSONCodecDecodesEitherFieldSpelling(t *testing.T) {
	t.Parallel()
	for _, data := range []string{
		`{"trace_id":"sample","unknown":1}`,
		`{"traceId":"sample","unknown":1}`,
	} {
		var message daemonv1.GetInfoResponse
		if err := jsonCodec("json").Unmarshal([]byte(data), &message); err != nil || message.GetTraceId() != "sample" {
			t.Fatalf("decode %s: %v, trace %q", data, err, message.GetTraceId())
		}
	}
}
