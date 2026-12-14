package archcheck

import (
	"fmt"
	"os"
	"path/filepath"
	"strings"
)

type daemonLoc struct {
	Layer  string   // modules, gateway, infra, shared
	Name   string   // module/capability/subpackage name (after stripping "common" if Common)
	Common bool     // true if <layer>/common/...
	Rest   []string // path segments after Name
}

func parseDaemonLoc(dir string) (daemonLoc, bool) {
	parts := strings.Split(dir, "/")
	if len(parts) < 4 || parts[0] != "daemon" || parts[1] != "internal" {
		return daemonLoc{}, false
	}
	layer := parts[2]
	switch layer {
	case "modules", "gateway", "infra", "shared":
	default:
		return daemonLoc{}, false
	}
	first := parts[3]
	rest := parts[4:]
	if first == "common" {
		name := ""
		if len(rest) > 0 {
			name = rest[0]
			rest = rest[1:]
		}
		return daemonLoc{Layer: layer, Name: name, Common: true, Rest: rest}, true
	}
	return daemonLoc{Layer: layer, Name: first, Rest: rest}, true
}

func (l daemonLoc) isModuleSubdir(sub string) bool {
	return l.Layer == "modules" && !l.Common && len(l.Rest) >= 2 && l.Rest[0] == "internal" && l.Rest[1] == sub
}

func (l daemonLoc) isModuleContract() bool {
	return l.Layer == "modules" && !l.Common && len(l.Rest) >= 1 && l.Rest[0] == "contract"
}

func (l daemonLoc) isModuleRoot() bool {
	return l.Layer == "modules" && !l.Common && len(l.Rest) == 0
}

func (l daemonLoc) isPersistence() bool {
	if l.isModuleSubdir("data") && len(l.Rest) >= 3 && l.Rest[2] == "persistence" {
		return true
	}
	return l.Layer == "infra" && !l.Common && len(l.Rest) >= 2 && l.Rest[0] == l.Name+"impl" && l.Rest[1] == "persistence"
}

func checkDaemonDirLayout(root string) []Violation {
	internalDir := filepath.Join(root, "daemon", "internal")
	entries, err := os.ReadDir(internalDir)
	if err != nil {
		return nil
	}
	var violations []Violation
	for _, entry := range entries {
		name := entry.Name()
		if strings.HasPrefix(name, ".") {
			continue
		}
		if !entry.IsDir() {
			violations = append(violations, formatViolation(
				"GO-DIR-01",
				"daemon/internal/"+name,
				1,
				fmt.Sprintf("daemon/internal/%s is directly under daemon/internal.", name),
				"Place daemon code under modules, gateway, infra, or shared.",
				"§9.3.13",
			))
			continue
		}
		switch name {
		case "modules":
			violations = append(violations, checkModulesDirLayout(filepath.Join(internalDir, "modules"))...)
		case "infra":
			violations = append(violations, checkInfraDirLayout(filepath.Join(internalDir, "infra"))...)
		case "gateway", "shared":
		default:
			violations = append(violations, formatViolation(
				"GO-DIR-01",
				"daemon/internal/"+name,
				1,
				fmt.Sprintf("daemon/internal/%s is outside the daemon layers modules, gateway, infra, shared.", name),
				"Place daemon code under modules, gateway, infra, or shared.",
				"§9.3.13",
			))
		}
	}
	return violations
}

func checkModulesDirLayout(modulesDir string) []Violation {
	entries, err := os.ReadDir(modulesDir)
	if err != nil {
		return nil
	}
	var violations []Violation
	for _, mod := range entries {
		if !mod.IsDir() || strings.HasPrefix(mod.Name(), ".") {
			continue
		}
		modName := mod.Name()
		modRel := "daemon/internal/modules/" + modName
		modEntries, readErr := os.ReadDir(filepath.Join(modulesDir, modName))
		if readErr != nil {
			continue
		}
		for _, e := range modEntries {
			violations = append(violations, checkModuleEntry(modulesDir, modName, modRel, e)...)
		}
	}
	return violations
}

