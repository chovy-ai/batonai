package lab

import (
	"context"
	"debug/buildinfo"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"time"

	"connectrpc.com/connect"
	"github.com/gofrs/flock"
	"google.golang.org/protobuf/encoding/protojson"

	"github.com/chovy-ai/batonai/devtools/internal/daemonapi"
	"github.com/chovy-ai/batonai/devtools/launch"
	daemon "github.com/chovy-ai/batonai/shared/gen/batonai/daemon/v1"
	labv1 "github.com/chovy-ai/batonai/shared/gen/batonai/lab/v1"
	"github.com/chovy-ai/batonai/shared/handshake"
)

const databaseFile = "baton.sqlite3"

func (s *Service) create(ctx context.Context, in *labv1.CreateInstanceRequest, id string, lease time.Duration, previous *instance) (*instance, error) {
	permanent := id == PersistentID
	home, owned, err := s.resolveHome(in.GetHome(), id, previous)
	if err != nil {
		return nil, err
	}
	binary, err := filepath.Abs(in.GetDaemonPath())
	if err != nil {
		return nil, fmt.Errorf("resolve daemon binary: %w", err)
	}
	channel, commit, err := describeBuild(binary)
	if err != nil {
		return nil, err
	}
	for _, existing := range s.instances {
		if existing.ID != id && existing.Home == home {
			return nil, errors.New("instance home is already registered")
		}
	}
	if err := s.prepareHome(home, in.GetSnapshot(), owned); err != nil {
		return nil, err
	}
	args := []string{"--listen", "127.0.0.1:" + strconv.FormatUint(uint64(in.GetPort()), 10)}
	if in.GetElectronNative() {
		args = append(args, "--allowed-origin", "http://127.0.0.1:5173", "--allowed-origin", "app://batonai")
	} else {
		args = append(args, "--allowed-origin", daemonapi.ToolOrigin)
	}
	child, err := launch.Start(ctx, launch.Options{Binary: binary, Home: home, Args: args})
	if err != nil {
		if owned {
			err = errors.Join(err, os.RemoveAll(home))
		}
		return nil, fmt.Errorf("start isolated daemon: %w", err)
	}
	now := time.Now()
	state := record{
		ID: id, Home: home, Daemon: binary, Status: StatusStarting, Permanent: permanent, Owned: owned, Electron: in.GetElectronNative(),
		Started: now, Channel: channel, Commit: commit,
	}
	value := &instance{record: state, process: child, ready: make(chan struct{}), done: make(chan struct{})}

	if !permanent {
		value.lease, value.expires = lease, now.Add(lease)
	}
	return value, nil
}

// resolveHome selects the instance home. Only the lab-generated home under instances/ is owned and may be deleted;
// a caller-supplied home and the persistent instance's home are never removed.
func (s *Service) resolveHome(requested, id string, previous *instance) (home string, owned bool, err error) {
	switch {
	case requested != "":
		home = requested
	case previous != nil && previous.Permanent:
		home = previous.Home
	case id == PersistentID:
		dir, err := os.UserHomeDir()
		if err != nil {
			return "", false, fmt.Errorf("resolve persistent instance home: %w", err)
		}
		home = filepath.Join(dir, ".baton-dev")
	default:
		return filepath.Join(s.root, "instances", id), true, nil
	}
	home, err = filepath.Abs(home)
	if err != nil {
		return "", false, fmt.Errorf("resolve instance home: %w", err)
	}
	return home, false, nil
}

func describeBuild(binary string) (channel, commit string, err error) {
	info, err := buildinfo.ReadFile(binary)
	if err != nil {
		return "", "", fmt.Errorf("read daemon build metadata: %w", err)
	}
	channel, commit = "dev", "unknown"
	for _, setting := range info.Settings {
		if setting.Key == "vcs.revision" {
			commit = setting.Value
		}
		if setting.Key != "-ldflags" {
			continue
		}
		for flag := range strings.FieldsSeq(setting.Value) {
			if text, ok := strings.CutPrefix(flag, "github.com/chovy-ai/batonai/shared/buildinfo.Channel="); ok {
				channel = text
			}
			if text, ok := strings.CutPrefix(flag, "github.com/chovy-ai/batonai/shared/buildinfo.Commit="); ok {
				commit = text
			}
		}
	}
	return channel, commit, nil
}

