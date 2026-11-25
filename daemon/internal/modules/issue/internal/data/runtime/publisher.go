package runtime

import (
	"context"
	"log/slog"

	"github.com/chovy-ai/batonai/daemon/internal/infra/stream"
	"github.com/chovy-ai/batonai/daemon/internal/modules/issue/contract"
	"github.com/chovy-ai/batonai/daemon/internal/modules/issue/internal/biz/board"
	"github.com/chovy-ai/batonai/daemon/internal/modules/issue/internal/biz/comment"
	"github.com/chovy-ai/batonai/daemon/internal/modules/issue/internal/biz/execution"
)

// Publisher delivers post-commit issue, comment, activity, and task notifications over stream.Hub.
type Publisher struct {
	hub    stream.Hub
	logger *slog.Logger
}

var (
	_ board.EventPublisher     = (*Publisher)(nil)
	_ comment.EventPublisher   = (*Publisher)(nil)
	_ execution.EventPublisher = (*Publisher)(nil)
)

// NewPublisher constructs an EventPublisher backed by stream.Hub.
func NewPublisher(hub stream.Hub, logger *slog.Logger) *Publisher {
	if logger == nil {
		logger = slog.Default()
	}
	return &Publisher{hub: hub, logger: logger.With("module", "issue")}
}

// PublishIssueUpdated pushes an issue summary to the global "issues" topic and detail update to "issue:<id>".
func (p *Publisher) PublishIssueUpdated(ctx context.Context, listSeq int64, item *contract.Issue) {
	if item == nil {
		return
	}
	p.publish(ctx, contract.TopicIssues, issueSummariesMessage{
		Type:    contract.PushIssueSummaries,
		ListSeq: listSeq,
		Issues:  []contract.Issue{*item},
	})
	p.publish(ctx, contract.TopicIssuePrefix+item.ID, issueUpdatedMessage{
		Type:  contract.PushIssueUpdated,
		Issue: *item,
	})
}

// PublishIssueDeleted pushes a committed issue deletion to the global "issues" topic.
func (p *Publisher) PublishIssueDeleted(ctx context.Context, issueID string, listSeq int64) {
	p.publish(ctx, contract.TopicIssues, issueDeletedMessage{
		Type:    contract.PushIssueDeleted,
		IssueID: issueID,
		ListSeq: listSeq,
	})
}

// PublishCommentCreated pushes a newly created comment to "issue:<issue_id>".
func (p *Publisher) PublishCommentCreated(ctx context.Context, item *contract.IssueComment) {
	if item == nil {
		return
	}
	p.publish(ctx, contract.TopicIssuePrefix+item.IssueID, commentEventMessage{
		Type:    contract.PushCommentCreated,
		Comment: *item,
	})
}

// PublishCommentUpdated pushes an updated or soft-deleted comment to "issue:<issue_id>".
func (p *Publisher) PublishCommentUpdated(ctx context.Context, item *contract.IssueComment) {
	if item == nil {
		return
	}
	p.publish(ctx, contract.TopicIssuePrefix+item.IssueID, commentEventMessage{
		Type:    contract.PushCommentUpdated,
		Comment: *item,
	})
}

// PublishCommentDeleted pushes a hard-deleted comment ID to "issue:<issue_id>".
func (p *Publisher) PublishCommentDeleted(ctx context.Context, issueID, commentID string) {
	p.publish(ctx, contract.TopicIssuePrefix+issueID, commentDeletedMessage{
		Type:      contract.PushCommentDeleted,
		IssueID:   issueID,
		CommentID: commentID,
	})
}

// PublishActivityCreated pushes an audit activity entry to "issue:<issue_id>".
func (p *Publisher) PublishActivityCreated(ctx context.Context, item *contract.IssueActivity) {
	if item == nil {
		return
	}
	p.publish(ctx, contract.TopicIssuePrefix+item.IssueID, activityCreatedMessage{
		Type:     contract.PushActivityCreated,
		Activity: *item,
	})
}

// PublishTaskUpdated pushes a task lifecycle update to "issue:<issue_id>".
func (p *Publisher) PublishTaskUpdated(ctx context.Context, item *contract.IssueTask) {
	if item == nil {
		return
	}
	p.publish(ctx, contract.TopicIssuePrefix+item.IssueID, taskUpdatedMessage{
		Type: contract.PushTaskUpdated,
		Task: *item,
	})
}

// PublishTaskEvents pushes committed agentrun session events to "issue_task:<task_id>".
func (p *Publisher) PublishTaskEvents(ctx context.Context, taskID string, events []contract.SessionEvent) {
	if len(events) == 0 {
		return
	}
	p.publish(ctx, contract.TopicIssueTaskPrefix+taskID, taskEventsMessage{
		Type:   contract.PushTaskEvents,
		TaskID: taskID,
		Events: events,
	})
}

func (p *Publisher) publish(ctx context.Context, topic string, value any) {
	if p.hub == nil {
		return
	}
	if err := p.hub.Publish(topic, value); err != nil {
		p.logger.WarnContext(ctx, "publish issue stream event", "topic", topic, "error", err)
	}
}

type issueSummariesMessage struct {
	Type    string           `json:"type"`
	ListSeq int64            `json:"list_seq"`
	Issues  []contract.Issue `json:"issues"`
}

type issueUpdatedMessage struct {
	Type  string         `json:"type"`
	Issue contract.Issue `json:"issue"`
}

type issueDeletedMessage struct {
	Type    string `json:"type"`
	IssueID string `json:"issue_id"`
	ListSeq int64  `json:"list_seq"`
}

type commentEventMessage struct {
	Type    string                `json:"type"`
	Comment contract.IssueComment `json:"comment"`
}

type commentDeletedMessage struct {
	Type      string `json:"type"`
	IssueID   string `json:"issue_id"`
	CommentID string `json:"comment_id"`
}

type activityCreatedMessage struct {
	Type     string                 `json:"type"`
	Activity contract.IssueActivity `json:"activity"`
}

type taskUpdatedMessage struct {
	Type string             `json:"type"`
	Task contract.IssueTask `json:"task"`
}

type taskEventsMessage struct {
	Type   string                  `json:"type"`
	TaskID string                  `json:"task_id"`
	Events []contract.SessionEvent `json:"events"`
}
