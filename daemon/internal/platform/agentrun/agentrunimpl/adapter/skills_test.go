package adapter

import (
	"errors"
	"os"
	"path/filepath"
	"testing"

	"github.com/chovy-ai/batonai/daemon/internal/platform/agentrun"
)

func TestInstallSkillsChangesOnlyManagedLinksAndRetainsLiveVersions(t *testing.T) {
	t.Parallel()
	source := t.TempDir()
	runtime := []agentrun.RuntimeSkill{
		{Name: "example", Path: filepath.Join(source, "example", "SKILL.md")},
		{Name: "disabled", Path: filepath.Join(source, "disabled", "SKILL.md")},
		{Name: "keep", Path: filepath.Join(source, "keep", "SKILL.md")},
	}
	home := t.TempDir()
	root := openSkillTestRoot(t, home)
	if err := root.MkdirAll("skills", 0o700); err != nil {
		t.Fatal(err)
	}
	if err := root.Symlink(source, "skills/unmanaged"); err != nil {
		t.Fatal(err)
	}
	if err := InstallSkills(root, nil, runtime, true); err != nil {
		t.Fatal(err)
	}
	launch := &agentrun.Launch{
		DisabledRuntimeSkills: []string{"disabled"},
		Skills: []agentrun.Skill{{
			Name: "example", Description: "A skill: with punctuation",
			Content: "version one", Files: []agentrun.SkillFile{{Path: "references/note.txt", Content: "note"}},
		}},
	}
	if err := InstallSkills(root, launch, runtime, true); err != nil {
		t.Fatal(err)
	}
	first := skillLink(t, root, "example")
	if _, err := root.Lstat("skills/disabled"); !errors.Is(err, os.ErrNotExist) {
		t.Fatalf("disabled link still present: %v", err)
	}
	if got := skillLink(t, root, "keep"); got != filepath.Join(source, "keep") {
		t.Fatalf("inherited link = %q", got)
	}
	if got, err := root.ReadFile("skills/example/references/note.txt"); err != nil || string(got) != "note" {
		t.Fatalf("supporting file = %q, %v", got, err)
	}
	launch.Skills[0].Content = "version two"
	if err := InstallSkills(root, launch, runtime, false); err != nil {
		t.Fatal(err)
	}
	second := skillLink(t, root, "example")
	if first == second {
		t.Fatal("changed skill reused its old version")
	}
	firstDir := filepath.Join("skills", first)
	if _, err := root.Stat(firstDir); err != nil {
		t.Fatalf("old version was removed while a process was alive: %v", err)
	}
	launch.Skills = nil
	if err := InstallSkills(root, launch, runtime, true); err != nil {
		t.Fatal(err)
	}
	for _, target := range []string{first, second} {
		if _, err := root.Lstat(filepath.Join("skills", target)); !errors.Is(err, os.ErrNotExist) {
			t.Fatalf("old version %q was retained: %v", target, err)
		}
	}
	if got := skillLink(t, root, "example"); got != filepath.Join(source, "example") {
		t.Fatalf("runtime replacement link = %q", got)
	}
	if got := skillLink(t, root, "unmanaged"); got != source {
		t.Fatalf("unmanaged link = %q", got)
	}
}

func TestInstallSkillsRejectsPathsThatEscapeOrOverwriteFrontmatter(t *testing.T) {
	t.Parallel()
	for _, path := range []string{"../outside", "/outside", "references/../file", "skill.MD", "sub\\file"} {
		t.Run(path, func(t *testing.T) {
			t.Parallel()
			root := openSkillTestRoot(t, t.TempDir())
			input := &agentrun.Launch{Skills: []agentrun.Skill{{Name: "example", Files: []agentrun.SkillFile{{Path: path}}}}}
			if err := InstallSkills(root, input, nil, true); !errors.Is(err, agentrun.ErrInvalid) {
				t.Fatalf("install error = %v", err)
			}
			if _, err := root.Lstat("skills/example"); !errors.Is(err, os.ErrNotExist) {
				t.Fatalf("invalid version was published: %v", err)
			}
		})
	}
}

func TestRuntimeSkillsListsMetadataAndFollowsInstalledLinks(t *testing.T) {
	t.Parallel()
	source := openSkillTestRoot(t, t.TempDir())
	if err := source.WriteFile("SKILL.md", []byte("---\nname: fixture-skill\ndescription: |\n  line one\n  line two\n---\nbody\n"), 0o600); err != nil {
		t.Fatal(err)
	}
	dir := openSkillTestRoot(t, t.TempDir())
	if err := dir.Symlink(source.Name(), "link"); err != nil {
		t.Fatal(err)
	}
	skills, err := ReadRuntimeSkills(t.Context(), dir.Name())
	if err != nil || len(skills) != 1 || skills[0].Name != "fixture-skill" ||
		skills[0].Description != "line one\nline two\n" || skills[0].Path != filepath.Join(dir.Name(), "link", "SKILL.md") {
		t.Fatalf("runtime skills = %+v, %v", skills, err)
	}
}

func openSkillTestRoot(t *testing.T, path string) *os.Root {
	t.Helper()
	root, err := os.OpenRoot(path)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() {
		if err := root.Close(); err != nil {
			t.Error(err)
		}
	})
	return root
}

func skillLink(t *testing.T, root *os.Root, name string) string {
	t.Helper()
	got, err := root.Readlink(filepath.Join("skills", name))
	if err != nil {
		t.Fatal(err)
	}
	return got
}
