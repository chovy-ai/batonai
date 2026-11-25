package agentconversationimpl

import (
	"context"
	"encoding/json"
	"fmt"

	biz "github.com/chovy-ai/batonai/daemon/internal/biz/agentconversation"
	"github.com/chovy-ai/batonai/daemon/internal/platform/agentrun"
	db "github.com/chovy-ai/batonai/daemon/internal/platform/store/agentconversation"
	"github.com/chovy-ai/batonai/shared/errs"
)

// ListConversations reads the summaries and their list cursor in the same snapshot.
func (s *Service) ListConversations(ctx context.Context, after int64) (biz.ConversationList, error) {
	var out biz.ConversationList
	defaultProject, err := s.defaultFolderProject()
	if err != nil {
		return out, err
	}
	err = s.store.InReadTx(ctx, func(ctx context.Context) error {
		q := s.queries(ctx)
		projects, err := s.listFolderProjects(ctx, q, defaultProject, s.clock.Now())
		if err != nil {
			return err
		}
		out.Projects = projects
		out.ProviderPermissions, err = listProviderPermissions(ctx, q)
		if err != nil {
			return err
		}
		seq, err := q.ListSeq(ctx)
		if err != nil {
			return fmt.Errorf("read list sequence: %w", err)
		}
		out.ListSeq = seq
		out.Conversations, err = s.listSummaries(ctx, q, after)
		return err
	})
	if err != nil {
		return out, fmt.Errorf("read conversation list: %w", err)
	}
	return out, nil
}

func (s *Service) listSummaries(ctx context.Context, q *db.Queries, after int64) ([]biz.Conversation, error) {
	rows, err := q.ListConversations(ctx, after)
	if err != nil {
		return nil, fmt.Errorf("list conversation summaries: %w", err)
	}
	ids := make([]string, len(rows))
	for i := range rows {
		ids[i] = rows[i].SessionID
	}
	sessions, err := s.agents.GetMany(ctx, ids)
	if err != nil {
		return nil, fmt.Errorf("read conversation sessions: %w", err)
	}
	byID := make(map[string]*agentrun.Session, len(sessions))
	for i := range sessions {
		byID[sessions[i].ID] = &sessions[i]
	}
	result := make([]biz.Conversation, 0, len(rows))
	for i := range rows {
		row := &rows[i]
		session, ok := byID[row.SessionID]
		if !ok {
			return nil, fmt.Errorf("read conversation %s session %s: %w", row.ID, row.SessionID, errs.ErrInternal)
		}
		result = append(result, summary(row, session))
	}
	return result, nil
}

// GetConversation reads one conversation and its recent turns and queue atomically.
func (s *Service) GetConversation(ctx context.Context, id string, limit int32) (biz.Snapshot, error) {
	var out biz.Snapshot
	err := s.store.InReadTx(ctx, func(ctx context.Context) error {
		row, err := s.read(ctx, id)
		if err != nil {
			return err
		}
		session, err := s.agents.Get(ctx, row.SessionID)
		if err != nil {
			return fmt.Errorf("read session snapshot: %w", err)
		}
		out.Conversation, out.Settings, out.LastSeq = summary(&row, &session), session.Settings, session.LastSeq
		q := s.queries(ctx)
		out.Turns, err = s.agents.ListTurns(ctx, row.SessionID, 0, limit)
		if err != nil {
			return fmt.Errorf("read recent session turns: %w", err)
		}
		out.Queue, err = queueContent(ctx, q, &row)
		return err
	})
	if err != nil {
		return out, fmt.Errorf("read conversation snapshot: %w", err)
	}
	return out, nil
}

// ListTurns reads an older page of complete turn content.
func (s *Service) ListTurns(ctx context.Context, id string, before int64, limit int32) (biz.TurnPage, error) {
	var page biz.TurnPage
	err := s.store.InReadTx(ctx, func(ctx context.Context) error {
		row, err := s.read(ctx, id)
		if err != nil {
			return err
		}
		page, err = s.agents.ListTurns(ctx, row.SessionID, before, limit)
		if err != nil {
			return fmt.Errorf("list session turns: %w", err)
		}
		return nil
	})
	if err != nil {
		return page, fmt.Errorf("read turn page: %w", err)
	}
	return page, nil
}

// GetTurnNavigation reads the turn directory and optional transcript in one snapshot.
func (s *Service) GetTurnNavigation(ctx context.Context, id string, query biz.TurnNavigationQuery) (biz.TurnNavigationPage, error) {
	var result biz.TurnNavigationPage
	err := s.store.InReadTx(ctx, func(ctx context.Context) error {
		row, err := s.read(ctx, id)
		if err != nil {
			return err
		}
		result, err = s.agents.TurnNavigation(ctx, row.SessionID, query)
		if err != nil {
			return fmt.Errorf("read session turn index: %w", err)
		}
		return nil
	})
	if err != nil {
		return result, fmt.Errorf("read conversation navigation: %w", err)
	}
	return result, nil
}

