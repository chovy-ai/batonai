package archcheck

import (
	"errors"
	"fmt"
	"io/fs"
	"os"
	"path/filepath"
	"slices"
	"strings"

	"gopkg.in/yaml.v3"
)

// dependencies.yaml lists every module dependency of one service with its business reason:
//
//	session:
//	  memory: reads user memory when assembling the context of a turn

type moduleDep struct {
	File string
	Line int
}

type declaredDep struct {
	Reason string
	Line   int
}

// checkServerModuleDeps enforces GO-SRV-07: module dependencies form a DAG and match dependencies.yaml.
func checkServerModuleDeps(root string, files []sourceFile) ([]Violation, error) {
	edges := collectServerModuleEdges(files)
	services, err := serverServiceDirs(root)
	if err != nil {
		return nil, err
	}
	for svc := range edges {
		if !slices.Contains(services, svc) {
			services = append(services, svc)
		}
	}
	slices.Sort(services)

	var violations []Violation
	for _, svc := range services {
		manifest := "server/internal/" + svc + "/dependencies.yaml"
		declared, problems, readErr := readDeclaredDeps(filepath.Join(root, filepath.FromSlash(manifest)), manifest)
		if readErr != nil {
			return nil, readErr
		}
		violations = append(violations, problems...)
		violations = append(violations, checkServiceDepCycles(edges[svc])...)
		violations = append(violations, compareDeclaredDeps(manifest, edges[svc], declared)...)
	}
	return violations, nil
}

// collectServerModuleEdges returns service → from-module → to-module → first import location.
func collectServerModuleEdges(files []sourceFile) map[string]map[string]map[string]moduleDep {
	edges := make(map[string]map[string]map[string]moduleDep)
	for i := range files {
		f := &files[i]
		if f.IsTest {
			continue
		}
		owner, ok := parseServerLoc(f.Dir)
		if !ok || owner.Kind != serverService || owner.Layer != layerModules || owner.Module == "" {
			continue
		}
		for _, imp := range f.Imports {
			if to, ok := siblingModule(owner, imp.Path); ok {
				addModuleEdge(edges, owner, to, moduleDep{File: f.File, Line: imp.Line})
			}
		}
	}
	return edges
}

// siblingModule returns the other module of the same service that importPath points into.
func siblingModule(owner serverLoc, importPath string) (string, bool) {
	target, isServer := serverTarget(importPath)
	if !isServer || target.Kind != serverService || target.Name != owner.Name ||
		target.Layer != layerModules || target.Module == "" || target.Module == owner.Module {
		return "", false
	}
	return target.Module, true
}

// addModuleEdge keeps the first import location of each edge.
func addModuleEdge(edges map[string]map[string]map[string]moduleDep, owner serverLoc, to string, dep moduleDep) {
	bySource := edges[owner.Name]
	if bySource == nil {
		bySource = make(map[string]map[string]moduleDep)
		edges[owner.Name] = bySource
	}
	if bySource[owner.Module] == nil {
		bySource[owner.Module] = make(map[string]moduleDep)
	}
	if _, seen := bySource[owner.Module][to]; !seen {
		bySource[owner.Module][to] = dep
	}
}

func serverServiceDirs(root string) ([]string, error) {
	entries, err := os.ReadDir(filepath.Join(root, "server", "internal"))
	if errors.Is(err, fs.ErrNotExist) {
		return nil, nil
	}
	if err != nil {
		return nil, fmt.Errorf("read server/internal: %w", err)
	}
	var services []string
	for _, e := range entries {
		if !e.IsDir() {
			continue
		}
		if loc, _ := parseServerLoc("server/internal/" + e.Name()); loc.Kind == serverService {
			services = append(services, e.Name())
		}
	}
	return services, nil
}

// readDeclaredDeps parses a dependencies.yaml. A missing file declares nothing.
// Malformed content is reported as a violation rather than an error.
func readDeclaredDeps(path, rel string) (map[string]map[string]declaredDep, []Violation, error) {
	info, err := os.Stat(path)
	if errors.Is(err, fs.ErrNotExist) {
		return nil, nil, nil
	}
	if err != nil {
		return nil, nil, fmt.Errorf("stat %s: %w", rel, err)
	}
	if info.IsDir() {
		return nil, []Violation{malformedDeps(rel, 1, "it is a directory, not a file")}, nil
	}
	content, err := os.ReadFile(path) //nolint:gosec // G304: path is a fixed name inside the scanned repository.
	if err != nil {
		return nil, nil, fmt.Errorf("read %s: %w", rel, err)
	}
	var doc yaml.Node
	if err := yaml.Unmarshal(content, &doc); err != nil {
		return nil, []Violation{malformedDeps(rel, 1, err.Error())}, nil
	}
	if len(doc.Content) == 0 {
		return nil, nil, nil
	}
	top := doc.Content[0]
	if top.Kind != yaml.MappingNode {
		return nil, []Violation{malformedDeps(rel, top.Line, "the top level must map module names to their dependencies")}, nil
	}
	declared := make(map[string]map[string]declaredDep)
	var problems []Violation
	for i := 0; i+1 < len(top.Content); i += 2 {
		from, deps := top.Content[i], top.Content[i+1]
		if _, dup := declared[from.Value]; dup {
			problems = append(problems, malformedDeps(rel, from.Line, "module "+from.Value+" is listed twice"))
			continue
		}
		declared[from.Value] = make(map[string]declaredDep)
		if deps.Tag == "!!null" {
			continue // `module:` with nothing below declares no dependencies.
		}
		if deps.Kind != yaml.MappingNode {
			problems = append(problems, malformedDeps(rel, deps.Line, "module "+from.Value+" must map dependencies to reasons"))
			continue
		}
		problems = append(problems, readModuleDeps(rel, from.Value, deps, declared[from.Value])...)
	}
	return declared, problems, nil
}

