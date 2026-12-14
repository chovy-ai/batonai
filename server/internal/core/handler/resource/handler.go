// Package resource implements the Kitex ResourceService over the resource module.
package resource

import (
	"context"
	"encoding/json"
	"fmt"

	"google.golang.org/protobuf/types/known/structpb"
	"google.golang.org/protobuf/types/known/timestamppb"

	resourcev1 "github.com/chovy-ai/batonai/server/gen/kitex_gen/batonai/resource/v1"
	"github.com/chovy-ai/batonai/server/internal/core/modules/resource/contract"
)

// Handler converts between proto messages and resource module contract types.
type Handler struct {
	svc contract.Service
}

var _ resourcev1.ResourceService = (*Handler)(nil)

// New returns the ResourceService Kitex handler.
func New(svc contract.Service) *Handler { return &Handler{svc: svc} }

// CreateUpload starts an upload, instant-completes on digest hit, or resumes an existing upload.
func (h *Handler) CreateUpload(ctx context.Context, req *resourcev1.CreateUploadRequest) (*resourcev1.CreateUploadResponse, error) {
	meta, err := structToRawJSON(req.GetMeta())
	if err != nil {
		return nil, fmt.Errorf("encode upload meta: %w", err)
	}
	res, err := h.svc.CreateUpload(ctx, &contract.CreateUploadInput{
		Namespace:  req.GetNamespace(),
		ResourceID: req.GetResourceId(),
		Name:       req.GetName(),
		MimeType:   req.GetMimeType(),
		Size:       req.GetSize(),
		SHA256:     req.GetSha256(),
		Visibility: contract.Visibility(req.GetVisibility()),
		Meta:       meta,
		PartSize:   req.GetPartSize(),
	})
	if err != nil {
		return nil, fmt.Errorf("create upload: %w", err)
	}
	pbUpload, err := toProtoUpload(&res.Upload)
	if err != nil {
		return nil, err
	}
	out := &resourcev1.CreateUploadResponse{
		Upload:  pbUpload,
		Instant: res.Instant,
		Resumed: res.Resumed,
		Put:     toProtoPresigned(res.Put),
	}
	if res.Resource != nil {
		pbRes, err := toProtoResource(res.Resource)
		if err != nil {
			return nil, err
		}
		out.Resource = pbRes
	}
	return out, nil
}

// GetUpload returns the upload session state and any already-uploaded multipart parts.
func (h *Handler) GetUpload(ctx context.Context, req *resourcev1.GetUploadRequest) (*resourcev1.GetUploadResponse, error) {
	res, err := h.svc.GetUpload(ctx, req.GetUploadId())
	if err != nil {
		return nil, fmt.Errorf("get upload: %w", err)
	}
	pbUpload, err := toProtoUpload(&res.Upload)
	if err != nil {
		return nil, err
	}
	parts := make([]*resourcev1.UploadedPart, len(res.UploadedParts))
	for i, p := range res.UploadedParts {
		parts[i] = &resourcev1.UploadedPart{PartNumber: p.PartNumber, Size: p.Size}
	}
	return &resourcev1.GetUploadResponse{Upload: pbUpload, UploadedParts: parts}, nil
}

// SignUploadParts signs presigned PUT URLs for requested multipart part numbers.
func (h *Handler) SignUploadParts(ctx context.Context, req *resourcev1.SignUploadPartsRequest) (*resourcev1.SignUploadPartsResponse, error) {
	parts, err := h.svc.SignUploadParts(ctx, contract.SignUploadPartsInput{
		UploadID:    req.GetUploadId(),
		PartNumbers: req.GetPartNumbers(),
	})
	if err != nil {
		return nil, fmt.Errorf("sign upload parts: %w", err)
	}
	out := make([]*resourcev1.SignedPart, len(parts))
	for i := range parts {
		p := &parts[i]
		out[i] = &resourcev1.SignedPart{
			PartNumber: p.PartNumber,
			Size:       p.Size,
			Put:        toProtoPresigned(&p.Put),
		}
	}
	return &resourcev1.SignUploadPartsResponse{Parts: out}, nil
}

// CompleteUpload verifies or merges the uploaded object and returns the finalized resource.
func (h *Handler) CompleteUpload(ctx context.Context, req *resourcev1.CompleteUploadRequest) (*resourcev1.CompleteUploadResponse, error) {
	meta, err := structToRawJSON(req.GetMeta())
	if err != nil {
		return nil, fmt.Errorf("encode completion meta: %w", err)
	}
	res, err := h.svc.CompleteUpload(ctx, contract.CompleteUploadInput{
		UploadID: req.GetUploadId(),
		Meta:     meta,
	})
	if err != nil {
		return nil, fmt.Errorf("complete upload: %w", err)
	}
	pbRes, err := toProtoResource(&res)
	if err != nil {
		return nil, err
	}
	return &resourcev1.CompleteUploadResponse{Resource: pbRes}, nil
}

