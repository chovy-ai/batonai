package skill_test

import (
	"context"
	"errors"
	"reflect"
	"testing"
	"time"

	"github.com/chovy-ai/batonai/daemon/internal/modules/agent/contract"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agent/internal/biz/skill"
	"github.com/chovy-ai/batonai/daemon/internal/shared/clock"
	"github.com/chovy-ai/batonai/daemon/internal/shared/idgen"
)

type stubTx struct{}

func (stubTx) InTx(ctx context.Context, fn func(context.Context) error) error     { return fn(ctx) }
func (stubTx) InReadTx(ctx context.Context, fn func(context.Context) error) error { return fn(ctx) }

type stubSkillRepo struct {
	skills       map[string]contract.Skill
	files        map[string][]skill.StoredSkillFile
	enabledByAgt map[string][]contract.Skill
	createdFiles int
	updatedFiles int
	deletedFiles int
}

func newStubSkillRepo() *stubSkillRepo {
	return &stubSkillRepo{
		skills:       map[string]contract.Skill{},
		files:        map[string][]skill.StoredSkillFile{},
		enabledByAgt: map[string][]contract.Skill{},
	}
}

func (r *stubSkillRepo) CreateSkill(_ context.Context, id, name, description string, now time.Time) (contract.Skill, error) {
	for existingID := range r.skills {
		if r.skills[existingID].Name == name {
			return contract.Skill{}, contract.ErrSkillNameUsed
		}
	}
	s := contract.Skill{ID: id, Name: name, Description: description, CreatedAt: now, UpdatedAt: now}
	r.skills[id] = s
	return s, nil
}

func (r *stubSkillRepo) GetSkill(_ context.Context, id string) (contract.Skill, error) {
	s, ok := r.skills[id]
	if !ok {
		return contract.Skill{}, contract.ErrSkillNotFound
	}
	return s, nil
}

func (r *stubSkillRepo) ListSkills(_ context.Context) ([]contract.ListedSkill, error) {
	var out []contract.ListedSkill
	for id := range r.skills {
		out = append(out, contract.ListedSkill{Skill: r.skills[id]})
	}
	return out, nil
}

func (r *stubSkillRepo) SkillNameUsed(_ context.Context, name, excludeID string) (bool, error) {
	for id := range r.skills {
		if id != excludeID && r.skills[id].Name == name {
			return true, nil
		}
	}
	return false, nil
}

func (r *stubSkillRepo) UpdateSkill(_ context.Context, id, name, description, content string, now time.Time) (contract.Skill, error) {
	s := r.skills[id]
	s.Name, s.Description, s.Content, s.UpdatedAt = name, description, content, now
	r.skills[id] = s
	return s, nil
}

func (r *stubSkillRepo) DeleteSkill(_ context.Context, id string) (int64, error) {
	if _, ok := r.skills[id]; !ok {
		return 0, nil
	}
	delete(r.skills, id)
	delete(r.files, id)
	return 1, nil
}

func (r *stubSkillRepo) ListSkillFiles(_ context.Context, skillID string) ([]skill.StoredSkillFile, error) {
	return append([]skill.StoredSkillFile{}, r.files[skillID]...), nil
}

func (r *stubSkillRepo) CreateSkillFile(_ context.Context, fileID, skillID, filePath, content string, _ time.Time) error {
	r.createdFiles++
	r.files[skillID] = append(r.files[skillID], skill.StoredSkillFile{ID: fileID, Path: filePath, Content: content})
	return nil
}

func (r *stubSkillRepo) UpdateSkillFile(_ context.Context, fileID, content string, _ time.Time) error {
	r.updatedFiles++
	for sid, list := range r.files {
		for i := range list {
			if list[i].ID == fileID {
				list[i].Content = content
				r.files[sid] = list
				return nil
			}
		}
	}
	return nil
}

func (r *stubSkillRepo) DeleteSkillFile(_ context.Context, fileID string) error {
	r.deletedFiles++
	for sid, list := range r.files {
		for i := range list {
			if list[i].ID == fileID {
				r.files[sid] = append(list[:i], list[i+1:]...)
				return nil
			}
		}
	}
	return nil
}

func (r *stubSkillRepo) ListEnabledSkillsForAgent(_ context.Context, agentID string) ([]contract.Skill, error) {
	return r.enabledByAgt[agentID], nil
}

