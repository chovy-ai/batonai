package conversation

import (
	"context"
	"encoding/json"
	"fmt"
	"math"

	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/contract"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/internal/biz/session"
	"github.com/chovy-ai/batonai/shared/errs"
)

// Resources panel bounds.
const (
	maxResourcePage = 50
	// MaxPreviewDiff bounds the diff ReadChange returns.
	MaxPreviewDiff = 512 * 1024
	// GeneratedImageName names an image item in the resources panel.
	GeneratedImageName = "智能体生成的图片"
)

// resourceSource is one message or item of the resources panel, at its seq.
type resourceSource struct {
	seq     int64
	entries []contract.SessionResource
}

// ListResources pages the session's message attachments and the file changes and images of its
// settled items, newest first, before an item or message seq (0 for the newest). NextBefore is
// the seq to continue from; Incomplete reports that some provider could not list its changes.
func (e *Engine) ListResources(ctx context.Context, id string, beforeSeq int64, limit int32) (contract.ResourcePage, error) {
	if beforeSeq < 0 || limit < 0 {
		return contract.ResourcePage{}, fmt.Errorf("list session resources: %w", errs.ErrInvalidArgument)
	}
	if beforeSeq == 0 {
		beforeSeq = math.MaxInt64
	}
	if limit == 0 || limit > maxResourcePage {
		limit = maxResourcePage
	}
	var out contract.ResourcePage
	err := e.tx.InReadTx(ctx, func(ctx context.Context) error {
		if _, err := e.readSession(ctx, id); err != nil {
			return err
		}
		sources, err := e.resourceSources(ctx, id, beforeSeq, int64(limit)+1)
		if err != nil {
			return err
		}
		out = contract.ResourcePage{Entries: []contract.SessionResource{}}
		if len(sources) > int(limit) {
			sources = sources[:limit]
			out.NextBefore = sources[len(sources)-1].seq
		}
		for _, source := range sources {
			out.Entries = append(out.Entries, source.entries...)
		}
		out.Incomplete, err = e.repo.IncompleteChanges(ctx, id)
		return wrapNonNil("read change coverage", err)
	})
	if err != nil {
		return contract.ResourcePage{}, fmt.Errorf("list session resources: %w", err)
	}
	return out, nil
}

// resourceSources reads up to n messages with attachments and n resource items before a seq
// and merges them newest first.
func (e *Engine) resourceSources(ctx context.Context, id string, before, n int64) ([]resourceSource, error) {
	attachments, err := e.repo.ResourceAttachments(ctx, id, before, n*contract.MaxAttachments)
	if err != nil {
		return nil, fmt.Errorf("read message attachments: %w", err)
	}
	var messages []resourceSource
	for i := range attachments {
		attachment := attachments[i].Attachment
		entry := contract.SessionResource{Seq: attachments[i].Seq, TurnID: attachments[i].TurnID, Attachment: &attachment}
		if last := len(messages) - 1; last >= 0 && messages[last].seq == attachments[i].Seq {
			messages[last].entries = append(messages[last].entries, entry)
			continue
		}
		messages = append(messages, resourceSource{seq: attachments[i].Seq, entries: []contract.SessionResource{entry}})
	}
	rows, err := e.repo.ResourceItems(ctx, id, before, n)
	if err != nil {
		return nil, fmt.Errorf("read resource items: %w", err)
	}
	items := make([]resourceSource, 0, len(rows))
	for i := range rows {
		entries, err := itemResources(&rows[i])
		if err != nil {
			return nil, err
		}
		items = append(items, resourceSource{seq: rows[i].Seq, entries: entries})
	}
	return mergeSources(messages, items), nil
}

// mergeSources merges two lists sorted by descending seq.
func mergeSources(a, b []resourceSource) []resourceSource {
	out := make([]resourceSource, 0, len(a)+len(b))
	for len(a) > 0 && len(b) > 0 {
		if a[0].seq > b[0].seq {
			out, a = append(out, a[0]), a[1:]
		} else {
			out, b = append(out, b[0]), b[1:]
		}
	}
	return append(append(out, a...), b...)
}

// itemResources lists an item's image or its file changes.
func itemResources(row *ItemRow) ([]contract.SessionResource, error) {
	var item contract.Item
	if err := json.Unmarshal([]byte(row.Payload), &item); err != nil {
		return nil, fmt.Errorf("decode resource item: %w", err)
	}
	if item.FileID != "" {
		return []contract.SessionResource{{
			Seq: row.Seq, TurnID: row.TurnID, ItemID: row.ItemID,
			File: &contract.FileRef{ID: item.FileID, Name: GeneratedImageName, MimeType: item.MimeType},
		}}, nil
	}
	if item.Changes == nil {
		return nil, nil
	}
	out := make([]contract.SessionResource, 0, len(*item.Changes))
	for i, change := range *item.Changes {
		out = append(out, contract.SessionResource{
			Seq: row.Seq, TurnID: row.TurnID, ItemID: row.ItemID,
			Change: &contract.ChangeRevision{
				Index: count32(int64(i)), Path: change.Path, MovePath: change.MovePath, Kind: change.Kind,
				HasDiff: change.Diff != "", Status: item.Status, Evidence: change.Evidence,
			},
		})
	}
	return out, nil
}

