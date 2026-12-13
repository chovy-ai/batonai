package adapterkit

import (
	"encoding/json"
	"errors"
	"fmt"
	"maps"
	"os"
	"path/filepath"
	"slices"
)

func readManifest(root *os.Root) (skillManifest, error) {
	var manifest skillManifest
	data, err := root.ReadFile(skillManifestName)
	if errors.Is(err, os.ErrNotExist) {
		return manifest, nil
	}
	if err != nil {
		return manifest, fmt.Errorf("read skill manifest: %w", err)
	}
	if err := json.Unmarshal(data, &manifest); err != nil {
		return manifest, fmt.Errorf("decode skill manifest: %w", err)
	}
	for name := range manifest.Links {
		if !validSkillName(name) {
			return manifest, errors.New("invalid link name in skill manifest")
		}
	}
	for _, dir := range manifest.Versions {
		if !filepath.IsLocal(dir) || dir == "." || filepath.Base(dir) != dir {
			return manifest, errors.New("invalid version directory in skill manifest")
		}
	}
	return manifest, nil
}

func mergeManifests(previous, next skillManifest) skillManifest {
	pending := skillManifest{Links: make(map[string][]string), Versions: slices.Clone(previous.Versions)}
	maps.Copy(pending.Links, previous.Links)
	for name, targets := range next.Links {
		if !slices.Contains(pending.Links[name], targets[0]) {
			pending.Links[name] = append(slices.Clone(pending.Links[name]), targets[0])
		}
	}
	for _, version := range next.Versions {
		if !slices.Contains(pending.Versions, version) {
			pending.Versions = append(pending.Versions, version)
		}
	}
	return pending
}

func saveManifest(root *os.Root, manifest skillManifest) error {
	data, err := json.Marshal(manifest)
	if err != nil {
		return fmt.Errorf("encode skill manifest: %w", err)
	}
	return WriteHomeFile(root, skillManifestName, data)
}

func checkSkillLinks(root *os.Root, previous, next skillManifest) error {
	for name := range next.Links {
		path := filepath.Join(skillLinks, name)
		current, err := root.Readlink(path)
		if errors.Is(err, os.ErrNotExist) {
			continue
		}
		if err != nil {
			return fmt.Errorf("check skill link %q: %w", name, err)
		}
		if !slices.Contains(previous.Links[name], current) {
			return fmt.Errorf("skill %q conflicts with an unmanaged link", name)
		}
	}
	return nil
}

func installSkillLinks(root *os.Root, previous, next skillManifest) error {
	for name, targets := range next.Links {
		path := filepath.Join(skillLinks, name)
		current, err := root.Readlink(path)
		if errors.Is(err, os.ErrNotExist) {
			if err := root.Symlink(targets[0], path); err != nil {
				return fmt.Errorf("link skill %q: %w", name, err)
			}
			continue
		}
		if err != nil {
			return fmt.Errorf("read existing skill link %q: %w", name, err)
		}
		if !slices.Contains(previous.Links[name], current) {
			return fmt.Errorf("skill %q conflicts with an unmanaged link", name)
		}
		if current != targets[0] {
			if err := replaceSkillLink(root, path, targets[0]); err != nil {
				return err
			}
		}
	}
	return removeSkillLinks(root, previous, next)
}

func removeSkillLinks(root *os.Root, previous, next skillManifest) error {
	for name, targets := range previous.Links {
		if next.Links[name] != nil {
			continue
		}
		path := filepath.Join(skillLinks, name)
		current, err := root.Readlink(path)
		if err != nil && !errors.Is(err, os.ErrNotExist) {
			if info, statErr := root.Lstat(path); statErr != nil || info.Mode()&os.ModeSymlink != 0 {
				return fmt.Errorf("check obsolete skill link: %w", errors.Join(err, statErr))
			}
		}
		if err == nil && slices.Contains(targets, current) {
			if err := root.Remove(path); err != nil {
				return fmt.Errorf("remove obsolete skill link: %w", err)
			}
		}
	}
	return nil
}

func replaceSkillLink(root *os.Root, path, target string) (err error) {
	dir, err := os.MkdirTemp(root.Name(), ".batonai-*")
	if err != nil {
		return fmt.Errorf("stage skill link: %w", err)
	}
	tempDir := filepath.Base(dir)
	defer func() {
		err = errors.Join(err, root.RemoveAll(tempDir))
	}()
	link := filepath.Join(tempDir, "link")
	if err := root.Symlink(target, link); err != nil {
		return fmt.Errorf("prepare replacement skill link: %w", err)
	}
	if err := root.Rename(link, path); err != nil {
		return fmt.Errorf("replace skill link: %w", err)
	}
	return nil
}
