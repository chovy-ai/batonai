// Package service exposes Connect RPC handlers for modules/github.
package service

import (
	"math"
	"time"

	"google.golang.org/protobuf/types/known/timestamppb"

	"github.com/chovy-ai/batonai/daemon/internal/modules/github/contract"
	v1 "github.com/chovy-ai/batonai/shared/gen/batonai/daemon/v1"
)

func clampInt32(v int) int32 {
	if v > math.MaxInt32 {
		return math.MaxInt32
	}
	if v < math.MinInt32 {
		return math.MinInt32
	}
	return int32(v)
}

func timestampOrNil(t time.Time) *timestamppb.Timestamp {
	if t.IsZero() {
		return nil
	}
	return timestamppb.New(t)
}

func timestampPtrOrNil(t *time.Time) *timestamppb.Timestamp {
	if t == nil || t.IsZero() {
		return nil
	}
	return timestamppb.New(*t)
}

func repoRefFromProto(ref *v1.GitHubRepoRef) contract.RepoRef {
	if ref == nil {
		return contract.RepoRef{}
	}
	return contract.RepoRef{
		Host:  ref.GetHost(),
		Owner: ref.GetOwner(),
		Repo:  ref.GetRepo(),
	}
}

func repoRefToProto(ref *contract.RepoRef) *v1.GitHubRepoRef {
	if ref == nil {
		return nil
	}
	return &v1.GitHubRepoRef{
		Host:  ref.Host,
		Owner: ref.Owner,
		Repo:  ref.Repo,
	}
}

func accountSelectorFromLogin(login string) contract.AccountSelector {
	return contract.AccountSelector{Login: login}
}

func pageInputFromProto(p *v1.GitHubPageInput) contract.PageInput {
	if p == nil {
		return contract.PageInput{}
	}
	return contract.PageInput{
		Page:    int(p.GetPage()),
		PerPage: int(p.GetPerPage()),
	}
}

func pageInfoToProto(p contract.PageInfo) *v1.GitHubPageInfo {
	return &v1.GitHubPageInfo{
		NextPage:    clampInt32(p.NextPage),
		EndCursor:   p.EndCursor,
		HasNextPage: p.HasNextPage,
		TotalCount:  clampInt32(p.TotalCount),
	}
}

func userToProto(u *contract.User) *v1.GitHubUser {
	if u == nil {
		return nil
	}
	return &v1.GitHubUser{
		Login:     u.Login,
		AvatarUrl: u.AvatarURL,
		HtmlUrl:   u.HTMLURL,
		Name:      u.Name,
		UserType:  u.Type,
	}
}

func userPtrToProto(u *contract.User) *v1.GitHubUser {
	if u == nil || u.Login == "" {
		return nil
	}
	return userToProto(u)
}

func reactionGroupToProto(g contract.ReactionGroup) *v1.GitHubReactionGroup {
	return &v1.GitHubReactionGroup{
		Content:          string(g.Content),
		TotalCount:       clampInt32(g.TotalCount),
		ViewerHasReacted: g.ViewerHasReacted,
		SampleLogins:     g.SampleLogins,
	}
}

func reactionGroupsToProto(groups []contract.ReactionGroup) []*v1.GitHubReactionGroup {
	if len(groups) == 0 {
		return nil
	}
	out := make([]*v1.GitHubReactionGroup, 0, len(groups))
	for _, g := range groups {
		out = append(out, reactionGroupToProto(g))
	}
	return out
}

func usersToProto(users []contract.User) []*v1.GitHubUser {
	out := make([]*v1.GitHubUser, 0, len(users))
	for i := range users {
		out = append(out, userToProto(&users[i]))
	}
	return out
}

func labelToProto(l contract.Label) *v1.GitHubLabel {
	return &v1.GitHubLabel{
		Name:        l.Name,
		Color:       l.Color,
		Description: l.Description,
	}
}

func labelsToProto(labels []contract.Label) []*v1.GitHubLabel {
	out := make([]*v1.GitHubLabel, 0, len(labels))
	for _, l := range labels {
		out = append(out, labelToProto(l))
	}
	return out
}

func milestoneToProto(m *contract.Milestone) *v1.GitHubMilestone {
	if m == nil {
		return nil
	}
	return &v1.GitHubMilestone{
		Number:      clampInt32(m.Number),
		Title:       m.Title,
		Status:      m.Status,
		Description: m.Description,
		DueAt:       timestampPtrOrNil(m.DueAt),
	}
}

func authStatusToProto(s *contract.AuthStatus) *v1.GitHubAuthStatus {
	accounts := make([]*v1.GitHubAuthAccount, 0, len(s.Accounts))
	for i := range s.Accounts {
		a := &s.Accounts[i]
		accounts = append(accounts, &v1.GitHubAuthAccount{
			Host:        a.Host,
			Login:       a.Login,
			Active:      a.Active,
			Status:      a.Status,
			GitProtocol: a.GitProtocol,
			Scopes:      a.Scopes,
			TokenSource: a.TokenSource,
		})
	}
	return &v1.GitHubAuthStatus{
		Installed: s.Installed,
		GhVersion: s.GHVersion,
		Accounts:  accounts,
	}
}

