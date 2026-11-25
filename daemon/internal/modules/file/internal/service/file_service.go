// Package service adapts file operations to Connect RPC and raw HTTP routes.
package service

import (
	"context"
	"errors"
	"fmt"
	"io"
	"log/slog"
	"net/http"
	"net/url"

	"connectrpc.com/connect"

	"github.com/chovy-ai/batonai/daemon/internal/modules/file/contract"
	bizfile "github.com/chovy-ai/batonai/daemon/internal/modules/file/internal/biz/file"
	"github.com/chovy-ai/batonai/daemon/internal/shared/rpc/reply"
	"github.com/chovy-ai/batonai/shared/errs"
	v1 "github.com/chovy-ai/batonai/shared/gen/batonai/daemon/v1"
	"github.com/chovy-ai/batonai/shared/gen/batonai/daemon/v1/daemonv1connect"
)

// FileService exposes file metadata and stored content over Connect and HTTP.
type FileService struct {
	files  *bizfile.Manager
	logger *slog.Logger
}

// NewFileService assembles the file Connect and HTTP service.
func NewFileService(files *bizfile.Manager, logger *slog.Logger) *FileService {
	return &FileService{files: files, logger: logger.With("module", "file")}
}

// Route mounts FileService.
func (s *FileService) Route(opts ...connect.HandlerOption) (string, http.Handler) {
	return daemonv1connect.NewFileServiceHandler(s, opts...)
}

// ImportFile accepts the path of a local image.
func (s *FileService) ImportFile(ctx context.Context, req *connect.Request[v1.ImportFileRequest]) (*connect.Response[v1.ImportFileResponse], error) {
	file, err := s.files.Import(ctx, req.Msg.GetPath())
	data := &v1.ImportFileData{File: &v1.FileRef{FileId: file.ID, Name: file.Name, MimeType: file.MimeType, Size: file.Size}}
	return reply.Of(ctx, &v1.ImportFileResponse{Data: data}, err), nil
}

// Upload reads a raw body and returns stored file metadata.
func (s *FileService) Upload(w http.ResponseWriter, r *http.Request) {
	name, err := url.PathUnescape(r.Header.Get("X-File-Name"))
	if err != nil {
		s.write(w, r, http.StatusBadRequest, nil, fmt.Errorf("decode upload name: %w: %w", errs.ErrInvalidArgument, err))
		return
	}
	file, err := s.files.Upload(r.Context(), contract.UploadInput{
		Body: r.Body, Name: name, MimeType: r.Header.Get("Content-Type"), Size: r.ContentLength,
	})
	if err != nil {
		status := http.StatusInternalServerError
		if coded, ok := errs.Find(err); ok && coded.Code() != errs.ErrInternal.Code() {
			status = http.StatusBadRequest
			if errors.Is(err, contract.ErrTooLarge) {
				status = http.StatusRequestEntityTooLarge
			}
		}
		s.write(w, r, status, nil, err)
		return
	}
	s.write(w, r, http.StatusOK, file, nil)
}

// Read serves a stored file with single and multipart byte range support.
func (s *FileService) Read(w http.ResponseWriter, r *http.Request) {
	content, err := s.files.Open(r.Context(), r.PathValue("id"))
	if err != nil {
		status := http.StatusInternalServerError
		if errors.Is(err, contract.ErrNotFound) {
			status = http.StatusNotFound
		}
		s.write(w, r, status, nil, err)
		return
	}
	defer s.closeContent(r.Context(), content.Body)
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
		s.write(w, r, status, nil, code)
	}
}

func (s *FileService) write(w http.ResponseWriter, r *http.Request, status int, data any, err error) {
	if writeErr := reply.HTTP(w, r, status, data, err); writeErr != nil {
		s.logger.WarnContext(r.Context(), "write file response", "error", errors.Join(err, writeErr))
	}
}

func (s *FileService) closeContent(ctx context.Context, body io.Closer) {
	if err := body.Close(); err != nil {
		s.logger.WarnContext(ctx, "close stored response file", "error", err)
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