func readModuleDeps(rel, from string, deps *yaml.Node, into map[string]declaredDep) []Violation {
	var problems []Violation
	for j := 0; j+1 < len(deps.Content); j += 2 {
		to, reason := deps.Content[j], deps.Content[j+1]
		if _, dup := into[to.Value]; dup {
			problems = append(problems, malformedDeps(rel, to.Line, from+" → "+to.Value+" is listed twice"))
			continue
		}
		into[to.Value] = declaredDep{Reason: strings.TrimSpace(reason.Value), Line: to.Line}
	}
	return problems
}

func malformedDeps(rel string, line int, detail string) Violation {
	return formatServerViolation(
		"GO-SRV-07",
		rel,
		line,
		fmt.Sprintf("%s is malformed: %s.", rel, detail),
		"Write `<module>:` followed by `<dependency>: <business reason>` lines.",
	)
}

func compareDeclaredDeps(manifest string, edges map[string]map[string]moduleDep, declared map[string]map[string]declaredDep) []Violation {
	var violations []Violation
	for _, from := range sortedKeys(edges) {
		for _, to := range sortedKeys(edges[from]) {
			dep := edges[from][to]
			if _, ok := declared[from][to]; ok {
				continue
			}
			violations = append(violations, formatServerViolation(
				"GO-SRV-07",
				dep.File,
				dep.Line,
				fmt.Sprintf("module %s depends on module %s, but %s does not declare it.", from, to, manifest),
				fmt.Sprintf("Add `%s:` → `%s: <business reason>` to %s, or remove the dependency.", from, to, manifest),
			))
		}
	}
	for _, from := range sortedKeys(declared) {
		for _, to := range sortedKeys(declared[from]) {
			decl := declared[from][to]
			if decl.Reason == "" {
				violations = append(violations, formatServerViolation(
					"GO-SRV-07",
					manifest,
					decl.Line,
					fmt.Sprintf("%s declares %s → %s without a business reason.", manifest, from, to),
					"State why the module needs the dependency.",
				))
			}
			if _, used := edges[from][to]; !used {
				violations = append(violations, formatServerViolation(
					"GO-SRV-07",
					manifest,
					decl.Line,
					fmt.Sprintf("%s declares %s → %s, but no code in module %s imports module %s.", manifest, from, to, from, to),
					"Remove the stale entry.",
				))
			}
		}
	}
	return violations
}

func checkServiceDepCycles(edges map[string]map[string]moduleDep) []Violation {
	const (
		unvisited = iota
		visiting
		visited
	)
	state := make(map[string]int)
	seen := make(map[string]bool)
	var violations []Violation
	var dfs func(node string, stack []string)
	dfs = func(node string, stack []string) {
		state[node] = visiting
		for _, next := range sortedKeys(edges[node]) {
			switch state[next] {
			case unvisited:
				dfs(next, append(stack, next))
			case visiting:
				idx := slices.Index(stack, next)
				cycle := append(slices.Clone(stack[idx:]), next)
				key := canonicalCycleKey(cycle)
				if seen[key] {
					continue
				}
				seen[key] = true
				dep := edges[node][next]
				violations = append(violations, formatServerViolation(
					"GO-SRV-07",
					dep.File,
					dep.Line,
					fmt.Sprintf("cyclic dependency between modules: %s.", strings.Join(cycle, " -> ")),
					"Break the cycle: let flow call both modules, or let the lower module return results instead of calling up.",
				))
			}
		}
		state[node] = visited
	}
	for _, node := range sortedKeys(edges) {
		if state[node] == unvisited {
			dfs(node, []string{node})
		}
	}
	return violations
}

func sortedKeys[V any](m map[string]V) []string {
	keys := make([]string, 0, len(m))
	for k := range m {
		keys = append(keys, k)
	}
	slices.Sort(keys)
	return keys
}
