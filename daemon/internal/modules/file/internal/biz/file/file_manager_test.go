package file_test

import (
	"context"
	"errors"
	"strings"
	"testing"

	"github.com/chovy-ai/batonai/daemon/internal/modules/file/contract"
	bizfile "github.com/chovy-ai/batonai/daemon/internal/modules/file/internal/biz/file"
)

type stubBlobStore struct {
	lastPut    bizfile.BlobPutInput
	lastImport bizfile.BlobImportInput
	putRef     contract.Ref
	openErr    error
}

func (s *stubBlobStore) Put(_ context.Context, in bizfile.BlobPutInput) (contract.Ref, error) {
	s.lastPut = in
	return s.putRef, nil
}

func (s *stubBlobStore) Import(_ context.Context, in bizfile.BlobImportInput) (contract.Ref, error) {
	s.lastImport = in
	if err := in.CheckMimeType("text/plain"); err != nil {
		return contract.Ref{}, err
	}
	return s.putRef, nil
}

func (s *stubBlobStore) Open(_ context.Context, _ string) (contract.Content, error) {
	if s.openErr != nil {
		return contract.Content{}, s.openErr
	}
	return contract.Content{Ref: s.putRef}, nil
}

func TestFileManagerUploadValidationAndDefaultMime(t *testing.T) {
	t.Parallel()
	store := &stubBlobStore{putRef: contract.Ref{ID: "f-1", Name: "note.txt", MimeType: "application/octet-stream", Size: 4}}
	mgr := bizfile.NewManager(store)

	if _, err := mgr.Upload(t.Context(), contract.UploadInput{Size: contract.MaxBytes + 1}); !errors.Is(err, contract.ErrTooLarge) {
		t.Fatalf("oversize upload = %v, want %v", err, contract.ErrTooLarge)
	}
	if _, err := mgr.Upload(t.Context(), contract.UploadInput{Body: strings.NewReader("hi"), Name: ""}); !errors.Is(err, contract.ErrInvalidUpload) {
		t.Fatalf("nameless upload = %v, want %v", err, contract.ErrInvalidUpload)
	}
	ref, err := mgr.Upload(t.Context(), contract.UploadInput{Body: strings.NewReader("data"), Name: "note.txt", Size: 4})
	if err != nil {
		t.Fatalf("Upload: %v", err)
	}
	if ref.ID != "f-1" || store.lastPut.MimeType != "application/octet-stream" || store.lastPut.MaxBytes != contract.MaxBytes {
		t.Fatalf("unexpected upload result %+v / put %+v", ref, store.lastPut)
	}
}

func TestFileManagerImportEnforcesImageMime(t *testing.T) {
	t.Parallel()
	mgr := bizfile.NewManager(&stubBlobStore{})
	if _, err := mgr.Import(t.Context(), "/tmp/readme.txt"); !errors.Is(err, contract.ErrImageRequired) {
		t.Fatalf("Import non-image = %v, want %v", err, contract.ErrImageRequired)
	}
}