func checkModuleEntry(modulesDir, modName, modRel string, e os.DirEntry) []Violation {
	name := e.Name()
	if strings.HasPrefix(name, ".") {
		return nil
	}
	if e.IsDir() {
		if name == "contract" {
			return nil
		}
		if name == "internal" {
			return checkModuleInternalDir(filepath.Join(modulesDir, modName, "internal"), modRel+"/internal")
		}
		return []Violation{formatViolation(
			"GO-DIR-01",
			modRel+"/"+name,
			1,
			fmt.Sprintf("%s/%s is not an allowed module directory.", modRel, name),
			"Keep only contract/ and internal/{service,biz,data} inside a business module.",
			"§9.3.13",
		)}
	}
	if strings.HasSuffix(name, ".go") && name != "module.go" && name != "mcp.go" && !strings.HasSuffix(name, "_test.go") {
		return []Violation{formatViolation(
			"GO-DIR-01",
			modRel+"/"+name,
			1,
			fmt.Sprintf("%s/%s is not an allowed top-level module Go file.", modRel, name),
			"Keep only module.go (and optional mcp.go) at the module root; move contracts to contract/ and code to internal/.",
			"§9.3.13",
		)}
	}
	return nil
}

func checkModuleInternalDir(internalDir, internalRel string) []Violation {
	entries, err := os.ReadDir(internalDir)
	if err != nil {
		return nil
	}
	var violations []Violation
	for _, e := range entries {
		name := e.Name()
		if strings.HasPrefix(name, ".") {
			continue
		}
		if e.IsDir() {
			switch name {
			case "service", "biz", "data":
				continue
			}
		}
		if e.IsDir() || strings.HasSuffix(name, ".go") {
			violations = append(violations, formatViolation(
				"GO-DIR-01",
				internalRel+"/"+name,
				1,
				fmt.Sprintf("%s/%s is outside service/, biz/, or data/.", internalRel, name),
				"Place module implementation files under internal/service, internal/biz, or internal/data.",
				"§9.3.13",
			))
		}
	}
	return violations
}

func checkInfraDirLayout(infraDir string) []Violation {
	entries, err := os.ReadDir(infraDir)
	if err != nil {
		return nil
	}
	var violations []Violation
	for _, capEntry := range entries {
		if !capEntry.IsDir() || strings.HasPrefix(capEntry.Name(), ".") || capEntry.Name() == "common" {
			continue
		}
		capName := capEntry.Name()
		capPath := filepath.Join(infraDir, capName)
		capRel := "daemon/internal/infra/" + capName
		children, readErr := os.ReadDir(capPath)
		if readErr != nil {
			continue
		}
		if capName == infraProviderGroup {
			violations = append(violations, checkInfraProviderGroup(capPath, capRel, children)...)
			continue
		}
		for _, child := range children {
			violations = append(violations, checkInfraChild(capPath, capName, capRel, child)...)
		}
	}
	return violations
}

// infraProviderGroup is the one infra directory that groups capabilities instead of being one:
// infra/providers/<provider>/ holds one package per coding-agent provider. Each implements the
// adapter interface of infra/agentrun and is registered only by the composition root.
const infraProviderGroup = "providers"

// infraKitDir names the helper package a capability may keep beside its contract, or "" when it
// has none. infra/agentrun/adapterkit holds what the provider packages share.
func infraKitDir(capName string) string {
	if capName == "agentrun" {
		return "adapterkit"
	}
	return ""
}

func checkInfraProviderGroup(groupPath, groupRel string, providers []os.DirEntry) []Violation {
	var violations []Violation
	for _, provider := range providers {
		name := provider.Name()
		if strings.HasPrefix(name, ".") {
			continue
		}
		rel := groupRel + "/" + name
		if !provider.IsDir() {
			violations = append(violations, formatViolation(
				"GO-DIR-01",
				rel,
				1,
				rel+" is a file in the provider group.",
				"Put each provider in its own package under infra/providers/<provider>/.",
				"§9.3.13",
			))
			continue
		}
		files, err := os.ReadDir(filepath.Join(groupPath, name))
		if err != nil {
			continue
		}
		for _, f := range files {
			if f.IsDir() && !strings.HasPrefix(f.Name(), ".") {
				violations = append(violations, formatViolation(
					"GO-DIR-01",
					rel+"/"+f.Name(),
					1,
					fmt.Sprintf("%s/%s is a subdirectory of a provider package.", rel, f.Name()),
					"Keep each provider a single package; put shared helpers in infra/agentrun/adapterkit.",
					"§9.3.13",
				))
			}
		}
	}
	return violations
}

