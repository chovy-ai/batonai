// Package templatecfg loads and validates declarative sandbox template catalogs from
// deploy/sandboxes/<id>/template.yaml or JSON environment overrides.
package templatecfg

import (
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"regexp"
	"slices"
	"strings"

	"gopkg.in/yaml.v3"

	"github.com/chovy-ai/batonai/server/internal/core/modules/sandbox/contract"
)

const (
	defaultTemplateID         = "agent"
	defaultAgent37Template    = "batonai-agent"
	defaultTemplatePort       = int32(8080)
	defaultInstanceType       = "default"
	manifestFilename          = "template.yaml"
	bakedTemplatesDefaultPath = "/etc/batonai/sandboxes"
	repoTemplatesDefaultPath  = "deploy/sandboxes"
)

var idPattern = regexp.MustCompile(`^[a-z0-9][a-z0-9-]*$`)

// LoadOptions configures how the sandbox template catalog is discovered and overridden.
type LoadOptions struct {
	// Dir points to a directory containing <id>/template.yaml subdirectories.
	// When empty, Load probes /etc/batonai/sandboxes and deploy/sandboxes before falling back.
	Dir string
	// TemplatesJSON overrides file-based loading with a JSON array of TemplateJSON entries.
	TemplatesJSON string
	// DefaultTemplate optionally selects which loaded template is default (by ID or VendorTemplateName).
	DefaultTemplate string
	// LegacyAgent37Template preserves compatibility with AGENT37_TEMPLATE_NAME.
	LegacyAgent37Template string
}

type manifestFile struct {
	ID          string   `yaml:"id"`
	DisplayName string   `yaml:"display_name"`
	Description string   `yaml:"description"`
	Kind        string   `yaml:"kind"`
	IsDefault   bool     `yaml:"is_default"`
	Tags        []string `yaml:"tags"`
	Agent37     struct {
		TemplateName string `yaml:"template_name"`
		DefaultPort  int32  `yaml:"default_port"`
		InstanceType string `yaml:"instance_type"`
	} `yaml:"agent37"`
}

type jsonTemplate struct {
	ID                 string   `json:"id"`
	DisplayName        string   `json:"display_name"`
	Description        string   `json:"description"`
	Kind               string   `json:"kind"`
	Vendor             string   `json:"vendor"`
	VendorTemplateName string   `json:"vendor_template_name"`
	DefaultPort        int32    `json:"default_port"`
	InstanceType       string   `json:"instance_type"`
	IsDefault          bool     `json:"is_default"`
	Tags               []string `json:"tags"`
}

// Load discovers, overrides, and validates the configured sandbox templates.
func Load(opts LoadOptions) ([]contract.Template, error) {
	var (
		templates []contract.Template
		err       error
	)
	switch {
	case strings.TrimSpace(opts.TemplatesJSON) != "":
		templates, err = parseJSON(opts.TemplatesJSON)
	case strings.TrimSpace(opts.Dir) != "":
		templates, err = loadDir(strings.TrimSpace(opts.Dir))
	default:
		templates, err = autoDiscover(opts.LegacyAgent37Template)
	}
	if err != nil {
		return nil, err
	}
	if err := applyDefaultOverride(templates, strings.TrimSpace(opts.DefaultTemplate), strings.TrimSpace(opts.LegacyAgent37Template)); err != nil {
		return nil, err
	}
	if err := validate(templates); err != nil {
		return nil, err
	}
	slices.SortFunc(templates, func(a, b contract.Template) int {
		if a.IsDefault != b.IsDefault {
			if a.IsDefault {
				return -1
			}
			return 1
		}
		return strings.Compare(a.ID, b.ID)
	})
	return templates, nil
}

func autoDiscover(legacyName string) ([]contract.Template, error) {
	for _, candidate := range []string{bakedTemplatesDefaultPath, repoTemplatesDefaultPath} {
		if hasManifests(candidate) {
			return loadDir(candidate)
		}
	}
	vendorName := strings.TrimSpace(legacyName)
	if vendorName == "" {
		vendorName = defaultAgent37Template
	}
	return []contract.Template{
		{
			ID:                 defaultTemplateID,
			DisplayName:        "Agent (Base)",
			Description:        "Default BatonAI coding-agent sandbox.",
			Kind:               contract.KindAgent,
			Vendor:             contract.VendorAgent37,
			VendorTemplateName: vendorName,
			DefaultPort:        defaultTemplatePort,
			InstanceType:       defaultInstanceType,
			IsDefault:          true,
		},
	}, nil
}

