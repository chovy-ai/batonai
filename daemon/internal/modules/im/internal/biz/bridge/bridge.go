package bridge

import (
	"context"
	"fmt"
	"log/slog"
	"strings"
	"sync"
	"time"

	"github.com/chovy-ai/batonai/daemon/internal/modules/im/contract"
	bizbot "github.com/chovy-ai/batonai/daemon/internal/modules/im/internal/biz/bot"
	"github.com/chovy-ai/batonai/daemon/internal/shared/clock"
	"github.com/chovy-ai/batonai/daemon/internal/shared/idgen"
)

type turnRenderState struct {
	segments      []string
	activeItemID  string
	itemText      map[string]string
	itemKinds     map[string]string
	statusLine    string
	lastEditAt    time.Time
	lastSentText  string
	flushedPrefix int
}

// Bridge coordinates inbound IM events, session isolation, busy queuing, and cursor-based outbound delivery.
type Bridge struct {
	repo      Repo
	bots      BotLookup
	sessions  SessionGateway
	files     FileGateway
	runtime   RuntimeGateway
	jobs      JobQueue
	publisher EventPublisher
	tx        Tx
	clock     clock.Clock
	ids       idgen.Generator
	logger    *slog.Logger

	sessionMu    sync.RWMutex
	sessionIndex map[string]string // sessionID -> bindingID

	renderMu sync.Mutex
	renders  map[string]*turnRenderState // turnID -> live render state

	sendMu       sync.Mutex
	sending      map[string]int  // bindingID -> active Send+recordTurnAndMark count
	drainPending map[string]bool // bindingID -> drain deferred while sending
}

// New constructs a Bridge domain coordinator.
func New(
	repo Repo,
	bots BotLookup,
	sessions SessionGateway,
	files FileGateway,
	runtime RuntimeGateway,
	jobs JobQueue,
	publisher EventPublisher,
	tx Tx,
	clk clock.Clock,
	ids idgen.Generator,
	logger *slog.Logger,
) *Bridge {
	return &Bridge{
		repo:         repo,
		bots:         bots,
		sessions:     sessions,
		files:        files,
		runtime:      runtime,
		jobs:         jobs,
		publisher:    publisher,
		tx:           tx,
		clock:        clk,
		ids:          ids,
		logger:       logger.With("module", "im"),
		sessionIndex: make(map[string]string),
		renders:      make(map[string]*turnRenderState),
		sending:      make(map[string]int),
		drainPending: make(map[string]bool),
	}
}

// RecoverAll runs during daemon startup (non-blocking): prunes old dedup entries, warms the session index,
// schedules outbound catch-up for unsettled turns or queued messages, and registers enabled bots with infra/im.
func (b *Bridge) RecoverAll(ctx context.Context) error {
	cutoff := b.clock.Now().Add(-DedupRetention)
	if err := b.tx.InTx(ctx, func(txCtx context.Context) error {
		return b.repo.PruneInboundDedup(txCtx, cutoff)
	}); err != nil {
		return fmt.Errorf("prune im inbound dedup: %w", err)
	}

	var active []bizbot.BindingRecord
	var toDrain []string
	err := b.tx.InReadTx(ctx, func(readCtx context.Context) error {
		var listErr error
		active, listErr = b.repo.ListActiveBindings(readCtx)
		if listErr != nil {
			return fmt.Errorf("list active im bindings: %w", listErr)
		}
		for i := range active {
			bindingID := active[i].ID
			unsettled, err := b.repo.ListUnsettledTurnDeliveries(readCtx, bindingID)
			if err != nil {
				return fmt.Errorf("list unsettled im turn deliveries: %w", err)
			}
			pendingCount, err := b.repo.CountPendingMessages(readCtx, bindingID)
			if err != nil {
				return fmt.Errorf("count pending im messages: %w", err)
			}
			if len(unsettled) > 0 || pendingCount > 0 {
				toDrain = append(toDrain, bindingID)
			}
		}
		return nil
	})
	if err != nil {
		return fmt.Errorf("load active im bindings for recovery: %w", err)
	}

	b.sessionMu.Lock()
	for i := range active {
		b.sessionIndex[active[i].SessionID] = active[i].ID
	}
	b.sessionMu.Unlock()

	if err := b.bots.StartEnabledBots(ctx); err != nil {
		return fmt.Errorf("start enabled im bots: %w", err)
	}
	for _, bindingID := range toDrain {
		b.enqueueDrain(bindingID)
	}
	return nil
}

