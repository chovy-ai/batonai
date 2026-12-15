package executorimpl

import (
	"context"
	"encoding/json"
	"fmt"
	"sort"
	"sync"

	"github.com/chovy-ai/batonai/daemon/internal/infra/agentrun"
	"github.com/chovy-ai/batonai/daemon/internal/infra/executor"
)

type bufferedEvent struct {
	ev     executor.ExecutionEvent
	bytes  int
	itemID string
	delta  *agentrun.Delta
	item   *agentrun.Item
}

type numberedEvent struct {
	seq   int64
	ev    executor.ExecutionEvent
	bytes int
}

type itemAccum struct {
	text   string
	output string
	latest *agentrun.Item
}

type sessionBuffer struct {
	conversationID string
	nextSeq        int64
	inflight       []numberedEvent
	sentUpTo       int
	unsent         []bufferedEvent
	items          map[string]*itemAccum
}

// eventBuffer stores per-conversation unacknowledged execution events in memory (§5.3, C12).
type eventBuffer struct {
	instanceID     string
	maxBufferBytes int
	maxBatchEvents int
	maxBatchBytes  int

	mu         sync.Mutex
	sessions   map[string]*sessionBuffer
	lastSeq    map[string]int64
	totalBytes int
	notify     chan struct{}
}

func newEventBuffer(instanceID string, maxBufferBytes, maxBatchEvents, maxBatchBytes int) *eventBuffer {
	if maxBufferBytes <= 0 {
		maxBufferBytes = executor.DefaultMaxBufferBytes
	}
	if maxBatchEvents <= 0 {
		maxBatchEvents = executor.DefaultMaxBatchEvents
	}
	if maxBatchBytes <= 0 {
		maxBatchBytes = executor.DefaultMaxBatchBytes
	}
	return &eventBuffer{
		instanceID:     instanceID,
		maxBufferBytes: maxBufferBytes,
		maxBatchEvents: maxBatchEvents,
		maxBatchBytes:  maxBatchBytes,
		sessions:       make(map[string]*sessionBuffer),
		lastSeq:        make(map[string]int64),
		notify:         make(chan struct{}, 1),
	}
}

func (b *eventBuffer) Push(conversationID string, ev executor.ExecutionEvent, raw *agentrun.Event) {
	b.mu.Lock()
	defer b.mu.Unlock()

	sb := b.getOrCreateLocked(conversationID)
	entry := bufferedEvent{
		ev:    ev,
		bytes: eventSize(ev),
	}
	if raw != nil {
		b.trackItemLocked(sb, raw, &entry)
	}
	if b.tryCoalesceTrailingDeltaLocked(sb, &entry) {
		b.maybeCompactLocked()
		b.signalLocked()
		return
	}

	sb.unsent = append(sb.unsent, entry)
	b.totalBytes += entry.bytes
	b.maybeCompactLocked()
	b.signalLocked()
}

func (b *eventBuffer) NextBatch(ctx context.Context) (executor.EventBatch, error) {
	for {
		b.mu.Lock()
		batch, ok := b.popBatchLocked()
		b.mu.Unlock()
		if ok {
			return batch, nil
		}
		select {
		case <-ctx.Done():
			return executor.EventBatch{}, fmt.Errorf("wait for next event batch: %w", ctx.Err())
		case <-b.notify:
		}
	}
}

func (b *eventBuffer) Ack(isResume bool, cursors []executor.SessionCursor) {
	b.mu.Lock()
	defer b.mu.Unlock()

	acked := make(map[string]executor.SessionCursor, len(cursors))
	for _, c := range cursors {
		acked[c.ConversationID] = c
	}

	signal := false
	for id, sb := range b.sessions {
		cursor, hasCursor := acked[id]
		if hasCursor && cursor.AckedSeq > 0 {
			b.dropAckedLocked(sb, cursor.AckedSeq)
		}
		if (isResume || (hasCursor && cursor.Rejected)) && len(sb.inflight) > 0 && sb.sentUpTo > 0 {
			sb.sentUpTo = 0
			signal = true
		}
		if len(sb.inflight) == 0 && len(sb.unsent) == 0 && len(sb.items) == 0 {
			if sb.nextSeq > b.lastSeq[id] {
				b.lastSeq[id] = sb.nextSeq
			}
			delete(b.sessions, id)
		}
	}
	if signal {
		b.signalLocked()
	}
}

func (b *eventBuffer) Snapshot() (unacked int64, floors []executor.SessionFloor) {
	b.mu.Lock()
	defer b.mu.Unlock()

	for id, sb := range b.sessions {
		n := int64(len(sb.inflight) + len(sb.unsent))
		if n == 0 {
			continue
		}
		unacked += n
		firstHeld := sb.nextSeq + 1
		if len(sb.inflight) > 0 {
			firstHeld = sb.inflight[0].seq
		}
		floors = append(floors, executor.SessionFloor{
			ConversationID: id,
			FirstHeldSeq:   firstHeld,
		})
	}
	sort.Slice(floors, func(i, j int) bool { return floors[i].ConversationID < floors[j].ConversationID })
	return unacked, floors
}

