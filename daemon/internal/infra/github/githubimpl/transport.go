package githubimpl

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"strconv"
	"strings"
	"time"

	"github.com/chovy-ai/batonai/daemon/internal/infra/github"
	"github.com/chovy-ai/batonai/daemon/internal/infra/store"
)

const (
	githubAPIVersion  = "2022-11-28"
	githubUserAgent   = "BatonAI"
	acceptJSON        = "application/vnd.github+json"
	acceptDiff        = "application/vnd.github.v3.diff"
	maxErrorBodyBytes = 64 << 10
)

func newLogHTTPClient(timeout time.Duration) *http.Client {
	return &http.Client{
		Timeout: timeout,
		CheckRedirect: func(req *http.Request, via []*http.Request) error {
			if len(via) >= 10 {
				return errors.New("stopped after 10 redirects")
			}
			// Strip Authorization when redirecting to a different host (e.g., Azure Blob presigned URLs).
			if len(via) > 0 && !strings.EqualFold(req.URL.Host, via[0].URL.Host) {
				req.Header.Del("Authorization")
			}
			return nil
		},
	}
}

func (s *Service) restBaseURL(host string) string {
	if s.restBaseOverride != "" {
		return strings.TrimRight(s.restBaseOverride, "/")
	}
	h := normalizeHost(host)
	if h == github.DefaultHost {
		return "https://api.github.com"
	}
	return "https://" + h + "/api/v3"
}

func (s *Service) graphqlEndpoint(host string) string {
	if s.graphqlURLOverride != "" {
		return s.graphqlURLOverride
	}
	h := normalizeHost(host)
	if h == github.DefaultHost {
		return "https://api.github.com/graphql"
	}
	return "https://" + h + "/api/graphql"
}

type restResponse struct {
	statusCode int
	header     http.Header
	body       []byte
}

func (s *Service) doREST(
	ctx context.Context,
	host string,
	acct github.AccountSelector,
	method, path string,
	query url.Values,
	reqBody any,
	accept string,
	out any,
) (http.Header, error) {
	if store.InWriteTx(ctx) {
		return nil, store.ErrInWriteTx
	}
	var payload []byte
	if reqBody != nil {
		var err error
		payload, err = json.Marshal(reqBody)
		if err != nil {
			return nil, fmt.Errorf("marshal github request body: %w", err)
		}
	}
	if accept == "" {
		accept = acceptJSON
	}
	resp, err := s.executeWithTokenRetry(ctx, host, acct, func(token string) (restResponse, error) {
		return s.sendREST(ctx, s.httpClient, s.restBaseURL(host)+path, query, method, token, accept, payload)
	})
	if err != nil {
		return nil, err
	}
	if out != nil && len(resp.body) > 0 {
		if err := json.Unmarshal(resp.body, out); err != nil {
			return resp.header, fmt.Errorf("decode github response: %w: %w", github.ErrUpstreamError, err)
		}
	}
	return resp.header, nil
}

func (s *Service) doRawDownload(
	ctx context.Context,
	client *http.Client,
	host string,
	acct github.AccountSelector,
	path, accept string,
	maxBytes int,
	keepTail bool,
) ([]byte, bool, error) {
	if store.InWriteTx(ctx) {
		return nil, false, store.ErrInWriteTx
	}
	token, err := s.tokenFor(ctx, host, acct.Login, false)
	if err != nil {
		return nil, false, err
	}
	data, truncated, status, header, err := s.fetchRawOnce(ctx, client, s.restBaseURL(host)+path, token, accept, maxBytes, keepTail)
	if err != nil {
		return nil, false, err
	}
	if status == http.StatusUnauthorized {
		refreshed, refreshErr := s.tokenFor(ctx, host, acct.Login, true)
		if refreshErr != nil {
			return nil, false, refreshErr
		}
		if refreshed != token {
			data, truncated, status, header, err = s.fetchRawOnce(ctx, client, s.restBaseURL(host)+path, refreshed, accept, maxBytes, keepTail)
			if err != nil {
				return nil, false, err
			}
		}
	}
	if status < http.StatusOK || status >= http.StatusMultipleChoices {
		return nil, false, mapHTTPError(status, header, data)
	}
	return data, truncated, nil
}

