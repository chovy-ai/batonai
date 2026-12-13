package archcheck

import (
	"fmt"
	"os"
	"path/filepath"
	"slices"
	"strings"
)

// The GO-SRV-* rules enforce the backend layout in docs/server-design.md §13.2:
// entries (handler, consumer) → flow → modules, with isolation between services.

type serverKind uint8

const (
	serverOther serverKind = iota
	serverCmd
	serverGen
	serverFramework
	serverGateway
	serverInfra
	serverLegacy
	serverService
)

// partKind locates a package inside server/internal/<service>/modules/<module>/.
type partKind uint8

const (
	partNone partKind = iota
	partRoot
	partContract
	partMock // contract/<module>test
	partBiz
	partData
	partOther
)

func (p partKind) String() string {
	switch p {
	case partRoot:
		return "module.go"
	case partContract:
		return "contract"
	case partMock:
		return "contract mock"
	case partBiz:
		return "biz"
	case partData:
		return "data"
	case partNone, partOther:
	}
	return "other"
}

// Layers inside server/internal/<service>/.
const (
	layerHandler  = "handler"
	layerConsumer = "consumer"
	layerFlow     = "flow"
	layerModules  = "modules"
	// layerMigrations holds the service's numbered SQL migrations and the Go file that embeds them.
	layerMigrations = "migrations"
)

type serverLoc struct {
	Kind   serverKind
	Part   partKind // modules only
	Name   string   // gen: kitex or gateway; framework and infra: package; service: service directory
	Layer  string   // service only: handler, consumer, flow, modules, or an unknown directory
	Entry  string   // handler and consumer only: the <domain> directory
	Module string   // modules only
}

func (l serverLoc) isModule(service, module string) bool {
	return l.Kind == serverService && l.Name == service && l.Layer == layerModules && l.Module == module
}

func (l serverLoc) isContractOf(service string) bool {
	return l.Kind == serverService && l.Name == service && l.Layer == layerModules && l.Part == partContract
}

func (l serverLoc) isEntry() bool {
	return l.Kind == serverService && (l.Layer == layerHandler || l.Layer == layerConsumer)
}

// entryRoot is the directory of the entry package tree, e.g. server/internal/core/handler/conversation.
func (l serverLoc) entryRoot() string {
	return "server/internal/" + l.Name + "/" + l.Layer + "/" + l.Entry
}

func (l serverLoc) isLayerOf(service, layer string) bool {
	return l.Kind == serverService && l.Name == service && l.Layer == layer
}

// isLegacyServerDir reports the Connect skeleton that predates docs/server-design.md.
// The GO-SRV-* rules exempt it until the server skeleton replaces it, so these names
// cannot be used as service names until then.
func isLegacyServerDir(name string) bool {
	switch name {
	case "config", "httpserver", "info", "rpc":
		return true
	}
	return false
}

func parseServerLoc(dir string) (serverLoc, bool) {
	parts := strings.Split(dir, "/")
	if len(parts) < 2 || parts[0] != "server" {
		return serverLoc{}, false
	}
	switch parts[1] {
	case "cmd":
		return serverLoc{Kind: serverCmd}, true
	case "gen":
		return serverLoc{Kind: serverGen, Name: segment(parts, 2)}, true
	case "internal":
	default:
		return serverLoc{Kind: serverOther}, true
	}
	name := segment(parts, 2)
	switch {
	case name == "":
		return serverLoc{Kind: serverOther}, true
	case name == "framework":
		return serverLoc{Kind: serverFramework, Name: segment(parts, 3)}, true
	case name == "gateway":
		return serverLoc{Kind: serverGateway, Name: segment(parts, 3)}, true
	case name == "infra":
		return serverLoc{Kind: serverInfra, Name: segment(parts, 3)}, true
	case isLegacyServerDir(name):
		return serverLoc{Kind: serverLegacy, Name: name}, true
	}
	loc := serverLoc{Kind: serverService, Name: name, Layer: segment(parts, 3)}
	switch loc.Layer {
	case layerHandler, layerConsumer:
		loc.Entry = segment(parts, 4)
	case layerModules:
		loc.Module = segment(parts, 4)
		loc.Part = modulePart(parts)
	}
	return loc, true
}