// AbortUpload cancels an upload session.
func (h *Handler) AbortUpload(ctx context.Context, req *resourcev1.AbortUploadRequest) (*resourcev1.AbortUploadResponse, error) {
	if err := h.svc.AbortUpload(ctx, req.GetUploadId()); err != nil {
		return nil, fmt.Errorf("abort upload: %w", err)
	}
	return &resourcev1.AbortUploadResponse{}, nil
}

// GetResource returns resource metadata and its access URL.
func (h *Handler) GetResource(ctx context.Context, req *resourcev1.GetResourceRequest) (*resourcev1.GetResourceResponse, error) {
	res, err := h.svc.GetResource(ctx, req.GetResourceId())
	if err != nil {
		return nil, fmt.Errorf("get resource: %w", err)
	}
	pbRes, err := toProtoResource(&res)
	if err != nil {
		return nil, err
	}
	return &resourcev1.GetResourceResponse{Resource: pbRes}, nil
}

// BatchGetResources returns metadata and access URLs for multiple resource IDs.
func (h *Handler) BatchGetResources(ctx context.Context, req *resourcev1.BatchGetResourcesRequest) (*resourcev1.BatchGetResourcesResponse, error) {
	rows, err := h.svc.BatchGetResources(ctx, req.GetResourceIds())
	if err != nil {
		return nil, fmt.Errorf("batch get resources: %w", err)
	}
	out := make([]*resourcev1.Resource, len(rows))
	for i := range rows {
		pbRes, err := toProtoResource(&rows[i])
		if err != nil {
			return nil, err
		}
		out[i] = pbRes
	}
	return &resourcev1.BatchGetResourcesResponse{Resources: out}, nil
}

// DeleteResource soft-deletes a resource.
func (h *Handler) DeleteResource(ctx context.Context, req *resourcev1.DeleteResourceRequest) (*resourcev1.DeleteResourceResponse, error) {
	if err := h.svc.DeleteResource(ctx, req.GetResourceId()); err != nil {
		return nil, fmt.Errorf("delete resource: %w", err)
	}
	return &resourcev1.DeleteResourceResponse{}, nil
}

func toProtoUpload(u *contract.Upload) (*resourcev1.Upload, error) {
	var meta *structpb.Struct
	if len(u.Meta) > 0 {
		var err error
		meta, err = rawJSONToStruct(u.Meta)
		if err != nil {
			return nil, err
		}
	}
	return &resourcev1.Upload{
		Id:         u.ID,
		ResourceId: u.ResourceID,
		Namespace:  u.Namespace,
		Name:       u.Name,
		MimeType:   u.MimeType,
		Size:       u.Size,
		Sha256:     u.SHA256,
		Visibility: string(u.Visibility),
		Meta:       meta,
		Status:     string(u.Status),
		Multipart:  u.Multipart,
		PartSize:   u.PartSize,
		TotalParts: u.TotalParts,
		ExpiresAt:  timestamppb.New(u.ExpiresAt),
		CreatedAt:  timestamppb.New(u.CreatedAt),
	}, nil
}

func toProtoResource(r *contract.ResourceWithAccess) (*resourcev1.Resource, error) {
	var meta *structpb.Struct
	if len(r.Resource.Meta) > 0 {
		var err error
		meta, err = rawJSONToStruct(r.Resource.Meta)
		if err != nil {
			return nil, err
		}
	}
	out := &resourcev1.Resource{
		Id:         r.Resource.ID,
		Namespace:  r.Resource.Namespace,
		Name:       r.Resource.Name,
		MimeType:   r.Resource.MimeType,
		Size:       r.Resource.Size,
		Sha256:     r.Resource.SHA256,
		Visibility: string(r.Resource.Visibility),
		Meta:       meta,
		CreatedAt:  timestamppb.New(r.Resource.CreatedAt),
		AccessUrl:  r.AccessURL,
	}
	if r.AccessURLExpiresAt != nil {
		out.AccessUrlExpiresAt = timestamppb.New(*r.AccessURLExpiresAt)
	}
	return out, nil
}

func toProtoPresigned(req *contract.PresignedRequest) *resourcev1.PresignedRequest {
	if req == nil {
		return nil
	}
	return &resourcev1.PresignedRequest{
		Url:       req.URL,
		Headers:   req.Headers,
		ExpiresAt: timestamppb.New(req.ExpiresAt),
	}
}

func structToRawJSON(s *structpb.Struct) (json.RawMessage, error) {
	if s == nil {
		return nil, nil
	}
	b, err := s.MarshalJSON()
	if err != nil {
		return nil, fmt.Errorf("marshal proto struct: %w", err)
	}
	return json.RawMessage(b), nil
}

func rawJSONToStruct(raw json.RawMessage) (*structpb.Struct, error) {
	s := &structpb.Struct{}
	if err := s.UnmarshalJSON(raw); err != nil {
		return nil, fmt.Errorf("unmarshal meta json: %w", err)
	}
	return s, nil
}
