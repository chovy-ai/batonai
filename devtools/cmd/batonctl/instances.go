package main

import (
	"context"
	"encoding/json"
	"errors"
	"flag"
	"fmt"
	"io"
	"os"
	"path/filepath"
	"time"

	"connectrpc.com/connect"

	"github.com/chovy-ai/batonai/devtools/internal/daemonapi"
	"github.com/chovy-ai/batonai/devtools/internal/lab"
	labv1 "github.com/chovy-ai/batonai/shared/gen/batonai/lab/v1"
	"github.com/chovy-ai/batonai/shared/handshake"
)

func flagsFor(name string) *flag.FlagSet {
	flags := flag.NewFlagSet(name, flag.ContinueOnError)
	flags.SetOutput(io.Discard)
	return flags
}

func parseFlags(flags *flag.FlagSet, args []string) error {
	if err := flags.Parse(args); err != nil {
		return &usageError{err.Error()}
	}
	if flags.NArg() != 0 {
		return &usageError{"unexpected positional argument"}
	}
	return nil
}

func (c *cli) up(ctx context.Context, args []string) error {
	flags := flagsFor("up")
	id := flags.String("id", "", "instance ID")
	snapshot := flags.String("from", "", "initial database snapshot")
	lease := flags.Duration("lease", 0, "renewable instance lease")
	port := flags.Uint("port", 0, "local listener port")
	home := flags.String("home", "", "permanent instance home")
	electron := flags.Bool("electron-native", false, "Electron owns the native stream")
	if err := parseFlags(flags, args); err != nil {
		return err
	}
	if *port > 65535 || *lease < 0 || *lease%time.Second != 0 {
		return &usageError{"use a valid port and a nonnegative whole-second lease"}
	}
	if *id == lab.PersistentID && *lease != 0 {
		return &usageError{"the persistent instance " + lab.PersistentID + " has no lease"}
	}
	binary := os.Getenv("BATONAI_DAEMON_BINARY")
	if binary == "" {
		binary = filepath.Join(c.bin, "daemon")
	}
	request := &labv1.CreateInstanceRequest{
		Id: *id, DaemonPath: binary, Home: *home, Snapshot: *snapshot, Port: uint32(*port), LeaseSeconds: int64(*lease / time.Second), ElectronNative: *electron,
	}
	if err := absolutePaths(request); err != nil {
		return err
	}
	created, err := c.rpc.CreateInstance(ctx, connect.NewRequest(request))
	if err != nil {
		return fmt.Errorf("create lab instance: %w", err)
	}
	ctx, cancel := context.WithTimeout(ctx, handshake.ReadyBudget+handshake.ExitBudget)
	defer cancel()
	value, err := c.rpc.WaitReady(ctx, connect.NewRequest(&labv1.WaitReadyRequest{Id: created.Msg.GetId()}))
	if err != nil {
		return fmt.Errorf("wait for lab instance: %w", err)
	}
	result := value.Msg.GetInstance()
	if result.GetState() != "running" {
		message := result.GetFatalMessage()
		if message == "" {
			message = fmt.Sprintf("instance %s ended with code %d", result.GetId(), result.GetExitCode())
		}
		if reason := result.GetFatalReason(); reason != "" {
			return fmt.Errorf("start isolated daemon (%s): %s", reason, message)
		}
		return fmt.Errorf("start isolated daemon: %s", message)
	}
	return c.json(instanceOutput(result))
}

// absolutePaths resolves caller paths against batonctl's working directory, not batonlab's.
func absolutePaths(request *labv1.CreateInstanceRequest) error {
	for _, path := range []*string{&request.DaemonPath, &request.Home, &request.Snapshot} {
		if *path == "" {
			continue
		}
		abs, err := filepath.Abs(*path)
		if err != nil {
			return fmt.Errorf("resolve local path %s: %w", *path, err)
		}
		*path = abs
	}
	return nil
}

func (c *cli) lookup(ctx context.Context, id string) (*labv1.Instance, error) {
	res, err := c.rpc.GetInstance(ctx, connect.NewRequest(&labv1.GetInstanceRequest{Id: id}))
	if err != nil {
		return nil, fmt.Errorf("get lab instance: %w", err)
	}
	return res.Msg.GetInstance(), nil
}

