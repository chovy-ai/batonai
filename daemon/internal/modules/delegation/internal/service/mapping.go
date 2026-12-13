// Package service exposes the delegation UI and signed model-tool Connect RPC services.
package service

import (
	"encoding/json"
	"fmt"
	"math"
	"time"

	"google.golang.org/protobuf/types/known/timestamppb"

	"github.com/chovy-ai/batonai/daemon/internal/modules/delegation/contract"
	v1 "github.com/chovy-ai/batonai/shared/gen/batonai/daemon/v1"
)

func mapSlice[A, B any](values []A, fn func(*A) *B) []*B {
	out := make([]*B, 0, len(values))
	for i := range values {
		out = append(out, fn(&values[i]))
	}
	return out
}

func ownerView(in contract.Owner) *v1.DelegationOwner {
	return &v1.DelegationOwner{Id: in.ID, AgentId: in.AgentID}
}

func targetView(in *contract.Target) *v1.DelegationTarget {
	return &v1.DelegationTarget{
		Kind:        in.Kind,
		Id:          in.ID,
		Name:        in.Name,
		Description: in.Description,
		Models:      mapSlice(in.Models, modelView),
	}
}

func modelView(in *contract.Model) *v1.ProviderModel {
	out := &v1.ProviderModel{
		Id:                     in.ID,
		Name:                   in.Name,
		Description:            in.Description,
		IsDefault:              in.Default,
		DefaultReasoningEffort: in.DefaultReasoningEffort,
	}
	for i := range in.ReasoningEfforts {
		e := in.ReasoningEfforts[i]
		out.ReasoningEfforts = append(out.ReasoningEfforts, &v1.ReasoningEffort{Id: e.ID, Description: e.Description})
	}
	for i := range in.ServiceTiers {
		t := in.ServiceTiers[i]
		out.ServiceTiers = append(out.ServiceTiers, &v1.ServiceTier{Id: t.ID, Name: t.Name, Description: t.Description})
	}
	return out
}

func taskView(in *contract.TaskState) *v1.DelegationTask {
	out := &v1.DelegationTask{
		TaskId:             in.TaskID,
		Parent:             ownerView(in.Parent),
		Owner:              ownerView(in.Owner),
		Target:             targetView(&in.Target),
		Title:              in.Title,
		Status:             in.Status,
		Rounds:             in.Rounds,
		Depth:              in.Depth,
		RootSessionId:      in.RootSessionID,
		RunningChildren:    in.RunningChildren,
		LastMessagePreview: in.LastMessagePreview,
		GrantUses:          in.GrantUses,
		UpdatedAt:          timestamppb.New(in.UpdatedAt),
	}
	if in.Interaction != nil {
		i := in.Interaction
		out.Interaction = &v1.Interaction{
			InteractionId: i.ID,
			TurnId:        i.TurnID,
			ItemId:        i.ItemID,
			Kind:          string(i.Kind),
			Status:        string(i.Status),
			Detached:      i.Detached,
			Request:       string(i.Request),
			Answer:        string(i.Answer),
			CreatedAt:     timestamppb.New(i.CreatedAt),
			ResolvedAt:    optionalTime(i.ResolvedAt),
		}
	}
	if in.Question != nil {
		out.Question = &v1.DelegationQuestion{
			Route:      in.Question.Route,
			Note:       in.Question.Note,
			AnsweredBy: in.Question.AnsweredBy,
		}
	}
	return out
}

func optionalTime(t *time.Time) *timestamppb.Timestamp {
	if t == nil {
		return nil
	}
	return timestamppb.New(*t)
}

func summaryView(in *contract.Summary) *v1.DelegationSummary {
	return &v1.DelegationSummary{Parent: ownerView(in.Parent), Running: in.Running, Waiting: in.Waiting}
}

func grantView(in *contract.GrantUse) *v1.DelegationGrantUse {
	return &v1.DelegationGrantUse{
		InteractionId: in.InteractionID,
		Action:        in.Action,
		Pattern:       in.Pattern,
		CreatedAt:     timestamppb.New(in.CreatedAt),
	}
}

func caller(in *v1.DelegationCaller) contract.Caller {
	return contract.Caller{SessionID: in.GetSessionId(), Token: in.GetToken()}
}

func paths(in []*v1.PathRef) []contract.PathRef {
	out := make([]contract.PathRef, 0, len(in))
	for i := range in {
		out = append(out, contract.PathRef{Path: in[i].GetPath(), Kind: in[i].GetKind()})
	}
	return out
}

func readView(in *contract.ReadResult) (*v1.ReadDelegationData, error) {
	out := &v1.ReadDelegationData{Task: taskView(&in.Task)}
	if in.Result != nil {
		out.Result = &v1.DelegationResult{Status: string(in.Result.Status), Text: in.Result.Text}
		if in.Result.Error != nil {
			out.Result.Error = &v1.Reason{Code: in.Result.Error.Code, Msg: in.Result.Error.Msg}
		}
	}
	if in.Steps != nil {
		for i := range in.Steps.Steps {
			step := in.Steps.Steps[i]
			out.Steps = append(out.Steps, &v1.DelegationStep{
				ItemId:   step.ID,
				Kind:     string(step.Kind),
				Status:   string(step.Status),
				Command:  step.Command,
				ExitCode: exitCode(step.ExitCode),
				Paths:    step.Paths,
				Tool:     step.Tool,
			})
		}
		out.Next = in.Steps.NextAfter
	}
	if in.Step != nil {
		step := in.Step
		raw, err := json.Marshal(step)
		if err != nil {
			return nil, fmt.Errorf("encode delegated step: %w", err)
		}
		out.Step = &v1.DelegationStepDetail{
			Step: &v1.DelegationStep{
				ItemId:   step.ID,
				Kind:     string(step.Kind),
				Status:   string(step.Status),
				Command:  step.Command,
				ExitCode: exitCode(step.ExitCode),
				Paths:    step.Paths,
				Tool:     step.Tool,
			},
			Content: string(raw),
		}
	}
	return out, nil
}

func exitCode(v *int) *int32 {
	if v == nil {
		return nil
	}
	return new(int32(max(math.MinInt32, min(*v, math.MaxInt32))))
}