func (s *Service) fetchRawOnce(
	ctx context.Context,
	client *http.Client,
	endpoint, token, accept string,
	maxBytes int,
	keepTail bool,
) ([]byte, bool, int, http.Header, error) {
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, endpoint, http.NoBody)
	if err != nil {
		return nil, false, 0, nil, fmt.Errorf("build github raw request: %w", err)
	}
	setCommonHeaders(req, token, accept)
	resp, err := client.Do(req)
	if err != nil {
		return nil, false, 0, nil, fmt.Errorf("request github raw content: %w: %w", github.ErrNetworkError, err)
	}
	defer closeQuietly(resp.Body)

	if resp.StatusCode < http.StatusOK || resp.StatusCode >= http.StatusMultipleChoices {
		body, readErr := io.ReadAll(io.LimitReader(resp.Body, maxErrorBodyBytes))
		if readErr != nil {
			s.logger.Debug("github raw error body read failed", "status", resp.StatusCode, "err", readErr)
		}
		return body, false, resp.StatusCode, resp.Header, nil
	}
	if keepTail {
		data, truncated, readErr := readTailBounded(resp.Body, maxBytes)
		if readErr != nil {
			return nil, false, 0, nil, fmt.Errorf("read github raw tail: %w: %w", github.ErrNetworkError, readErr)
		}
		return data, truncated, resp.StatusCode, resp.Header, nil
	}
	body, readErr := io.ReadAll(io.LimitReader(resp.Body, int64(maxBytes)+1))
	if readErr != nil {
		return nil, false, 0, nil, fmt.Errorf("read github raw body: %w: %w", github.ErrNetworkError, readErr)
	}
	truncated := len(body) > maxBytes
	if truncated {
		body = body[:maxBytes]
	}
	return body, truncated, resp.StatusCode, resp.Header, nil
}

func (s *Service) executeWithTokenRetry(
	ctx context.Context,
	host string,
	acct github.AccountSelector,
	call func(token string) (restResponse, error),
) (restResponse, error) {
	token, err := s.tokenFor(ctx, host, acct.Login, false)
	if err != nil {
		return restResponse{}, err
	}
	resp, err := call(token)
	if err != nil {
		return restResponse{}, err
	}
	if resp.statusCode == http.StatusUnauthorized {
		refreshed, refreshErr := s.tokenFor(ctx, host, acct.Login, true)
		if refreshErr != nil {
			return restResponse{}, refreshErr
		}
		if refreshed != token {
			resp, err = call(refreshed)
			if err != nil {
				return restResponse{}, err
			}
		}
	}
	if resp.statusCode < http.StatusOK || resp.statusCode >= http.StatusMultipleChoices {
		return resp, mapHTTPError(resp.statusCode, resp.header, resp.body)
	}
	return resp, nil
}

func (s *Service) sendREST(
	ctx context.Context,
	client *http.Client,
	endpoint string,
	query url.Values,
	method, token, accept string,
	payload []byte,
) (restResponse, error) {
	if len(query) > 0 {
		endpoint = endpoint + "?" + query.Encode()
	}
	var bodyReader io.Reader = http.NoBody
	if len(payload) > 0 {
		bodyReader = bytes.NewReader(payload)
	}
	req, err := http.NewRequestWithContext(ctx, method, endpoint, bodyReader)
	if err != nil {
		return restResponse{}, fmt.Errorf("build github request: %w", err)
	}
	setCommonHeaders(req, token, accept)
	if len(payload) > 0 {
		req.Header.Set("Content-Type", "application/json")
	}
	resp, err := client.Do(req)
	if err != nil {
		return restResponse{}, fmt.Errorf("request github api: %w: %w", github.ErrNetworkError, err)
	}
	defer closeQuietly(resp.Body)

	body, err := io.ReadAll(io.LimitReader(resp.Body, 16<<20))
	if err != nil {
		return restResponse{}, fmt.Errorf("read github response: %w: %w", github.ErrNetworkError, err)
	}
	return restResponse{statusCode: resp.StatusCode, header: resp.Header, body: body}, nil
}

func setCommonHeaders(req *http.Request, token, accept string) {
	req.Header.Set("Authorization", "Bearer "+token)
	req.Header.Set("Accept", accept)
	req.Header.Set("User-Agent", githubUserAgent)
	req.Header.Set("X-GitHub-Api-Version", githubAPIVersion)
}