type stubRuntimeProbe struct{ skills []contract.RuntimeSkill }

func (p stubRuntimeProbe) ListRuntimeSkills(_ context.Context, _ contract.Provider) ([]contract.RuntimeSkill, error) {
	return p.skills, nil
}

func TestSkillCatalogValidationFileDiffAndDelete(t *testing.T) {
	t.Parallel()
	ctx := t.Context()
	repo := newStubSkillRepo()
	probe := stubRuntimeProbe{skills: []contract.RuntimeSkill{{Name: "local", Path: "/tmp/SKILL.md"}}}
	cat := skill.New(repo, probe, stubTx{}, clock.System{}, idgen.UUIDv7{})

	if _, err := cat.CreateSkill(ctx, contract.SkillInput{Name: "Bad_Name"}); !errors.Is(err, contract.ErrInvalidSkillName) {
		t.Fatalf("invalid skill name = %v, want %v", err, contract.ErrInvalidSkillName)
	}
	sk, err := cat.CreateSkill(ctx, contract.SkillInput{Name: "go-lint", Description: "Linting rules"})
	if err != nil {
		t.Fatal(err)
	}
	if _, err := cat.CreateSkill(ctx, contract.SkillInput{Name: "go-lint"}); !errors.Is(err, contract.ErrSkillNameUsed) {
		t.Fatalf("duplicate skill name = %v, want %v", err, contract.ErrSkillNameUsed)
	}

	// Reject path traversal, SKILL.md, case-insensitive duplicates, and file/dir conflicts.
	for _, bad := range [][]contract.SkillFile{
		{{Path: "../escape.txt"}},
		{{Path: "SKILL.md"}},
		{{Path: "a/Ref.txt"}, {Path: "a/ref.txt"}},
		{{Path: "dir"}, {Path: "dir/file.txt"}},
	} {
		files := bad
		if _, err := cat.UpdateSkill(ctx, sk.ID, contract.SkillUpdate{Files: &files}); !errors.Is(err, contract.ErrInvalidSkillPath) {
			t.Fatalf("bad files %+v = %v, want %v", bad, err, contract.ErrInvalidSkillPath)
		}
	}

	// Initial file creation, then diff update (keep unchanged, update one, delete one, add one).
	initial := []contract.SkillFile{{Path: "keep.txt", Content: "same"}, {Path: "edit.txt", Content: "v1"}, {Path: "drop.txt", Content: "bye"}}
	if _, err := cat.UpdateSkill(ctx, sk.ID, contract.SkillUpdate{Content: new("body"), Files: &initial}); err != nil {
		t.Fatal(err)
	}
	next := []contract.SkillFile{{Path: "keep.txt", Content: "same"}, {Path: "edit.txt", Content: "v2"}, {Path: "add.txt", Content: "hi"}}
	updated, err := cat.UpdateSkill(ctx, sk.ID, contract.SkillUpdate{Files: &next})
	if err != nil {
		t.Fatal(err)
	}
	if repo.createdFiles != 4 || repo.updatedFiles != 1 || repo.deletedFiles != 1 || len(updated.Files) != 3 {
		t.Fatalf("file diff counters created=%d updated=%d deleted=%d files=%+v", repo.createdFiles, repo.updatedFiles, repo.deletedFiles, updated.Files)
	}

	// Runtime probe and SkillsForLaunch pass through cleanly.
	runtimeSkills, err := cat.ListRuntimeSkills(ctx, contract.ProviderCodex)
	if err != nil || !reflect.DeepEqual(runtimeSkills, probe.skills) {
		t.Fatalf("ListRuntimeSkills = %+v, %v", runtimeSkills, err)
	}
	repo.enabledByAgt["agent-1"] = []contract.Skill{updated}
	launchSkills, err := cat.SkillsForLaunch(ctx, "agent-1")
	if err != nil || len(launchSkills) != 1 || launchSkills[0].Name != "go-lint" {
		t.Fatalf("SkillsForLaunch = %+v, %v", launchSkills, err)
	}

	if err := cat.DeleteSkill(ctx, sk.ID); err != nil {
		t.Fatal(err)
	}
	if err := cat.DeleteSkill(ctx, sk.ID); !errors.Is(err, contract.ErrSkillNotFound) {
		t.Fatalf("delete missing skill = %v, want %v", err, contract.ErrSkillNotFound)
	}
}