func loginSessionToProto(s *contract.LoginSession) *v1.GitHubLoginSession {
	return &v1.GitHubLoginSession{
		LoginId:         s.ID,
		Host:            s.Host,
		Status:          string(s.Status),
		OneTimeCode:     s.OneTimeCode,
		VerificationUrl: s.VerificationURL,
		Login:           s.Login,
		ErrorMsg:        s.ErrorMsg,
		CreatedAt:       timestampOrNil(s.CreatedAt),
		UpdatedAt:       timestampOrNil(s.UpdatedAt),
	}
}

func repoToProto(r *contract.Repo) *v1.GitHubRepo {
	return &v1.GitHubRepo{
		Host:               r.Host,
		Owner:              r.Owner,
		Repo:               r.Name,
		FullName:           r.FullName,
		NativeRef:          r.NativeRef,
		DefaultBranch:      r.DefaultBranch,
		IsPrivate:          r.IsPrivate,
		IsArchived:         r.IsArchived,
		HtmlUrl:            r.HTMLURL,
		MergeCommitAllowed: r.MergeCommitAllowed,
		SquashMergeAllowed: r.SquashMergeAllowed,
		RebaseMergeAllowed: r.RebaseMergeAllowed,
		AutoMergeAllowed:   r.AutoMergeAllowed,
		ViewerPermission:   r.ViewerPermission,
		Permissions: &v1.GitHubRepoPermissions{
			Admin:    r.Permissions.Admin,
			Maintain: r.Permissions.Maintain,
			Push:     r.Permissions.Push,
			Triage:   r.Permissions.Triage,
			Pull:     r.Permissions.Pull,
		},
	}
}

func pullRequestToProto(pr *contract.PullRequest) *v1.GitHubPullRequest {
	if pr == nil {
		return nil
	}
	return &v1.GitHubPullRequest{
		Host:                  pr.Host,
		Owner:                 pr.Owner,
		Repo:                  pr.Repo,
		Number:                clampInt32(pr.Number),
		NativeRef:             pr.NativeRef,
		HtmlUrl:               pr.HTMLURL,
		Title:                 pr.Title,
		Body:                  pr.Body,
		Author:                userToProto(&pr.Author),
		Status:                string(pr.Status),
		IsDraft:               pr.IsDraft,
		BaseBranch:            pr.BaseBranch,
		HeadBranch:            pr.HeadBranch,
		HeadSha:               pr.HeadSHA,
		Additions:             clampInt32(pr.Additions),
		Deletions:             clampInt32(pr.Deletions),
		ChangedFiles:          clampInt32(pr.ChangedFiles),
		Mergeability:          string(pr.Mergeability),
		MergeStateStatus:      pr.MergeStateStatus,
		AutoMergeMethod:       string(pr.AutoMergeMethod),
		ChecksStatus:          string(pr.ChecksStatus),
		ReviewStatus:          string(pr.ReviewStatus),
		UnresolvedThreadCount: clampInt32(pr.UnresolvedThreadCount),
		CommentCount:          clampInt32(pr.CommentCount),
		Labels:                labelsToProto(pr.Labels),
		Assignees:             usersToProto(pr.Assignees),
		RequestedReviewers:    usersToProto(pr.RequestedReviewers),
		MergedAt:              timestampPtrOrNil(pr.MergedAt),
		ClosedAt:              timestampPtrOrNil(pr.ClosedAt),
		CreatedAt:             timestampOrNil(pr.CreatedAt),
		UpdatedAt:             timestampOrNil(pr.UpdatedAt),
		ViewerCanUpdate:       pr.ViewerCanUpdate,
		ViewerDidAuthor:       pr.ViewerDidAuthor,
		ViewerCanUpdateBranch: pr.ViewerCanUpdateBranch,
		BehindBy:              clampInt32(pr.BehindBy),
		HeadBranchDeletable:   pr.HeadBranchDeletable,
		IsCrossRepository:     pr.IsCrossRepository,
		HeadRepoOwner:         pr.HeadRepoOwner,
		MergedBy:              userPtrToProto(pr.MergedBy),
		ReactionGroups:        reactionGroupsToProto(pr.ReactionGroups),
	}
}

func commentToProto(c *contract.Comment) *v1.GitHubComment {
	return &v1.GitHubComment{
		Id:             c.ID,
		NativeRef:      c.NativeRef,
		Author:         userToProto(&c.Author),
		Body:           c.Body,
		HtmlUrl:        c.HTMLURL,
		CreatedAt:      timestampOrNil(c.CreatedAt),
		UpdatedAt:      timestampOrNil(c.UpdatedAt),
		IsMinimized:    c.IsMinimized,
		ReactionGroups: reactionGroupsToProto(c.ReactionGroups),
	}
}

