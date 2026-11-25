package archcheck

import (
	"fmt"
	"slices"
	"strings"
)

type moduleEdge struct {
	Target string
	File   string
	Line   int
}

func checkModuleDAG(files []sourceFile) []Violation {
	adj := buildModuleGraph(files)
	if len(adj) == 0 {
		return nil
	}
	nodes := make([]string, 0, len(adj))
	for mod := range adj {
		nodes = append(nodes, mod)
	}
	slices.Sort(nodes)

	const (
		unvisited = 0
		visiting  = 1
		visited   = 2
	)
	state := make(map[string]int, len(nodes))
	seenCycles := make(map[string]bool)
	var violations []Violation

	var dfs func(node string, stack []string)
	dfs = func(node string, stack []string) {
		state[node] = visiting
		edges := adj[node]
		for _, edge := range edges {
			switch state[edge.Target] {
			case unvisited:
				dfs(edge.Target, append(stack, edge.Target))
			case visiting:
				idx := slices.Index(stack, edge.Target)
				if idx < 0 {
					continue
				}
				cycle := append(slices.Clone(stack[idx:]), edge.Target)
				key := canonicalCycleKey(cycle)
				if seenCycles[key] {
					continue
				}
				seenCycles[key] = true
				violations = append(violations, formatViolation(
					"GO-LAYER-03",
					edge.File,
					edge.Line,
					fmt.Sprintf("Cyclic dependency between daemon modules: %s.", strings.Join(cycle, " -> ")),
					"Break the cycle so module dependencies form a DAG (use events or extract a shared contract).",
					"§9.3.13",
				))
			}
		}
		state[node] = visited
	}

	for _, node := range nodes {
		if state[node] == unvisited {
			dfs(node, []string{node})
		}
	}
	return violations
}

func buildModuleGraph(files []sourceFile) map[string][]moduleEdge {
	adj := make(map[string][]moduleEdge)
	seen := make(map[string]bool)
	for i := range files {
		f := &files[i]
		if f.IsTest {
			continue
		}
		owner, ok := parseDaemonLoc(f.Dir)
		if !ok || owner.Layer != "modules" || owner.Common {
			continue
		}
		for _, imp := range f.Imports {
			if !strings.HasPrefix(imp.Path, repoPrefix) {
				continue
			}
			target, targetOK := parseDaemonLoc(strings.TrimPrefix(imp.Path, repoPrefix))
			if !targetOK || target.Layer != "modules" || target.Common || target.Name == owner.Name {
				continue
			}
			edgeKey := owner.Name + "->" + target.Name
			if seen[edgeKey] {
				continue
			}
			seen[edgeKey] = true
			adj[owner.Name] = append(adj[owner.Name], moduleEdge{
				Target: target.Name,
				File:   f.File,
				Line:   imp.Line,
			})
		}
	}
	for mod := range adj {
		slices.SortFunc(adj[mod], func(a, b moduleEdge) int {
			return strings.Compare(a.Target, b.Target)
		})
	}
	return adj
}

func canonicalCycleKey(cycle []string) string {
	if len(cycle) <= 1 {
		return strings.Join(cycle, "->")
	}
	ring := cycle[:len(cycle)-1]
	best := 0
	for i := 1; i < len(ring); i++ {
		if ring[i] < ring[best] {
			best = i
		}
	}
	rotated := make([]string, 0, len(ring))
	rotated = append(rotated, ring[best:]...)
	rotated = append(rotated, ring[:best]...)
	return strings.Join(rotated, "->")
}
