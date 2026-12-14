package blobimpl

import (
	"net/http"
	"net/http/httptest"
	"net/url"
	"strings"
	"testing"
	"time"

	"github.com/tencentyun/cos-go-sdk-v5"

	"github.com/chovy-ai/batonai/server/internal/infra/blob"
)

func TestNewCOSValidation(t *testing.T) {
	t.Parallel()
	valid := blob.Config{
		Region:        "ap-guangzhou",
		SecretID:      "sid",
		SecretKey:     "skey",
		PrivateBucket: "batonai-private-1250000000",
		PublicBucket:  "batonai-public-1250000000",
	}
	if _, err := NewCOS(&valid); err != nil {
		t.Fatalf("NewCOS(valid) returned error: %v", err)
	}
	cases := []struct {
		name   string
		mutate func(*blob.Config)
	}{
		{"missing region", func(c *blob.Config) { c.Region = "" }},
		{"missing secret id", func(c *blob.Config) { c.SecretID = "" }},
		{"missing secret key", func(c *blob.Config) { c.SecretKey = "" }},
		{"missing private bucket", func(c *blob.Config) { c.PrivateBucket = "" }},
		{"missing public bucket", func(c *blob.Config) { c.PublicBucket = "" }},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			t.Parallel()
			cfg := valid
			tc.mutate(&cfg)
			if _, err := NewCOS(&cfg); err == nil {
				t.Fatalf("NewCOS(%s) expected error, got nil", tc.name)
			}
		})
	}
}

func TestCOSPresignAndPublicURL(t *testing.T) {
	t.Parallel()
	fixedNow := time.Date(2026, 12, 14, 6, 0, 0, 0, time.UTC)
	c, err := NewCOS(&blob.Config{
		Region:        "ap-guangzhou",
		SecretID:      "sid",
		SecretKey:     "skey",
		PrivateBucket: "batonai-private-1250000000",
		PublicBucket:  "batonai-public-1250000000",
		PublicBaseURL: "https://cdn.example.com/",
	})
	if err != nil {
		t.Fatalf("NewCOS failed: %v", err)
	}
	c.now = func() time.Time { return fixedNow }

	if got, want := c.PublicURL("/agent/ab/my file.png"), "https://cdn.example.com/agent/ab/my%20file.png"; got != want {
		t.Fatalf("PublicURL = %q, want %q", got, want)
	}

	putReq, err := c.PresignPut(t.Context(), blob.VisibilityPrivate, "workspace/ab/abcdef", "image/png", 1234, 15*time.Minute)
	if err != nil {
		t.Fatalf("PresignPut failed: %v", err)
	}
	if !strings.Contains(putReq.URL, "batonai-private-1250000000.cos.ap-guangzhou.myqcloud.com/workspace/ab/abcdef") {
		t.Fatalf("unexpected private put URL: %s", putReq.URL)
	}
	if putReq.Headers["Content-Type"] != "image/png" || putReq.Headers["Content-Length"] != "1234" {
		t.Fatalf("unexpected put headers: %+v", putReq.Headers)
	}
	if !putReq.ExpiresAt.Equal(fixedNow.Add(15 * time.Minute)) {
		t.Fatalf("unexpected ExpiresAt: %v", putReq.ExpiresAt)
	}

	partReq, err := c.PresignUploadPart(t.Context(), blob.VisibilityPublic, "agent/ab/abcdef", "up-1", 3, 5242880, 15*time.Minute)
	if err != nil {
		t.Fatalf("PresignUploadPart failed: %v", err)
	}
	parsed, err := url.Parse(partReq.URL)
	if err != nil {
		t.Fatalf("parse part URL: %v", err)
	}
	if parsed.Host != "batonai-public-1250000000.cos.ap-guangzhou.myqcloud.com" {
		t.Fatalf("unexpected public part host: %s", parsed.Host)
	}
	if parsed.Query().Get("partNumber") != "3" || parsed.Query().Get("uploadId") != "up-1" {
		t.Fatalf("unexpected part query: %s", parsed.RawQuery)
	}

	getReq, err := c.PresignGet(t.Context(), "workspace/ab/abcdef", "demo.png", 15*time.Minute)
	if err != nil {
		t.Fatalf("PresignGet failed: %v", err)
	}
	if !strings.Contains(getReq.URL, "response-content-disposition=") {
		t.Fatalf("expected response-content-disposition in get URL: %s", getReq.URL)
	}
}