func modulePart(parts []string) partKind {
	switch {
	case len(parts) == 5:
		return partRoot
	case segment(parts, 5) == "contract" && len(parts) > 6 && segment(parts, 6) == segment(parts, 4)+"test":
		return partMock
	case segment(parts, 5) == "contract":
		return partContract
	case segment(parts, 5) == "internal" && segment(parts, 6) == "biz":
		return partBiz
	case segment(parts, 5) == "internal" && segment(parts, 6) == "data":
		return partData
	}
	return partOther
}

func segment(parts []string, i int) string {
	if i < len(parts) {
		return parts[i]
	}
	return ""
}

// serverTarget resolves an import path inside the server module.
func serverTarget(importPath string) (serverLoc, bool) {
	rel, ok := strings.CutPrefix(importPath, repoPrefix)
	if !ok {
		return serverLoc{}, false
	}
	return parseServerLoc(rel)
}

func hasPathPrefix(importPath, prefix string) bool {
	return importPath == prefix || strings.HasPrefix(importPath, prefix+"/")
}

func isStdImport(importPath string) bool {
	first, _, _ := strings.Cut(importPath, "/")
	return !strings.Contains(first, ".")
}

// isPureImport accepts the standard library (except database/sql) and the shared module (except its generated proto).
func isPureImport(importPath string) bool {
	if isDTOImport(importPath) || hasPathPrefix(importPath, "database/sql") {
		return false
	}
	return hasPathPrefix(importPath, repoPrefix+"shared") || isStdImport(importPath)
}

// isDataAccessOrHTTPImport reports database access and HTTP framework packages that entries must not use.
func isDataAccessOrHTTPImport(importPath string) bool {
	for _, prefix := range []string{
		"database/sql",
		"github.com/jackc/pgx",
		"github.com/lib/pq",
		"github.com/go-sql-driver/mysql",
		"modernc.org/sqlite",
		"gorm.io/gorm",
		"gorm.io/driver",
		"github.com/cloudwego/hertz",
	} {
		if hasPathPrefix(importPath, prefix) {
			return true
		}
	}
	return false
}

func formatServerViolation(rule, file string, line int, problem, fix string) Violation {
	return Violation{
		Rule:    rule,
		File:    file,
		Line:    line,
		Message: fmt.Sprintf("%s\nFix: %s See docs/server-design.md §13.2.", problem, fix),
	}
}

func checkServerRules(files []sourceFile) []Violation {
	var violations []Violation
	for i := range files {
		f := &files[i]
		owner, ok := parseServerLoc(f.Dir)
		if !ok {
			continue
		}
		if owner.Kind == serverGen && !f.Generated {
			violations = append(violations, formatServerViolation(
				"GO-SRV-12",
				f.File,
				1,
				f.File+" is under server/gen but has no generated-code header.",
				"Keep only generated code in server/gen; generators must emit \"// Code generated ... DO NOT EDIT.\".",
			))
		}
		for _, imp := range f.Imports {
			if v, bad := checkServerImport(f, owner, imp); bad {
				violations = append(violations, v)
			}
		}
	}
	return append(violations, checkEntryModuleFanout(files)...)
}

func checkServerImport(f *sourceFile, owner serverLoc, imp use) (Violation, bool) {
	switch owner.Kind {
	case serverGateway, serverFramework, serverInfra:
		return checkServerPlatformImport(f, owner, imp)
	case serverService:
		return checkServiceImport(f, owner, imp)
	case serverOther, serverCmd, serverGen, serverLegacy:
	}
	return Violation{}, false
}

func checkServerPlatformImport(f *sourceFile, owner serverLoc, imp use) (Violation, bool) {
	target, ok := serverTarget(imp.Path)
	if !ok {
		return Violation{}, false
	}
	if owner.Kind == serverGateway {
		if target.Kind != serverService && (target.Kind != serverInfra || target.Name != "store") {
			return Violation{}, false
		}
		return formatServerViolation(
			"GO-SRV-10",
			f.File,
			imp.Line,
			fmt.Sprintf("gateway imports %s; gateway holds no business code and no database access.", imp.Path),
			"Reach backend services only through their generated Kitex clients in server/gen/kitex.",
		), true
	}
	forbidden := target.Kind == serverService || target.Kind == serverGateway || target.Kind == serverGen ||
		(owner.Kind == serverFramework && target.Kind == serverInfra)
	if !forbidden {
		return Violation{}, false
	}
	return formatServerViolation(
		"GO-SRV-11",
		f.File,
		imp.Line,
		fmt.Sprintf("%s imports %s; framework and infra must not know business code or generated APIs.", f.ImportPath, imp.Path),
		"Move business-specific logic into the owning service and keep framework/infra generic.",
	), true
}

