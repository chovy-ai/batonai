module github.com/chovy-ai/batonai/shared

go 1.27.4

require (
	connectrpc.com/connect v1.21.1
	github.com/goforj/wire v1.3.1
	google.golang.org/protobuf v1.36.12
)

tool (
	connectrpc.com/connect/cmd/protoc-gen-connect-go
	google.golang.org/protobuf/cmd/protoc-gen-go
)
