package daemonapi

import (
	"encoding/base64"
	"encoding/json"

	"google.golang.org/protobuf/proto"
	"google.golang.org/protobuf/types/known/structpb"
)

func decodeError(status, trace string, data []byte) *CallError {
	result := &CallError{Code: "unknown", Message: status, TraceID: trace}
	var wire wireError
	if err := json.Unmarshal(data, &wire); err != nil || wire.Message == "" {
		return result
	}
	result.Code, result.Message = wire.Code, wire.Message
	for _, detail := range wire.Details {
		if detail.Type != "google.protobuf.Struct" {
			continue
		}
		binary, err := base64.RawStdEncoding.DecodeString(detail.Value)
		if err != nil {
			continue
		}
		var metadata structpb.Struct
		if err := proto.Unmarshal(binary, &metadata); err == nil {
			result.Reason = metadata.GetFields()["reason"].GetStringValue()
			if id := metadata.GetFields()["trace_id"].GetStringValue(); id != "" {
				result.TraceID = id
			}
		}
	}
	return result
}
