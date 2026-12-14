// Package blobimpl implements blob.Service backed by Tencent Cloud COS private and public buckets.
package blobimpl

import (
	"context"
	"errors"
	"fmt"
	"io"
	"mime"
	"net/http"
	"net/url"
	"strconv"
	"strings"
	"time"

	"github.com/tencentyun/cos-go-sdk-v5"

	"github.com/chovy-ai/batonai/server/internal/infra/blob"
)

// COS implements blob.Service over Tencent Cloud COS private and public buckets.
type COS struct {
	privateClient *cos.Client
	publicClient  *cos.Client
	publicBaseURL string
	now           func() time.Time
}

var _ blob.Service = (*COS)(nil)

// NewCOS constructs a Tencent Cloud COS dual-bucket client from cfg.
func NewCOS(cfg *blob.Config) (*COS, error) {
	if err := validateConfig(cfg); err != nil {
		return nil, err
	}
	privateClient, err := newBucketClient(cfg.PrivateBucket, cfg.Region, cfg.SecretID, cfg.SecretKey)
	if err != nil {
		return nil, fmt.Errorf("configure private cos bucket: %w", err)
	}
	publicClient, err := newBucketClient(cfg.PublicBucket, cfg.Region, cfg.SecretID, cfg.SecretKey)
	if err != nil {
		return nil, fmt.Errorf("configure public cos bucket: %w", err)
	}
	publicBaseURL := strings.TrimRight(cfg.PublicBaseURL, "/")
	if publicBaseURL == "" {
		publicBaseURL = bucketEndpoint(cfg.PublicBucket, cfg.Region)
	}
	return &COS{
		privateClient: privateClient,
		publicClient:  publicClient,
		publicBaseURL: publicBaseURL,
		now:           time.Now,
	}, nil
}

// PresignPut signs a single-request HTTP PUT URL bound to Content-Type and Content-Length.
func (c *COS) PresignPut(ctx context.Context, vis blob.Visibility, key, contentType string, size int64, ttl time.Duration) (blob.PresignedRequest, error) {
	client, err := c.clientFor(vis)
	if err != nil {
		return blob.PresignedRequest{}, err
	}
	headers := http.Header{}
	if contentType != "" {
		headers.Set("Content-Type", contentType)
	}
	headers.Set("Content-Length", strconv.FormatInt(size, 10))
	opt := &cos.PresignedURLOptions{Header: &headers}
	u, err := client.Object.GetPresignedURL2(ctx, http.MethodPut, key, ttl, opt)
	if err != nil {
		return blob.PresignedRequest{}, fmt.Errorf("presign cos put %q: %w", key, err)
	}
	return blob.PresignedRequest{
		URL:       u.String(),
		Headers:   flattenHeaders(headers),
		ExpiresAt: c.now().UTC().Add(ttl),
	}, nil
}

// Put streams content directly into COS for backend callers.
func (c *COS) Put(ctx context.Context, vis blob.Visibility, key, contentType string, size int64, body io.Reader) error {
	client, err := c.clientFor(vis)
	if err != nil {
		return err
	}
	opt := &cos.ObjectPutOptions{
		ObjectPutHeaderOptions: &cos.ObjectPutHeaderOptions{
			ContentType:   contentType,
			ContentLength: size,
		},
	}
	resp, err := client.Object.Put(ctx, key, body, opt)
	closeErr := closeResponse(resp)
	if err != nil {
		return fmt.Errorf("put cos object %q: %w", key, err)
	}
	return closeErr
}

// InitiateMultipart starts a COS multipart upload and returns its opaque UploadId.
func (c *COS) InitiateMultipart(ctx context.Context, vis blob.Visibility, key, contentType string) (string, error) {
	client, err := c.clientFor(vis)
	if err != nil {
		return "", err
	}
	var opt *cos.InitiateMultipartUploadOptions
	if contentType != "" {
		opt = &cos.InitiateMultipartUploadOptions{
			ObjectPutHeaderOptions: &cos.ObjectPutHeaderOptions{ContentType: contentType},
		}
	}
	res, resp, err := client.Object.InitiateMultipartUpload(ctx, key, opt)
	closeErr := closeResponse(resp)
	if err != nil {
		return "", fmt.Errorf("initiate cos multipart upload %q: %w", key, err)
	}
	if closeErr != nil {
		return "", closeErr
	}
	if res == nil || res.UploadID == "" {
		return "", fmt.Errorf("initiate cos multipart upload %q: empty upload id", key)
	}
	return res.UploadID, nil
}

