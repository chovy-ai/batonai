package main

import (
	"context"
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
	if result.GetStatus() != lab.StatusRunning {
		message := result.GetFatalMsg()
		if message == "" {
			message = fmt.Sprintf("instance %s ended with code %d", result.GetId(), result.GetExitCode())
		}
		if reason := result.GetFatalReason(); reason != "" {
			return fmt.Errorf("start isolated daemon (%s): %s", reason, message)
		}
		return fmt.Errorf("start isolated daemon: %s", message)
	}
	return c.writeInstance(result)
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
		result := make([]instanceOutput, 0, len(res.Msg.GetInstances()))
		for _, value := range res.Msg.GetInstances() {
			output, err := describeInstance(value)
			if err != nil {
				return err
			}
			result = append(result, output)
		}
		return c.json(result)
	case 1:
		value, err := c.lookup(ctx, args[0])
		if err != nil {
			return err
		}
		return c.writeInstance(value)
	default:
		return &usageError{"expected status [id]"}
	}
}

type instanceOutput struct {
	ID             string              `json:"id"`
	Status         string              `json:"status"`
	Home           string              `json:"home"`
	DaemonPath     string              `json:"daemon_path"`
	ExitCode       int32               `json:"exit_code"`
	FatalReason    string              `json:"fatal_reason"`
	FatalMsg       string              `json:"fatal_msg"`
	LeaseExpiresAt *time.Time          `json:"lease_expires_at"`
	Endpoint       *daemonapi.Endpoint `json:"endpoint"`
}

func describeInstance(value *labv1.Instance) (instanceOutput, error) {
	output := instanceOutput{
		ID: value.GetId(), Status: value.GetStatus(), Home: value.GetHome(),
		DaemonPath: value.GetDaemonPath(), ExitCode: value.GetExitCode(),
		FatalReason: value.GetFatalReason(), FatalMsg: value.GetFatalMsg(),
	}
	if data := value.GetEndpointJson(); len(data) != 0 {
		endpoint, err := daemonapi.ParseEndpoint(data)
		if err != nil {
			return instanceOutput{}, fmt.Errorf("read instance endpoint: %w", err)
		}
		output.Endpoint, output.LeaseExpiresAt = endpoint, endpoint.LeaseExpiresAt
	}
	return output, nil
}

func (c *cli) writeInstance(value *labv1.Instance) error {
	output, err := describeInstance(value)
	if err != nil {
		return err
	}
	return c.json(output)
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
	return c.writeInstance(res.Msg.GetInstance())
}

func (c *cli) renew(ctx context.Context, args []string) error {
	if len(args) != 1 {
		return &usageError{"expected renew <id>"}
	}
	res, err := c.rpc.RenewLease(ctx, connect.NewRequest(&labv1.RenewLeaseRequest{Id: args[0]}))
	if err != nil {
		return fmt.Errorf("renew lab instance: %w", err)
	}
	return c.json(map[string]string{"lease_expires_at": res.Msg.GetExpiresAt()})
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
	if len(value.GetEndpointJson()) == 0 {
		return nil, "", errors.New("instance has no active daemon endpoint")
	}
	endpoint, err := daemonapi.ParseEndpoint(value.GetEndpointJson())
	if err != nil {
		return nil, "", fmt.Errorf("read lab endpoint: %w", err)
	}
	root, err := os.OpenRoot(endpoint.Home)
	if err != nil {
		return nil, "", fmt.Errorf("open instance home: %w", err)
	}
	pem, readErr := root.ReadFile("tls/cert.pem")
	if err := errors.Join(readErr, root.Close()); err != nil {
		return nil, "", fmt.Errorf("read pinned daemon certificate: %w", err)
	}
	client, err := daemonapi.New(endpoint, string(pem))
	if err != nil {
		return nil, "", fmt.Errorf("open authenticated daemon client: %w", err)
	}
	return client, endpoint.Home, nil
}
