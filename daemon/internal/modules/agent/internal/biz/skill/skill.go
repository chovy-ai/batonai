// Package skill implements reusable skill catalog management and launch skill snapshots.
package skill

import (
	"context"
	"fmt"
	"io/fs"
	"path"
	"path/filepath"
	"strings"
	"time"

	"github.com/chovy-ai/batonai/daemon/internal/modules/agent/contract"
	"github.com/chovy-ai/batonai/daemon/internal/shared/clock"
	"github.com/chovy-ai/batonai/daemon/internal/shared/idgen"
)

// Tx runs repository work inside a write or read transaction.
type Tx interface {
	InTx(ctx context.Context, fn func(context.Context) error) error
	InReadTx(ctx context.Context, fn func(context.Context) error) error
}

// StoredSkillFile pairs a persisted skill file row ID with its path and content.
type StoredSkillFile struct {
	ID      string
	Path    string
	Content string
}

// Repo persists skills, supporting files, and launch snapshots.
type Repo interface {
	CreateSkill(ctx context.Context, id, name, description string, now time.Time) (contract.Skill, error)
	GetSkill(ctx context.Context, id string) (contract.Skill, error)
	ListSkills(ctx context.Context) ([]contract.ListedSkill, error)
	SkillNameUsed(ctx context.Context, name, excludeID string) (bool, error)
	UpdateSkill(ctx context.Context, id, name, description, content string, now time.Time) (contract.Skill, error)
	DeleteSkill(ctx context.Context, id string) (int64, error)
	ListSkillFiles(ctx context.Context, skillID string) ([]StoredSkillFile, error)
	CreateSkillFile(ctx context.Context, fileID, skillID, filePath, content string, now time.Time) error
	UpdateSkillFile(ctx context.Context, fileID, content string, now time.Time) error
	DeleteSkillFile(ctx context.Context, fileID string) error
	ListEnabledSkillsForAgent(ctx context.Context, agentID string) ([]contract.Skill, error)
}

// RuntimeSkillProbe reads locally installed provider skills.
type RuntimeSkillProbe interface {
	ListRuntimeSkills(ctx context.Context, provider contract.Provider) ([]contract.RuntimeSkill, error)
}

// Catalog manages skill CRUD, supporting file diffs, and runtime/launch skill queries.
type Catalog struct {
	repo  Repo
	probe RuntimeSkillProbe
	tx    Tx
	clock clock.Clock
	ids   idgen.Generator
}

var _ contract.SkillService = (*Catalog)(nil)

// New constructs a Catalog domain service.
func New(repo Repo, probe RuntimeSkillProbe, tx Tx, clk clock.Clock, ids idgen.Generator) *Catalog {
	return &Catalog{repo: repo, probe: probe, tx: tx, clock: clk, ids: ids}
}

// CreateSkill saves the name and description of a new skill, with an empty body.
func (c *Catalog) CreateSkill(ctx context.Context, input contract.SkillInput) (contract.Skill, error) {
	if err := validateSkillName(input.Name); err != nil {
		return contract.Skill{}, err
	}
	id, err := c.newID()
	if err != nil {
		return contract.Skill{}, fmt.Errorf("assign skill ID: %w", err)
	}
	var value contract.Skill
	err = c.tx.InTx(ctx, func(ctx context.Context) error {
		created, err := c.repo.CreateSkill(ctx, id, input.Name, input.Description, c.clock.Now())
		if err != nil {
			return fmt.Errorf("insert skill: %w", err)
		}
		value = created
		return nil
	})
	if err != nil {
		return contract.Skill{}, fmt.Errorf("create skill: %w", err)
	}
	return value, nil
}

// UpdateSkill saves supplied edits and optionally replaces the file set in one transaction.
func (c *Catalog) UpdateSkill(ctx context.Context, id string, input contract.SkillUpdate) (contract.Skill, error) {
	if err := validateSkillUpdate(input); err != nil {
		return contract.Skill{}, err
	}
	var value contract.Skill
	err := c.tx.InTx(ctx, func(ctx context.Context) error {
		updated, err := c.applySkillUpdate(ctx, id, input)
		if err != nil {
			return err
		}
		value = updated
		return nil
	})
	if err != nil {
		return contract.Skill{}, fmt.Errorf("update skill %q: %w", id, err)
	}
	return value, nil
}

