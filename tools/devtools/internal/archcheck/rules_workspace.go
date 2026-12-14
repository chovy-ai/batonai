package archcheck

import (
	"fmt"
	"strings"
)

func checkWorkspaceRules(files []sourceFile) []Violation {
	var violations []Violation
	for i := range files {
		f := &files[i]
		for _, imp := range f.Imports {
			if !strings.HasPrefix(imp.Path, repoPrefix) {
				continue
			}
			violations = append(violations, checkWorkspaceImport(f, imp)...)
		}
	}
	return violations
}

func checkWorkspaceImport(f *sourceFile, imp use) []Violation {
	var violations []Violation
	if v, ok := checkDevtoolsImport(f, imp); ok {
		violations = append(violations, v)
	}
	if v, ok := checkCrossModuleImport(f, imp); ok {
		violations = append(violations, v)
	}
	if v, ok := checkImplImport(f, imp); ok {
		violations = append(violations, v)
	}
	if v, ok := checkModuleRootImport(f, imp); ok {
		violations = append(violations, v)
	}
	if v, ok := checkTestMockImport(f, imp); ok {
		violations = append(violations, v)
	}
	if v, ok := checkExecutorCmdImport(f, imp); ok {
		violations = append(violations, v)
	}
	return violations
}

func checkExecutorCmdImport(f *sourceFile, imp use) (Violation, bool) {
	if f.IsTest {
		return Violation{}, false
	}
	if f.Dir != "daemon/cmd/executor" && !strings.HasPrefix(f.Dir, "daemon/cmd/executor/") {
		return Violation{}, false
	}
	rel := strings.TrimPrefix(imp.Path, repoPrefix)
	if strings.HasPrefix(rel, "daemon/internal/modules/") || rel == "daemon/internal/infra/store" || strings.HasPrefix(rel, "daemon/internal/infra/store/") {
		return formatViolation(
			"GO-EXECUTOR",
			f.File,
			imp.Line,
			fmt.Sprintf("daemon/cmd/executor imports %s; the cloud executor must stay free of business modules and SQLite store.", imp.Path),
			"Keep executor wired only to infra/agentrun, infra/providers, infra/process, infra/executor, infra/providerauth, and gateway.",
			"cloud-agent-design §5.1",
		), true
	}
	return Violation{}, false
}

func checkDevtoolsImport(f *sourceFile, imp use) (Violation, bool) {
	if f.IsTest {
		return Violation{}, false
	}
	if f.Dir != "daemon/cmd" && !strings.HasPrefix(f.Dir, "daemon/cmd/") &&
		f.Dir != "sandboxes/cmd" && !strings.HasPrefix(f.Dir, "sandboxes/cmd/") {
		return Violation{}, false
	}
	if imp.Path == repoPrefix+"devtools" || strings.HasPrefix(imp.Path, repoPrefix+"devtools/") {
		return formatViolation(
			"GO-DEVTOOLS",
			f.File,
			imp.Line,
			fmt.Sprintf("The daemon command's production code imports %s.", imp.Path),
			"Use devtools only from _test.go files so the daemon binary does not link it.",
			"§9.3.13",
		), true
	}
	return Violation{}, false
}

func checkCrossModuleImport(f *sourceFile, imp use) (Violation, bool) {
	fromMod := topModule(f.ImportPath)
	toMod := topModule(imp.Path)
	forbidden := (fromMod == "daemon" && (toMod == "server" || toMod == "sandboxes")) ||
		(fromMod == "server" && (toMod == "daemon" || toMod == "sandboxes")) ||
		(fromMod == "sandboxes" && (toMod == "daemon" || toMod == "server")) ||
		(fromMod == "shared" && toMod != "shared")
	if !forbidden {
		return Violation{}, false
	}
	return formatViolation(
		"GO-IMPORT",
		f.File,
		imp.Line,
		fmt.Sprintf("%s imports %s; daemon, server and sandboxes may not import each other and shared may import only shared.", f.ImportPath, imp.Path),
		fmt.Sprintf("Import the module contract instead of %s.", imp.Path),
		"§7.2",
	), true
}