func (c *cli) status(ctx context.Context, args []string) error {
	switch len(args) {
	case 0:
		res, err := c.rpc.ListInstances(ctx, connect.NewRequest(&labv1.ListInstancesRequest{}))
		if err != nil {
			return fmt.Errorf("list lab instances: %w", err)
		}
		result := make([]map[string]any, 0, len(res.Msg.GetInstances()))
		for _, value := range res.Msg.GetInstances() {
			result = append(result, instanceOutput(value))
		}
		return c.json(result)
	case 1:
		value, err := c.lookup(ctx, args[0])
		if err != nil {
			return err
		}
		return c.json(instanceOutput(value))
	default:
		return &usageError{"expected status [id]"}
	}
}

func instanceOutput(value *labv1.Instance) map[string]any {
	return map[string]any{
		"id": value.GetId(), "state": value.GetState(), "home": value.GetHome(), "daemonPath": value.GetDaemonPath(),
		"exitCode": value.GetExitCode(), "fatalReason": value.GetFatalReason(), "fatalMessage": value.GetFatalMessage(),
		"connection": json.RawMessage(value.GetConnectionJson()),
	}
}

func (c *cli) down(ctx context.Context, args []string) error {
	if len(args) == 0 {
		return &usageError{"expected down <id> [--keep]"}
	}
	flags := flagsFor("down")
	keep := flags.Bool("keep", false, "retain evidence")
	if err := parseFlags(flags, args[1:]); err != nil {
		return err
	}
	ctx, cancel := context.WithTimeout(ctx, 2*handshake.ExitBudget)
	defer cancel()
	res, err := c.rpc.StopInstance(ctx, connect.NewRequest(&labv1.StopInstanceRequest{Id: args[0], Keep: *keep}))
	if err != nil {
		return fmt.Errorf("stop lab instance: %w", err)
	}
	return c.json(instanceOutput(res.Msg.GetInstance()))
}

func (c *cli) renew(ctx context.Context, args []string) error {
	if len(args) != 1 {
		return &usageError{"expected renew <id>"}
	}
	res, err := c.rpc.RenewLease(ctx, connect.NewRequest(&labv1.RenewLeaseRequest{Id: args[0]}))
	if err != nil {
		return fmt.Errorf("renew lab instance: %w", err)
	}
	return c.json(map[string]string{"leaseExpiresAt": res.Msg.GetExpiresAt()})
}

func (c *cli) gc(ctx context.Context, args []string) error {
	if len(args) != 0 {
		return &usageError{"expected gc"}
	}
	res, err := c.rpc.CollectGarbage(ctx, connect.NewRequest(&labv1.CollectGarbageRequest{}))
	if err != nil {
		return fmt.Errorf("collect lab evidence: %w", err)
	}
	return c.json(map[string]any{"removed": res.Msg.GetRemoved()})
}

// daemonClient opens a pinned client and returns the instance home that holds its evidence directory.
func (c *cli) daemonClient(ctx context.Context, id string) (*daemonapi.Client, string, error) {
	value, err := c.lookup(ctx, id)
	if err != nil {
		return nil, "", err
	}
	if len(value.GetConnectionJson()) == 0 {
		return nil, "", errors.New("instance has no active daemon connection")
	}
	var config daemonapi.Connection
	if err := json.Unmarshal(value.GetConnectionJson(), &config); err != nil {
		return nil, "", fmt.Errorf("decode lab connection: %w", err)
	}
	root, err := os.OpenRoot(config.Home)
	if err != nil {
		return nil, "", fmt.Errorf("open instance home: %w", err)
	}
	pem, readErr := root.ReadFile("tls/cert.pem")
	if err := errors.Join(readErr, root.Close()); err != nil {
		return nil, "", fmt.Errorf("read pinned daemon certificate: %w", err)
	}
	client, err := daemonapi.New(&config, string(pem))
	if err != nil {
		return nil, "", fmt.Errorf("open authenticated daemon client: %w", err)
	}
	return client, config.Home, nil
}
