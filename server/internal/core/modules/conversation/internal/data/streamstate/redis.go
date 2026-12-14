// Package streamstate manages Redis in-progress item accumulation and report cursors (C16, §7.2-§7.3).
package streamstate

import (
	"context"
	"encoding/json"
	"fmt"
	"strconv"
	"sync"

	"github.com/chovy-ai/batonai/server/internal/core/modules/conversation/internal/biz"
	"github.com/chovy-ai/batonai/server/internal/infra/redis"
)

const keyTTLSeconds = 86400

// luaApplyDelta atomically checks report_seq under instance_id, appends text/output (tracking UTF-16
// code units for client offset matching), advances conv:{id}:report, and refreshes 24h TTLs.
//
// KEYS[1] = conv:{<id>}:report
// KEYS[2] = conv:{<id>}:item:<item_id>
// ARGV: 1=instance_id, 2=pg_acked_seq, 3=seq, 4=event_type, 5=field, 6=delta, 7=delta_utf16,
//
//	8=item_json, 9=has_text(0|1), 10=text, 11=text_utf16, 12=has_output(0|1), 13=output, 14=out_utf16, 15=ttl
const luaApplyEvent = `
local rkey = KEYS[1]
local ikey = KEYS[2]
local inst = ARGV[1]
local pg_acked = tonumber(ARGV[2])
local seq = tonumber(ARGV[3])
local ev_type = ARGV[4]
local ttl = tonumber(ARGV[15])

local cur_inst = redis.call('HGET', rkey, 'instance_id')
local cur_acked = 0
if cur_inst == inst then
  cur_acked = tonumber(redis.call('HGET', rkey, 'acked_seq') or '0')
end
if pg_acked > cur_acked then
  cur_acked = pg_acked
end

if seq <= cur_acked then
  return {'skip', tostring(cur_acked), '0', ''}
end
if seq > cur_acked + 1 then
  return {'reject', tostring(cur_acked), '0', ''}
end

local offset = 0
local replaced = ''
if ev_type == 'item.delta' then
  local field = ARGV[5]
  local delta = ARGV[6]
  local delta_u16 = tonumber(ARGV[7])
  if field == 'output' then
    local prev = redis.call('HGET', ikey, 'output') or ''
    offset = tonumber(redis.call('HGET', ikey, 'output_utf16') or '0')
    redis.call('HSET', ikey, 'output', prev .. delta, 'output_utf16', tostring(offset + delta_u16))
  else
    local prev = redis.call('HGET', ikey, 'text') or ''
    offset = tonumber(redis.call('HGET', ikey, 'text_utf16') or '0')
    redis.call('HSET', ikey, 'text', prev .. delta, 'text_utf16', tostring(offset + delta_u16))
  end
  redis.call('EXPIRE', ikey, ttl)
elseif ev_type == 'item.updated' then
  local item_json = ARGV[8]
  local has_text = ARGV[9] == '1'
  local has_output = ARGV[12] == '1'
  redis.call('HSET', ikey, 'latest_item', item_json)
  if has_text then
    redis.call('HSET', ikey, 'text', ARGV[10], 'text_utf16', ARGV[11])
  end
  if has_output then
    redis.call('HSET', ikey, 'output', ARGV[13], 'output_utf16', ARGV[14])
  end
  redis.call('EXPIRE', ikey, ttl)
  replaced = item_json
end

redis.call('HSET', rkey, 'instance_id', inst, 'acked_seq', tostring(seq))
redis.call('EXPIRE', rkey, ttl)
return {'ok', tostring(seq), tostring(offset), replaced}
`

const luaAdvanceFloor = `
local rkey = KEYS[1]
local inst = ARGV[1]
local floor = tonumber(ARGV[2])
local ttl = tonumber(ARGV[3])
local cur_inst = redis.call('HGET', rkey, 'instance_id')
local cur_acked = 0
if cur_inst == inst then
  cur_acked = tonumber(redis.call('HGET', rkey, 'acked_seq') or '0')
end
if cur_inst ~= inst or floor > cur_acked then
  redis.call('HSET', rkey, 'instance_id', inst, 'acked_seq', tostring(floor))
  redis.call('EXPIRE', rkey, ttl)
end
return 1
`

