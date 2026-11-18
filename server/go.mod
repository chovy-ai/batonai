module github.com/chovy-ai/batonai/server

go 1.27.4

require (
	github.com/fsnotify/fsnotify v1.10.1 // indirect
	github.com/goforj/wire v1.3.1 // indirect
	github.com/google/subcommands v1.2.0 // indirect
	github.com/pmezard/go-difflib v1.0.0 // indirect
	go.uber.org/mock v0.6.0 // indirect
	golang.org/x/mod v0.40.0 // indirect
	golang.org/x/sync v0.22.0 // indirect
	golang.org/x/sys v0.47.0 // indirect
	golang.org/x/tools v0.49.0 // indirect
)

tool (
	github.com/goforj/wire/cmd/wire
	go.uber.org/mock/mockgen
)
