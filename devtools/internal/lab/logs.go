package lab

import (
	"bufio"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"os"
	"path/filepath"
	"strings"
	"time"

	"connectrpc.com/connect"

	labv1 "github.com/chovy-ai/batonai/shared/gen/batonai/lab/v1"
)

type cursor struct {
	file   os.FileInfo
	offset int64
}

// TailLogs returns matching structured lines and optionally follows log rotation.
func (s *Service) TailLogs(ctx context.Context, req *connect.Request[labv1.TailLogsRequest], out *connect.ServerStream[labv1.TailLogsResponse]) error {
	entry, err := s.artifactHome(req.Msg.GetId())
	if err != nil {
		return err
	}
	filter, err := makeFilter(req.Msg)
	if err != nil {
		return rpcError(connect.CodeInvalidArgument, err)
	}
	reader := logReader{home: entry.Home, filter: filter, out: out}
	ticker := time.NewTicker(250 * time.Millisecond)
	defer ticker.Stop()
	for {
		if err := reader.scan(); err != nil {
			return rpcError(connect.CodeInternal, err)
		}
		if !req.Msg.GetFollow() {
			return nil
		}
		select {
		case <-ctx.Done():
			return nil
		case <-ticker.C:
		}
	}
}

type logReader struct {
	home    string
	filter  logFilter
	out     *connect.ServerStream[labv1.TailLogsResponse]
	offsets []cursor
}

func (r *logReader) scan() error {
	names, err := instanceLogs(r.home)
	if err != nil {
		return err
	}
	root, err := os.OpenRoot(filepath.Join(r.home, "logs"))
	if errors.Is(err, os.ErrNotExist) {
		return nil
	}
	if err != nil {
		return fmt.Errorf("open instance log directory: %w", err)
	}
	var next []cursor
	for _, name := range names {
		position, err := r.scanFile(root, name)
		if err != nil {
			return errors.Join(err, root.Close())
		}
		if position.file != nil {
			next = append(next, position)
		}
	}
	r.offsets = next
	if err := root.Close(); err != nil {
		return fmt.Errorf("close instance log directory: %w", err)
	}
	return nil
}

func (r *logReader) scanFile(root *os.Root, name string) (position cursor, err error) {
	file, err := root.Open(name)
	if errors.Is(err, os.ErrNotExist) {
		return position, nil
	}
	if err != nil {
		return position, fmt.Errorf("open instance log: %w", err)
	}
	defer func() { err = errors.Join(err, file.Close()) }()
	position.file, err = file.Stat()
	if err != nil {
		return position, fmt.Errorf("inspect instance log: %w", err)
	}
	for _, previous := range r.offsets {
		if os.SameFile(previous.file, position.file) && previous.offset <= position.file.Size() {
			position.offset = previous.offset
			break
		}
	}
	if _, err := file.Seek(position.offset, io.SeekStart); err != nil {
		return position, fmt.Errorf("resume instance log: %w", err)
	}
	added, err := r.scanLines(file)
	position.offset += added
	return position, err
}

func (r *logReader) scanLines(file io.Reader) (int64, error) {
	reader := bufio.NewReader(file)
	var count int64
	for {
		line, err := reader.ReadBytes('\n')
		if errors.Is(err, io.EOF) {
			return count, nil
		}
		if err != nil {
			return count, fmt.Errorf("scan structured log: %w", err)
		}
		count += int64(len(line))
		if r.filter.matches(line) {
			if err := r.out.Send(&labv1.TailLogsResponse{Json: line}); err != nil {
				return count, fmt.Errorf("send matching log entry: %w", err)
			}
		}
	}
}

func (f logFilter) matches(data []byte) bool {
	var line struct {
		Trace string    `json:"trace_id"`
		Level string    `json:"level"`
		When  time.Time `json:"time"`
	}
	return json.Unmarshal(data, &line) == nil && (f.trace == "" || line.Trace == f.trace) &&
		(f.level == "" || strings.EqualFold(line.Level, f.level)) && !line.When.Before(f.since)
}

// instanceLogs lists the daemon and process supervisor logs. Each log's rotated backups precede its active file.
func instanceLogs(home string) ([]string, error) {
	files, err := os.ReadDir(filepath.Join(home, "logs"))
	if errors.Is(err, os.ErrNotExist) {
		return nil, nil
	}
	if err != nil {
		return nil, fmt.Errorf("list instance logs: %w", err)
	}
	var names []string
	for _, base := range []string{"daemon", "supervisor"} {
		var active bool
		for _, file := range files {
			name := file.Name()
			if !file.Type().IsRegular() {
				continue
			}
			if name == base+".jsonl" {
				active = true
			} else if strings.HasPrefix(name, base+"-") && strings.HasSuffix(name, ".jsonl") {
				names = append(names, name)
			}
		}
		if active {
			names = append(names, base+".jsonl")
		}
	}
	return names, nil
}