// ListEvents reads the sequence after a cursor, including non-final events.
func (s *Service) ListEvents(ctx context.Context, id string, after int64, limit int32) (biz.EventPage, error) {
	if after < 0 || limit < 0 {
		return biz.EventPage{}, errs.ErrInvalidArgument
	}
	var page biz.EventPage
	err := s.store.InReadTx(ctx, func(ctx context.Context) error {
		row, err := s.read(ctx, id)
		if err != nil {
			return err
		}
		page, err = s.agents.ListEvents(ctx, row.SessionID, after, limit)
		if err != nil {
			return fmt.Errorf("list session events: %w", err)
		}
		return nil
	})
	if err != nil {
		return page, fmt.Errorf("read event page: %w", err)
	}
	return page, nil
}

// GetQueue reads the current queue and its queued submissions.
func (s *Service) GetQueue(ctx context.Context, id string) (biz.QueueContent, error) {
	var out biz.QueueContent
	err := s.store.InReadTx(ctx, func(ctx context.Context) error {
		row, err := s.read(ctx, id)
		if err != nil {
			return err
		}
		out, err = queueContent(ctx, s.queries(ctx), &row)
		return err
	})
	if err != nil {
		return out, fmt.Errorf("read queue snapshot: %w", err)
	}
	return out, nil
}

func queueContent(ctx context.Context, q *db.Queries, row *db.Conversation) (biz.QueueContent, error) {
	items, err := q.QueuedSubmissions(ctx, row.ID)
	if err != nil {
		return biz.QueueContent{}, fmt.Errorf("read queued submissions: %w", err)
	}
	out := biz.QueueContent{Queue: biz.Queue{
		Revision: row.QueueRevision, Paused: row.QueuePaused != 0,
		PrioritySubmissionID: row.QueuePriorityTarget.String,
		Reason:               reason(row.QueueErrorCode, row.QueueErrorMsg), SubmissionIDs: make([]string, 0, len(items)),
	}}
	for i := range items {
		item := &items[i]
		out.Submissions = append(out.Submissions, submissionResource(item))
		out.Queue.SubmissionIDs = append(out.Queue.SubmissionIDs, item.ID)
	}
	return out, nil
}

func summary(row *db.Conversation, session *agentrun.Session) biz.Conversation {
	state := biz.StatusIdle
	if session.ActiveTurnID != "" {
		state = biz.StatusRunning
	}
	out := biz.Conversation{
		ID: row.ID, ListSeq: row.ListSeq, Provider: session.Provider, Title: row.Title,
		Cwd: session.Cwd, Status: state, Archived: row.Archived != 0, Pinned: row.Pinned != 0, QueueCount: count32(row.QueueCount),
		PendingInteractionCount: session.PendingInteractions, BackgroundTasks: session.BackgroundTasks, LastMessagePreview: row.LastMessagePreview,
		CreatedAt: instant(row.CreatedAt), UpdatedAt: instant(row.UpdatedAt),
		ProjectID: row.ProjectID.String, ParentConversationID: row.ParentConversationID.String,
		RunningDelegations: session.RunningDelegations,
	}
	if row.LastTurnSentAt.Valid {
		sentAt := instant(row.LastTurnSentAt.Int64)
		out.LastTurnSentAt = &sentAt
	}
	if row.CompletionSeq > 0 {
		out.Completion = &biz.CompletionPosition{TurnID: row.CompletedTurnID.String, Seq: row.CompletionSeq}
		out.ReadCompletionSeq = row.ReadCompletionSeq
	}
	if row.SideSourceID.Valid {
		out.Side = &biz.SideLineage{
			SourceID: row.SideSourceID.String, SourceTurnID: row.SideSourceTurnID.String, Quote: row.SideQuote.String,
		}
	}
	if row.ForkSourceID.Valid {
		out.Fork = &biz.ForkLineage{SourceID: row.ForkSourceID.String, SourceTurnID: row.ForkSourceTurnID.String}
	}
	return out
}

func submissionResource(row *db.Submission) biz.Submission {
	return biz.Submission{
		ID: row.ID, Status: row.Status, MessageID: row.MessageID.String,
		Item: json.RawMessage(row.Item), CreatedAt: instant(row.CreatedAt), RequestID: row.ClientRequestID.String,
	}
}
