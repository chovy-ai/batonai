// Package blobadapter adapts server/internal/infra/blob to the interfaces defined by resource biz packages.
package blobadapter

import (
	"context"
	"errors"
	"fmt"
	"io"
	"math"
	"time"

	"github.com/chovy-ai/batonai/server/internal/core/modules/resource/contract"
	bizresource "github.com/chovy-ai/batonai/server/internal/core/modules/resource/internal/biz/resource"
	bizupload "github.com/chovy-ai/batonai/server/internal/core/modules/resource/internal/biz/upload"
	"github.com/chovy-ai/batonai/server/internal/infra/blob"
)

// Adapter bridges infra/blob.Service to biz/resource.Blob and biz/upload.Blob.
type Adapter struct {
	svc blob.Service
}

var (
	_ bizresource.Blob = (*Adapter)(nil)
	_ bizupload.Blob   = (*Adapter)(nil)
)

// New returns an Adapter backed by svc.
func New(svc blob.Service) *Adapter { return &Adapter{svc: svc} }

// PresignPut signs a single-request direct PUT URL.
func (a *Adapter) PresignPut(ctx context.Context, vis contract.Visibility, key, contentType string, size int64, ttl time.Duration) (contract.PresignedRequest, error) {
	req, err := a.svc.PresignPut(ctx, toBlobVis(vis), key, contentType, size, ttl)
	if err != nil {
		return contract.PresignedRequest{}, fmt.Errorf("presign put via blob: %w", err)
	}
	return toContractPresigned(req), nil
}

// Put writes a resource body directly to object storage.
func (a *Adapter) Put(ctx context.Context, vis contract.Visibility, key, contentType string, size int64, body io.Reader) error {
	if err := a.svc.Put(ctx, toBlobVis(vis), key, contentType, size, body); err != nil {
		return fmt.Errorf("put via blob: %w", err)
	}
	return nil
}

// InitiateMultipart starts a multipart upload in object storage.
func (a *Adapter) InitiateMultipart(ctx context.Context, vis contract.Visibility, key, contentType string) (string, error) {
	ref, err := a.svc.InitiateMultipart(ctx, toBlobVis(vis), key, contentType)
	if err != nil {
		return "", fmt.Errorf("initiate multipart via blob: %w", err)
	}
	return ref, nil
}

// PresignUploadPart signs one multipart part PUT URL.
func (a *Adapter) PresignUploadPart(ctx context.Context, vis contract.Visibility, key, uploadRef string, partNumber int32, size int64, ttl time.Duration) (contract.PresignedRequest, error) {
	req, err := a.svc.PresignUploadPart(ctx, toBlobVis(vis), key, uploadRef, int(partNumber), size, ttl)
	if err != nil {
		return contract.PresignedRequest{}, fmt.Errorf("presign upload part via blob: %w", err)
	}
	return toContractPresigned(req), nil
}

// ListParts lists uploaded multipart parts from object storage.
func (a *Adapter) ListParts(ctx context.Context, vis contract.Visibility, key, uploadRef string) ([]bizupload.PartInfo, error) {
	parts, err := a.svc.ListParts(ctx, toBlobVis(vis), key, uploadRef)
	if err != nil {
		if errors.Is(err, blob.ErrNotFound) {
			return nil, fmt.Errorf("list parts via blob: %w", bizupload.ErrObjectNotFound)
		}
		return nil, fmt.Errorf("list parts via blob: %w", err)
	}
	out := make([]bizupload.PartInfo, 0, len(parts))
	for _, p := range parts {
		if p.PartNumber < 0 || p.PartNumber > math.MaxInt32 {
			return nil, fmt.Errorf("invalid part number %d from blob", p.PartNumber)
		}
		out = append(out, bizupload.PartInfo{
			PartNumber: int32(p.PartNumber),
			ETag:       p.ETag,
			Size:       p.Size,
		})
	}
	return out, nil
}

// CompleteMultipart merges uploaded multipart parts in object storage.
func (a *Adapter) CompleteMultipart(ctx context.Context, vis contract.Visibility, key, uploadRef string, parts []bizupload.PartInfo) error {
	blobParts := make([]blob.PartInfo, len(parts))
	for i, p := range parts {
		blobParts[i] = blob.PartInfo{
			PartNumber: int(p.PartNumber),
			ETag:       p.ETag,
			Size:       p.Size,
		}
	}
	if err := a.svc.CompleteMultipart(ctx, toBlobVis(vis), key, uploadRef, blobParts); err != nil {
		if errors.Is(err, blob.ErrNotFound) {
			return fmt.Errorf("complete multipart via blob: %w", bizupload.ErrObjectNotFound)
		}
		return fmt.Errorf("complete multipart via blob: %w", err)
	}
	return nil
}

// AbortMultipart cancels a multipart upload in object storage.
func (a *Adapter) AbortMultipart(ctx context.Context, vis contract.Visibility, key, uploadRef string) error {
	if err := a.svc.AbortMultipart(ctx, toBlobVis(vis), key, uploadRef); err != nil {
		return fmt.Errorf("abort multipart via blob: %w", err)
	}
	return nil
}

// Head reads object metadata from object storage.
func (a *Adapter) Head(ctx context.Context, vis contract.Visibility, key string) (bizupload.ObjectMeta, error) {
	meta, err := a.svc.Head(ctx, toBlobVis(vis), key)
	if err != nil {
		if errors.Is(err, blob.ErrNotFound) {
			return bizupload.ObjectMeta{}, fmt.Errorf("head via blob: %w", bizupload.ErrObjectNotFound)
		}
		return bizupload.ObjectMeta{}, fmt.Errorf("head via blob: %w", err)
	}
	return bizupload.ObjectMeta{
		Size:        meta.Size,
		ContentType: meta.ContentType,
		ETag:        meta.ETag,
	}, nil
}

// PresignGet signs a temporary download URL for a private resource.
func (a *Adapter) PresignGet(ctx context.Context, key, filename string, ttl time.Duration) (contract.PresignedRequest, error) {
	req, err := a.svc.PresignGet(ctx, key, filename, ttl)
	if err != nil {
		return contract.PresignedRequest{}, fmt.Errorf("presign get via blob: %w", err)
	}
	return toContractPresigned(req), nil
}

// PublicURL returns the public/CDN URL for a public resource.
func (a *Adapter) PublicURL(key string) string {
	return a.svc.PublicURL(key)
}

func toBlobVis(vis contract.Visibility) blob.Visibility {
	if vis == contract.VisibilityPublic {
		return blob.VisibilityPublic
	}
	return blob.VisibilityPrivate
}

func toContractPresigned(req blob.PresignedRequest) contract.PresignedRequest {
	return contract.PresignedRequest{
		URL:       req.URL,
		Headers:   req.Headers,
		ExpiresAt: req.ExpiresAt,
	}
}