func commentsToProto(comments []contract.Comment) []*v1.GitHubComment {
	out := make([]*v1.GitHubComment, 0, len(comments))
	for i := range comments {
		out = append(out, commentToProto(&comments[i]))
	}
	return out
}

func prReviewToProto(r *contract.PRReview) *v1.GitHubPRReview {
	return &v1.GitHubPRReview{
		NativeRef:      r.NativeRef,
		Id:             r.ID,
		Author:         userToProto(&r.Author),
		Decision:       string(r.Decision),
		Body:           r.Body,
		CommitSha:      r.CommitSHA,
		HtmlUrl:        r.HTMLURL,
		SubmittedAt:    timestampPtrOrNil(r.SubmittedAt),
		IsMinimized:    r.IsMinimized,
		ReactionGroups: reactionGroupsToProto(r.ReactionGroups),
	}
}

func prThreadCommentToProto(c *contract.PRThreadComment) *v1.GitHubPRThreadComment {
	return &v1.GitHubPRThreadComment{
		NativeRef:      c.NativeRef,
		Id:             c.ID,
		Author:         userToProto(&c.Author),
		Body:           c.Body,
		HtmlUrl:        c.HTMLURL,
		CreatedAt:      timestampOrNil(c.CreatedAt),
		UpdatedAt:      timestampOrNil(c.UpdatedAt),
		IsMinimized:    c.IsMinimized,
		ReactionGroups: reactionGroupsToProto(c.ReactionGroups),
	}
}

func prThreadToProto(t *contract.PRThread) *v1.GitHubPRThread {
	comments := make([]*v1.GitHubPRThreadComment, 0, len(t.Comments))
	for i := range t.Comments {
		comments = append(comments, prThreadCommentToProto(&t.Comments[i]))
	}
	return &v1.GitHubPRThread{
		NativeRef:         t.NativeRef,
		Path:              t.Path,
		Line:              clampInt32(t.Line),
		Side:              t.Side,
		IsResolved:        t.IsResolved,
		IsOutdated:        t.IsOutdated,
		Comments:          comments,
		OriginalLine:      clampInt32(t.OriginalLine),
		StartLine:         clampInt32(t.StartLine),
		StartSide:         t.StartSide,
		OriginalStartLine: clampInt32(t.OriginalStartLine),
		DiffHunk:          t.DiffHunk,
		CommitId:          t.CommitID,
	}
}

func viewedStatesToProto(files []contract.PRFileViewedState) []*v1.GitHubPRFileViewedState {
	out := make([]*v1.GitHubPRFileViewedState, 0, len(files))
	for _, f := range files {
		out = append(out, &v1.GitHubPRFileViewedState{
			Path:        f.Path,
			ViewedState: string(f.ViewedState),
		})
	}
	return out
}

func timelineItemToProto(item *contract.PRTimelineItem) *v1.GitHubPRTimelineItem {
	out := &v1.GitHubPRTimelineItem{
		NativeRef:        item.NativeRef,
		Kind:             item.Kind,
		Actor:            userToProto(&item.Actor),
		CreatedAt:        timestampOrNil(item.CreatedAt),
		PreviousTitle:    item.PreviousTitle,
		CurrentTitle:     item.CurrentTitle,
		BeforeSha:        item.BeforeSHA,
		AfterSha:         item.AfterSHA,
		PreviousBase:     item.PreviousBase,
		CurrentBase:      item.CurrentBase,
		TargetUser:       userPtrToProto(item.TargetUser),
		DismissalMessage: item.DismissalMessage,
		ReviewNativeRef:  item.ReviewNativeRef,
	}
	if item.Label != nil {
		out.Label = labelToProto(*item.Label)
	}
	return out
}

func issueToProto(issue *contract.GitHubIssue) *v1.GitHubIssue {
	return &v1.GitHubIssue{
		Host:         issue.Host,
		Owner:        issue.Owner,
		Repo:         issue.Repo,
		Number:       clampInt32(issue.Number),
		NativeRef:    issue.NativeRef,
		HtmlUrl:      issue.HTMLURL,
		Title:        issue.Title,
		Body:         issue.Body,
		Author:       userToProto(&issue.Author),
		Status:       string(issue.Status),
		StatusReason: string(issue.StatusReason),
		Labels:       labelsToProto(issue.Labels),
		Assignees:    usersToProto(issue.Assignees),
		Milestone:    milestoneToProto(issue.Milestone),
		CommentCount: clampInt32(issue.CommentCount),
		ClosedAt:     timestampPtrOrNil(issue.ClosedAt),
		CreatedAt:    timestampOrNil(issue.CreatedAt),
		UpdatedAt:    timestampOrNil(issue.UpdatedAt),
	}
}

func stringListPtr(list *v1.GitHubStringList) *[]string {
	if list == nil {
		return nil
	}
	vals := list.GetValues()
	if vals == nil {
		vals = []string{}
	}
	return &vals
}
