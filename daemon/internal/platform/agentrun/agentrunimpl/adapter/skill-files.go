package adapter

import (
	"crypto/sha256"
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"slices"
	"strings"

	"gopkg.in/yaml.v3"

	"github.com/chovy-ai/batonai/daemon/internal/platform/agentrun"
)

const (
	skillManifestName = ".batonai-skills.json"
	skillVersions     = "skill-versions"
	skillLinks        = "skills"
)

type skillManifest struct {
	Links    map[string][]string `json:"links"`
	Versions []string            `json:"versions"`
}

type skillVersion struct {
	dir   string
	skill *agentrun.Skill
}

// InstallSkills synchronizes generated links and versions while the home is locked.
func InstallSkills(root *os.Root, launch *agentrun.Launch, runtime []agentrun.RuntimeSkill, idle bool) error {
	previous, err := readManifest(root)
	if err != nil {
		return err
	}
	next, versions, err := wantedSkills(launch, runtime)
	if err != nil {
		return err
	}
	if err := root.MkdirAll(skillLinks, 0o700); err != nil {
		return fmt.Errorf("create skills directory: %w", err)
	}
	if err := checkSkillLinks(root, previous, next); err != nil {
		return err
	}
	// Keep the previous and incoming targets until every link is updated. A failed
	// or interrupted update can then be reconciled without touching unowned links.
	pending := mergeManifests(previous, next)
	if err := saveManifest(root, pending); err != nil {
		return err
	}
	for _, version := range versions {
		if err := installVersion(root, version); err != nil {
			return err
		}
	}
	if err := installSkillLinks(root, previous, next); err != nil {
		return err
	}
	if !idle {
		next.Versions = pending.Versions
	} else if err := cleanVersions(root, pending.Versions, next.Versions); err != nil {
		return err
	}
	return saveManifest(root, next)
}

func wantedSkills(launch *agentrun.Launch, runtime []agentrun.RuntimeSkill) (skillManifest, []skillVersion, error) {
	next := skillManifest{Links: make(map[string][]string)}
	for _, skill := range runtime {
		if !SkillExcluded(launch, skill.Name) && next.Links[skill.Name] == nil {
			next.Links[skill.Name] = []string{filepath.Dir(skill.Path)}
		}
	}
	if launch == nil {
		return next, nil, nil
	}
	versions := make([]skillVersion, 0, len(launch.Skills))
	for i := range launch.Skills {
		skill := &launch.Skills[i]
		if !validSkillName(skill.Name) || next.Links[skill.Name] != nil {
			return next, nil, fmt.Errorf("invalid or duplicate skill name %q: %w", skill.Name, agentrun.ErrInvalid)
		}
		data, err := json.Marshal(skill)
		if err != nil {
			return next, nil, fmt.Errorf("encode skill version: %w", err)
		}
		dir := fmt.Sprintf("%s-%x", skill.Name, sha256.Sum256(data))
		next.Versions = append(next.Versions, dir)
		next.Links[skill.Name] = []string{filepath.Join("..", skillVersions, dir)}
		versions = append(versions, skillVersion{dir: dir, skill: skill})
	}
	return next, versions, nil
}

func validSkillName(name string) bool {
	if len(name) == 0 || len(name) > 64 {
		return false
	}
	for _, char := range name {
		if char != '-' && (char < '0' || char > '9') && (char < 'a' || char > 'z') {
			return false
		}
	}
	return true
}

func installVersion(root *os.Root, version skillVersion) (err error) {
	dest := filepath.Join(skillVersions, version.dir)
	if _, err := root.Lstat(dest); !errors.Is(err, os.ErrNotExist) {
		if err != nil {
			return fmt.Errorf("check skill version: %w", err)
		}
		return nil
	}
	if err := root.MkdirAll(skillVersions, 0o700); err != nil {
		return fmt.Errorf("create skill versions directory: %w", err)
	}
	stage, err := os.MkdirTemp(filepath.Join(root.Name(), skillVersions), ".batonai-*")
	if err != nil {
		return fmt.Errorf("stage skill version: %w", err)
	}
	temp := filepath.Join(skillVersions, filepath.Base(stage))
	defer func() {
		if err != nil {
			err = errors.Join(err, root.RemoveAll(temp))
		}
	}()
	if err := writeSkill(root, temp, version.skill); err != nil {
		return err
	}
	if err := root.Rename(temp, dest); err != nil {
		return fmt.Errorf("publish skill version: %w", err)
	}
	return nil
}

func writeSkill(root *os.Root, dir string, skill *agentrun.Skill) error {
	meta, err := yaml.Marshal(skillMetadata{Name: skill.Name, Description: skill.Description})
	if err != nil {
		return fmt.Errorf("encode skill frontmatter: %w", err)
	}
	data := "---\n" + string(meta) + "---\n\n" + skill.Content
	if err := root.WriteFile(filepath.Join(dir, "SKILL.md"), []byte(data), 0o600); err != nil {
		return fmt.Errorf("write skill frontmatter and content: %w", err)
	}
	for _, file := range skill.Files {
		if err := writeSkillFile(root, dir, file); err != nil {
			return err
		}
	}
	return nil
}

func writeSkillFile(root *os.Root, dir string, file agentrun.SkillFile) error {
	path := filepath.FromSlash(file.Path)
	if !filepath.IsLocal(path) || path == "." || strings.Contains("/"+file.Path+"/", "/../") ||
		strings.EqualFold(filepath.Clean(path), "SKILL.md") || strings.ContainsRune(path, '\\') {
		return fmt.Errorf("invalid skill file path: %w", agentrun.ErrInvalid)
	}
	target := filepath.Join(dir, path)
	if err := root.MkdirAll(filepath.Dir(target), 0o700); err != nil {
		return fmt.Errorf("create supporting skill directory: %w", err)
	}
	if err := root.WriteFile(target, []byte(file.Content), 0o600); err != nil {
		return fmt.Errorf("write supporting skill file: %w", err)
	}
	return nil
}

func cleanVersions(root *os.Root, prior, current []string) error {
	for _, dir := range prior {
		if slices.Contains(current, dir) {
			continue
		}
		if err := root.RemoveAll(filepath.Join(skillVersions, dir)); err != nil {
			return fmt.Errorf("clean obsolete skill version: %w", err)
		}
	}
	return nil
}
