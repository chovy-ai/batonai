package lab

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"path/filepath"
	"slices"
	"strings"
	"sync"
	"time"

	"connectrpc.com/connect"
	"github.com/google/uuid"

	"github.com/chovy-ai/batonai/devtools/internal/daemonapi"
	"github.com/chovy-ai/batonai/devtools/launch"
	labv1 "github.com/chovy-ai/batonai/shared/gen/batonai/lab/v1"
	"github.com/chovy-ai/batonai/shared/gen/batonai/lab/v1/labv1connect"
	"github.com/chovy-ai/batonai/shared/handshake"
)

const defaultLease = 2 * time.Hour

// PersistentID names the only long-lived instance. It has no lease and is never collected;
// its home defaults to ~/.baton-dev and is never deleted.
const PersistentID = "dev"

// Instance statuses are shared by the lab registry and its CLI.
const (
	StatusStarting                  = "starting"
	StatusRunning                   = "running"
	StatusExited                    = "exited"
	StatusFailed                    = "failed"
	StatusExpired                   = "expired"
	labInterrupted handshake.Reason = "lab_interrupted"
)

func validStatus(status string) bool {
	switch status {
	case StatusStarting, StatusRunning, StatusExited, StatusFailed, StatusExpired:
		return true
	default:
		return false
	}
}

type record struct {
	ID        string `json:"id"`
	Home      string `json:"home"`
	Daemon    string `json:"daemon_path"`
	Status    string `json:"status"`
	Permanent bool   `json:"permanent"`
	// Owned marks a home generated under the lab's instances directory; only owned homes are deleted.
	Owned    bool            `json:"owned"`
	Electron bool            `json:"electron_native"`
	Started  time.Time       `json:"started_at"`
	Finished time.Time       `json:"finished_at"`
	Version  string          `json:"version"`
	Channel  string          `json:"channel"`
	Commit   string          `json:"commit"`
	Code     int32           `json:"exit_code"`
	Fatal    handshake.Fatal `json:"fatal"`
}

type instance struct {
	record
	process   *launch.Process
	endpoint  *daemonapi.Endpoint
	lease     time.Duration
	expires   time.Time
	ready     chan struct{}
	done      chan struct{}
	keep      bool
	requested bool
	expired   bool
}

// Service owns a registry and the stdin pipes of all its daemon instances.
type Service struct {
	root      string
	logger    *slog.Logger
	mu        sync.Mutex
	instances map[string]*instance
}

var _ labv1connect.LabServiceHandler = (*Service)(nil)

// New assembles the instance registry for a single batonlab.
func New(root string, logger *slog.Logger) *Service {
	return &Service{root: root, logger: logger.With("module", "lab"), instances: make(map[string]*instance)}
}

