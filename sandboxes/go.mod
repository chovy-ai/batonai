module github.com/chovy-ai/batonai/sandboxes

go 1.27.4

require (
	connectrpc.com/connect v1.21.1
	github.com/chovy-ai/batonai/shared v0.0.0
	github.com/gorilla/websocket v1.5.3
	google.golang.org/protobuf v1.36.12
)

replace github.com/chovy-ai/batonai/shared => ../shared