func checkServiceImport(f *sourceFile, owner serverLoc, imp use) (Violation, bool) {
	target, isServer := serverTarget(imp.Path)
	if isServer {
		// Mock packages are for tests only; production imports are reported by GO-DIR-02.
		if isMockPackage(strings.TrimPrefix(imp.Path, repoPrefix)) {
			return Violation{}, false
		}
		if v, bad := checkServiceBoundary(f, owner, target, imp); bad {
			return v, true
		}
	}
	switch owner.Layer {
	case layerHandler, layerConsumer:
		return checkEntryImport(f, owner, target, isServer, imp)
	case layerFlow:
		return checkFlowImport(f, owner, target, isServer, imp)
	case layerModules:
		return checkModuleLayerImport(f, owner, target, isServer, imp)
	case layerMigrations:
		return checkMigrationsImport(f, imp)
	}
	return Violation{}, false
}

// checkMigrationsImport keeps a service's migrations package a plain embed of SQL files (GO-SRV-13).
func checkMigrationsImport(f *sourceFile, imp use) (Violation, bool) {
	if f.IsTest || imp.Path == "embed" {
		return Violation{}, false
	}
	return formatServerViolation(
		"GO-SRV-13",
		f.File,
		imp.Line,
		fmt.Sprintf("migrations package %s imports %s; it only embeds SQL files.", f.ImportPath, imp.Path),
		"Keep only *.sql files and the go:embed declaration in migrations/; the migrate command applies them.",
	), true
}

// checkServiceBoundary applies the rules that hold for every layer of a service:
// isolation between services (GO-SRV-09), module privacy (GO-SRV-06) and the
// repository-only transaction boundary (GO-SRV-08).
func checkServiceBoundary(f *sourceFile, owner, target serverLoc, imp use) (Violation, bool) {
	switch {
	case target.Kind == serverGateway || (target.Kind == serverService && target.Name != owner.Name):
		return formatServerViolation(
			"GO-SRV-09",
			f.File,
			imp.Line,
			fmt.Sprintf("service %s imports %s.", owner.Name, imp.Path),
			"Call another service only through its generated Kitex client in server/gen/kitex, wrapped in a module's data adapter.",
		), true
	case target.Kind == serverService && target.Layer == layerModules && target.Part != partContract &&
		!owner.isModule(target.Name, target.Module):
		return formatServerViolation(
			"GO-SRV-06",
			f.File,
			imp.Line,
			fmt.Sprintf("%s imports %s, which is the assembly or implementation of module %s.", f.ImportPath, imp.Path, target.Module),
			fmt.Sprintf("Depend on server/internal/%s/modules/%s/contract instead; only cmd/ assembles modules.", target.Name, target.Module),
		), true
	case target.Kind == serverInfra && target.Name == "store" &&
		(owner.Layer != layerModules || (owner.Part != partData && owner.Part != partRoot)):
		return formatServerViolation(
			"GO-SRV-08",
			f.File,
			imp.Line,
			f.ImportPath+" imports infra/store; transactions belong only to repository methods in a module's internal/data.",
			"Move the write into a repository method of the owning module and call it through the module contract.",
		), true
	}
	return Violation{}, false
}

func checkEntryImport(f *sourceFile, owner, target serverLoc, isServer bool, imp use) (Violation, bool) {
	var allowed bool
	if isServer {
		allowed = (target.Kind == serverGen && target.Name == "kitex") ||
			target.isLayerOf(owner.Name, layerFlow) ||
			target.isContractOf(owner.Name) ||
			(target.isLayerOf(owner.Name, owner.Layer) && target.Entry == owner.Entry) ||
			(target.Kind == serverFramework && target.Name == "principal")
	} else {
		// Sandbox and daemon protocol code (shared/gen) belongs only to data adapters.
		allowed = !isDataAccessOrHTTPImport(imp.Path) && !isDTOImport(imp.Path)
	}
	if allowed {
		return Violation{}, false
	}
	return formatServerViolation(
		"GO-SRV-02",
		f.File,
		imp.Line,
		fmt.Sprintf("entry package %s imports %s.", f.ImportPath, imp.Path),
		"Entries may import gen/kitex, flow, module contracts, framework/principal, and their own entry tree; no database, HTTP framework or shared/gen packages.",
	), true
}

