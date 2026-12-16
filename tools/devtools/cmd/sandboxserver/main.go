// Command sandboxserver calls a running sandbox's SandboxService (status, drain, shutdown) for verification (§9.11.12).
package main

import (
	"context"
	"encoding/json"
	"flag"
	"fmt"
	"io"
	"os"

	"github.com/chovy-ai/batonai/devtools/internal/sandboxserver"
)

func main() { os.Exit(run(os.Args[1:])) }

func run(args []string) int {
	if len(args) == 0 {
		fmt.Fprintln(os.Stderr, "usage: sandboxserver status|drain|shutdown --url <sandbox URL> --control-key <key>")
		return 2
	}
	switch args[0] {
	case "status", "drain", "shutdown":
		return runControl(args[0], args[1:])
	default:
		fmt.Fprintf(os.Stderr, "unknown command %q (want status, drain or shutdown)\n", args[0])
		return 2
	}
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