func TestCOSMultipartAndHeadAgainstStubServer(t *testing.T) {
	t.Parallel()
	var listCalls int
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch {
		case r.Method == http.MethodPost && r.URL.Query().Has("uploads"):
			w.Header().Set("Content-Type", "application/xml")
			writeBody(t, w, `<InitiateMultipartUploadResult><UploadId>cos-up-1</UploadId></InitiateMultipartUploadResult>`)
		case r.Method == http.MethodGet && r.URL.Query().Get("uploadId") == "cos-up-1":
			listCalls++
			w.Header().Set("Content-Type", "application/xml")
			if listCalls == 1 {
				writeBody(t, w, `<ListPartsResult><IsTruncated>true</IsTruncated><NextPartNumberMarker>1</NextPartNumberMarker><Part><PartNumber>1</PartNumber><ETag>"e1"</ETag><Size>5242880</Size></Part></ListPartsResult>`)
				return
			}
			writeBody(t, w, `<ListPartsResult><IsTruncated>false</IsTruncated><Part><PartNumber>2</PartNumber><ETag>"e2"</ETag><Size>1024</Size></Part></ListPartsResult>`)
		case r.Method == http.MethodPost && r.URL.Query().Get("uploadId") == "cos-up-1":
			w.Header().Set("Content-Type", "application/xml")
			writeBody(t, w, `<CompleteMultipartUploadResult><ETag>"final"</ETag></CompleteMultipartUploadResult>`)
		case r.Method == http.MethodHead && strings.HasSuffix(r.URL.Path, "/missing"):
			w.WriteHeader(http.StatusNotFound)
		case r.Method == http.MethodHead:
			w.Header().Set("Content-Type", "application/pdf")
			w.Header().Set("Content-Length", "5243904")
			w.Header().Set("ETag", `"final"`)
			w.WriteHeader(http.StatusOK)
		default:
			w.WriteHeader(http.StatusOK)
		}
	}))
	defer srv.Close()

	u, err := url.Parse(srv.URL)
	if err != nil {
		t.Fatalf("parse stub url: %v", err)
	}
	cosClient := cos.NewClient(&cos.BaseURL{BucketURL: u}, srv.Client())
	c := &COS{
		privateClient: cosClient,
		publicClient:  cosClient,
		publicBaseURL: srv.URL,
		now:           time.Now,
	}

	uploadRef, err := c.InitiateMultipart(t.Context(), blob.VisibilityPrivate, "workspace/ab/k1", "application/pdf")
	if err != nil || uploadRef != "cos-up-1" {
		t.Fatalf("InitiateMultipart = (%q, %v), want (cos-up-1, nil)", uploadRef, err)
	}
	parts, err := c.ListParts(t.Context(), blob.VisibilityPrivate, "workspace/ab/k1", uploadRef)
	if err != nil {
		t.Fatalf("ListParts failed: %v", err)
	}
	if len(parts) != 2 || parts[0].PartNumber != 1 || parts[1].PartNumber != 2 {
		t.Fatalf("unexpected parts: %+v", parts)
	}
	if err := c.CompleteMultipart(t.Context(), blob.VisibilityPrivate, "workspace/ab/k1", uploadRef, parts); err != nil {
		t.Fatalf("CompleteMultipart failed: %v", err)
	}
	meta, err := c.Head(t.Context(), blob.VisibilityPrivate, "workspace/ab/k1")
	if err != nil {
		t.Fatalf("Head failed: %v", err)
	}
	if meta.Size != 5243904 || meta.ContentType != "application/pdf" {
		t.Fatalf("unexpected head meta: %+v", meta)
	}
	if _, err := c.Head(t.Context(), blob.VisibilityPrivate, "workspace/ab/missing"); err == nil {
		t.Fatal("expected not-found error for missing object")
	}
}

func writeBody(t *testing.T, w http.ResponseWriter, body string) {
	t.Helper()
	if _, err := w.Write([]byte(body)); err != nil {
		t.Errorf("write stub response: %v", err)
	}
}