func checkInfraChild(capPath, capName, capRel string, child os.DirEntry) []Violation {
	name := child.Name()
	if strings.HasPrefix(name, ".") {
		return nil
	}
	if child.IsDir() {
		if name == capName+"impl" || (capName == "store" && name == "migrations") || name == infraKitDir(capName) {
			return nil
		}
		if name == capName+"test" {
			return checkInfraTestSinglePkg(filepath.Join(capPath, name), capRel+"/"+name)
		}
		return []Violation{formatViolation(
			"GO-DIR-01",
			capRel+"/"+name,
			1,
			fmt.Sprintf("%s/%s is not %simpl/ or %stest/.", capRel, name, capName, capName),
			"Put contracts in <cap>.go, implementations in <cap>impl/, and mocks in <cap>test/.",
			"§9.3.13",
		)}
	}
	if strings.HasSuffix(name, ".go") && name != capName+".go" {
		return []Violation{formatViolation(
			"GO-DIR-01",
			capRel+"/"+name,
			1,
			fmt.Sprintf("%s/%s is not the contract file %s.go.", capRel, name, capName),
			"Put the infra contract in <cap>.go and implementations in <cap>impl/.",
			"§9.3.13",
		)}
	}
	return nil
}

func checkInfraTestSinglePkg(testDir, testRel string) []Violation {
	entries, err := os.ReadDir(testDir)
	if err != nil {
		return nil
	}
	var violations []Violation
	for _, e := range entries {
		if e.IsDir() && !strings.HasPrefix(e.Name(), ".") {
			violations = append(violations, formatViolation(
				"GO-DIR-01",
				testRel+"/"+e.Name(),
				1,
				fmt.Sprintf("%s/%s creates a nested subpackage inside a *test mock package.", testRel, e.Name()),
				"Keep <cap>test/ as a single flat package.",
				"§9.3.13",
			))
		}
	}
	return violations
}

func checkDaemonRules(files []sourceFile) []Violation {
	var violations []Violation
	for i := range files {
		f := &files[i]
		owner, ok := parseDaemonLoc(f.Dir)
		if !ok {
			continue
		}
		violations = append(violations, checkSQLCLocation(f, owner)...)
		violations = append(violations, checkDaemonImports(f, owner)...)
		violations = append(violations, checkDaemonSelectors(f, owner)...)
		violations = append(violations, checkDaemonConcurrency(f, owner)...)
	}
	return violations
}

func checkSQLCLocation(f *sourceFile, owner daemonLoc) []Violation {
	if !f.SQLC || owner.isPersistence() {
		return nil
	}
	return []Violation{formatViolation(
		"GO-MODEL-02",
		f.File,
		1,
		fmt.Sprintf("sqlc generated %s outside modules/<mod>/internal/data/persistence/ or infra/<cap>/<cap>impl/persistence/.", f.File),
		"Generate sqlc code only under modules/<mod>/internal/data/persistence/ or infra/<cap>/<cap>impl/persistence/.",
		"§9.3.13",
	)}
}

func checkDaemonImports(f *sourceFile, owner daemonLoc) []Violation {
	var violations []Violation
	for _, imp := range f.Imports {
		violations = append(violations, checkDaemonImport(f, owner, imp)...)
	}
	return violations
}

func checkDaemonImport(f *sourceFile, owner daemonLoc, imp use) []Violation {
	if owner.isModuleSubdir("biz") {
		if v, ok := checkBizImport(f, owner, imp); ok {
			return []Violation{v}
		}
		return nil
	}
	if owner.isModuleContract() {
		if v, ok := checkContractImport(f, owner, imp); ok {
			return []Violation{v}
		}
	}
	if v, ok := checkTransportPkgImport(f, owner, imp); ok {
		return []Violation{v}
	}
	if !strings.HasPrefix(imp.Path, repoPrefix) {
		return nil
	}
	targetRel := strings.TrimPrefix(imp.Path, repoPrefix)
	target, ok := parseDaemonLoc(targetRel)
	if !ok {
		return nil
	}
	if v, bad := checkPersistenceImport(f, owner, target, imp); bad {
		return []Violation{v}
	}
	if v, bad := checkLayerImport(f, owner, target, imp); bad {
		return []Violation{v}
	}
	return nil
}