func checkImplImport(f *sourceFile, imp use) (Violation, bool) {
	implRoot, ok := implPackageRoot(imp.Path)
	if !ok {
		return Violation{}, false
	}
	if isCmdPath(f.ImportPath) || f.ImportPath == implRoot || strings.HasPrefix(f.ImportPath, implRoot+"/") {
		return Violation{}, false
	}
	return formatViolation(
		"GO-IMPORT",
		f.File,
		imp.Line,
		fmt.Sprintf("%s imports %s; only cmd/ and the implementation itself may import an *impl package.", f.ImportPath, imp.Path),
		fmt.Sprintf("Import the module contract instead of %s.", imp.Path),
		"§7.2",
	), true
}

func checkModuleRootImport(f *sourceFile, imp use) (Violation, bool) {
	rel := strings.TrimPrefix(imp.Path, repoPrefix)
	parts := strings.Split(rel, "/")
	if len(parts) != 4 || parts[0] != "daemon" || parts[1] != "internal" || parts[2] != "modules" {
		return Violation{}, false
	}
	// Another business module importing a module root is reported as GO-LAYER-03 in rules_daemon.go.
	if strings.HasPrefix(f.Dir, "daemon/internal/modules/") && f.Dir != rel {
		return Violation{}, false
	}
	if isCmdPath(f.ImportPath) || f.Dir == rel {
		return Violation{}, false
	}
	return formatViolation(
		"GO-IMPORT",
		f.File,
		imp.Line,
		fmt.Sprintf("%s imports %s; only daemon/cmd may import a module's top-level assembly package.", f.ImportPath, imp.Path),
		fmt.Sprintf("Import %s/contract instead.", imp.Path),
		"§9.3.13",
	), true
}

func checkTestMockImport(f *sourceFile, imp use) (Violation, bool) {
	if f.IsTest {
		return Violation{}, false
	}
	rel := strings.TrimPrefix(imp.Path, repoPrefix)
	if !isMockPackage(rel) {
		return Violation{}, false
	}
	return formatViolation(
		"GO-DIR-02",
		f.File,
		imp.Line,
		fmt.Sprintf("Production code in %s imports mock package %s.", f.Dir, imp.Path),
		"Import *test mock packages only from _test.go files.",
		"§9.3.13",
	), true
}

func topModule(importPath string) string {
	rel := strings.TrimPrefix(importPath, repoPrefix)
	mod, _, _ := strings.Cut(rel, "/")
	return mod
}

func isCmdPath(importPath string) bool {
	return strings.Contains(importPath, "/cmd/")
}

func implPackageRoot(importPath string) (string, bool) {
	rel := strings.TrimPrefix(importPath, repoPrefix)
	segments := strings.Split(rel, "/")
	for i, seg := range segments {
		if strings.HasSuffix(seg, "impl") && len(seg) > len("impl") {
			return repoPrefix + strings.Join(segments[:i+1], "/"), true
		}
	}
	return "", false
}

func isMockPackage(rel string) bool {
	segments := strings.Split(rel, "/")
	if len(segments) < 4 {
		return false
	}
	if segments[0] == "daemon" && segments[1] == "internal" && segments[2] == "infra" && len(segments) >= 5 {
		return segments[4] == segments[3]+"test"
	}
	if segments[0] == "daemon" && segments[1] == "internal" && segments[2] == "modules" && len(segments) >= 6 {
		return segments[4] == "contract" && segments[5] == segments[3]+"test"
	}
	if segments[0] == "server" && segments[1] == "internal" {
		return isServerMockPackage(segments)
	}
	return false
}

// isServerMockPackage recognises server/internal/<service>/modules/<m>/contract/<m>test,
// and server/internal/{infra,framework}/<c>/<c>test.
func isServerMockPackage(segments []string) bool {
	if len(segments) >= 7 && segments[3] == "modules" && segments[5] == "contract" {
		return segments[6] == segments[4]+"test"
	}
	if len(segments) >= 5 && (segments[2] == "infra" || segments[2] == "framework") {
		return segments[4] == segments[3]+"test"
	}
	return false
}