func (b *eventBuffer) tryCoalesceTrailingDeltaLocked(sb *sessionBuffer, entry *bufferedEvent) bool {
	if entry.delta == nil || len(sb.unsent) == 0 {
		return false
	}
	last := &sb.unsent[len(sb.unsent)-1]
	if last.delta == nil || last.ev.NativeSessionID != entry.ev.NativeSessionID ||
		last.ev.TurnID != entry.ev.TurnID ||
		last.delta.ID != entry.delta.ID || last.delta.Field != entry.delta.Field {
		return false
	}
	merged := *last.delta
	merged.Text += entry.delta.Text
	payloadBytes, err := json.Marshal(executor.EventPayload{Delta: &merged})
	if err != nil {
		return false
	}
	oldBytes := last.bytes
	last.delta = &merged
	last.ev.PayloadJSON = string(payloadBytes)
	last.bytes = eventSize(last.ev)
	b.totalBytes += last.bytes - oldBytes
	return true
}

func (b *eventBuffer) trackItemLocked(sb *sessionBuffer, raw *agentrun.Event, entry *bufferedEvent) {
	switch raw.Type {
	case agentrun.EventItemStarted:
		b.trackItemStartedLocked(sb, raw.Item, entry)
	case agentrun.EventItemDelta:
		b.trackItemDeltaLocked(sb, raw.Delta, entry)
	case agentrun.EventItemUpdated:
		b.trackItemUpdatedLocked(sb, raw.Item, entry)
	case agentrun.EventItemCompleted:
		if raw.Item != nil {
			entry.itemID = raw.Item.ID
			delete(sb.items, raw.Item.ID)
		}
	case agentrun.EventTurnCompleted, agentrun.EventSessionFailed:
		clear(sb.items)
	case agentrun.EventSessionUpdated, agentrun.EventBackgroundTask, agentrun.EventTurnStarted,
		agentrun.EventInteractionRequested, agentrun.EventInteractionResolved:
	}
}

func (b *eventBuffer) trackItemStartedLocked(sb *sessionBuffer, item *agentrun.Item, entry *bufferedEvent) {
	if item == nil {
		return
	}
	entry.itemID = item.ID
	acc := &itemAccum{latest: cloneItem(item), output: item.Output}
	if item.Text != nil {
		acc.text = *item.Text
	}
	sb.items[item.ID] = acc
}

func (b *eventBuffer) trackItemDeltaLocked(sb *sessionBuffer, delta *agentrun.Delta, entry *bufferedEvent) {
	if delta == nil {
		return
	}
	entry.itemID = delta.ID
	d := *delta
	entry.delta = &d
	acc := sb.items[delta.ID]
	if acc == nil {
		acc = &itemAccum{}
		sb.items[delta.ID] = acc
	}
	switch delta.Field {
	case agentrun.DeltaText:
		acc.text += delta.Text
	case agentrun.DeltaOutput:
		acc.output += delta.Text
	}
}

func (b *eventBuffer) trackItemUpdatedLocked(sb *sessionBuffer, item *agentrun.Item, entry *bufferedEvent) {
	if item == nil {
		return
	}
	entry.itemID = item.ID
	entry.item = cloneItem(item)
	acc := sb.items[item.ID]
	if acc == nil {
		acc = &itemAccum{}
		sb.items[item.ID] = acc
	}
	if item.Text != nil && *item.Text != "" {
		acc.text = *item.Text
	}
	if item.Output != "" {
		acc.output = item.Output
	}
	acc.latest = cloneItem(item)
}

func (b *eventBuffer) maybeCompactLocked() {
	if b.totalBytes <= b.maxBufferBytes {
		return
	}
	for _, sb := range b.sessions {
		b.compactSessionLocked(sb)
	}
}

func (b *eventBuffer) compactSessionLocked(sb *sessionBuffer) {
	if len(sb.unsent) == 0 {
		return
	}
	lastProgressIdx := make(map[string]int)
	for i, e := range sb.unsent {
		if isProgressEvent(e.ev.Type) && e.itemID != "" {
			lastProgressIdx[e.itemID] = i
		}
	}
	if len(lastProgressIdx) == 0 {
		return
	}
	compacted := make([]bufferedEvent, 0, len(sb.unsent))
	for i, e := range sb.unsent {
		if !isProgressEvent(e.ev.Type) || e.itemID == "" {
			compacted = append(compacted, e)
			continue
		}
		if lastProgressIdx[e.itemID] != i {
			b.totalBytes -= e.bytes
			continue
		}
		merged := b.materializeProgressItemLocked(sb, &sb.unsent[i])
		b.totalBytes += merged.bytes - e.bytes
		compacted = append(compacted, merged)
	}
	sb.unsent = compacted
}