// RedisStore implements biz.StreamState over infra/redis.Service.
type RedisStore struct {
	rdb redis.Service
}

var _ biz.StreamState = (*RedisStore)(nil)

// NewRedis creates a Redis-backed in-progress stream state store.
func NewRedis(rdb redis.Service) *RedisStore {
	return &RedisStore{rdb: rdb}
}

func reportKey(conversationID string) string {
	return "conv:{" + conversationID + "}:report"
}

func itemKey(conversationID, itemID string) string {
	return "conv:{" + conversationID + "}:item:" + itemID
}

// GetAckedSeq reads the Redis-tracked report cursor for conversationID under instanceID.
func (s *RedisStore) GetAckedSeq(ctx context.Context, conversationID, instanceID string) (int64, error) {
	fields, err := s.rdb.HGetAll(ctx, reportKey(conversationID))
	if err != nil {
		return 0, fmt.Errorf("read redis report cursor: %w", err)
	}
	if fields["instance_id"] != instanceID || fields["acked_seq"] == "" {
		return 0, nil
	}
	seq, err := strconv.ParseInt(fields["acked_seq"], 10, 64)
	if err != nil {
		return 0, fmt.Errorf("parse redis acked_seq %q: %w", fields["acked_seq"], err)
	}
	return seq, nil
}

// AdvanceCursorFloor moves the Redis cursor forward when Hello reports first_held_seq > acked+1 (§6.2).
func (s *RedisStore) AdvanceCursorFloor(ctx context.Context, conversationID, instanceID string, floor int64) error {
	if _, err := s.rdb.Eval(ctx, luaAdvanceFloor, []string{reportKey(conversationID)}, instanceID, floor, keyTTLSeconds); err != nil {
		return fmt.Errorf("advance redis report cursor: %w", err)
	}
	return nil
}

// ApplyProgressSegment applies a contiguous slice of item.delta/item.updated events in Redis.
func (s *RedisStore) ApplyProgressSegment(
	ctx context.Context,
	conversationID, instanceID string,
	pgAckedSeq int64,
	events []biz.ProgressApplyInput,
) (biz.ProgressApplyResult, error) {
	acked := pgAckedSeq
	pushes := make([]biz.ProgressDeltaPush, 0, len(events))
	rkey := reportKey(conversationID)

	for i := range events {
		ev := &events[i]
		ikey := itemKey(conversationID, ev.ItemID)
		res, err := s.rdb.Eval(ctx, luaApplyEvent, []string{rkey, ikey},
			instanceID, pgAckedSeq, ev.Seq, ev.EventType,
			ev.Field, ev.Delta, ev.DeltaUTF16,
			ev.ItemJSON, boolFlag(ev.HasText), ev.Text, ev.TextUTF16,
			boolFlag(ev.HasOutput), ev.Output, ev.OutUTF16,
			keyTTLSeconds,
		)
		if err != nil {
			return biz.ProgressApplyResult{AckedSeq: acked}, fmt.Errorf("apply progress event %d: %w", ev.Seq, err)
		}
		status, newAcked, offset := parseLuaResult(res)
		switch status {
		case "reject":
			return biz.ProgressApplyResult{AckedSeq: newAcked, Rejected: true}, nil
		case "skip":
			acked = max(acked, newAcked)
		case "ok":
			acked = newAcked
			switch ev.EventType {
			case "item.delta":
				pushes = append(pushes, biz.ProgressDeltaPush{
					ItemID:  ev.ItemID,
					Op:      "append",
					Field:   ev.Field,
					Content: ev.Delta,
					Offset:  offset,
				})
			case "item.updated":
				// Read merged content so keepStreamed text/output is preserved in replace push.
				merged := ev.ItemJSON
				if live, readErr := s.ReadItems(ctx, conversationID, []string{ev.ItemID}); readErr == nil {
					if acc, found := live[ev.ItemID]; found {
						merged = biz.MergeStreamedPayload(ev.ItemJSON, acc)
					}
				}
				pushes = append(pushes, biz.ProgressDeltaPush{
					ItemID:   ev.ItemID,
					Op:       "replace",
					ItemJSON: merged,
				})
			}
		}
	}
	return biz.ProgressApplyResult{AckedSeq: acked, Pushes: pushes}, nil
}

