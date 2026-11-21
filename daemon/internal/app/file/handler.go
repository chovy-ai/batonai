// Package file adapts file operations to Connect and HTTP.
package file

import (
	"context"
	"errors"
	"fmt"
	"io"
	"log/slog"
	"net/http"
	"net/url"

	"connectrpc.com/connect"

	"github.com/chovy-ai/batonai/daemon/internal/app/common/reply"
	biz "github.com/chovy-ai/batonai/daemon/internal/biz/file"
	"github.com/chovy-ai/batonai/shared/errs"
	v1 "github.com/chovy-ai/batonai/shared/gen/batonai/daemon/v1"
	"github.com/chovy-ai/batonai/shared/gen/batonai/daemon/v1/daemonv1connect"
)

// Handler exposes file metadata and stored content.
type Handler struct {
	service biz.Service
	logger  *slog.Logger
}

// New assembles the file handler.
func New(service biz.Service, logger *slog.Logger) *Handler {
	return &Handler{service, logger.With("module", "file")}
}

// Route mounts FileService.
func (h *Handler) Route(opts ...connect.HandlerOption) (string, http.Handler) {
	return daemonv1connect.NewFileServiceHandler(h, opts...)
}

// ImportFile accepts the path of a local image.
func (h *Handler) ImportFile(ctx context.Context, req *connect.Request[v1.ImportFileRequest]) (*connect.Response[v1.ImportFileResponse], error) {
	file, err := h.service.Import(ctx, req.Msg.GetPath())
	data := &v1.ImportFileData{File: &v1.FileRef{FileId: file.ID, Name: file.Name, MimeType: file.MimeType, Size: file.Size}}
	return reply.Of(ctx, &v1.ImportFileResponse{Data: data}, err), nil
}

// Upload reads a raw body and returns stored file metadata.
func (h *Handler) Upload(w http.ResponseWriter, r *http.Request) {
	name, err := url.PathUnescape(r.Header.Get("X-File-Name"))
	if err != nil {
		h.write(w, r, http.StatusBadRequest, nil, fmt.Errorf("decode upload name: %w: %w", errs.ErrInvalidArgument, err))
		return
	}
	file, err := h.service.Upload(r.Context(), biz.UploadInput{
		Body: r.Body, Name: name, MimeType: r.Header.Get("Content-Type"), Size: r.ContentLength,
	})
	if err != nil {
		status := http.StatusInternalServerError
		if coded, ok := errs.Find(err); ok && coded.Code() != errs.ErrInternal.Code() {
			status = http.StatusBadRequest
			if errors.Is(err, biz.ErrTooLarge) {
				status = http.StatusRequestEntityTooLarge
			}
		}
		h.write(w, r, status, nil, err)
		return
	}
	h.write(w, r, http.StatusOK, file, nil)
}

// Read serves a stored file with single and multipart byte range support.
func (h *Handler) Read(w http.ResponseWriter, r *http.Request) {
	content, err := h.service.Open(r.Context(), r.PathValue("id"))
	if err != nil {
		status := http.StatusInternalServerError
		if errors.Is(err, biz.ErrNotFound) {
			status = http.StatusNotFound
		}
		h.write(w, r, status, nil, err)
		return
	}
	defer h.closeContent(r.Context(), content.Body)
	w.Header().Set("Content-Type", content.MimeType)
	w.Header().Set("X-Content-Type-Options", "nosniff")
	w.Header().Set("Content-Security-Policy", "default-src 'none'; sandbox")
	w.Header().Set("Referrer-Policy", "no-referrer")
	response := &contentResponse{ResponseWriter: w}
	http.ServeContent(response, r, content.Name, content.CreatedAt, content.Body)
	if status := response.failedStatus; status != 0 {
		code := errs.ErrInvalidArgument
		if status >= http.StatusInternalServerError {
			code = errs.ErrInternal
		}
		h.write(w, r, status, nil, code)
	}
}

func (h *Handler) write(w http.ResponseWriter, r *http.Request, status int, data any, err error) {
	if writeErr := reply.HTTP(w, r, status, data, err); writeErr != nil {
		h.logger.WarnContext(r.Context(), "write file response", "error", errors.Join(err, writeErr))
	}
}

func (h *Handler) closeContent(ctx context.Context, body io.Closer) {
	if err := body.Close(); err != nil {
		h.logger.WarnContext(ctx, "close stored response file", "error", err)
	}
}

type contentResponse struct {
	http.ResponseWriter
	failedStatus int
}

func (w *contentResponse) WriteHeader(status int) {
	if status >= http.StatusBadRequest {
		w.failedStatus = status
		return
	}
	w.ResponseWriter.WriteHeader(status)
}

func (w *contentResponse) Write(data []byte) (int, error) {
	if w.failedStatus != 0 {
		return len(data), nil
	}
	n, err := w.ResponseWriter.Write(data)
	if err != nil {
		return n, fmt.Errorf("write stored file: %w", err)
	}
	return n, nil
}
