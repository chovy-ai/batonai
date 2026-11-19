package main

import (
	"context"
	"encoding/json"
	"fmt"
	"time"

	"connectrpc.com/connect"
	"google.golang.org/protobuf/encoding/protojson"

	"github.com/chovy-ai/batonai/devtools/internal/daemonapi"
	daemon "github.com/chovy-ai/batonai/shared/gen/batonai/daemon/v1"
	labv1 "github.com/chovy-ai/batonai/shared/gen/batonai/lab/v1"
)

func (c *cli) daemon(ctx context.Context, command string, args []string) error {
	if len(args) == 0 {
		return &usageError{"expected instance ID"}
	}
	client, err := c.daemonClient(ctx, args[0])
	if err != nil {
		return err
	}
	defer client.Close()
	switch command {
	case "watch":
		return c.watch(ctx, client, args)

	case "methods":
		if len(args) != 1 {
			return &usageError{"expected methods <id>"}
		}
		ctx, cancel := context.WithTimeout(ctx, 10*time.Second)
		defer cancel()
		services, err := client.Methods(ctx)
		if err != nil {
			return fmt.Errorf("list daemon methods: %w", err)
		}
		return c.json(services)
	default:
		if len(args) < 2 {
			return &usageError{"expected call <id> <Service/Method> [--json <value>]"}
		}
		flags := flagsFor("call")
		input := flags.String("json", "{}", "Connect JSON request body")
		if err := parseFlags(flags, args[2:]); err != nil {
			return err
		}
		ctx, cancel := context.WithTimeout(ctx, 30*time.Second)
		defer cancel()
		body, id, err := client.Call(ctx, args[1], *input)
		if err != nil {
			return fmt.Errorf("invoke daemon method: %w", err)
		}
		return c.json(map[string]any{"result": body, "trace_id": id})
	}
}

func (c *cli) watch(ctx context.Context, client *daemonapi.Client, args []string) error {
	if len(args) < 2 {
		return &usageError{"expected watch <id> <topic>…"}
	}
	if err := client.Watch(ctx, false, args[1:], func(frame *daemon.ServerFrame) error {
		data, err := protojson.Marshal(frame)
		if err != nil {
			return fmt.Errorf("encode daemon event: %w", err)
		}
		return c.json(json.RawMessage(data))
	}); err != nil && ctx.Err() == nil {
		return fmt.Errorf("watch daemon events: %w", err)
	}
	return nil
}

func (c *cli) logs(ctx context.Context, args []string) error {
	if len(args) == 0 {
		return &usageError{"expected logs <id>"}
	}
	flags := flagsFor("logs")
	trace := flags.String("trace", "", "trace ID")
	level := flags.String("level", "", "log level")
	since := flags.String("since", "", "RFC3339 timestamp")
	follow := flags.Bool("follow", false, "follow log rotation")
	if err := parseFlags(flags, args[1:]); err != nil {
		return err
	}
	request := &labv1.TailLogsRequest{Id: args[0], TraceId: *trace, Level: *level, Since: *since, Follow: *follow}
	res, err := c.rpc.TailLogs(ctx, connect.NewRequest(request))
	if err != nil {
		return fmt.Errorf("tail instance logs: %w", err)
	}
	for res.Receive() {
		if err := c.json(json.RawMessage(res.Msg().GetJson())); err != nil {
			return err
		}
	}
	if err := res.Err(); err != nil && ctx.Err() == nil {
		return fmt.Errorf("stream instance logs: %w", err)
	}
	return nil
}

func (c *cli) db(ctx context.Context, args []string) error {
	if len(args) != 2 {
		return &usageError{"expected db <id> \"select …\""}
	}
	res, err := c.rpc.QueryDatabase(ctx, connect.NewRequest(&labv1.QueryDatabaseRequest{Id: args[0], Sql: args[1]}))
	if err != nil {
		return fmt.Errorf("query instance database: %w", err)
	}
	return c.json(json.RawMessage(res.Msg.GetJson()))
}
