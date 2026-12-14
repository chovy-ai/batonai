package conversation

import (
	"context"
	"io"
	"time"

	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/contract"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/internal/biz/turn"
)

// CommandTimeout bounds one provider command issued after commit.
const CommandTimeout = 10 * time.Second

// Transaction scopes the engine's store transactions. Writes join the caller's write transaction;
// AfterCommit callbacks run after the outermost commit.
type Transaction interface {
	// InTx runs fn in a write transaction, joining the caller's.
	InTx(ctx context.Context, fn func(context.Context) error) error
	// InReadTx runs fn in a read snapshot, or in the caller's transaction.
	InReadTx(ctx context.Context, fn func(context.Context) error) error
	// AfterCommit runs fn after the outermost write transaction commits, or at once outside one.
	AfterCommit(ctx context.Context, fn func())
	// WithoutTx returns ctx without its transaction, for work that runs after commit.
	WithoutTx(ctx context.Context) context.Context
	// RequireNoWriteTx fails when ctx is inside a write transaction.
	RequireNoWriteTx(ctx context.Context) error
}

// Sink receives the events of one provider session.
type Sink func(ctx context.Context, ev *contract.ProviderEvent) error

// Runtime drives provider sessions by native session ID and owns their handles. Every call that
// reaches the provider fails inside a write transaction; a call for a native session without an
// open handle fails with contract.ErrUnknownProviderSession.
type Runtime interface {
	// Tooling is how daemon-owned tool servers reach this daemon.
	Tooling() turn.Tooling
	// ValidateLaunch checks adapter-owned launch arguments without IO.
	ValidateLaunch(provider contract.Provider, launch *contract.Launch) error
	// Handle reports the open handle of a native session.
	Handle(nativeID string) (string, bool)
	// Open returns the native session's handle, starting it with spec and sink when none is
	// open; opened reports a new handle.
	Open(ctx context.Context, nativeID string, spec *contract.ProviderSpec, sink Sink) (handle string, opened bool, err error)
	// Forget drops the handle of a native session without closing it.
	Forget(nativeID string)
	// Close forgets and closes the native session's handle; a missing handle is not an error.
	Close(ctx context.Context, nativeID string) error
	// CloseHandle closes a handle already forgotten with Forget.
	CloseHandle(ctx context.Context, handle string) error
	// Send starts a turn on the native session.
	Send(ctx context.Context, nativeID string, in *contract.ProviderInput) error
	// Steer adds input to the native session's running turn.
	Steer(ctx context.Context, nativeID string, in *contract.ProviderInput) error
	// Respond answers a pending interaction of the native session.
	Respond(ctx context.Context, nativeID, interactionID string, response contract.Response) error
	// SetPermissionMode changes the native session's permission mode.
	SetPermissionMode(ctx context.Context, nativeID string, mode contract.PermissionMode) error
	// Interrupt ends the native session's running turn.
	Interrupt(ctx context.Context, nativeID string) error
	// StopBackgroundTasks asks the native session to stop the given provider tasks.
	StopBackgroundTasks(ctx context.Context, nativeID string, refs []string) error
	// Models lists the provider's models.
	Models(ctx context.Context, provider contract.Provider) ([]contract.Model, error)
	// ReadUsage reads the provider account's quota for a scope.
	ReadUsage(ctx context.Context, provider contract.Provider, scope contract.UsageScope, force bool) (contract.AccountUsage, error)
	// GenerateTitle runs one title request; "" means the provider cannot generate one.
	GenerateTitle(ctx context.Context, provider contract.Provider, model, text string) (string, error)
	// VerifyToken reports whether token is the daemon's signature of subject.
	VerifyToken(subject, token string) bool
}

// Publisher pushes committed session changes to subscribers. It never fails: a lost push is
// caught up from the change log.
type Publisher interface {
	// Events pushes committed events on the session topic.
	Events(ctx context.Context, sessionID string, events []contract.Event)
	// Summaries pushes changed main-session summaries on the list topic.
	Summaries(ctx context.Context, conversations []contract.Conversation)
	// Deleted pushes the removal of a main session on the list topic.
	Deleted(ctx context.Context, conversationID string)
	// Delta pushes a live, unstored item delta; afterSeq is the last committed seq.
	Delta(ctx context.Context, sessionID string, afterSeq int64, delta *contract.ProviderDelta)
}

// File is a stored file.
type File struct {
	ID       string
	Path     string
	Name     string
	MimeType string
	Size     int64
}

// PutFile is content to store; the caller closes Body if it owns a stream.
type PutFile struct {
	Body     io.Reader
	Name     string
	MimeType string
	MaxBytes int64
}

// Attachments makes message attachments (cloud resources) available to a provider as local
// files. Fetch does network IO and runs outside transactions; it returns one local file per
// attachment, in order, or an error wrapping contract.ErrAttachmentUnavailable.
type Attachments interface {
	Fetch(ctx context.Context, attachments []contract.Attachment) ([]contract.ProviderAttachment, error)
}

// Files stores file content and tracks which session retains it. Put and Get do IO and run
// outside write transactions; Retain and Release join the caller's transaction.
type Files interface {
	Put(ctx context.Context, in PutFile) (File, error)
	Get(ctx context.Context, id string) (File, error)
	// Retain records that the session references the file.
	Retain(ctx context.Context, fileID, sessionID string) error
	// Release drops every reference the session holds.
	Release(ctx context.Context, sessionID string) error
}

// Jobs runs work in order per key, outside any transaction; failures are logged by the queue.
type Jobs interface {
	Enqueue(key string, fn func(context.Context) error)
}
