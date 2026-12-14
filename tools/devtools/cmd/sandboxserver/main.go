// Command sandboxserver runs a local fake server and control CLI for verifying BatonAI sandboxes (§9.11.12).
package main

import (
	"context"
	"encoding/json"
	"flag"
	"fmt"
	"io"
	"log/slog"
	"os"
	"os/signal"
	"syscall"

	"github.com/chovy-ai/batonai/devtools/internal/sandboxserver"
)

func main() { os.Exit(run(os.Args[1:])) }

func run(args []string) int {
	if len(args) == 0 {
		return runServe(nil)
	}
	switch args[0] {
	case "serve":
		return runServe(args[1:])
	case "status", "drain", "shutdown":
		return runControl(args[0], args[1:])
	default:
		return runServe(args)
	}
}

func runServe(args []string) int {
	flags := flag.NewFlagSet("sandboxserver serve", flag.ContinueOnError)
	flags.SetOutput(io.Discard)
	var (
		listen    string
		token     string
		sandboxID string
	)
	flags.StringVar(&listen, "listen", "127.0.0.1:0", "listen address")
	flags.StringVar(&token, "token", "", "expected BATONAI_SANDBOX_TOKEN (empty disables auth)")
	flags.StringVar(&sandboxID, "sandbox-id", "sbx-local-1", "sandbox_id returned on Register")
	if err := flags.Parse(args); err != nil {
		fmt.Fprintln(os.Stderr, err)
		return 2
	}

	logger := slog.New(slog.NewJSONHandler(os.Stderr, &slog.HandlerOptions{Level: slog.LevelInfo}))
	srv := sandboxserver.New(sandboxserver.Options{
		Token:     token,
		SandboxID: sandboxID,
	}, logger)

	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()

	if err := srv.Start(ctx, listen); err != nil {
		fmt.Fprintln(os.Stderr, err)
		return 1
	}
	ready := map[string]string{
		"event":      "ready",
		"server_url": srv.URL(),
		"sandbox_id": sandboxID,
	}
	if err := json.NewEncoder(os.Stdout).Encode(ready); err != nil {
		fmt.Fprintln(os.Stderr, err)
		return 1
	}

	<-ctx.Done()
	if err := srv.Close(context.Background()); err != nil {
		fmt.Fprintln(os.Stderr, err)
		return 1
	}
	return 0
}

func runControl(cmd string, args []string) int {
	flags := flag.NewFlagSet("sandboxserver "+cmd, flag.ContinueOnError)
	flags.SetOutput(io.Discard)
	var (
		sandboxURL string
		controlKey string
		agent37Key string
	)
	flags.StringVar(&sandboxURL, "url", "", "sandbox HTTP URL")
	flags.StringVar(&controlKey, "control-key", "", "BATONAI_SANDBOX_CONTROL_KEY")
	flags.StringVar(&agent37Key, "agent37-key", "", "optional Agent37 API key sent via X-Agent37-Key")
	if err := flags.Parse(args); err != nil {
		fmt.Fprintln(os.Stderr, err)
		return 2
	}
	if sandboxURL == "" || controlKey == "" {
		fmt.Fprintln(os.Stderr, "--url and --control-key are required")
		return 2
	}

	var opts []sandboxserver.ControlClientOption
	if agent37Key != "" {
		opts = append(opts, sandboxserver.WithAgent37Key(agent37Key))
	}
	client := sandboxserver.NewControlClient(sandboxURL, controlKey, opts...)
	ctx := context.Background()
	var (
		out any
		err error
	)
	switch cmd {
	case "status":
		out, err = client.GetStatus(ctx)
	case "drain":
		out, err = client.Drain(ctx)
	case "shutdown":
		out, err = client.Shutdown(ctx)
	}
	if err != nil {
		fmt.Fprintln(os.Stderr, err)
		return 1
	}
	if err := json.NewEncoder(os.Stdout).Encode(out); err != nil {
		fmt.Fprintln(os.Stderr, err)
		return 1
	}
	return 0
}
