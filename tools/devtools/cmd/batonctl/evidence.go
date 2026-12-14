package main

import (
	"context"
	"errors"
	"fmt"
	"io"
	"os"
	"path/filepath"

	"connectrpc.com/connect"

	labv1 "github.com/chovy-ai/batonai/shared/gen/batonai/lab/v1"
)

func (c *cli) evidence(ctx context.Context, args []string) error {
	if len(args) == 0 {
		return &usageError{"expected evidence <id> [ls|cat <file>|save <directory>]"}
	}
	if len(args) == 1 || (len(args) == 2 && args[1] == "ls") {
		files, err := c.files(ctx, args[0])
		if err != nil {
			return err
		}
		return c.json(files)
	}
	if len(args) == 3 && args[1] == "cat" {
		return c.download(ctx, args[0], args[2], func(data []byte) error { return c.json(map[string]any{"file": args[2], "data": data}) })
	}
	if len(args) == 3 && args[1] == "save" {
		return c.saveEvidence(ctx, args[0], args[2])
	}
	return &usageError{"expected evidence <id> [ls|cat <file>|save <directory>]"}
}

func (c *cli) files(ctx context.Context, id string) ([]string, error) {
	res, err := c.rpc.ListEvidence(ctx, connect.NewRequest(&labv1.ListEvidenceRequest{Id: id}))
	if err != nil {
		return nil, fmt.Errorf("list evidence: %w", err)
	}
	return res.Msg.GetFiles(), nil
}

func (c *cli) download(ctx context.Context, id, name string, consume func([]byte) error) error {
	res, err := c.rpc.ReadEvidence(ctx, connect.NewRequest(&labv1.ReadEvidenceRequest{Id: id, File: name}))
	if err != nil {
		return fmt.Errorf("open evidence stream: %w", err)
	}
	for res.Receive() {
		if err := consume(res.Msg().GetData()); err != nil {
			return errors.Join(err, res.Close())
		}
	}
	if err := res.Err(); err != nil {
		return fmt.Errorf("read evidence: %w", err)
	}
	return nil
}

func (c *cli) saveEvidence(ctx context.Context, id, dir string) error {
	files, err := c.files(ctx, id)
	if err != nil {
		return err
	}
	root, err := openEvidenceDestination(dir)
	if err != nil {
		return fmt.Errorf("open evidence destination: %w", err)
	}
	for _, name := range files {
		if err := c.saveFile(ctx, root, id, name, name); err != nil {
			return errors.Join(err, root.Close())
		}
	}
	if err := root.Close(); err != nil {
		return fmt.Errorf("close evidence destination: %w", err)
	}
	return c.json(map[string]any{"directory": dir, "files": files})
}

func openEvidenceDestination(dir string) (*os.Root, error) {
	abs, err := filepath.Abs(dir)
	if err != nil {
		return nil, fmt.Errorf("resolve evidence destination: %w", err)
	}
	base, err := os.OpenRoot("/")
	if err != nil {
		return nil, fmt.Errorf("open filesystem root: %w", err)
	}
	path, err := filepath.Rel("/", abs)
	if err != nil || !filepath.IsLocal(path) {
		return nil, errors.Join(errors.New("invalid evidence destination"), err, base.Close())
	}
	if err := base.MkdirAll(path, 0o700); err != nil {
		return nil, fmt.Errorf("create evidence destination: %w", errors.Join(err, base.Close()))
	}
	root, err := base.OpenRoot(path)
	if err := errors.Join(err, base.Close()); err != nil {
		return nil, fmt.Errorf("open evidence destination: %w", err)
	}
	return root, nil
}

func (c *cli) saveFile(ctx context.Context, root *os.Root, id, name, destination string) error {
	if !filepath.IsLocal(destination) {
		return errors.New("invalid evidence destination")
	}
	if err := root.MkdirAll(filepath.Dir(destination), 0o700); err != nil {
		return fmt.Errorf("create artifact destination: %w", err)
	}
	out, err := root.OpenFile(destination, os.O_WRONLY|os.O_CREATE|os.O_EXCL, 0o600)
	if err != nil {
		return fmt.Errorf("create artifact: %w", err)
	}
	readErr := c.download(ctx, id, name, func(data []byte) error { return writeFile(out, data) })
	if err := errors.Join(readErr, out.Close()); err != nil {
		return errors.Join(err, root.Remove(destination))
	}
	return nil
}

func writeFile(out io.Writer, data []byte) error {
	if _, err := out.Write(data); err != nil {
		return fmt.Errorf("write evidence contents: %w", err)
	}
	return nil
}

func (c *cli) snapshot(ctx context.Context, args []string) error {
	if len(args) != 2 {
		return &usageError{"expected snapshot <id> <file>"}
	}
	res, err := c.rpc.SaveSnapshot(ctx, connect.NewRequest(&labv1.SaveSnapshotRequest{Id: args[0]}))
	if err != nil {
		return fmt.Errorf("save instance snapshot: %w", err)
	}
	root, err := os.OpenRoot(filepath.Dir(args[1]))
	if err != nil {
		return fmt.Errorf("open snapshot destination: %w", err)
	}
	saveErr := c.saveFile(ctx, root, args[0], res.Msg.GetFile(), filepath.Base(args[1]))
	if err := errors.Join(saveErr, root.Close()); err != nil {
		return fmt.Errorf("export snapshot: %w", err)
	}
	return c.json(map[string]string{"file": args[1]})
}