func checkFlowImport(f *sourceFile, owner, target serverLoc, isServer bool, imp use) (Violation, bool) {
	var allowed bool
	if isServer {
		allowed = target.isContractOf(owner.Name) || target.isLayerOf(owner.Name, layerFlow)
	} else {
		allowed = isPureImport(imp.Path)
	}
	if allowed {
		return Violation{}, false
	}
	return formatServerViolation(
		"GO-SRV-04",
		f.File,
		imp.Line,
		fmt.Sprintf("flow package %s imports %s.", f.ImportPath, imp.Path),
		"flow orders module calls only: import module contracts, shared, and the standard library (not database/sql); entries pass the principal's fields as parameters.",
	), true
}

func checkModuleLayerImport(f *sourceFile, owner, target serverLoc, isServer bool, imp use) (Violation, bool) {
	var allowed bool
	switch owner.Part { //nolint:exhaustive // partRoot shares the data branch; the rest are layout errors (GO-SRV-01).
	case partContract:
		allowed = (isServer && target.isContractOf(owner.Name)) || (!isServer && isPureImport(imp.Path))
	case partMock:
		allowed = !isServer || target.isContractOf(owner.Name)
	case partBiz:
		ownContractOrBiz := target.isModule(owner.Name, owner.Module) &&
			(target.Part == partContract || target.Part == partBiz)
		allowed = (isServer && ownContractOrBiz) || (!isServer && isPureImport(imp.Path))
	case partData, partRoot:
		allowed = !isServer ||
			target.isModule(owner.Name, owner.Module) || target.isContractOf(owner.Name) ||
			target.Kind == serverInfra || (owner.Part == partData && target.Kind == serverGen && target.Name == "kitex")
	default:
		return Violation{}, false
	}
	if allowed {
		return Violation{}, false
	}
	return formatServerViolation(
		"GO-SRV-05",
		f.File,
		imp.Line,
		fmt.Sprintf("module %s (%s) imports %s.", owner.Module, owner.Part, imp.Path),
		"Follow the module layer allowlist: contract → other contracts; biz → own contract; data and module.go → own module, contracts, infra (data also gen/kitex).",
	), true
}

type entryModuleUse struct {
	Module string
	File   string
	Line   int
}

// checkEntryModuleFanout enforces GO-SRV-03: one entry package tree talks to at most one module.
func checkEntryModuleFanout(files []sourceFile) []Violation {
	byEntry := make(map[string][]entryModuleUse)
	for i := range files {
		f := &files[i]
		if f.IsTest {
			continue
		}
		if owner, ok := parseServerLoc(f.Dir); ok && owner.isEntry() && owner.Entry != "" {
			byEntry[owner.entryRoot()] = append(byEntry[owner.entryRoot()], entryContractUses(f, owner)...)
		}
	}
	var violations []Violation
	for root, uses := range byEntry {
		if len(uses) == 0 {
			continue
		}
		slices.SortFunc(uses, func(a, b entryModuleUse) int {
			if c := strings.Compare(a.File, b.File); c != 0 {
				return c
			}
			return a.Line - b.Line
		})
		first := uses[0].Module
		reported := map[string]bool{first: true}
		for _, u := range uses {
			if reported[u.Module] {
				continue
			}
			reported[u.Module] = true
			violations = append(violations, formatServerViolation(
				"GO-SRV-03",
				u.File,
				u.Line,
				fmt.Sprintf("entry %s talks to modules %s and %s; an entry package may talk to only one module.", root, first, u.Module),
				"Move the cross-module operation into flow/ and call it from the entry.",
			))
		}
	}
	return violations
}

func entryContractUses(f *sourceFile, owner serverLoc) []entryModuleUse {
	var uses []entryModuleUse
	for _, imp := range f.Imports {
		if target, isServer := serverTarget(imp.Path); isServer && target.isContractOf(owner.Name) {
			uses = append(uses, entryModuleUse{Module: target.Module, File: f.File, Line: imp.Line})
		}
	}
	return uses
}

// checkServerDirLayout enforces GO-SRV-01 for every service directory under server/internal.
func checkServerDirLayout(root string) []Violation {
	internalDir := filepath.Join(root, "server", "internal")
	entries, err := os.ReadDir(internalDir)
	if err != nil {
		return nil
	}
	var violations []Violation
	for _, e := range entries {
		name := e.Name()
		rel := "server/internal/" + name
		if strings.HasPrefix(name, ".") {
			continue
		}
		if !e.IsDir() {
			if strings.HasSuffix(name, ".go") {
				violations = append(violations, layoutViolation(rel, "Place server code in a service, gateway, framework, or infra directory."))
			}
			continue
		}
		if loc, _ := parseServerLoc(rel); loc.Kind == serverService {
			violations = append(violations, checkServiceDirLayout(filepath.Join(internalDir, name), rel)...)
		}
	}
	return violations
}