// CreateInstance starts an independently owned daemon and returns its registry ID.
func (s *Service) CreateInstance(ctx context.Context, req *connect.Request[labv1.CreateInstanceRequest]) (*connect.Response[labv1.CreateInstanceResponse], error) {
	in := req.Msg
	id, err := instanceID(in.GetId())
	if err != nil {
		return nil, rpcError(connect.CodeInvalidArgument, err)
	}
	if in.GetPort() > 65535 || in.GetDaemonPath() == "" {
		return nil, rpcError(connect.CodeInvalidArgument, errors.New("invalid port or daemon binary"))
	}
	if id == PersistentID && in.GetLeaseSeconds() != 0 {
		return nil, rpcError(connect.CodeInvalidArgument, errors.New("the persistent instance has no lease"))
	}
	lease, err := leaseDuration(in.GetLeaseSeconds())
	if err != nil {
		return nil, rpcError(connect.CodeInvalidArgument, err)
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	// A finished persistent record is replaced so that a failed or interrupted dev instance can be started again.
	previous := s.instances[id]
	if previous != nil && (id != PersistentID || previous.process != nil) {
		return nil, rpcError(connect.CodeAlreadyExists, fmt.Errorf("instance %q already exists with daemon %s", id, previous.Daemon))
	}
	value, err := s.create(ctx, in, id, lease, previous)
	if err != nil {
		return nil, rpcError(connect.CodeFailedPrecondition, err)
	}
	if err := s.persist(&value.record); err != nil {
		closer, cancel := context.WithTimeout(context.WithoutCancel(ctx), handshake.ExitBudget)
		defer cancel()
		return nil, rpcError(connect.CodeInternal, errors.Join(err, value.process.Stop(closer)))
	}
	s.instances[id] = value
	go s.observe(context.WithoutCancel(ctx), value)
	return connect.NewResponse(&labv1.CreateInstanceResponse{Id: id}), nil
}

// WaitReady waits for the endpoint record or a settled startup failure.
func (s *Service) WaitReady(ctx context.Context, req *connect.Request[labv1.WaitReadyRequest]) (*connect.Response[labv1.WaitReadyResponse], error) {
	value, err := s.find(req.Msg.GetId())
	if err != nil {
		return nil, err
	}
	select {
	case <-value.ready:
		s.mu.Lock()
		defer s.mu.Unlock()
		return connect.NewResponse(&labv1.WaitReadyResponse{Instance: describe(value)}), nil
	case <-ctx.Done():
		return nil, rpcError(connect.CodeCanceled, ctx.Err())
	}
}

// GetInstance reports the current instance and its endpoint.
func (s *Service) GetInstance(_ context.Context, req *connect.Request[labv1.GetInstanceRequest]) (*connect.Response[labv1.GetInstanceResponse], error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	value, err := s.lookup(req.Msg.GetId())
	if err != nil {
		return nil, err
	}
	return connect.NewResponse(&labv1.GetInstanceResponse{Instance: describe(value)}), nil
}

// ListInstances reports all running and retained instances.
func (s *Service) ListInstances(_ context.Context, _ *connect.Request[labv1.ListInstancesRequest]) (*connect.Response[labv1.ListInstancesResponse], error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	result := &labv1.ListInstancesResponse{}
	for _, value := range s.instances {
		result.Instances = append(result.Instances, describe(value))
	}
	slices.SortFunc(result.GetInstances(), func(a, b *labv1.Instance) int { return strings.Compare(a.GetId(), b.GetId()) })
	return connect.NewResponse(result), nil
}

// RenewLease restarts an ephemeral instance's lease for its original duration using monotonic time.
func (s *Service) RenewLease(_ context.Context, req *connect.Request[labv1.RenewLeaseRequest]) (*connect.Response[labv1.RenewLeaseResponse], error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	value, err := s.lookup(req.Msg.GetId())
	if err != nil {
		return nil, err
	}
	if value.Permanent || value.process == nil || value.requested {
		return nil, rpcError(connect.CodeFailedPrecondition, errors.New("instance has no renewable lease"))
	}
	value.expires = time.Now().Add(value.lease)
	if value.endpoint != nil {
		value.endpoint.LeaseExpiresAt = &value.expires
		if err := writeEndpoint(value); err != nil {
			return nil, rpcError(connect.CodeInternal, err)
		}
	}
	return connect.NewResponse(&labv1.RenewLeaseResponse{ExpiresAt: value.expires.UTC().Format(time.RFC3339Nano)}), nil
}

// StopInstance requests daemon shutdown and waits for retention policy to settle.
func (s *Service) StopInstance(ctx context.Context, req *connect.Request[labv1.StopInstanceRequest]) (*connect.Response[labv1.StopInstanceResponse], error) {
	value, process, err := s.requestStop(req.Msg.GetId(), req.Msg.GetKeep())
	if err != nil {
		return nil, err
	}
	if process != nil {
		go s.stopWithinBudget(context.WithoutCancel(ctx), value.ID, process)
	}
	select {
	case <-value.done:
		s.mu.Lock()
		defer s.mu.Unlock()
		return connect.NewResponse(&labv1.StopInstanceResponse{Instance: describe(value)}), nil
	case <-ctx.Done():
		return nil, rpcError(connect.CodeDeadlineExceeded, ctx.Err())
	}
}

// DeleteInstance deletes retained temporary evidence or forgets a stopped permanent instance.
func (s *Service) DeleteInstance(_ context.Context, req *connect.Request[labv1.DeleteInstanceRequest]) (*connect.Response[labv1.DeleteInstanceResponse], error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	value, err := s.lookup(req.Msg.GetId())
	if err != nil {
		return nil, err
	}
	if value.process != nil {
		return nil, rpcError(connect.CodeFailedPrecondition, errors.New("stop the instance before deleting it"))
	}
	if err := s.remove(value); err != nil {
		return nil, rpcError(connect.CodeInternal, err)
	}
	return connect.NewResponse(&labv1.DeleteInstanceResponse{}), nil
}

func (s *Service) find(id string) (*instance, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	return s.lookup(id)
}

func (s *Service) lookup(id string) (*instance, error) {
	value := s.instances[id]
	if value == nil {
		return nil, rpcError(connect.CodeNotFound, fmt.Errorf("instance %q does not exist", id))
	}
	return value, nil
}

func (s *Service) requestStop(id string, keep bool) (*instance, *launch.Process, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	value, err := s.lookup(id)
	if err != nil {
		return nil, nil, err
	}
	value.keep = value.keep || keep
	value.requested = true
	return value, value.process, nil
}

func describe(value *instance) *labv1.Instance {
	payload := []byte(nil)
	if value.endpoint != nil {
		// All endpoint fields are JSON-native.
		data, err := json.Marshal(value.endpoint)
		if err == nil {
			payload = data
		}
	}
	return &labv1.Instance{
		Id: value.ID, Home: value.Home, Status: value.Status, DaemonPath: value.Daemon,
		ExitCode: value.Code, FatalReason: string(value.Fatal.Reason), FatalMsg: value.Fatal.Msg, EndpointJson: payload,
	}
}

func leaseDuration(seconds int64) (time.Duration, error) {
	if seconds == 0 {
		return defaultLease, nil
	}
	const maxSeconds = int64((1<<63 - 1) / time.Second)
	if seconds < 0 || seconds > maxSeconds {
		return 0, errors.New("invalid instance lease duration")
	}
	return time.Duration(seconds) * time.Second, nil
}

func instanceID(id string) (string, error) {
	if id == "" {
		value, err := uuid.NewV7()
		if err != nil {
			return "", fmt.Errorf("generate instance ID: %w", err)
		}
		return value.String(), nil
	}
	if !validID(id) {
		return "", errors.New("instance ID must contain only letters, numbers, underscores or hyphens")
	}
	return id, nil
}

func validID(id string) bool {
	return id != "" && len(id) <= 64 && !strings.ContainsFunc(id, func(r rune) bool {
		return !strings.ContainsRune("abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-_", r)
	})
}

func (s *Service) recordPath(id string) string { return filepath.Join(s.root, "registry", id+".json") }