func validateSkillUpdate(input contract.SkillUpdate) error {
	if input.Name != nil {
		if err := validateSkillName(*input.Name); err != nil {
			return err
		}
	}
	if input.Files != nil {
		return validateSkillFiles(*input.Files)
	}
	return nil
}

// DeleteSkill removes the skill, its files, and every attachment by cascade.
func (c *Catalog) DeleteSkill(ctx context.Context, id string) error {
	err := c.tx.InTx(ctx, func(ctx context.Context) error {
		affected, err := c.repo.DeleteSkill(ctx, id)
		if err != nil {
			return fmt.Errorf("delete skill row: %w", err)
		}
		if affected == 0 {
			return contract.ErrSkillNotFound
		}
		return nil
	})
	if err != nil {
		return fmt.Errorf("delete skill %q: %w", id, err)
	}
	return nil
}

// GetSkill reads one definition and its files.
func (c *Catalog) GetSkill(ctx context.Context, id string) (contract.Skill, error) {
	var value contract.Skill
	err := c.tx.InReadTx(ctx, func(ctx context.Context) error {
		row, err := c.repo.GetSkill(ctx, id)
		if err != nil {
			return fmt.Errorf("read skill %q: %w", id, err)
		}
		files, err := c.repo.ListSkillFiles(ctx, id)
		if err != nil {
			return fmt.Errorf("read files for skill %q: %w", id, err)
		}
		row.Files = toContractFiles(files)
		value = row
		return nil
	})
	if err != nil {
		return contract.Skill{}, fmt.Errorf("get skill: %w", err)
	}
	return value, nil
}

// ListSkills returns definitions with the agents using each skill.
func (c *Catalog) ListSkills(ctx context.Context) ([]contract.ListedSkill, error) {
	var values []contract.ListedSkill
	err := c.tx.InReadTx(ctx, func(ctx context.Context) error {
		listed, err := c.repo.ListSkills(ctx)
		if err != nil {
			return fmt.Errorf("read skills: %w", err)
		}
		values = listed
		return nil
	})
	if err != nil {
		return nil, fmt.Errorf("list skills: %w", err)
	}
	return values, nil
}

// ListRuntimeSkills delegates local skill discovery to the requested provider.
func (c *Catalog) ListRuntimeSkills(ctx context.Context, provider contract.Provider) ([]contract.RuntimeSkill, error) {
	skills, err := c.probe.ListRuntimeSkills(ctx, provider)
	if err != nil {
		return nil, fmt.Errorf("list %s runtime skills: %w", provider, err)
	}
	return skills, nil
}

// SkillsForLaunch reads the current contents of enabled attachments in one snapshot.
func (c *Catalog) SkillsForLaunch(ctx context.Context, agentID string) ([]contract.Skill, error) {
	var result []contract.Skill
	err := c.tx.InReadTx(ctx, func(ctx context.Context) error {
		skills, err := c.repo.ListEnabledSkillsForAgent(ctx, agentID)
		if err != nil {
			return fmt.Errorf("read enabled skills: %w", err)
		}
		result = skills
		return nil
	})
	if err != nil {
		return nil, fmt.Errorf("build launch skills for agent %q: %w", agentID, err)
	}
	return result, nil
}

func (c *Catalog) applySkillUpdate(ctx context.Context, id string, input contract.SkillUpdate) (contract.Skill, error) {
	current, err := c.repo.GetSkill(ctx, id)
	if err != nil {
		return contract.Skill{}, fmt.Errorf("read skill %q: %w", id, err)
	}
	name, desc, content := current.Name, current.Description, current.Content
	apply(&name, input.Name)
	apply(&desc, input.Description)
	apply(&content, input.Content)
	if err := c.ensureNameAvailable(ctx, id, current.Name, name); err != nil {
		return contract.Skill{}, err
	}
	now := c.clock.Now()
	updated, err := c.repo.UpdateSkill(ctx, id, name, desc, content, now)
	if err != nil {
		return contract.Skill{}, fmt.Errorf("save skill definition: %w", err)
	}
	if input.Files != nil {
		if err := c.replaceSkillFiles(ctx, id, *input.Files, now); err != nil {
			return contract.Skill{}, err
		}
	}
	files, err := c.repo.ListSkillFiles(ctx, id)
	if err != nil {
		return contract.Skill{}, fmt.Errorf("read files for skill %q: %w", id, err)
	}
	updated.Files = toContractFiles(files)
	return updated, nil
}