func (b *eventBuffer) materializeProgressItemLocked(sb *sessionBuffer, e *bufferedEvent) bufferedEvent {
	acc := sb.items[e.itemID]
	if acc == nil {
		return *e
	}
	var item agentrun.Item
	if acc.latest != nil {
		item = *cloneItem(acc.latest)
	} else {
		item = agentrun.Item{ID: e.itemID, Status: agentrun.ItemInProgress}
	}
	if acc.text != "" {
		text := acc.text
		item.Text = &text
	}
	if acc.output != "" {
		item.Output = acc.output
	}
	payloadBytes, err := json.Marshal(executor.EventPayload{Item: &item})
	if err != nil {
		return *e
	}
	ev := executor.ExecutionEvent{
		NativeSessionID: e.ev.NativeSessionID,
		TurnID:          e.ev.TurnID,
		Type:            string(agentrun.EventItemUpdated),
		PayloadJSON:     string(payloadBytes),
	}
	return bufferedEvent{
		ev:     ev,
		bytes:  eventSize(ev),
		itemID: e.itemID,
		item:   &item,
	}
}

func (b *eventBuffer) popBatchLocked() (executor.EventBatch, bool) {
	ids := b.readySessionIDsLocked()
	if len(ids) == 0 {
		return executor.EventBatch{}, false
	}
	batch := executor.EventBatch{InstanceID: b.instanceID}
	count, bytes := 0, 0
	for _, id := range ids {
		if count >= b.maxBatchEvents || bytes >= b.maxBatchBytes {
			break
		}
		se, n, sz := b.drainSessionLocked(b.sessions[id], count, bytes)
		if n > 0 {
			batch.Sessions = append(batch.Sessions, se)
			count += n
			bytes += sz
		}
	}
	return batch, len(batch.Sessions) > 0
}

func (b *eventBuffer) readySessionIDsLocked() []string {
	ids := make([]string, 0, len(b.sessions))
	for id, sb := range b.sessions {
		if sb.sentUpTo < len(sb.inflight) || len(sb.unsent) > 0 {
			ids = append(ids, id)
		}
	}
	sort.Strings(ids)
	return ids
}

func (b *eventBuffer) drainSessionLocked(sb *sessionBuffer, curCount, curBytes int) (executor.SessionEvents, int, int) {
	var firstSeq int64
	var evs []executor.ExecutionEvent
	added, addedBytes := 0, 0

	for sb.sentUpTo < len(sb.inflight) && curCount+added < b.maxBatchEvents &&
		(curBytes+addedBytes == 0 || curBytes+addedBytes+sb.inflight[sb.sentUpTo].bytes <= b.maxBatchBytes) {
		item := sb.inflight[sb.sentUpTo]
		if firstSeq == 0 {
			firstSeq = item.seq
		}
		evs = append(evs, item.ev)
		sb.sentUpTo++
		added++
		addedBytes += item.bytes
	}
	for len(sb.unsent) > 0 && curCount+added < b.maxBatchEvents &&
		(curBytes+addedBytes == 0 || curBytes+addedBytes+sb.unsent[0].bytes <= b.maxBatchBytes) {
		raw := sb.unsent[0]
		sb.unsent = sb.unsent[1:]
		sb.nextSeq++
		num := numberedEvent{seq: sb.nextSeq, ev: raw.ev, bytes: raw.bytes}
		sb.inflight = append(sb.inflight, num)
		sb.sentUpTo = len(sb.inflight)
		if firstSeq == 0 {
			firstSeq = num.seq
		}
		evs = append(evs, num.ev)
		added++
		addedBytes += num.bytes
	}
	return executor.SessionEvents{
		ConversationID: sb.conversationID,
		FirstSeq:       firstSeq,
		Events:         evs,
	}, added, addedBytes
}

func (b *eventBuffer) dropAckedLocked(sb *sessionBuffer, ackedSeq int64) {
	drop := 0
	for drop < len(sb.inflight) && sb.inflight[drop].seq <= ackedSeq {
		b.totalBytes -= sb.inflight[drop].bytes
		drop++
	}
	if drop == 0 {
		return
	}
	sb.inflight = sb.inflight[drop:]
	sb.sentUpTo = max(0, sb.sentUpTo-drop)
}

func (b *eventBuffer) getOrCreateLocked(conversationID string) *sessionBuffer {
	sb, ok := b.sessions[conversationID]
	if !ok {
		sb = &sessionBuffer{
			conversationID: conversationID,
			nextSeq:        b.lastSeq[conversationID],
			items:          make(map[string]*itemAccum),
		}
		b.sessions[conversationID] = sb
	}
	return sb
}

func (b *eventBuffer) signalLocked() {
	select {
	case b.notify <- struct{}{}:
	default:
	}
}

func isProgressEvent(eventType string) bool {
	return eventType == string(agentrun.EventItemDelta) || eventType == string(agentrun.EventItemUpdated)
}

func eventSize(ev executor.ExecutionEvent) int {
	return len(ev.NativeSessionID) + len(ev.TurnID) + len(ev.Type) + len(ev.PayloadJSON) + 32
}

func cloneItem(src *agentrun.Item) *agentrun.Item {
	if src == nil {
		return nil
	}
	cp := *src
	if src.Text != nil {
		t := *src.Text
		cp.Text = &t
	}
	return &cp
}