func checkBizImport(f *sourceFile, owner daemonLoc, imp use) (Violation, bool) {
	if isDTOImport(imp.Path) || isSQLDriverImport(imp.Path) || isConnectImport(imp.Path) {
		return formatViolation(
			"GO-LAYER-04",
			f.File,
			imp.Line,
			fmt.Sprintf("%s imports %s; modules/*/internal/biz may not import transport DTOs, Connect, or SQL drivers.", f.Dir, imp.Path),
			"Keep biz pure domain logic and inject persistence or transport behavior through interfaces.",
			"§9.3.13",
		), true
	}
	if !strings.HasPrefix(imp.Path, repoPrefix) {
		return Violation{}, false
	}
	target, ok := parseDaemonLoc(strings.TrimPrefix(imp.Path, repoPrefix))
	if !ok {
		return Violation{}, false
	}
	allowed := (target.Layer == "shared" && target.Name != "rpc") ||
		(target.Layer == "modules" && !target.Common && target.Name == owner.Name && (target.isModuleContract() || target.isModuleSubdir("biz")))
	if allowed {
		return Violation{}, false
	}
	return formatViolation(
		"GO-LAYER-04",
		f.File,
		imp.Line,
		fmt.Sprintf("%s imports %s; modules/*/internal/biz may only import its own contract, sibling biz packages, and non-RPC shared packages.", f.Dir, imp.Path),
		"Define an interface in biz and implement it in internal/data.",
		"§9.3.13",
	), true
}

func checkContractImport(f *sourceFile, owner daemonLoc, imp use) (Violation, bool) {
	if isDTOImport(imp.Path) || isSQLDriverImport(imp.Path) {
		return formatViolation(
			"GO-MODEL-01",
			f.File,
			imp.Line,
			fmt.Sprintf("%s imports %s; module contracts may not import proto DTOs or SQL drivers.", f.Dir, imp.Path),
			"Define domain value types in contract/ instead of referencing proto or SQL types.",
			"§9.3.13",
		), true
	}
	if !strings.HasPrefix(imp.Path, repoPrefix) {
		return Violation{}, false
	}
	target, ok := parseDaemonLoc(strings.TrimPrefix(imp.Path, repoPrefix))
	if !ok {
		return Violation{}, false
	}
	if target.isPersistence() || (target.Layer == "infra" && (target.Name == "store" || (len(target.Rest) > 0 && target.Rest[0] == target.Name+"impl"))) {
		return formatViolation(
			"GO-MODEL-01",
			f.File,
			imp.Line,
			fmt.Sprintf("%s imports %s; module contracts may not import store, sqlc persistence, or infra *impl packages.", f.Dir, imp.Path),
			"Keep contract/ free of storage and implementation details.",
			"§9.3.13",
		), true
	}
	if target.Layer == "modules" && target.Name != owner.Name {
		return formatViolation(
			"GO-LAYER-03",
			f.File,
			imp.Line,
			fmt.Sprintf("%s imports %s; cross-module dependencies are allowed only from module.go or internal/data.", f.Dir, imp.Path),
			"Move cross-module calls to internal/data/downstream and depend on the downstream contract.",
			"§9.3.13",
		), true
	}
	return Violation{}, false
}

func checkTransportPkgImport(f *sourceFile, owner daemonLoc, imp use) (Violation, bool) {
	if !isDTOImport(imp.Path) && !isConnectImport(imp.Path) {
		return Violation{}, false
	}
	allowed := owner.isModuleSubdir("service") ||
		owner.Layer == "gateway" ||
		(owner.Layer == "shared" && targetIsRPCAllowed(owner))
	if allowed {
		return Violation{}, false
	}
	return formatViolation(
		"GO-LAYER-06",
		f.File,
		imp.Line,
		fmt.Sprintf("%s imports %s; only modules/*/internal/service, shared/rpc, and gateway may import shared/gen or connect.", f.Dir, imp.Path),
		"Convert transport DTOs at the service or gateway boundary.",
		"§9.3.13",
	), true
}

func targetIsRPCAllowed(owner daemonLoc) bool {
	return owner.Layer == "shared" && !owner.Common && owner.Name == "rpc"
}