// ReadItems reads accumulated Redis content for unfinished item IDs.
func (s *RedisStore) ReadItems(ctx context.Context, conversationID string, itemIDs []string) (map[string]biz.InProgressItem, error) {
	out := make(map[string]biz.InProgressItem, len(itemIDs))
	for _, id := range itemIDs {
		fields, err := s.rdb.HGetAll(ctx, itemKey(conversationID, id))
		if err != nil || len(fields) == 0 {
			continue
		}
		tLen := parseIntDefault(fields["text_utf16"])
		oLen := parseIntDefault(fields["output_utf16"])
		out[id] = biz.InProgressItem{
			Text:        fields["text"],
			Output:      fields["output"],
			TextUTF16:   tLen,
			OutputUTF16: oLen,
			LatestItem:  fields["latest_item"],
		}
	}
	return out, nil
}

// DeleteItems deletes Redis in-progress keys after items are flushed to PostgreSQL.
func (s *RedisStore) DeleteItems(ctx context.Context, conversationID string, itemIDs []string) error {
	if len(itemIDs) == 0 {
		return nil
	}
	keys := make([]string, 0, len(itemIDs))
	for _, id := range itemIDs {
		keys = append(keys, itemKey(conversationID, id))
	}
	if err := s.rdb.Del(ctx, keys...); err != nil {
		return fmt.Errorf("delete redis item keys: %w", err)
	}
	return nil
}

func boolFlag(b bool) string {
	if b {
		return "1"
	}
	return "0"
}

func parseIntDefault(raw string) int {
	v, err := strconv.Atoi(raw)
	if err != nil {
		return 0
	}
	return v
}

func parseInt64Default(raw string) int64 {
	v, err := strconv.ParseInt(raw, 10, 64)
	if err != nil {
		return 0
	}
	return v
}

func parseLuaResult(raw any) (status string, acked int64, offset int) {
	slice, ok := raw.([]any)
	if !ok || len(slice) < 3 {
		return "", 0, 0
	}
	if s, ok := slice[0].(string); ok {
		status = s
	}
	if s, ok := slice[1].(string); ok {
		acked = parseInt64Default(s)
	}
	if s, ok := slice[2].(string); ok {
		offset = parseIntDefault(s)
	}
	return status, acked, offset
}

// MemoryStore is an in-memory fallback implementation of biz.StreamState used when Redis is unset.
type MemoryStore struct {
	mu      sync.Mutex
	cursors map[string]memCursor
	items   map[string]map[string]biz.InProgressItem
}

type memCursor struct {
	instanceID string
	ackedSeq   int64
}

var _ biz.StreamState = (*MemoryStore)(nil)

// NewMemory creates an in-memory StreamState fallback.
func NewMemory() *MemoryStore {
	return &MemoryStore{
		cursors: make(map[string]memCursor),
		items:   make(map[string]map[string]biz.InProgressItem),
	}
}

// GetAckedSeq reads the in-memory report cursor.
func (m *MemoryStore) GetAckedSeq(_ context.Context, conversationID, instanceID string) (int64, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	c := m.cursors[conversationID]
	if c.instanceID != instanceID {
		return 0, nil
	}
	return c.ackedSeq, nil
}

// AdvanceCursorFloor advances the in-memory cursor floor.
func (m *MemoryStore) AdvanceCursorFloor(_ context.Context, conversationID, instanceID string, floor int64) error {
	m.mu.Lock()
	defer m.mu.Unlock()
	c := m.cursors[conversationID]
	if c.instanceID != instanceID || floor > c.ackedSeq {
		m.cursors[conversationID] = memCursor{instanceID: instanceID, ackedSeq: floor}
	}
	return nil
}

