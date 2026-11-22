package agentmemoryimpl

import (
	"errors"
	"fmt"
	"strings"

	"gopkg.in/yaml.v3"

	"github.com/chovy-ai/batonai/daemon/internal/platform/agentmemory"
)

// ParseDocument extracts the editable fields from a full Markdown document.
func (s *Service) ParseDocument(document string) (agentmemory.Entry, error) {
	header, body, err := splitDocument(document)
	if err != nil {
		return agentmemory.Entry{}, err
	}
	var metadata struct {
		Title       string `yaml:"title"`
		Description string `yaml:"description"`
	}
	if err := yaml.Unmarshal([]byte(header), &metadata); err != nil {
		return agentmemory.Entry{}, fmt.Errorf("decode memory frontmatter: %w", err)
	}
	return agentmemory.Entry{Title: metadata.Title, Description: metadata.Description, Body: body}, nil
}

func splitDocument(document string) (header, body string, err error) {
	opening, rest, ok := strings.Cut(document, "\n")
	if !ok || strings.TrimSuffix(opening, "\r") != "---" {
		return "", "", errors.New("memory entry lacks frontmatter")
	}
	offset := 0
	for line := range strings.SplitSeq(rest, "\n") {
		if strings.TrimSuffix(line, "\r") == "---" {
			end := min(offset+len(line)+1, len(rest))
			return rest[:offset], rest[end:], nil
		}
		offset += len(line) + 1
	}
	return "", "", errors.New("memory entry has incomplete frontmatter")
}
