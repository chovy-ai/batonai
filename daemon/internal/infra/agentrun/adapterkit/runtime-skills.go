package adapterkit

import (
	"bytes"
	"context"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"slices"
	"strings"

	"gopkg.in/yaml.v3"

	"github.com/chovy-ai/batonai/daemon/internal/infra/agentrun"
)

type skillMetadata struct {
	Name        string `yaml:"name"`
	Description string `yaml:"description"`
}

// ReadRuntimeSkills reads local SKILL.md files, including through installed skill symlinks.
func ReadRuntimeSkills(ctx context.Context, path string) ([]agentrun.RuntimeSkill, error) {
	skills, err := scanSkills(ctx, path, true)
	if err != nil {
		return nil, fmt.Errorf("scan runtime skills: %w", err)
	}
	return skills, nil
}

func scanSkills(ctx context.Context, path string, recurse bool) ([]agentrun.RuntimeSkill, error) {
	if err := ctx.Err(); err != nil {
		return nil, fmt.Errorf("scan skills: %w", err)
	}
	entries, err := os.ReadDir(path)
	if errors.Is(err, os.ErrNotExist) {
		return nil, nil
	}
	if err != nil {
		return nil, fmt.Errorf("read runtime skill directory: %w", err)
	}
	var skills []agentrun.RuntimeSkill
	for _, entry := range entries {
		if strings.HasPrefix(entry.Name(), ".") && entry.Name() != ".system" {
			continue
		}
		dir := filepath.Join(path, entry.Name())
		if entry.IsDir() || entry.Type()&os.ModeSymlink != 0 {
			found, err := discoverSkill(ctx, dir, recurse && entry.IsDir())
			if err != nil {
				return nil, err
			}
			skills = append(skills, found...)
		}
	}
	return skills, nil
}

func discoverSkill(ctx context.Context, dir string, recurse bool) ([]agentrun.RuntimeSkill, error) {
	path := filepath.Join(dir, "SKILL.md")
	info, err := os.Stat(dir)
	if errors.Is(err, os.ErrNotExist) || err == nil && !info.IsDir() {
		return nil, nil
	}
	if err != nil {
		return nil, fmt.Errorf("inspect runtime skill directory: %w", err)
	}
	data, err := ReadLocalFile(dir, "SKILL.md")
	if errors.Is(err, os.ErrNotExist) {
		if recurse {
			return scanSkills(ctx, dir, true)
		}
		return nil, nil
	}
	if err != nil {
		return nil, fmt.Errorf("read runtime skill: %w", err)
	}
	name := filepath.Base(dir)
	meta := frontmatter(data)
	if validSkillName(meta.Name) {
		name = meta.Name
	}
	if !validSkillName(name) {
		return nil, nil
	}
	return []agentrun.RuntimeSkill{{Name: name, Description: meta.Description, Path: path}}, nil
}

func frontmatter(data []byte) skillMetadata {
	first, rest, _ := bytes.Cut(data, []byte("\n"))
	if !bytes.Equal(bytes.TrimSpace(first), []byte("---")) {
		return skillMetadata{}
	}
	for end := 0; end < len(rest); {
		line, _, _ := bytes.Cut(rest[end:], []byte("\n"))
		if bytes.Equal(bytes.TrimSpace(line), []byte("---")) {
			var metadata skillMetadata
			if err := yaml.Unmarshal(rest[:end], &metadata); err == nil {
				return metadata
			}
			break
		}
		end += len(line) + 1
	}
	return skillMetadata{}
}

// SkillExcluded reports whether the launch disables this runtime skill or supplies its replacement.
func SkillExcluded(launch *agentrun.Launch, name string) bool {
	if launch == nil {
		return false
	}
	if slices.Contains(launch.DisabledRuntimeSkills, name) {
		return true
	}
	for _, skill := range launch.Skills {
		if skill.Name == name {
			return true
		}
	}
	return false
}