// ApplyProgressSegment applies in-progress events in memory with identical semantics to RedisStore.
func (m *MemoryStore) ApplyProgressSegment(
	_ context.Context,
	conversationID, instanceID string,
	pgAckedSeq int64,
	events []biz.ProgressApplyInput,
) (biz.ProgressApplyResult, error) {
	m.mu.Lock()
	defer m.mu.Unlock()

	c := m.cursors[conversationID]
	curAcked := pgAckedSeq
	if c.instanceID == instanceID && c.ackedSeq > curAcked {
		curAcked = c.ackedSeq
	}
	convItems := m.items[conversationID]
	if convItems == nil {
		convItems = make(map[string]biz.InProgressItem)
		m.items[conversationID] = convItems
	}

	var pushes []biz.ProgressDeltaPush
	for i := range events {
		ev := &events[i]
		if ev.Seq <= curAcked {
			continue
		}
		if ev.Seq > curAcked+1 {
			return biz.ProgressApplyResult{AckedSeq: curAcked, Rejected: true}, nil
		}
		if push, ok := applyMemProgressEvent(convItems, ev); ok {
			pushes = append(pushes, push)
		}
		curAcked = ev.Seq
		m.cursors[conversationID] = memCursor{instanceID: instanceID, ackedSeq: curAcked}
	}
	return biz.ProgressApplyResult{AckedSeq: curAcked, Pushes: pushes}, nil
}

func applyMemProgressEvent(convItems map[string]biz.InProgressItem, ev *biz.ProgressApplyInput) (biz.ProgressDeltaPush, bool) {
	acc := convItems[ev.ItemID]
	switch ev.EventType {
	case "item.delta":
		var offset int
		if ev.Field == "output" {
			offset = acc.OutputUTF16
			acc.Output += ev.Delta
			acc.OutputUTF16 += ev.DeltaUTF16
		} else {
			offset = acc.TextUTF16
			acc.Text += ev.Delta
			acc.TextUTF16 += ev.DeltaUTF16
		}
		convItems[ev.ItemID] = acc
		return biz.ProgressDeltaPush{
			ItemID:  ev.ItemID,
			Op:      "append",
			Field:   ev.Field,
			Content: ev.Delta,
			Offset:  offset,
		}, true
	case "item.updated":
		acc.LatestItem = ev.ItemJSON
		if ev.HasText {
			acc.Text = ev.Text
			acc.TextUTF16 = ev.TextUTF16
		}
		if ev.HasOutput {
			acc.Output = ev.Output
			acc.OutputUTF16 = ev.OutUTF16
		}
		convItems[ev.ItemID] = acc
		return biz.ProgressDeltaPush{
			ItemID:   ev.ItemID,
			Op:       "replace",
			ItemJSON: biz.MergeStreamedPayload(ev.ItemJSON, acc),
		}, true
	default:
		return biz.ProgressDeltaPush{}, false
	}
}

// ReadItems returns in-memory accumulated item states.
func (m *MemoryStore) ReadItems(_ context.Context, conversationID string, itemIDs []string) (map[string]biz.InProgressItem, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	convItems := m.items[conversationID]
	out := make(map[string]biz.InProgressItem, len(itemIDs))
	for _, id := range itemIDs {
		if v, ok := convItems[id]; ok {
			out[id] = v
		}
	}
	return out, nil
}

// DeleteItems removes in-memory item entries.
func (m *MemoryStore) DeleteItems(_ context.Context, conversationID string, itemIDs []string) error {
	m.mu.Lock()
	defer m.mu.Unlock()
	convItems := m.items[conversationID]
	for _, id := range itemIDs {
		delete(convItems, id)
	}
	return nil
}

// ensure json import stays used for any future diagnostics.
var _ = json.Valid
