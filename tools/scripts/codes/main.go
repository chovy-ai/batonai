// Command codes inventories literal business status code declarations.
package main

import (
	"encoding/json"
	"fmt"
	"go/ast"
	"go/parser"
	"go/token"
	"io/fs"
	"os"
	"path/filepath"
	"regexp"
	"slices"
	"strconv"
	"strings"
)

const errsImport = "github.com/chovy-ai/batonai/shared/errs"

type definition struct {
	Code   int    `json:"code"`
	Reason string `json:"reason"`
	Source string `json:"source"`
	Msg    string `json:"msg"`
}

func main() {
	if err := run(); err != nil {
		fmt.Fprintln(os.Stderr, err)
		os.Exit(1)
	}
}

func run() error {
	data, err := os.ReadFile("shared/errs/prefixes.json")
	if err != nil {
		return err
	}
	var prefixes map[string][]string
	if err := json.Unmarshal(data, &prefixes); err != nil {
		return err
	}
	codes := map[int]string{}
	reasons := map[string]string{}
	reasonPattern := regexp.MustCompile(`^[a-z][a-z0-9]*(_[a-z0-9]+)*$`)
	// Business modules of the daemon and of every cloud server service define codes only in their contract.
	moduleSource := regexp.MustCompile(`^(daemon/internal/modules|server/internal/[^/]+/modules)/`)
	var definitions []definition
	for _, root := range []string{"shared", "daemon", "server", "sandboxes"} {
		err := filepath.WalkDir(root, func(path string, entry fs.DirEntry, err error) error {
			if err != nil || entry.IsDir() || !strings.HasSuffix(path, ".go") {
				return err
			}
			return scanFile(path, func(def definition, at string) error {
				if def.Code < 100000 || def.Code > 999999 || def.Code%1000 == 0 {
					return fmt.Errorf("%s: invalid business code %d", at, def.Code)
				}
				if moduleSource.MatchString(def.Source) && !strings.HasSuffix(def.Source, "/contract") && !strings.Contains(def.Source, "/contract/") {
					return fmt.Errorf("%s: module business codes must be defined under modules/<module>/contract, not %s", at, def.Source)
				}
				dirs := prefixes[strconv.Itoa(def.Code/1000)]
				if !slices.ContainsFunc(dirs, func(dir string) bool {
					return def.Source == dir || strings.HasPrefix(def.Source, dir+"/")
				}) {
					return fmt.Errorf("%s: prefix %d is not registered for %s", at, def.Code/1000, def.Source)
				}
				if !reasonPattern.MatchString(def.Reason) {
					return fmt.Errorf("%s: invalid reason %q", at, def.Reason)
				}
				if previous, exists := codes[def.Code]; exists {
					return fmt.Errorf("%s: duplicate code %d (first defined at %s)", at, def.Code, previous)
				}
				if previous, exists := reasons[def.Reason]; exists {
					return fmt.Errorf("%s: duplicate reason %q (first defined at %s)", at, def.Reason, previous)
				}
				codes[def.Code], reasons[def.Reason] = at, at
				definitions = append(definitions, def)
				return nil
			})
		})
		if err != nil {
			return err
		}
	}
	slices.SortFunc(definitions, func(a, b definition) int { return a.Code - b.Code })
	return json.NewEncoder(os.Stdout).Encode(definitions)
}

func scanFile(path string, register func(definition, string) error) error {
	fset := token.NewFileSet()
	file, err := parser.ParseFile(fset, path, nil, 0)
	if err != nil {
		return err
	}
	source := filepath.ToSlash(filepath.Dir(path))
	aliases := map[string]bool{}
	for _, imp := range file.Imports {
		if imp.Path.Value == strconv.Quote(errsImport) {
			name := "errs"
			if imp.Name != nil {
				name = imp.Name.Name
			}
			aliases[name] = true
		}
	}
	local := source == "shared/errs" && file.Name.Name == "errs"
	packageValues := map[ast.Expr]bool{}
	for _, decl := range file.Decls {
		if gen, ok := decl.(*ast.GenDecl); ok && gen.Tok == token.VAR {
			for _, spec := range gen.Specs {
				if value, ok := spec.(*ast.ValueSpec); ok {
					for _, expr := range value.Values {
						packageValues[ast.Unparen(expr)] = true
					}
				}
			}
		}
	}
	ast.Inspect(file, func(node ast.Node) bool {
		if err != nil {
			return false
		}
		call, ok := node.(*ast.CallExpr)
		if !ok || !isErrsNew(ast.Unparen(call.Fun), local, aliases) {
			return true
		}
		at := fset.Position(call.Pos()).String()
		def, ok := literalDefinition(call.Args)
		if !ok || !packageValues[call] {
			err = fmt.Errorf("%s: errs.New requires three literal arguments in a package variable declaration", at)
			return false
		}
		def.Source = source
		err = register(def, at)
		return err == nil
	})
	return err
}

func isErrsNew(expr ast.Expr, local bool, aliases map[string]bool) bool {
	switch fun := expr.(type) {
	case *ast.Ident:
		return fun.Name == "New" && (local || aliases["."])
	case *ast.SelectorExpr:
		pkg, ok := fun.X.(*ast.Ident)
		return ok && pkg.Obj == nil && aliases[pkg.Name] && fun.Sel.Name == "New"
	default:
		return false
	}
}

func literalDefinition(args []ast.Expr) (definition, bool) {
	if len(args) != 3 {
		return definition{}, false
	}
	code, codeOK := ast.Unparen(args[0]).(*ast.BasicLit)
	reason, reasonOK := ast.Unparen(args[1]).(*ast.BasicLit)
	msg, msgOK := ast.Unparen(args[2]).(*ast.BasicLit)
	if !codeOK || !reasonOK || !msgOK || code.Kind != token.INT || reason.Kind != token.STRING || msg.Kind != token.STRING {
		return definition{}, false
	}
	number, codeErr := strconv.ParseInt(code.Value, 0, 32)
	reasonValue, reasonErr := strconv.Unquote(reason.Value)
	msgValue, msgErr := strconv.Unquote(msg.Value)
	return definition{Code: int(number), Reason: reasonValue, Msg: msgValue}, codeErr == nil && reasonErr == nil && msgErr == nil
}
