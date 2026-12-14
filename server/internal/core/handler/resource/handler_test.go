package resource

import (
	"context"
	"encoding/json"
	"testing"
	"time"

	"google.golang.org/protobuf/types/known/structpb"

	resourcev1 "github.com/chovy-ai/batonai/server/gen/kitex_gen/batonai/resource/v1"
	"github.com/chovy-ai/batonai/server/internal/core/modules/resource/contract"
)

type stubService struct {
	createIn   contract.CreateUploadInput
	completeIn contract.CompleteUploadInput
	signIn     contract.SignUploadPartsInput
	abortedID  string
	deletedID  string
	now        time.Time
}

func (s *stubService) CreateUpload(_ context.Context, in *contract.CreateUploadInput) (contract.CreateUploadResult, error) {
	s.createIn = *in
	return contract.CreateUploadResult{
		Upload: contract.Upload{
			ID:         "up-1",
			ResourceID: "res-1",
			Namespace:  in.Namespace,
			Name:       in.Name,
			MimeType:   in.MimeType,
			Size:       in.Size,
			SHA256:     in.SHA256,
			Visibility: contract.VisibilityPrivate,
			Meta:       in.Meta,
			Status:     contract.UploadPending,
			Multipart:  true,
			PartSize:   5 * 1024 * 1024,
			TotalParts: 3,
			ExpiresAt:  s.now.Add(time.Hour),
			CreatedAt:  s.now,
		},
	}, nil
}

func (s *stubService) GetUpload(_ context.Context, uploadID string) (contract.GetUploadResult, error) {
	return contract.GetUploadResult{
		Upload:        contract.Upload{ID: uploadID, ResourceID: "res-1", Status: contract.UploadPending, Multipart: true, ExpiresAt: s.now, CreatedAt: s.now},
		UploadedParts: []contract.UploadedPart{{PartNumber: 1, Size: 5 * 1024 * 1024}},
	}, nil
}

func (s *stubService) SignUploadParts(_ context.Context, in contract.SignUploadPartsInput) ([]contract.SignedPart, error) {
	s.signIn = in
	return []contract.SignedPart{{
		PartNumber: 2,
		Size:       5 * 1024 * 1024,
		Put:        contract.PresignedRequest{URL: "https://cos.local/part2", Headers: map[string]string{"Content-Length": "5242880"}, ExpiresAt: s.now.Add(15 * time.Minute)},
	}}, nil
}

func (s *stubService) CompleteUpload(_ context.Context, in contract.CompleteUploadInput) (contract.ResourceWithAccess, error) {
	s.completeIn = in
	exp := s.now.Add(15 * time.Minute)
	return contract.ResourceWithAccess{
		Resource: contract.Resource{
			ID:         "res-1",
			Namespace:  "workspace",
			Name:       "video.mp4",
			MimeType:   "video/mp4",
			Size:       12 * 1024 * 1024,
			Visibility: contract.VisibilityPrivate,
			Meta:       in.Meta,
			CreatedAt:  s.now,
		},
		AccessURL:          "https://cos.local/signed",
		AccessURLExpiresAt: &exp,
	}, nil
}

func (s *stubService) AbortUpload(_ context.Context, uploadID string) error {
	s.abortedID = uploadID
	return nil
}

func (s *stubService) GetResource(_ context.Context, resourceID string) (contract.ResourceWithAccess, error) {
	return contract.ResourceWithAccess{
		Resource:  contract.Resource{ID: resourceID, Namespace: "agent", Visibility: contract.VisibilityPublic, Meta: json.RawMessage(`{"width":100}`), CreatedAt: s.now},
		AccessURL: "https://cdn.local/agent/a",
	}, nil
}