func checkPersistenceImport(f *sourceFile, owner, target daemonLoc, imp use) (Violation, bool) {
	if !target.isPersistence() {
		return Violation{}, false
	}
	if target.Layer == "modules" {
		if owner.Layer == "modules" && owner.Name == target.Name && (owner.isModuleSubdir("data") || owner.isModuleRoot()) {
			return Violation{}, false
		}
	}
	if target.Layer == "infra" {
		if owner.Layer == "infra" && owner.Name == target.Name && len(owner.Rest) > 0 && owner.Rest[0] == owner.Name+"impl" {
			return Violation{}, false
		}
	}
	return formatViolation(
		"GO-MODEL-02",
		f.File,
		imp.Line,
		fmt.Sprintf("%s imports sqlc persistence package %s.", f.Dir, imp.Path),
		"Access persistence/ only from the owning module's internal/data or the owning infra <cap>impl.",
		"§9.3.13",
	), true
}

func checkLayerImport(f *sourceFile, owner, target daemonLoc, imp use) (Violation, bool) {
	if owner.Layer == target.Layer && owner.Common && !target.Common {
		return formatViolation(
			"GO-COMMON",
			f.File,
			imp.Line,
			fmt.Sprintf("%s imports %s; %s/common may not import a regular %s package.", f.Dir, imp.Path, owner.Layer, owner.Layer),
			"Move the shared dependency into common or inject it from the caller.",
			"§9.3.13",
		), true
	}
	switch owner.Layer {
	case "shared":
		if target.Layer != "shared" {
			return formatViolation(
				"GO-LAYER-01",
				f.File,
				imp.Line,
				fmt.Sprintf("%s imports %s; shared may import only shared.", f.Dir, imp.Path),
				"Move reusable primitives to shared and inject upper-layer behavior.",
				"§9.3.13",
			), true
		}
	case "infra":
		if target.Layer == "gateway" || target.Layer == "modules" {
			return formatViolation(
				"GO-LAYER-02",
				f.File,
				imp.Line,
				fmt.Sprintf("%s imports %s; infra may not import gateway or modules.", f.Dir, imp.Path),
				"Keep infra independent of business modules and gateway handlers.",
				"§9.3.13",
			), true
		}
	case "gateway":
		return checkGatewayImport(f, owner, target, imp)
	case "modules":
		return checkModuleCrossImport(f, owner, target, imp)
	}
	return Violation{}, false
}

func checkGatewayImport(f *sourceFile, owner, target daemonLoc, imp use) (Violation, bool) {
	switch target.Layer {
	case "shared":
		return Violation{}, false
	case "gateway":
		if target.Common || (owner.Name == target.Name && owner.Common == target.Common) {
			return Violation{}, false
		}
	case "modules":
		if target.isModuleContract() {
			return Violation{}, false
		}
	case "infra":
		if !target.Common && isGatewayTransportInfra(target.Name) && (len(target.Rest) == 0 || target.Rest[0] == target.Name+"test") {
			return Violation{}, false
		}
	}
	return formatViolation(
		"GO-LAYER-05",
		f.File,
		imp.Line,
		fmt.Sprintf("%s imports %s; gateway may import only modules/*/contract, shared, and transport infra (native, stream, ticket).", f.Dir, imp.Path),
		"Depend on a module contract or transport infra contract instead.",
		"§9.3.13",
	), true
}

func checkModuleCrossImport(f *sourceFile, owner, target daemonLoc, imp use) (Violation, bool) {
	if target.Layer != "modules" || target.Name == owner.Name {
		return Violation{}, false
	}
	allowedCaller := owner.isModuleRoot() || owner.isModuleSubdir("data")
	if allowedCaller && target.isModuleContract() {
		return Violation{}, false
	}
	return formatViolation(
		"GO-LAYER-03",
		f.File,
		imp.Line,
		fmt.Sprintf("%s imports %s; modules/<A> may only import modules/<B>/contract from module.go or internal/data.", f.Dir, imp.Path),
		"Depend on the downstream module's contract package from module.go or internal/data.",
		"§9.3.13",
	), true
}

func checkDaemonSelectors(f *sourceFile, owner daemonLoc) []Violation {
	if f.IsTest {
		return nil
	}
	var violations []Violation
	for _, sel := range f.Selectors {
		violations = append(violations, checkDaemonSelector(f, owner, sel)...)
	}
	return violations
}