func hasManifests(dir string) bool {
	entries, err := os.ReadDir(dir)
	if err != nil {
		return false
	}
	for _, entry := range entries {
		if !entry.IsDir() || strings.HasPrefix(entry.Name(), ".") {
			continue
		}
		if info, statErr := os.Stat(filepath.Join(dir, entry.Name(), manifestFilename)); statErr == nil && !info.IsDir() {
			return true
		}
	}
	return false
}

func loadDir(dir string) ([]contract.Template, error) {
	entries, err := os.ReadDir(dir)
	if err != nil {
		return nil, fmt.Errorf("read sandbox templates dir %s: %w", dir, err)
	}
	root, err := os.OpenRoot(dir)
	if err != nil {
		return nil, fmt.Errorf("open sandbox templates root %s: %w", dir, err)
	}
	defer func() {
		if closeErr := root.Close(); closeErr != nil {
			return
		}
	}()
	templates := make([]contract.Template, 0, len(entries))
	for _, entry := range entries {
		if !entry.IsDir() || strings.HasPrefix(entry.Name(), ".") {
			continue
		}
		relPath := filepath.Join(entry.Name(), manifestFilename)
		raw, readErr := root.ReadFile(relPath)
		if readErr != nil {
			if errors.Is(readErr, os.ErrNotExist) {
				continue
			}
			return nil, fmt.Errorf("read sandbox template manifest %s: %w", filepath.Join(dir, relPath), readErr)
		}
		tpl, parseErr := parseManifest(raw, entry.Name(), filepath.Join(dir, relPath))
		if parseErr != nil {
			return nil, parseErr
		}
		templates = append(templates, tpl)
	}
	if len(templates) == 0 {
		return nil, fmt.Errorf("load sandbox templates from %s: no %s files found", dir, manifestFilename)
	}
	return templates, nil
}

func parseManifest(raw []byte, dirName, source string) (contract.Template, error) {
	var doc manifestFile
	if err := yaml.Unmarshal(raw, &doc); err != nil {
		return contract.Template{}, fmt.Errorf("parse sandbox template %s: %w", source, err)
	}
	id := strings.TrimSpace(doc.ID)
	if id != dirName {
		return contract.Template{}, fmt.Errorf("validate sandbox template %s: id %q must match directory name %q", source, id, dirName)
	}
	tpl := contract.Template{
		ID:                 id,
		DisplayName:        strings.TrimSpace(doc.DisplayName),
		Description:        strings.TrimSpace(doc.Description),
		Kind:               strings.TrimSpace(doc.Kind),
		Vendor:             contract.VendorAgent37,
		VendorTemplateName: strings.TrimSpace(doc.Agent37.TemplateName),
		DefaultPort:        doc.Agent37.DefaultPort,
		InstanceType:       strings.TrimSpace(doc.Agent37.InstanceType),
		IsDefault:          doc.IsDefault,
		Tags:               cleanTags(doc.Tags),
	}
	normalizeDefaults(&tpl)
	return tpl, nil
}

func parseJSON(raw string) ([]contract.Template, error) {
	var docs []jsonTemplate
	if err := json.Unmarshal([]byte(raw), &docs); err != nil {
		return nil, fmt.Errorf("parse sandbox templates json: %w", err)
	}
	if len(docs) == 0 {
		return nil, errors.New("parse sandbox templates json: template list must not be empty")
	}
	templates := make([]contract.Template, 0, len(docs))
	for i := range docs {
		doc := &docs[i]
		tpl := contract.Template{
			ID:                 strings.TrimSpace(doc.ID),
			DisplayName:        strings.TrimSpace(doc.DisplayName),
			Description:        strings.TrimSpace(doc.Description),
			Kind:               strings.TrimSpace(doc.Kind),
			Vendor:             strings.TrimSpace(doc.Vendor),
			VendorTemplateName: strings.TrimSpace(doc.VendorTemplateName),
			DefaultPort:        doc.DefaultPort,
			InstanceType:       strings.TrimSpace(doc.InstanceType),
			IsDefault:          doc.IsDefault,
			Tags:               cleanTags(doc.Tags),
		}
		normalizeDefaults(&tpl)
		templates = append(templates, tpl)
	}
	return templates, nil
}

func normalizeDefaults(tpl *contract.Template) {
	if tpl.Kind == "" {
		tpl.Kind = contract.KindAgent
	}
	if tpl.Vendor == "" {
		tpl.Vendor = contract.VendorAgent37
	}
	if tpl.DefaultPort == 0 {
		tpl.DefaultPort = defaultTemplatePort
	}
	if tpl.InstanceType == "" {
		tpl.InstanceType = defaultInstanceType
	}
	if tpl.DisplayName == "" {
		tpl.DisplayName = tpl.ID
	}
}

