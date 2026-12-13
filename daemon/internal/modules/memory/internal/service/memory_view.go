package service

import (
	"time"

	"google.golang.org/protobuf/types/known/timestamppb"

	"github.com/chovy-ai/batonai/daemon/internal/modules/memory/contract"
	v1 "github.com/chovy-ai/batonai/shared/gen/batonai/daemon/v1"
)

func mapSlice[In, Out any](items []In, fn func(*In) Out) []Out {
	if len(items) == 0 {
		return nil
	}
	out := make([]Out, 0, len(items))
	for i := range items {
		out = append(out, fn(&items[i]))
	}
	return out
}

func memoryEntry(value *contract.MemoryEntry) *v1.MemoryEntry {
	return &v1.MemoryEntry{
		Path: value.Path, Title: value.Title, Description: value.Description, Body: value.Body, Source: value.Source,
		CreatedAt: timestamppb.New(value.CreatedAt), UpdatedAt: timestamppb.New(value.UpdatedAt),
		Size: value.Size,
	}
}

func memoryDocumentEntry(value *contract.MemoryEntry) *v1.MemoryEntry {
	entry := memoryEntry(value)
	entry.Document = value.Document
	return entry
}

func memoryHit(value *contract.MemoryHit) *v1.MemoryHit {
	return &v1.MemoryHit{Path: value.Path, Title: value.Title, Snippet: value.Snippet}
}

func trashEntry(value *contract.TrashEntry) *v1.MemoryTrashEntry {
	return &v1.MemoryTrashEntry{
		TrashPath: value.TrashPath, OriginalPath: value.OriginalPath, Title: value.Title, DeletedAt: timestamppb.New(value.DeletedAt),
	}
}

func memoryWrite(in *v1.MemoryWrite) *contract.MemoryWrite {
	out := &contract.MemoryWrite{
		Path: in.GetPath(), Title: in.GetTitle(), Description: in.GetDescription(), Body: in.GetBody(), Update: in.GetUpdate(),
	}
	out.ExpectedUpdatedAt = expectedUpdatedAt(in.GetExpectedUpdatedAt())
	return out
}

func expectedUpdatedAt(version *timestamppb.Timestamp) *time.Time {
	if version == nil {
		return nil
	}
	return new(version.AsTime())
}

func toolWrite(in *v1.MemoryToolWrite) *contract.MemoryWrite {
	return &contract.MemoryWrite{
		Path: in.GetPath(), Title: in.GetTitle(), Description: in.GetDescription(), Body: in.GetBody(), Update: in.GetUpdate(),
	}
}