func (c *Catalog) ensureNameAvailable(ctx context.Context, id, before, after string) error {
	if after == before {
		return nil
	}
	used, err := c.repo.SkillNameUsed(ctx, after, id)
	if err != nil {
		return fmt.Errorf("check skill name: %w", err)
	}
	if used {
		return contract.ErrSkillNameUsed
	}
	return nil
}

func (c *Catalog) replaceSkillFiles(ctx context.Context, id string, files []contract.SkillFile, now time.Time) error {
	rows, err := c.repo.ListSkillFiles(ctx, id)
	if err != nil {
		return fmt.Errorf("read existing skill files: %w", err)
	}
	existing := make(map[string]StoredSkillFile, len(rows))
	for _, row := range rows {
		existing[row.Path] = row
	}
	for _, file := range files {
		row, found := existing[file.Path]
		delete(existing, file.Path)
		if !found {
			fileID, err := c.newID()
			if err != nil {
				return fmt.Errorf("assign skill file ID: %w", err)
			}
			if err := c.repo.CreateSkillFile(ctx, fileID, id, file.Path, file.Content, now); err != nil {
				return fmt.Errorf("insert skill file %q: %w", file.Path, err)
			}
		} else if row.Content != file.Content {
			if err := c.repo.UpdateSkillFile(ctx, row.ID, file.Content, now); err != nil {
				return fmt.Errorf("update skill file %q: %w", file.Path, err)
			}
		}
	}
	for _, row := range existing {
		if err := c.repo.DeleteSkillFile(ctx, row.ID); err != nil {
			return fmt.Errorf("delete skill file %q: %w", row.Path, err)
		}
	}
	return nil
}

func (c *Catalog) newID() (string, error) {
	id, err := c.ids.New()
	if err != nil {
		return "", fmt.Errorf("generate ID: %w", err)
	}
	return id.String(), nil
}

func toContractFiles(rows []StoredSkillFile) []contract.SkillFile {
	if len(rows) == 0 {
		return nil
	}
	out := make([]contract.SkillFile, 0, len(rows))
	for _, row := range rows {
		out = append(out, contract.SkillFile{Path: row.Path, Content: row.Content})
	}
	return out
}

func validateSkillName(name string) error {
	if len(name) == 0 || len(name) > 64 {
		return contract.ErrInvalidSkillName
	}
	for _, char := range name {
		if char != '-' && (char < 'a' || char > 'z') && (char < '0' || char > '9') {
			return contract.ErrInvalidSkillName
		}
	}
	return nil
}

func validateSkillFiles(files []contract.SkillFile) error {
	paths := make(map[string]struct{}, len(files))
	for _, file := range files {
		first, _, _ := strings.Cut(file.Path, "/")
		if file.Path == "." || !fs.ValidPath(file.Path) || !filepath.IsLocal(filepath.FromSlash(file.Path)) ||
			strings.Contains(file.Path, "..") || strings.ContainsAny(file.Path, "\\:\x00") ||
			strings.EqualFold(first, "SKILL.md") {
			return fmt.Errorf("reject skill file %q: %w", file.Path, contract.ErrInvalidSkillPath)
		}
		key := strings.ToLower(file.Path)
		if _, exists := paths[key]; exists {
			return fmt.Errorf("duplicate skill file %q: %w", file.Path, contract.ErrInvalidSkillPath)
		}
		paths[key] = struct{}{}
	}
	for file := range paths {
		for parent := path.Dir(file); parent != "."; parent = path.Dir(parent) {
			if _, exists := paths[parent]; exists {
				return fmt.Errorf("skill file %q conflicts with directory %q: %w", parent, file, contract.ErrInvalidSkillPath)
			}
		}
	}
	return nil
}

func apply[T any](current, supplied *T) {
	if supplied != nil {
		*current = *supplied
	}
}