func cleanTags(in []string) []string {
	if len(in) == 0 {
		return nil
	}
	out := make([]string, 0, len(in))
	for _, tag := range in {
		if trimmed := strings.TrimSpace(tag); trimmed != "" {
			out = append(out, trimmed)
		}
	}
	return out
}

func applyDefaultOverride(templates []contract.Template, explicitDefault, legacyAgent37 string) error {
	if explicitDefault != "" {
		return selectDefaultByKey(templates, explicitDefault, true)
	}
	if legacyAgent37 == "" || legacyAgent37 == defaultAgent37Template {
		return nil
	}
	if err := selectDefaultByKey(templates, legacyAgent37, false); err == nil {
		return nil
	}
	// Legacy AGENT37_TEMPLATE_NAME points to a custom environment-specific template (e.g. staging):
	// keep the catalog intact and point the default template's vendor name to it.
	for i := range templates {
		if templates[i].IsDefault {
			templates[i].VendorTemplateName = legacyAgent37
			return nil
		}
	}
	templates[0].IsDefault = true
	templates[0].VendorTemplateName = legacyAgent37
	return nil
}

func selectDefaultByKey(templates []contract.Template, key string, strict bool) error {
	matchIdx := -1
	for i := range templates {
		if templates[i].ID == key || templates[i].VendorTemplateName == key {
			matchIdx = i
			break
		}
	}
	if matchIdx < 0 {
		if strict {
			return fmt.Errorf("select default sandbox template %q: template not found in catalog", key)
		}
		return errors.New("template not found")
	}
	kind := templates[matchIdx].Kind
	for i := range templates {
		if templates[i].Kind == kind {
			templates[i].IsDefault = i == matchIdx
		}
	}
	return nil
}

func validate(templates []contract.Template) error {
	if len(templates) == 0 {
		return errors.New("validate sandbox templates: catalog is empty")
	}
	seenID := make(map[string]struct{}, len(templates))
	seenVendorName := make(map[string]struct{}, len(templates))
	defaultsByKind := make(map[string]int)
	kinds := make(map[string]struct{})
	for i := range templates {
		t := &templates[i]
		if err := validateOne(t, seenID, seenVendorName); err != nil {
			return err
		}
		kinds[t.Kind] = struct{}{}
		if t.IsDefault {
			defaultsByKind[t.Kind]++
		}
	}
	for kind := range kinds {
		if defaultsByKind[kind] != 1 {
			return fmt.Errorf("validate sandbox templates: kind %q must have exactly one default template, found %d", kind, defaultsByKind[kind])
		}
	}
	return nil
}

func validateOne(t *contract.Template, seenID, seenVendorName map[string]struct{}) error {
	if !idPattern.MatchString(t.ID) {
		return fmt.Errorf("validate sandbox template %q: invalid id", t.ID)
	}
	if _, dup := seenID[t.ID]; dup {
		return fmt.Errorf("validate sandbox template %q: duplicate id", t.ID)
	}
	seenID[t.ID] = struct{}{}

	if t.Kind != contract.KindAgent {
		return fmt.Errorf("validate sandbox template %q: unsupported kind %q", t.ID, t.Kind)
	}
	if t.Vendor != contract.VendorAgent37 {
		return fmt.Errorf("validate sandbox template %q: unsupported vendor %q", t.ID, t.Vendor)
	}
	if !idPattern.MatchString(t.VendorTemplateName) {
		return fmt.Errorf("validate sandbox template %q: invalid vendor_template_name %q", t.ID, t.VendorTemplateName)
	}
	vendorKey := t.Vendor + ":" + t.VendorTemplateName
	if _, dup := seenVendorName[vendorKey]; dup {
		return fmt.Errorf("validate sandbox template %q: duplicate vendor template %q", t.ID, vendorKey)
	}
	seenVendorName[vendorKey] = struct{}{}

	if t.DefaultPort <= 0 || t.DefaultPort > 65535 {
		return fmt.Errorf("validate sandbox template %q: invalid default_port %d", t.ID, t.DefaultPort)
	}
	if t.InstanceType != "default" && t.InstanceType != "vm" {
		return fmt.Errorf("validate sandbox template %q: invalid instance_type %q", t.ID, t.InstanceType)
	}
	return nil
}