// PresignUploadPart signs an HTTP PUT URL for one part of an existing multipart upload.
func (c *COS) PresignUploadPart(ctx context.Context, vis blob.Visibility, key, uploadRef string, partNumber int, size int64, ttl time.Duration) (blob.PresignedRequest, error) {
	client, err := c.clientFor(vis)
	if err != nil {
		return blob.PresignedRequest{}, err
	}
	query := url.Values{}
	query.Set("partNumber", strconv.Itoa(partNumber))
	query.Set("uploadId", uploadRef)
	headers := http.Header{}
	headers.Set("Content-Length", strconv.FormatInt(size, 10))
	opt := &cos.PresignedURLOptions{
		Query:  &query,
		Header: &headers,
	}
	u, err := client.Object.GetPresignedURL2(ctx, http.MethodPut, key, ttl, opt)
	if err != nil {
		return blob.PresignedRequest{}, fmt.Errorf("presign cos part %d for %q: %w", partNumber, key, err)
	}
	return blob.PresignedRequest{
		URL:       u.String(),
		Headers:   flattenHeaders(headers),
		ExpiresAt: c.now().UTC().Add(ttl),
	}, nil
}

// ListParts returns every uploaded part for uploadRef across all COS pages.
func (c *COS) ListParts(ctx context.Context, vis blob.Visibility, key, uploadRef string) ([]blob.PartInfo, error) {
	client, err := c.clientFor(vis)
	if err != nil {
		return nil, err
	}
	var (
		parts  []blob.PartInfo
		marker string
	)
	for {
		opt := &cos.ObjectListPartsOptions{
			MaxParts:         "1000",
			PartNumberMarker: marker,
		}
		res, resp, err := client.Object.ListParts(ctx, key, uploadRef, opt)
		closeErr := closeResponse(resp)
		if err != nil {
			if isNotFound(err) {
				return nil, fmt.Errorf("list cos parts %q: %w", key, blob.ErrNotFound)
			}
			return nil, fmt.Errorf("list cos parts %q: %w", key, err)
		}
		if closeErr != nil {
			return nil, closeErr
		}
		for i := range res.Parts {
			p := &res.Parts[i]
			parts = append(parts, blob.PartInfo{
				PartNumber: p.PartNumber,
				ETag:       p.ETag,
				Size:       p.Size,
			})
		}
		if !res.IsTruncated || res.NextPartNumberMarker == "" {
			break
		}
		marker = res.NextPartNumberMarker
	}
	return parts, nil
}

// CompleteMultipart merges uploaded parts into the final COS object.
func (c *COS) CompleteMultipart(ctx context.Context, vis blob.Visibility, key, uploadRef string, parts []blob.PartInfo) error {
	client, err := c.clientFor(vis)
	if err != nil {
		return err
	}
	cosParts := make([]cos.Object, len(parts))
	for i, p := range parts {
		cosParts[i] = cos.Object{PartNumber: p.PartNumber, ETag: p.ETag}
	}
	opt := &cos.CompleteMultipartUploadOptions{Parts: cosParts}
	_, resp, err := client.Object.CompleteMultipartUpload(ctx, key, uploadRef, opt)
	closeErr := closeResponse(resp)
	if err != nil {
		if isNotFound(err) {
			return fmt.Errorf("complete cos multipart upload %q: %w", key, blob.ErrNotFound)
		}
		return fmt.Errorf("complete cos multipart upload %q: %w", key, err)
	}
	return closeErr
}

// AbortMultipart cancels a COS multipart upload and discards uploaded parts.
func (c *COS) AbortMultipart(ctx context.Context, vis blob.Visibility, key, uploadRef string) error {
	client, err := c.clientFor(vis)
	if err != nil {
		return err
	}
	resp, err := client.Object.AbortMultipartUpload(ctx, key, uploadRef)
	closeErr := closeResponse(resp)
	if err != nil && !isNotFound(err) {
		return fmt.Errorf("abort cos multipart upload %q: %w", key, err)
	}
	return closeErr
}

// Head returns the size, content type and ETag of a stored COS object.
func (c *COS) Head(ctx context.Context, vis blob.Visibility, key string) (blob.ObjectMeta, error) {
	client, err := c.clientFor(vis)
	if err != nil {
		return blob.ObjectMeta{}, err
	}
	resp, err := client.Object.Head(ctx, key, nil)
	closeErr := closeResponse(resp)
	if err != nil {
		if isNotFound(err) {
			return blob.ObjectMeta{}, fmt.Errorf("head cos object %q: %w", key, blob.ErrNotFound)
		}
		return blob.ObjectMeta{}, fmt.Errorf("head cos object %q: %w", key, err)
	}
	if closeErr != nil {
		return blob.ObjectMeta{}, closeErr
	}
	return blob.ObjectMeta{
		Size:        resp.ContentLength,
		ContentType: resp.Header.Get("Content-Type"),
		ETag:        resp.Header.Get("ETag"),
	}, nil
}