func (s *Service) prepareHome(home, snapshot string, owned bool) error {
	if !owned {
		if err := os.MkdirAll(home, 0o700); err != nil {
			return fmt.Errorf("create caller-supplied instance home: %w", err)
		}
	} else if err := os.Mkdir(home, 0o700); err != nil {
		return fmt.Errorf("create isolated instance home: %w", err)
	}
	if snapshot == "" {
		return nil
	}
	if err := installSnapshot(snapshot, home); err != nil {
		if owned {
			err = errors.Join(err, os.RemoveAll(home))
		}
		return err
	}
	return nil
}

func installSnapshot(source, home string) error {
	lock := flock.New(filepath.Join(home, "daemon.lock"), flock.SetPermissions(0o600))
	held, err := lock.TryLock()
	if err != nil || !held {
		return fmt.Errorf("lock instance home for snapshot: %w", errors.Join(err, errors.New("home is unavailable or in use")))
	}
	return errors.Join(copySnapshot(source, home), lock.Unlock())
}

func copySnapshot(source, home string) (err error) {
	//nolint:gosec // The local caller explicitly selects the source snapshot file.
	input, err := os.Open(source)
	if err != nil {
		return fmt.Errorf("open requested database snapshot: %w", err)
	}
	defer func() { err = errors.Join(err, input.Close()) }()
	root, err := os.OpenRoot(home)
	if err != nil {
		return fmt.Errorf("open snapshot destination home: %w", err)
	}
	defer func() { err = errors.Join(err, root.Close()) }()
	if err := root.MkdirAll("data", 0o700); err != nil {
		return fmt.Errorf("create snapshot destination directory: %w", err)
	}
	path := filepath.Join("data", databaseFile)
	file, err := root.OpenFile(path, os.O_WRONLY|os.O_CREATE|os.O_EXCL, 0o600)
	if err != nil {
		return fmt.Errorf("copy snapshot into a new instance database: %w", err)
	}
	_, copyErr := io.Copy(file, input)
	if err := errors.Join(copyErr, file.Close()); err != nil {
		return fmt.Errorf("copy snapshot contents: %w", errors.Join(err, root.Remove(path)))
	}
	return nil
}

func (s *Service) observe(ctx context.Context, value *instance) {
	child := value.process
	budget, cancel := context.WithTimeout(ctx, handshake.ReadyBudget)
	ready, err := child.Ready(budget)
	cancel()
	if err == nil {
		err = s.accept(ctx, value, &ready)
	}
	if err != nil {
		s.logger.WarnContext(ctx, "daemon did not become ready", "instance_id", value.ID, "error", err)
		stop, cancel := context.WithTimeout(ctx, handshake.ExitBudget)
		if stopErr := child.Stop(stop); stopErr != nil {
			s.logger.WarnContext(ctx, "stop failed startup", "instance_id", value.ID, "error", stopErr)
		}
		cancel()
	}
	result := child.Wait()
	s.finish(ctx, value, &result, err)
}