func layoutViolation(rel, fix string) Violation {
	return formatServerViolation("GO-SRV-01", rel, 1, rel+" is not an allowed location.", fix)
}

func checkServiceDirLayout(dir, rel string) []Violation {
	entries, err := os.ReadDir(dir)
	if err != nil {
		return nil
	}
	var violations []Violation
	for _, e := range entries {
		name := e.Name()
		childRel := rel + "/" + name
		switch {
		case strings.HasPrefix(name, "."):
		case !e.IsDir() && !strings.HasSuffix(name, ".go"):
		case e.IsDir() && (name == layerHandler || name == layerConsumer):
			violations = append(violations, checkNoGoFiles(filepath.Join(dir, name), childRel,
				"Put each entry package in "+name+"/<domain>/.")...)
		case e.IsDir() && name == layerFlow:
		case e.IsDir() && name == layerMigrations:
			violations = append(violations, checkNoSubdirs(filepath.Join(dir, name), childRel,
				"Keep migrations flat: numbered *.sql files named after their module, plus the embed file.")...)
		case e.IsDir() && name == layerModules:
			violations = append(violations, checkServerModulesLayout(filepath.Join(dir, name), childRel)...)
		default:
			violations = append(violations, layoutViolation(childRel,
				"A service directory holds only handler/, consumer/, flow/, modules/, migrations/, and dependencies.yaml."))
		}
	}
	return violations
}

func checkNoSubdirs(dir, rel, fix string) []Violation {
	entries, err := os.ReadDir(dir)
	if err != nil {
		return nil
	}
	var violations []Violation
	for _, e := range entries {
		if e.IsDir() && !strings.HasPrefix(e.Name(), ".") {
			violations = append(violations, layoutViolation(rel+"/"+e.Name(), fix))
		}
	}
	return violations
}

func checkNoGoFiles(dir, rel, fix string) []Violation {
	entries, err := os.ReadDir(dir)
	if err != nil {
		return nil
	}
	var violations []Violation
	for _, e := range entries {
		if !e.IsDir() && strings.HasSuffix(e.Name(), ".go") {
			violations = append(violations, layoutViolation(rel+"/"+e.Name(), fix))
		}
	}
	return violations
}

func checkServerModulesLayout(dir, rel string) []Violation {
	entries, err := os.ReadDir(dir)
	if err != nil {
		return nil
	}
	var violations []Violation
	for _, e := range entries {
		name := e.Name()
		switch {
		case strings.HasPrefix(name, "."):
		case !e.IsDir() && strings.HasSuffix(name, ".go"):
			violations = append(violations, layoutViolation(rel+"/"+name, "Put each module in modules/<module>/."))
		case e.IsDir():
			violations = append(violations, checkServerModuleLayout(filepath.Join(dir, name), rel+"/"+name)...)
		}
	}
	return violations
}

func checkServerModuleLayout(dir, rel string) []Violation {
	entries, err := os.ReadDir(dir)
	if err != nil {
		return nil
	}
	const fix = "A module holds only contract/, module.go, and internal/{biz,data}/."
	var violations []Violation
	for _, e := range entries {
		name := e.Name()
		switch {
		case strings.HasPrefix(name, "."):
		case e.IsDir() && name == "contract":
		case e.IsDir() && name == "internal":
			violations = append(violations, checkServerModuleInternal(filepath.Join(dir, name), rel+"/internal", fix)...)
		case !e.IsDir() && (name == "module.go" || strings.HasSuffix(name, "_test.go") || !strings.HasSuffix(name, ".go")):
		default:
			violations = append(violations, layoutViolation(rel+"/"+name, fix))
		}
	}
	return violations
}

func checkServerModuleInternal(dir, rel, fix string) []Violation {
	entries, err := os.ReadDir(dir)
	if err != nil {
		return nil
	}
	var violations []Violation
	for _, e := range entries {
		name := e.Name()
		switch {
		case strings.HasPrefix(name, "."):
		case e.IsDir() && (name == "biz" || name == "data"):
		case !e.IsDir() && !strings.HasSuffix(name, ".go"):
		default:
			violations = append(violations, layoutViolation(rel+"/"+name, fix))
		}
	}
	return violations
}