// ReadChange reads one file change of an item; an unknown item or index, or a diff larger than
// MaxPreviewDiff, fails with errs.ErrInvalidArgument.
func (e *Engine) ReadChange(ctx context.Context, id, itemID string, index int32) (contract.FileEdit, error) {
	if itemID == "" || index < 0 {
		return contract.FileEdit{}, fmt.Errorf("read file change: %w", errs.ErrInvalidArgument)
	}
	var row ItemRow
	err := e.tx.InReadTx(ctx, func(ctx context.Context) error {
		if _, err := e.readSession(ctx, id); err != nil {
			return err
		}
		var ok bool
		var err error
		if row, ok, err = e.repo.Item(ctx, id, itemID); err != nil {
			return fmt.Errorf("read changed item: %w", err)
		} else if !ok {
			return errs.ErrInvalidArgument
		}
		return nil
	})
	if err != nil {
		return contract.FileEdit{}, fmt.Errorf("read file change: %w", err)
	}
	change, err := changeOf(&row, index)
	if err != nil {
		return contract.FileEdit{}, fmt.Errorf("read file change: %w", err)
	}
	if len(change.Diff) > MaxPreviewDiff {
		return contract.FileEdit{}, fmt.Errorf("file change exceeds the preview size: %w", errs.ErrInvalidArgument)
	}
	return change, nil
}

func changeOf(row *ItemRow, index int32) (contract.FileEdit, error) {
	var item contract.Item
	if err := json.Unmarshal([]byte(row.Payload), &item); err != nil {
		return contract.FileEdit{}, fmt.Errorf("decode changed item: %w", err)
	}
	if item.Changes == nil || int(index) >= len(*item.Changes) {
		return contract.FileEdit{}, errs.ErrInvalidArgument
	}
	return (*item.Changes)[index], nil
}

// ReadUsage combines a session's latest stored context measurement (when id is set) with the
// provider account's quota, scoped to the active native session. A quota that cannot be read is
// marked unavailable; a context without a limit takes the account's model limit.
func (e *Engine) ReadUsage(ctx context.Context, provider contract.Provider, id string, force bool) (contract.ProviderUsage, error) {
	if !session.ValidProvider(provider, e.providers) {
		return contract.ProviderUsage{}, fmt.Errorf("read usage of an unregistered provider: %w", errs.ErrInvalidArgument)
	}
	var out contract.ProviderUsage
	var scope contract.UsageScope
	if id != "" {
		var err error
		if scope, out.Context, err = e.usageScope(ctx, provider, id); err != nil {
			return contract.ProviderUsage{}, fmt.Errorf("read session usage: %w", err)
		}
	}
	account, err := e.runtime.ReadUsage(ctx, provider, scope, force)
	if err != nil {
		if ctx.Err() != nil {
			return contract.ProviderUsage{}, fmt.Errorf("read provider quota: %w", ctx.Err())
		}
		e.logger.WarnContext(ctx, "provider quota unavailable", "provider", provider, "error", err)
		account.Unavailable = true
	}
	out.Account = account
	if out.Context != nil && out.Context.LimitTokens == nil {
		if limit := account.ModelLimits[out.Context.Model]; limit > 0 {
			out.Context.LimitTokens = &limit
		}
	}
	return out, nil
}

// usageScope reads the session's cwd, its active native reference and its latest context.
func (e *Engine) usageScope(ctx context.Context, provider contract.Provider, id string) (contract.UsageScope, *contract.ContextUsage, error) {
	var scope contract.UsageScope
	var usage *contract.ContextUsage
	err := e.tx.InReadTx(ctx, func(ctx context.Context) error {
		row, err := e.readSession(ctx, id)
		if err != nil {
			return err
		}
		if row.Provider != provider {
			return fmt.Errorf("read usage of another provider: %w", errs.ErrInvalidArgument)
		}
		scope.Cwd = row.Cwd
		if row.ActiveNativeSessionID != "" {
			native, err := e.repo.Native(ctx, row.ActiveNativeSessionID)
			if err != nil {
				return fmt.Errorf("read active native session: %w", err)
			}
			scope.NativeRef = native.NativeRef
		}
		latest, ok, err := e.repo.LatestContext(ctx, id)
		if err != nil {
			return fmt.Errorf("read latest context usage: %w", err)
		}
		if ok {
			usage = &latest
		}
		return nil
	})
	return scope, usage, wrapNonNil("read usage scope", err)
}

// StopBackgroundTasks asks the provider to stop the session's running background tasks. When
// the provider no longer has the native session, the tasks are cancelled in storage instead.
func (e *Engine) StopBackgroundTasks(ctx context.Context, id string) error {
	if err := e.tx.RequireNoWriteTx(ctx); err != nil {
		return fmt.Errorf("stop background tasks: %w", err)
	}
	var native string
	var refs []string
	err := e.tx.InReadTx(ctx, func(ctx context.Context) error {
		row, err := e.readSession(ctx, id)
		if err != nil {
			return err
		}
		tasks, err := e.repo.OpenBackgroundTasks(ctx, id)
		if err != nil {
			return fmt.Errorf("read open background tasks: %w", err)
		}
		native = row.ActiveNativeSessionID
		for i := range tasks {
			refs = append(refs, tasks[i].TaskRef)
		}
		return nil
	})
	if err != nil || len(refs) == 0 {
		return wrapNonNil("stop background tasks", err)
	}
	err = e.runtime.StopBackgroundTasks(ctx, native, refs)
	if err == nil {
		return nil
	}
	if !noRunning(err) {
		return fmt.Errorf("stop background tasks: %w: %w", contract.FailureCode(err), err)
	}
	err = e.change(ctx, id, func(u *unit) error {
		if u.row.ActiveNativeSessionID != native {
			return nil
		}
		return u.cancelBackgroundTasks()
	})
	return wrapNonNil("cancel orphaned background tasks", err)
}

func wrapNonNil(what string, err error) error {
	if err == nil {
		return nil
	}
	return fmt.Errorf("%s: %w", what, err)
}