func (s *Service) accept(ctx context.Context, value *instance, ready *handshake.Ready) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	if value.requested {
		return errors.New("instance was stopped during startup")
	}
	host := "127.0.0.1:" + strconv.Itoa(ready.Port)
	endpoint := &daemonapi.Endpoint{
		Schema: daemonapi.EndpointSchema, InstanceID: value.ID, Home: value.Home, BaseURL: "https://" + host, WSURL: "wss://" + host + "/stream",
		Port: ready.Port, Token: value.process.Token, CertPath: filepath.Join(value.Home, "tls", "cert.pem"),
		CertSHA256: ready.CertSHA256, Version: ready.Version, Channel: value.Channel, DaemonPID: ready.PID,
		LogPath: filepath.Join(value.Home, "logs", "daemon.jsonl"), StartedAt: value.Started,
	}
	if !value.Electron {
		endpoint.ToolOrigin = daemonapi.ToolOrigin
	}
	if !value.expires.IsZero() {
		endpoint.LeaseExpiresAt = &value.expires
	}
	client, err := daemonapi.New(endpoint, ready.CertPEM)
	if err != nil {
		return fmt.Errorf("validate daemon endpoint: %w", err)
	}
	value.endpoint, value.Version = endpoint, ready.Version
	if err := writeEndpoint(value); err != nil {
		client.Close()
		return err
	}
	running := value.record
	running.Status = StatusRunning
	if err := s.persist(&running); err != nil {
		client.Close()
		return err
	}
	value.Status = StatusRunning
	close(value.ready)
	if !value.Electron {
		go s.recordNative(context.WithoutCancel(ctx), value.process.Done(), value.Home, client)
	} else {
		client.Close()
	}
	return nil
}

func (s *Service) recordNative(parent context.Context, done <-chan struct{}, home string, client *daemonapi.Client) {
	defer client.Close()
	ctx, cancel := context.WithCancel(parent)
	defer cancel()
	go func() {
		select {
		case <-done:
			cancel()
		case <-ctx.Done():
		}
	}()
	if err := client.Watch(ctx, true, nil, func(frame *daemon.ServerFrame) error {
		if request := frame.GetNativeRequest(); request != nil {
			data, err := (protojson.MarshalOptions{UseProtoNames: true}).Marshal(request)
			if err != nil {
				return fmt.Errorf("encode native request evidence: %w", err)
			}
			return AppendEvidence(home, "native.jsonl", append(data, '\n'))
		}
		return nil
	}); err != nil && ctx.Err() == nil {
		s.logger.WarnContext(ctx, "native evidence stream stopped", "home", home, "error", err)
	}
}

func (s *Service) finish(ctx context.Context, value *instance, result *launch.Result, startup error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if value.Status == StatusStarting {
		close(value.ready)
	}
	value.process, value.endpoint = nil, nil
	value.Code, value.Fatal, value.Finished = processExitCode(result.Code), result.Fatal, time.Now()
	if startup != nil && value.Fatal.Reason == "" && !value.requested {
		value.Fatal = handshake.Fatal{Event: handshake.FatalEvent, Reason: handshake.StartupTimeout, Msg: startup.Error()}
	}
	value.Status = StatusExited
	if value.expired {
		value.Status = StatusExpired
	} else if !value.requested || value.Code != 0 || value.Fatal.Reason != "" {
		value.Status = StatusFailed
	}
	if err := removeEndpoint(value.Home); err != nil {
		s.logger.WarnContext(ctx, "clear stopped instance credentials failed", "instance_id", value.ID, "error", err)
	}
	if err := s.persist(&value.record); err != nil {
		s.logger.ErrorContext(ctx, "persist instance exit failed", "instance_id", value.ID, "error", err)
	}
	if value.Status == StatusExited && !value.keep {
		if err := s.remove(value); err != nil {
			s.logger.WarnContext(ctx, "remove finished instance failed", "instance_id", value.ID, "error", err)
		}
	}
	close(value.done)
}

func processExitCode(code int) int32 {
	if code < -1 || code > 255 {
		return 1
	}
	return int32(code)
}

func (s *Service) persist(value *record) error {
	return writeJSON(filepath.Join(s.root, "registry"), value.ID+".json", value)
}

func writeEndpoint(value *instance) error {
	return writeJSON(filepath.Join(value.Home, "run"), daemonapi.EndpointFilename, value.endpoint)
}

func writeJSON(dir, name string, value any) (err error) {
	data, err := json.Marshal(value)
	if err != nil {
		return fmt.Errorf("encode private record: %w", err)
	}
	root, err := os.OpenRoot(dir)
	if err != nil {
		return fmt.Errorf("open record directory: %w", err)
	}
	defer func() { err = errors.Join(err, root.Close()) }()
	tmp := name + ".tmp"
	if err := root.WriteFile(tmp, data, 0o600); err != nil {
		return fmt.Errorf("write private record: %w", err)
	}
	if err := root.Rename(tmp, name); err != nil {
		return fmt.Errorf("publish private record: %w", err)
	}
	return nil
}

