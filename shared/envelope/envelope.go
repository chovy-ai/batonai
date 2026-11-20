// Package envelope implements the wire format shared by daemon and server unary RPCs.
package envelope

import (
	"google.golang.org/protobuf/proto"
	"google.golang.org/protobuf/reflect/protoreflect"
)

// TraceHeader identifies the request trace in HTTP metadata.
const TraceHeader = "X-Trace-Id"

// Fill writes the common fields of a response and clears its data on failure.
// The response message must implement the envelope schema.
func Fill(message proto.Message, code int32, msg, traceID string) {
	response := message.ProtoReflect()
	fields := response.Descriptor().Fields()
	response.Set(fields.ByNumber(1), protoreflect.ValueOfInt32(code))
	response.Set(fields.ByNumber(2), protoreflect.ValueOfString(msg))
	response.Set(fields.ByNumber(3), protoreflect.ValueOfString(traceID))
	if code != 0 {
		response.Clear(fields.ByNumber(4))
	}
}
