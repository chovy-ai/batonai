module github.com/chovy-ai/batonai/daemon

go 1.27.4

require (
	connectrpc.com/connect v1.21.1
	connectrpc.com/cors v0.1.0
	github.com/chovy-ai/batonai/shared v0.0.0
	github.com/goforj/wire v1.3.1
	github.com/gorilla/websocket v1.5.3
	go.uber.org/mock v0.6.0
	google.golang.org/protobuf v1.36.12
)

require (
	github.com/fsnotify/fsnotify v1.10.1 // indirect
	github.com/google/subcommands v1.2.0 // indirect
	github.com/pmezard/go-difflib v1.0.0 // indirect
	golang.org/x/mod v0.40.0 // indirect
	golang.org/x/sync v0.22.0 // indirect
	golang.org/x/sys v0.47.0 // indirect
	golang.org/x/tools v0.49.0 // indirect
)

tool (
	github.com/goforj/wire/cmd/wire
	go.uber.org/mock/mockgen
)

replace github.com/chovy-ai/batonai/shared => ../shared
