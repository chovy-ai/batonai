module github.com/chovy-ai/batonai/server

go 1.27.4

require (
	connectrpc.com/connect v1.21.1
	github.com/chovy-ai/batonai/shared v0.0.0
	github.com/goforj/wire v1.3.1
	go.uber.org/mock v0.6.0
	google.golang.org/protobuf v1.36.12
)

require (
	github.com/bytedance/gopkg v0.1.4 // indirect
	github.com/cloudwego/gopkg v0.2.1 // indirect
	github.com/cloudwego/hertz v0.10.6 // indirect
	github.com/cloudwego/kitex v0.16.4 // indirect
	github.com/cloudwego/prutal v0.1.3 // indirect
	github.com/cloudwego/thriftgo v0.4.5 // indirect
	github.com/dlclark/regexp2 v1.11.0 // indirect
	github.com/fsnotify/fsnotify v1.10.1 // indirect
	github.com/google/subcommands v1.2.0 // indirect
	github.com/pmezard/go-difflib v1.0.0 // indirect
	golang.org/x/mod v0.40.0 // indirect
	golang.org/x/sync v0.22.0 // indirect
	golang.org/x/sys v0.47.0 // indirect
	golang.org/x/text v0.40.0 // indirect
	golang.org/x/tools v0.49.0 // indirect
	google.golang.org/genproto/googleapis/api v0.0.0-20261208174415-ec42e8b014cb // indirect
	gopkg.in/yaml.v3 v3.0.1 // indirect
)

tool (
	github.com/cloudwego/kitex/tool/cmd/kitex
	github.com/goforj/wire/cmd/wire
	go.uber.org/mock/mockgen
)

replace github.com/chovy-ai/batonai/shared => ../shared
