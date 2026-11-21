package agent

import (
	"google.golang.org/protobuf/types/known/timestamppb"

	biz "github.com/chovy-ai/batonai/daemon/internal/biz/agent"
	v1 "github.com/chovy-ai/batonai/shared/gen/batonai/daemon/v1"
)

func memoryEntry(value *biz.MemoryEntry) *v1.MemoryEntry {
	return &v1.MemoryEntry{
		Path: value.Path, Title: value.Title, Description: value.Description, Body: value.Body, Source: value.Source,
		CreatedAt: timestamppb.New(value.CreatedAt), UpdatedAt: timestamppb.New(value.UpdatedAt),
	}
}

func memoryHit(value *biz.MemoryHit) *v1.MemoryHit {
	return &v1.MemoryHit{Path: value.Path, Title: value.Title, Snippet: value.Snippet}
}

func trashEntry(value *biz.TrashEntry) *v1.MemoryTrashEntry {
	return &v1.MemoryTrashEntry{
		TrashPath: value.TrashPath, OriginalPath: value.OriginalPath, Title: value.Title, DeletedAt: timestamppb.New(value.DeletedAt),
	}
}

func memoryWrite(in *v1.MemoryWrite) *biz.MemoryWrite {
	out := &biz.MemoryWrite{
		Path: in.GetPath(), Title: in.GetTitle(), Description: in.GetDescription(), Body: in.GetBody(), Update: in.GetUpdate(),
	}
	if version := in.GetExpectedUpdatedAt(); version != nil {
		out.ExpectedUpdatedAt = new(version.AsTime())
	}
	return out
}

func toolWrite(in *v1.MemoryToolWrite) *biz.MemoryWrite {
	return &biz.MemoryWrite{
		Path: in.GetPath(), Title: in.GetTitle(), Description: in.GetDescription(), Body: in.GetBody(), Update: in.GetUpdate(),
	}
}
