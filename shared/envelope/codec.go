package envelope

import (
	"fmt"

	"connectrpc.com/connect"
	"google.golang.org/protobuf/encoding/protojson"
	"google.golang.org/protobuf/proto"
)

// JSONCodec installs the envelope's JSON representation for both Connect JSON content types.
func JSONCodec() connect.HandlerOption {
	return connect.WithHandlerOptions(
		connect.WithCodec(jsonCodec("json")),
		connect.WithCodec(jsonCodec("json; charset=utf-8")),
	)
}

type jsonCodec string

func (c jsonCodec) Name() string { return string(c) }

func (c jsonCodec) Marshal(value any) ([]byte, error) {
	message, ok := value.(proto.Message)
	if !ok {
		return nil, fmt.Errorf("encode Connect JSON: expected proto.Message, got %T", value)
	}
	data, err := (protojson.MarshalOptions{EmitUnpopulated: true, UseProtoNames: true}).Marshal(message)
	if err != nil {
		return nil, fmt.Errorf("encode Connect JSON: %w", err)
	}
	return data, nil
}

func (c jsonCodec) Unmarshal(data []byte, value any) error {
	message, ok := value.(proto.Message)
	if !ok {
		return fmt.Errorf("decode Connect JSON: expected proto.Message, got %T", value)
	}
	if err := (protojson.UnmarshalOptions{DiscardUnknown: true}).Unmarshal(data, message); err != nil {
		return fmt.Errorf("decode Connect JSON: %w", err)
	}
	return nil
}