// PresignGet signs a temporary HTTP GET URL against the private bucket.
func (c *COS) PresignGet(ctx context.Context, key, filename string, ttl time.Duration) (blob.PresignedRequest, error) {
	var opt *cos.PresignedURLOptions
	if filename != "" {
		query := url.Values{}
		query.Set("response-content-disposition", mime.FormatMediaType("inline", map[string]string{"filename": filename}))
		opt = &cos.PresignedURLOptions{Query: &query}
	}
	u, err := c.privateClient.Object.GetPresignedURL2(ctx, http.MethodGet, key, ttl, opt)
	if err != nil {
		return blob.PresignedRequest{}, fmt.Errorf("presign cos get %q: %w", key, err)
	}
	return blob.PresignedRequest{
		URL:       u.String(),
		ExpiresAt: c.now().UTC().Add(ttl),
	}, nil
}

// PublicURL builds the direct public/CDN URL for an object in the public bucket.
func (c *COS) PublicURL(key string) string {
	trimmed := strings.TrimLeft(key, "/")
	if trimmed == "" {
		return c.publicBaseURL
	}
	segments := strings.Split(trimmed, "/")
	for i, seg := range segments {
		segments[i] = url.PathEscape(seg)
	}
	return c.publicBaseURL + "/" + strings.Join(segments, "/")
}

// Delete removes an object from COS; missing objects are treated as already deleted.
func (c *COS) Delete(ctx context.Context, vis blob.Visibility, key string) error {
	client, err := c.clientFor(vis)
	if err != nil {
		return err
	}
	resp, err := client.Object.Delete(ctx, key)
	closeErr := closeResponse(resp)
	if err != nil && !isNotFound(err) {
		return fmt.Errorf("delete cos object %q: %w", key, err)
	}
	return closeErr
}

func (c *COS) clientFor(vis blob.Visibility) (*cos.Client, error) {
	switch vis {
	case blob.VisibilityPrivate:
		return c.privateClient, nil
	case blob.VisibilityPublic:
		return c.publicClient, nil
	default:
		return nil, fmt.Errorf("unsupported visibility %q", vis)
	}
}

func validateConfig(cfg *blob.Config) error {
	switch {
	case cfg == nil:
		return errors.New("configure cos: nil config")
	case cfg.Region == "":
		return errors.New("configure cos: region is required")
	case cfg.SecretID == "":
		return errors.New("configure cos: secret_id is required")
	case cfg.SecretKey == "":
		return errors.New("configure cos: secret_key is required")
	case cfg.PrivateBucket == "":
		return errors.New("configure cos: private_bucket is required")
	case cfg.PublicBucket == "":
		return errors.New("configure cos: public_bucket is required")
	default:
		return nil
	}
}

func bucketEndpoint(bucket, region string) string {
	return fmt.Sprintf("https://%s.cos.%s.myqcloud.com", bucket, region)
}

func newBucketClient(bucket, region, secretID, secretKey string) (*cos.Client, error) {
	u, err := url.Parse(bucketEndpoint(bucket, region))
	if err != nil {
		return nil, fmt.Errorf("parse cos bucket url: %w", err)
	}
	baseURL := &cos.BaseURL{BucketURL: u}
	httpClient := &http.Client{
		Transport: &cos.AuthorizationTransport{
			SecretID:  secretID,
			SecretKey: secretKey,
		},
	}
	return cos.NewClient(baseURL, httpClient), nil
}

func flattenHeaders(h http.Header) map[string]string {
	if len(h) == 0 {
		return nil
	}
	out := make(map[string]string, len(h))
	for k, vals := range h {
		if len(vals) > 0 {
			out[k] = vals[0]
		}
	}
	return out
}

func isNotFound(err error) bool {
	cosErr, ok := cos.IsCOSError(err)
	if !ok {
		return false
	}
	if cosErr.Response != nil && cosErr.Response.StatusCode == http.StatusNotFound {
		return true
	}
	return cosErr.Code == "NoSuchKey" || cosErr.Code == "NoSuchUpload"
}

func closeResponse(resp *cos.Response) error {
	if resp == nil || resp.Body == nil {
		return nil
	}
	if err := resp.Body.Close(); err != nil {
		return fmt.Errorf("close cos response body: %w", err)
	}
	return nil
}