// OnBindingReset drops an archived session from the fast-path session index.
func (b *Bridge) OnBindingReset(sessionID string) {
	if sessionID == "" {
		return
	}
	b.sessionMu.Lock()
	delete(b.sessionIndex, sessionID)
	b.sessionMu.Unlock()
}

// OnSessionEvents is the post-commit hook registered with modules/agent.
// Non-IM sessions exit on a single map lookup with zero I/O.
func (b *Bridge) OnSessionEvents(_ context.Context, _, sessionID string, _ []SessionEvent) {
	bindingID, ok := b.lookupBindingID(sessionID)
	if !ok {
		return
	}
	b.enqueueDrain(bindingID)
}

func (b *Bridge) indexSession(sessionID, bindingID string) {
	b.sessionMu.Lock()
	b.sessionIndex[sessionID] = bindingID
	b.sessionMu.Unlock()
}

func (b *Bridge) lookupBindingID(sessionID string) (string, bool) {
	b.sessionMu.RLock()
	id, ok := b.sessionIndex[sessionID]
	b.sessionMu.RUnlock()
	return id, ok
}

func (b *Bridge) enqueueDrain(bindingID string) {
	b.jobs.Enqueue("im-out:"+bindingID, func(jobCtx context.Context) error {
		return b.drainBinding(jobCtx, bindingID)
	})
}

func (b *Bridge) beginBindingSend(bindingID string) {
	b.sendMu.Lock()
	b.sending[bindingID]++
	b.sendMu.Unlock()
}

func (b *Bridge) endBindingSend(bindingID string) {
	b.sendMu.Lock()
	var shouldDrain bool
	if n := b.sending[bindingID] - 1; n > 0 {
		b.sending[bindingID] = n
	} else {
		delete(b.sending, bindingID)
		if b.drainPending[bindingID] {
			delete(b.drainPending, bindingID)
			shouldDrain = true
		}
	}
	b.sendMu.Unlock()
	if shouldDrain {
		b.enqueueDrain(bindingID)
	}
}

func (b *Bridge) deferIfBindingSending(bindingID string) bool {
	b.sendMu.Lock()
	defer b.sendMu.Unlock()
	if b.sending[bindingID] > 0 {
		b.drainPending[bindingID] = true
		return true
	}
	return false
}

func computeBindingKey(chatType ChatType, chatID, threadID string) string {
	if chatType == ChatTypeGroup && strings.TrimSpace(threadID) != "" {
		return chatID + ":" + strings.TrimSpace(threadID)
	}
	return chatID
}

func bindingToContract(rec *bizbot.BindingRecord, agentID string) contract.Binding {
	threadID := ""
	if prefix := rec.ChatID + ":"; strings.HasPrefix(rec.BindingKey, prefix) {
		threadID = strings.TrimPrefix(rec.BindingKey, prefix)
	}
	return contract.Binding{
		ID:             rec.ID,
		BotID:          rec.BotID,
		BindingKey:     rec.BindingKey,
		ChatType:       rec.ChatType,
		ChatID:         rec.ChatID,
		ThreadID:       threadID,
		AgentID:        agentID,
		AgentSessionID: rec.SessionID,
		DeliveredSeq:   rec.DeliveredSeq,
		ArchivedAt:     rec.ArchivedAt,
		CreatedAt:      rec.CreatedAt,
		UpdatedAt:      rec.UpdatedAt,
	}
}