func removeEndpoint(home string) error {
	err := os.Remove(filepath.Join(home, "run", daemonapi.EndpointFilename))
	if err != nil && !errors.Is(err, os.ErrNotExist) {
		return fmt.Errorf("unlink endpoint metadata: %w", err)
	}
	return nil
}

func (s *Service) load() error {
	for _, dir := range []string{"registry", "instances"} {
		if err := os.MkdirAll(filepath.Join(s.root, dir), 0o700); err != nil {
			return fmt.Errorf("create lab state directory: %w", err)
		}
	}
	root, err := os.OpenRoot(filepath.Join(s.root, "registry"))
	if err != nil {
		return fmt.Errorf("open lab registry: %w", err)
	}
	return errors.Join(s.loadRecords(root), root.Close())
}

func (s *Service) loadRecords(root *os.Root) error {
	entries, err := os.ReadDir(root.Name())
	if err != nil {
		return fmt.Errorf("list lab registry: %w", err)
	}
	for _, entry := range entries {
		id, ok := strings.CutSuffix(entry.Name(), ".json")
		if !ok || !validID(id) || entry.IsDir() {
			continue
		}
		data, err := root.ReadFile(entry.Name())
		if err != nil {
			return fmt.Errorf("read instance registry: %w", err)
		}
		if err := s.loadRecord(id, data); err != nil {
			return err
		}
	}
	return nil
}

func (s *Service) loadRecord(id string, data []byte) error {
	var value record
	if err := json.Unmarshal(data, &value); err != nil || value.ID != id || !filepath.IsAbs(value.Home) || !validStatus(value.Status) {
		return errors.Join(errors.New("invalid instance registry record"), err)
	}
	if value.Owned && value.Home != filepath.Join(s.root, "instances", id) {
		return errors.New("lab-owned instance home outside lab home")
	}
	if value.Status == StatusStarting || value.Status == StatusRunning {
		value.Status, value.Code, value.Finished = StatusFailed, 1, time.Now()
		value.Fatal = handshake.Fatal{Event: handshake.FatalEvent, Reason: labInterrupted, Msg: "batonlab stopped while owning this daemon"}
		if err := errors.Join(removeEndpoint(value.Home), s.persist(&value)); err != nil {
			return err
		}
	}
	entry := &instance{record: value, ready: make(chan struct{}), done: make(chan struct{})}
	close(entry.ready)
	close(entry.done)
	s.instances[id] = entry
	return nil
}

func (s *Service) remove(value *instance) error {
	if value.Owned && value.Home == filepath.Join(s.root, "instances", value.ID) {
		if err := os.RemoveAll(value.Home); err != nil {
			return fmt.Errorf("remove temporary instance: %w", err)
		}
	}
	if err := os.Remove(s.recordPath(value.ID)); err != nil && !errors.Is(err, os.ErrNotExist) {
		return fmt.Errorf("remove instance record: %w", err)
	}
	delete(s.instances, value.ID)
	return nil
}

func (s *Service) closeAll(ctx context.Context) error {
	s.mu.Lock()
	var active []*instance
	var failure error
	for _, value := range s.instances {
		if value.process != nil {
			value.requested, value.keep = true, true
			failure = errors.Join(failure, value.process.CloseInput())
			active = append(active, value)
		}
	}
	s.mu.Unlock()
	ctx, cancel := context.WithTimeout(ctx, handshake.ExitBudget)
	defer cancel()
	for _, value := range active {
		select {
		case <-value.done:
		case <-ctx.Done():
			return errors.Join(failure, ctx.Err())
		}
	}
	return failure
}

func (s *Service) artifactHome(id string) (record, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	value, err := s.lookup(id)
	if err != nil {
		return record{}, err
	}
	if value.Status == StatusStarting {
		return record{}, rpcError(connect.CodeFailedPrecondition, errors.New("instance is still starting"))
	}
	return value.record, nil
}