func (s *stubService) BatchGetResources(_ context.Context, resourceIDs []string) ([]contract.ResourceWithAccess, error) {
	out := make([]contract.ResourceWithAccess, len(resourceIDs))
	for i, id := range resourceIDs {
		out[i] = contract.ResourceWithAccess{Resource: contract.Resource{ID: id, CreatedAt: s.now}, AccessURL: "https://cdn.local/" + id}
	}
	return out, nil
}

func (s *stubService) DeleteResource(_ context.Context, resourceID string) error {
	s.deletedID = resourceID
	return nil
}

func (s *stubService) Put(_ context.Context, _ *contract.PutInput) (contract.ResourceWithAccess, error) {
	return contract.ResourceWithAccess{}, nil
}

func TestHandlerRoundTrip(t *testing.T) {
	t.Parallel()
	now := time.Date(2026, 12, 14, 14, 0, 0, 0, time.UTC)
	svc := &stubService{now: now}
	h := New(svc)

	meta, err := structpb.NewStruct(map[string]any{"width": 1920, "height": 1080})
	if err != nil {
		t.Fatalf("structpb.NewStruct: %v", err)
	}
	createResp, err := h.CreateUpload(t.Context(), &resourcev1.CreateUploadRequest{
		Namespace:  "workspace",
		Name:       "clip.mp4",
		MimeType:   "video/mp4",
		Size:       12 * 1024 * 1024,
		Sha256:     "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef",
		Visibility: "private",
		Meta:       meta,
	})
	if err != nil {
		t.Fatalf("CreateUpload: %v", err)
	}
	if createResp.GetUpload().GetId() != "up-1" || createResp.GetUpload().GetMeta().GetFields()["width"].GetNumberValue() != 1920 {
		t.Fatalf("unexpected CreateUpload response: %+v", createResp)
	}

	getUp, err := h.GetUpload(t.Context(), &resourcev1.GetUploadRequest{UploadId: "up-1"})
	if err != nil || len(getUp.GetUploadedParts()) != 1 {
		t.Fatalf("GetUpload = (%+v, %v)", getUp, err)
	}

	signResp, err := h.SignUploadParts(t.Context(), &resourcev1.SignUploadPartsRequest{UploadId: "up-1", PartNumbers: []int32{2}})
	if err != nil || len(signResp.GetParts()) != 1 || signResp.GetParts()[0].GetPut().GetUrl() != "https://cos.local/part2" {
		t.Fatalf("SignUploadParts = (%+v, %v)", signResp, err)
	}

	compResp, err := h.CompleteUpload(t.Context(), &resourcev1.CompleteUploadRequest{UploadId: "up-1", Meta: meta})
	if err != nil || compResp.GetResource().GetAccessUrl() != "https://cos.local/signed" {
		t.Fatalf("CompleteUpload = (%+v, %v)", compResp, err)
	}

	getRes, err := h.GetResource(t.Context(), &resourcev1.GetResourceRequest{ResourceId: "res-1"})
	if err != nil || getRes.GetResource().GetAccessUrlExpiresAt() != nil {
		t.Fatalf("GetResource = (%+v, %v)", getRes, err)
	}

	batchResp, err := h.BatchGetResources(t.Context(), &resourcev1.BatchGetResourcesRequest{ResourceIds: []string{"r1", "r2"}})
	if err != nil || len(batchResp.GetResources()) != 2 {
		t.Fatalf("BatchGetResources = (%+v, %v)", batchResp, err)
	}

	if _, err := h.AbortUpload(t.Context(), &resourcev1.AbortUploadRequest{UploadId: "up-1"}); err != nil || svc.abortedID != "up-1" {
		t.Fatalf("AbortUpload failed: err=%v abortedID=%q", err, svc.abortedID)
	}
	if _, err := h.DeleteResource(t.Context(), &resourcev1.DeleteResourceRequest{ResourceId: "res-1"}); err != nil || svc.deletedID != "res-1" {
		t.Fatalf("DeleteResource failed: err=%v deletedID=%q", err, svc.deletedID)
	}
}