func checkDaemonSelector(f *sourceFile, owner daemonLoc, sel use) []Violation {
	var violations []Violation
	if sel.Path == "connectrpc.com/connect" && (sel.Symbol == "NewError" || sel.Symbol == "*") && f.Dir != "daemon/internal/shared/rpc/errmap" {
		problem := f.Dir + " calls connect.NewError outside shared/rpc/errmap."
		if sel.Symbol == "*" {
			problem = f.Dir + " dot-imports connectrpc.com/connect outside shared/rpc/errmap."
		}
		violations = append(violations, formatViolation(
			"GO-ERR",
			f.File,
			sel.Line,
			problem,
			"Return a module error and map it to a Connect code in shared/rpc/errmap.",
			"§9.3.14",
		))
	}
	if sel.Path == repoPrefix+"shared/envelope" && (sel.Symbol == "Fill" || sel.Symbol == "*") && f.Dir != "daemon/internal/shared/rpc/reply" {
		problem := f.Dir + " calls envelope.Fill outside shared/rpc/reply."
		if sel.Symbol == "*" {
			problem = f.Dir + " dot-imports shared/envelope outside shared/rpc/reply."
		}
		violations = append(violations, formatViolation(
			"GO-ERR",
			f.File,
			sel.Line,
			problem,
			"Fill response envelopes through shared/rpc/reply.",
			"§9.3.14",
		))
	}
	if owner.isModuleSubdir("biz") && isForbiddenBizTimeOrID(sel.Path, sel.Symbol) {
		problem := fmt.Sprintf("Business code calls %s.%s.", sel.Path, sel.Symbol)
		if sel.Symbol == "*" {
			problem = "Business code dot-imports " + sel.Path + "."
		}
		violations = append(violations, formatViolation(
			"GO-TIME",
			f.File,
			sel.Line,
			problem,
			"Inject shared/clock.Clock or shared/idgen.Generator into business code.",
			"§9.3.13",
		))
	}
	return violations
}

func checkDaemonConcurrency(f *sourceFile, owner daemonLoc) []Violation {
	if owner.Layer == "infra" {
		return nil
	}
	var violations []Violation
	exemptGoPkg := f.Dir == "daemon/internal/shared/lifecycle" || f.Dir == "daemon/internal/shared/safego"
	wsLoopFile := f.Dir == "daemon/internal/gateway/ws" && !f.IsTest
	for _, g := range f.Goroutines {
		if exemptGoPkg || (wsLoopFile && g.Func == "Handler.serveConnection") {
			continue
		}
		fnDesc := g.Func
		if fnDesc == "" {
			fnDesc = "a package initializer"
		}
		violations = append(violations, formatViolation(
			"GO-LAYER-07",
			f.File,
			g.Line,
			fmt.Sprintf("%s starts a goroutine in %s; only infra, shared/lifecycle, shared/safego, and gateway/ws (Handler.serveConnection) may.", f.Dir, fnDesc),
			"Put background work in infra and start goroutines through shared/safego.",
			"§9.3.13",
		))
	}
	lifecycleTest := f.Dir == "daemon/internal/shared/lifecycle" && f.IsTest
	if !lifecycleTest {
		for _, line := range f.Runners {
			violations = append(violations, formatViolation(
				"GO-LAYER-07",
				f.File,
				line,
				f.Dir+" implements lifecycle.Runner outside infra.",
				"Implement lifecycle.Runner in infra.",
				"§9.3.13",
			))
		}
	}
	return violations
}

func isGatewayTransportInfra(name string) bool {
	return name == "native" || name == "stream" || name == "ticket" || name == "executor" || name == "providerauth"
}

func isDTOImport(p string) bool {
	return p == repoPrefix+"shared/gen" || strings.HasPrefix(p, repoPrefix+"shared/gen/")
}

func isConnectImport(p string) bool {
	return p == "connectrpc.com/connect" || strings.HasPrefix(p, "connectrpc.com/connect/")
}

func isSQLDriverImport(p string) bool {
	return p == "database/sql" || p == "modernc.org/sqlite" || strings.HasPrefix(p, "modernc.org/sqlite/")
}

func isForbiddenBizTimeOrID(pkgPath, symbol string) bool {
	if pkgPath == "time" {
		return symbol == "Now" || symbol == "Since" || symbol == "Until" || symbol == "*"
	}
	if pkgPath == "github.com/google/uuid" {
		return symbol == "*" || strings.HasPrefix(symbol, "New")
	}
	return false
}
