package lab

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"os"
	"path/filepath"
	"slices"
	"strings"
	"time"

	"connectrpc.com/connect"

	labv1 "github.com/chovy-ai/batonai/shared/gen/batonai/lab/v1"
)

// ListEvidence lists public evidence artifacts. Credential and private-key files are excluded.
func (s *Service) ListEvidence(_ context.Context, req *connect.Request[labv1.ListEvidenceRequest]) (*connect.Response[labv1.ListEvidenceResponse], error) {
	entry, err := s.artifactHome(req.Msg.GetId())
	if err != nil {
		return nil, err
	}
	files, err := evidenceFiles(entry.Home)
	if err != nil {
		return nil, rpcError(connect.CodeInternal, err)
	}
	return connect.NewResponse(&labv1.ListEvidenceResponse{Files: files}), nil
}

// ReadEvidence streams one enumerated artifact.
func (s *Service) ReadEvidence(_ context.Context, req *connect.Request[labv1.ReadEvidenceRequest], out *connect.ServerStream[labv1.ReadEvidenceResponse]) error {
	entry, err := s.artifactHome(req.Msg.GetId())
	if err != nil {
		return err
	}
	file := req.Msg.GetFile()
	files, err := evidenceFiles(entry.Home)
	if err != nil {
		return rpcError(connect.CodeInternal, err)
	}
	if !slices.Contains(files, file) {
		return rpcError(connect.CodeNotFound, errors.New("evidence file does not exist"))
	}
	if file == "manifest.json" {
		return manifest(&entry, files, out)
	}
	if err := streamEvidence(entry.Home, file, out); err != nil {
		return rpcError(connect.CodeInternal, err)
	}
	return nil
}

func manifest(entry *record, files []string, out *connect.ServerStream[labv1.ReadEvidenceResponse]) error {
	data, err := json.Marshal(map[string]any{
		"id": entry.ID, "version": entry.Version, "channel": entry.Channel, "commit": entry.Commit,
		"started_at": entry.Started, "finished_at": entry.Finished, "state": entry.State,
		"exit_code": entry.Code, "fatal_reason": entry.Fatal.Reason, "fatal_message": entry.Fatal.ErrMsg, "files": files,
	})
	if err != nil {
		return rpcError(connect.CodeInternal, err)
	}
	if err := out.Send(&labv1.ReadEvidenceResponse{Data: data}); err != nil {
		return fmt.Errorf("send evidence manifest: %w", err)
	}
	return nil
}

func streamEvidence(home, name string, out *connect.ServerStream[labv1.ReadEvidenceResponse]) (err error) {
	root, err := os.OpenRoot(home)
	if err != nil {
		return fmt.Errorf("open evidence home: %w", err)
	}
	defer func() { err = errors.Join(err, root.Close()) }()
	path := filepath.Join("run", "evidence", name)
	if strings.HasPrefix(name, "logs/") {
		path = name
	}
	input, err := root.Open(path)
	if err != nil {
		return fmt.Errorf("open evidence artifact: %w", err)
	}
	defer func() { err = errors.Join(err, input.Close()) }()
	buf := make([]byte, 32*1024)
	for {
		n, err := input.Read(buf)
		if n != 0 {
			if sendErr := out.Send(&labv1.ReadEvidenceResponse{Data: buf[:n]}); sendErr != nil {
				return fmt.Errorf("send evidence chunk: %w", sendErr)
			}
		}
		if errors.Is(err, io.EOF) {
			return nil
		}
		if err != nil {
			return fmt.Errorf("read evidence chunk: %w", err)
		}
	}
}

func evidenceFiles(home string) ([]string, error) {
	logs, err := instanceLogs(home)
	if err != nil {
		return nil, err
	}
	files := []string{"manifest.json"}
	for _, name := range logs {
		files = append(files, "logs/"+name)
	}
	for _, name := range []string{CallEvidence, WatchEvidence, "native.jsonl", "snapshot.sqlite3"} {
		info, err := os.Lstat(filepath.Join(home, "run", "evidence", name))
		if err == nil && info.Mode().IsRegular() {
			files = append(files, name)
		}
		if err != nil && !errors.Is(err, os.ErrNotExist) {
			return nil, fmt.Errorf("inspect evidence file: %w", err)
		}
	}
	return files, nil
}

// Evidence files written by batonctl into an instance's evidence directory.
const (
	// CallEvidence records each batonctl call with its request, response or error, and timestamps.
	CallEvidence = "calls.jsonl"
	// WatchEvidence records each pushed frame batonctl watch received.
	WatchEvidence = "watch.jsonl"
)

// AppendEvidence appends data to an evidence file under <home>/run/evidence. Each write is one O_APPEND write,
// so concurrent writers of whole JSON lines do not interleave on local file systems.
func AppendEvidence(home, name string, data []byte) (err error) {
	root, err := os.OpenRoot(filepath.Join(home, "run"))
	if err != nil {
		return fmt.Errorf("open evidence runtime directory: %w", err)
	}
	defer func() { err = errors.Join(err, root.Close()) }()
	if err := root.MkdirAll("evidence", 0o700); err != nil {
		return fmt.Errorf("create instance evidence: %w", err)
	}
	f, err := root.OpenFile(filepath.Join("evidence", name), os.O_WRONLY|os.O_CREATE|os.O_APPEND, 0o600)
	if err != nil {
		return fmt.Errorf("open evidence log: %w", err)
	}
	_, writeErr := f.Write(data)
	if err := errors.Join(writeErr, f.Close()); err != nil {
		return fmt.Errorf("append evidence log: %w", err)
	}
	return nil
}

type logFilter struct {
	trace string
	level string
	since time.Time
}

func makeFilter(req *labv1.TailLogsRequest) (logFilter, error) {
	filter := logFilter{trace: req.GetTraceId(), level: req.GetLevel()}
	if field := req.GetSince(); field != "" {
		start, err := time.Parse(time.RFC3339Nano, field)
		if err != nil {
			return filter, fmt.Errorf("parse since as RFC3339: %w", err)
		}
		filter.since = start
	}
	return filter, nil
}
