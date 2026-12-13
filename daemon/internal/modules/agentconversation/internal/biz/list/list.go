// Package list holds the pure rules of the main session list (B15): the three segments, page
// limits and the opaque keyset cursors over (last_turn_sent_at DESC, id DESC) used by segment
// pages and title search. Nothing here reads storage.
package list

import (
	"encoding/base64"
	"fmt"
	"math"
	"strconv"
	"strings"

	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/contract"
	"github.com/chovy-ai/batonai/shared/errs"
)

// Segment is the (archived, pinned) pair that selects one list segment.
type Segment struct {
	Archived bool
	Pinned   bool
}

// SegmentOf maps a segment name to its columns: pinned is (0, 1), recent (0, 0) and archived
// (1, 0). Any other name fails with errs.ErrInvalidArgument.
func SegmentOf(name string) (Segment, error) {
	switch name {
	case contract.SegmentPinned:
		return Segment{Pinned: true}, nil
	case contract.SegmentRecent:
		return Segment{}, nil
	case contract.SegmentArchived:
		return Segment{Archived: true}, nil
	default:
		return Segment{}, fmt.Errorf("unknown list segment %q: %w", name, errs.ErrInvalidArgument)
	}
}

// SegmentFor names the segment a main session belongs to.
func SegmentFor(archived, pinned bool) string {
	switch {
	case archived:
		return contract.SegmentArchived
	case pinned:
		return contract.SegmentPinned
	default:
		return contract.SegmentRecent
	}
}

// Limit returns the page size: DefaultListLimit when 0, at most MaxListLimit. A negative limit
// fails with errs.ErrInvalidArgument.
func Limit(limit int32) (int32, error) {
	switch {
	case limit < 0:
		return 0, fmt.Errorf("negative list limit: %w", errs.ErrInvalidArgument)
	case limit == 0:
		return contract.DefaultListLimit, nil
	default:
		return min(limit, contract.MaxListLimit), nil
	}
}

// ScopeSearch is the cursor scope of title search pages; segment pages use the segment name.
const ScopeSearch = "search"

// Cursor is the keyset position after the last row of a page.
type Cursor struct {
	SentAt int64
	ID     string
}

// First is the position before the first row: every row sorts after it.
func First() Cursor { return Cursor{SentAt: math.MaxInt64} }

// Encode makes the opaque cursor of position c within scope.
func Encode(scope string, c Cursor) string {
	return base64.RawURLEncoding.EncodeToString([]byte(scope + "|" + strconv.FormatInt(c.SentAt, 10) + "|" + c.ID))
}

// Decode reads a cursor made by Encode for the same scope; "" is the first page. A malformed
// cursor or one from another scope fails with errs.ErrInvalidArgument.
func Decode(scope, text string) (Cursor, error) {
	if text == "" {
		return First(), nil
	}
	data, err := base64.RawURLEncoding.DecodeString(text)
	if err != nil {
		return Cursor{}, fmt.Errorf("decode list cursor: %w: %w", errs.ErrInvalidArgument, err)
	}
	fields := strings.SplitN(string(data), "|", 3)
	if len(fields) != 3 || fields[0] != scope || fields[2] == "" {
		return Cursor{}, fmt.Errorf("list cursor does not belong to %q: %w", scope, errs.ErrInvalidArgument)
	}
	sentAt, err := strconv.ParseInt(fields[1], 10, 64)
	if err != nil {
		return Cursor{}, fmt.Errorf("decode list cursor position: %w: %w", errs.ErrInvalidArgument, err)
	}
	return Cursor{SentAt: sentAt, ID: fields[2]}, nil
}

// Page trims rows read with limit+1 to limit and returns the cursor after the last kept row,
// "" when there are no more rows.
func Page[T any](rows []T, limit int32, scope string, key func(*T) Cursor) ([]T, string) {
	if len(rows) <= int(limit) {
		return rows, ""
	}
	rows = rows[:limit]
	return rows, Encode(scope, key(&rows[len(rows)-1]))
}