func mapHTTPError(status int, header http.Header, body []byte) error {
	msg := extractGitHubErrorMessage(body)
	switch status {
	case http.StatusUnauthorized:
		return fmt.Errorf("%s: %w", msg, github.ErrGHTokenExpired)
	case http.StatusTooManyRequests:
		return fmt.Errorf("%s: %w", msg, github.ErrSecondaryRateLimited)
	case http.StatusForbidden:
		return mapForbiddenError(header, msg)
	case http.StatusNotFound:
		return &github.APIError{StatusCode: status, Kind: "not_found", Message: msg}
	case http.StatusConflict:
		if strings.Contains(strings.ToLower(msg), "head branch was modified") || strings.Contains(strings.ToLower(msg), "sha") {
			return &github.APIError{StatusCode: status, Kind: "head_mismatch", Message: msg}
		}
		return &github.APIError{StatusCode: status, Kind: "conflict", Message: msg}
	case http.StatusMethodNotAllowed:
		return &github.APIError{StatusCode: status, Kind: "conflict", Message: msg}
	case http.StatusUnprocessableEntity:
		return &github.APIError{StatusCode: status, Kind: "validation", Message: msg}
	default:
		return fmt.Errorf("github status %d (%s): %w", status, msg, github.ErrUpstreamError)
	}
}

func mapForbiddenError(header http.Header, msg string) error {
	lower := strings.ToLower(msg)
	if header.Get("Retry-After") != "" || strings.Contains(lower, "secondary rate limit") || strings.Contains(lower, "abuse") {
		return fmt.Errorf("%s: %w", msg, github.ErrSecondaryRateLimited)
	}
	if header.Get("X-RateLimit-Remaining") == "0" || strings.Contains(lower, "rate limit exceeded") {
		return fmt.Errorf("%s: %w", msg, github.ErrRateLimited)
	}
	if hasMissingOAuthScope(header) {
		return fmt.Errorf("%s: %w", msg, github.ErrGHInsufficientScope)
	}
	return &github.APIError{StatusCode: http.StatusForbidden, Kind: "permission_denied", Message: msg}
}

func hasMissingOAuthScope(header http.Header) bool {
	accepted := splitScopes(header.Get("X-Accepted-OAuth-Scopes"))
	if len(accepted) == 0 {
		return false
	}
	granted := make(map[string]struct{})
	for _, sc := range splitScopes(header.Get("X-OAuth-Scopes")) {
		granted[sc] = struct{}{}
	}
	for _, need := range accepted {
		if _, ok := granted[need]; ok {
			return false
		}
	}
	return true
}

func extractGitHubErrorMessage(body []byte) string {
	var payload struct {
		Message string `json:"message"`
		Errors  []struct {
			Message string `json:"message"`
		} `json:"errors"`
	}
	if err := json.Unmarshal(body, &payload); err == nil && payload.Message != "" {
		if len(payload.Errors) > 0 && payload.Errors[0].Message != "" {
			return payload.Message + ": " + payload.Errors[0].Message
		}
		return payload.Message
	}
	text := strings.TrimSpace(string(body))
	if len(text) > 256 {
		return text[:256]
	}
	return text
}

func parsePageInfoFromLink(header http.Header, currentPage int) github.PageInfo {
	if currentPage <= 0 {
		currentPage = 1
	}
	link := header.Get("Link")
	if link == "" {
		return github.PageInfo{}
	}
	for part := range strings.SplitSeq(link, ",") {
		part = strings.TrimSpace(part)
		if !strings.Contains(part, `rel="next"`) {
			continue
		}
		start := strings.IndexByte(part, '<')
		end := strings.IndexByte(part, '>')
		if start < 0 || end <= start+1 {
			continue
		}
		u, err := url.Parse(part[start+1 : end])
		if err != nil {
			continue
		}
		nextPage, err := strconv.Atoi(u.Query().Get("page"))
		if err != nil || nextPage <= 0 {
			nextPage = currentPage + 1
		}
		return github.PageInfo{NextPage: nextPage, HasNextPage: true}
	}
	return github.PageInfo{}
}

func applyPageQuery(q url.Values, page github.PageInput) int {
	p := page.Page
	if p <= 0 {
		p = 1
	}
	perPage := page.PerPage
	if perPage <= 0 {
		perPage = defaultPerPage
	}
	if perPage > maxPerPage {
		perPage = maxPerPage
	}
	q.Set("page", strconv.Itoa(p))
	q.Set("per_page", strconv.Itoa(perPage))
	return p
}

func readTailBounded(r io.Reader, maxBytes int) ([]byte, bool, error) {
	if maxBytes <= 0 {
		maxBytes = defaultMaxLogBytes
	}
	buf := make([]byte, 32<<10)
	var window []byte
	truncated := false
	for {
		n, err := r.Read(buf)
		if n > 0 {
			window = append(window, buf[:n]...)
			if len(window) > maxBytes {
				truncated = true
				window = append([]byte(nil), window[len(window)-maxBytes:]...)
			}
		}
		if errors.Is(err, io.EOF) {
			return window, truncated, nil
		}
		if err != nil {
			return nil, truncated, fmt.Errorf("read stream: %w", err)
		}
	}
}
