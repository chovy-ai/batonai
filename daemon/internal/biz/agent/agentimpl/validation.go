package agentimpl

import (
	"fmt"
	"io/fs"
	"path"
	"path/filepath"
	"strings"
	"unicode"
	"unicode/utf8"

	"github.com/chovy-ai/batonai/daemon/internal/biz/agent"
	"github.com/chovy-ai/batonai/daemon/internal/platform/agentrun"
	"github.com/chovy-ai/batonai/shared/errs"
)

func (s *Service) applyAgentInput(config *agent.Config, input *agent.Input) error {
	if input == nil {
		input = &agent.Input{}
	}
	apply(&config.Name, input.Name)
	apply(&config.Description, input.Description)
	apply(&config.Avatar, input.Avatar)
	apply(&config.Instructions, input.Instructions)
	apply(&config.CustomEnv, input.CustomEnv)
	apply(&config.CustomArgs, input.CustomArgs)
	apply(&config.MCPConfig, input.MCPConfig)
	apply(&config.ConversationStarters, input.ConversationStarters)
	if input.Provider != nil {
		config.Provider = agentrun.Provider(*input.Provider)
	}

	config.Name = strings.TrimSpace(config.Name)
	if config.Name == "" || !utf8.ValidString(config.Name) || strings.ContainsRune(config.Name, 0) {
		return agent.ErrInvalidAgentName
	}
	if !utf8.ValidString(config.Description) || utf8.RuneCountInString(config.Description) > 255 {
		return agent.ErrInvalidAgentDescription
	}
	if starters := input.ConversationStarters; starters != nil {
		if err := validateConversationStarters(*starters); err != nil {
			return err
		}
	}
	switch config.Provider {
	case agentrun.ProviderClaude, agentrun.ProviderCodex, agentrun.ProviderScripted:
	default:
		return fmt.Errorf("unsupported agent provider: %w", errs.ErrInvalidArgument)
	}
	settings, ok := config.Settings.WithPatch(input.Settings)
	if !ok {
		return fmt.Errorf("unsupported permission mode: %w", errs.ErrInvalidArgument)
	}
	config.Settings = settings

	if emoji, ok := strings.CutPrefix(config.Avatar, "emoji:"); ok && !validEmoji(emoji) {
		return fmt.Errorf("avatar must specify a single emoji: %w", agent.ErrInvalidAgentAvatar)
	}
	if _, reserved := config.MCPConfig.Servers["batonai_memory"]; reserved {
		return fmt.Errorf("MCP server name batonai_memory is reserved: %w", agent.ErrInvalidAgentLaunch)
	}
	launch := &agentrun.Launch{Args: config.CustomArgs, Env: config.CustomEnv}
	if err := s.runtime.ValidateLaunch(config.Provider, launch); err != nil {
		return fmt.Errorf("validate agent launch: %w: %w", agent.ErrInvalidAgentLaunch, err)
	}
	return nil
}

func validateConversationStarters(starters []agent.ConversationStarter) error {
	if len(starters) > 3 {
		return fmt.Errorf("agent can have at most three conversation starters: %w", agent.ErrInvalidConversationStarter)
	}
	for i, starter := range starters {
		if !validStarterField(starter.Label, 80) {
			return fmt.Errorf("conversation starter %d label must contain 1–80 characters: %w", i+1, agent.ErrInvalidConversationStarter)
		}
		if !validStarterField(starter.Prompt, 4000) {
			return fmt.Errorf("conversation starter %d prompt must contain 1–4000 characters: %w", i+1, agent.ErrInvalidConversationStarter)
		}
	}
	return nil
}

func validStarterField(value string, limit int) bool {
	return utf8.ValidString(value) && strings.TrimSpace(value) != "" && utf8.RuneCountInString(value) <= limit
}

// validEmoji accepts symbol emoji, flags, keycaps and joined emoji sequences.
func validEmoji(value string) bool {
	if !utf8.ValidString(value) {
		return false
	}
	chars := []rune(value)
	if len(chars) == 2 && regionalIndicator(chars[0]) && regionalIndicator(chars[1]) {
		return true
	}
	if base, ok := strings.CutSuffix(value, "\u20e3"); ok {
		base = strings.TrimSuffix(base, "\ufe0f")
		return len(base) == 1 && strings.IndexByte("#*0123456789", base[0]) >= 0
	}
	for part := range strings.SplitSeq(value, "\u200d") {
		part = strings.TrimSuffix(part, "\ufe0f")
		if last, size := utf8.DecodeLastRuneInString(part); last >= 0x1f3fb && last <= 0x1f3ff {
			part = part[:len(part)-size]
		}
		char, size := utf8.DecodeRuneInString(part)
		if size != len(part) || !unicode.Is(unicode.So, char) || regionalIndicator(char) {
			return false
		}
	}
	return true
}

func regionalIndicator(char rune) bool { return char >= 0x1f1e6 && char <= 0x1f1ff }

func validateSkillName(name string) error {
	if len(name) == 0 || len(name) > 64 {
		return agent.ErrInvalidSkillName
	}
	for _, char := range name {
		if char != '-' && (char < 'a' || char > 'z') && (char < '0' || char > '9') {
			return agent.ErrInvalidSkillName
		}
	}
	return nil
}

func validateSkillFiles(files []agent.SkillFile) error {
	paths := make(map[string]struct{}, len(files))
	for _, file := range files {
		first, _, _ := strings.Cut(file.Path, "/")
		if file.Path == "." || !fs.ValidPath(file.Path) || !filepath.IsLocal(filepath.FromSlash(file.Path)) ||
			strings.Contains(file.Path, "..") || strings.ContainsAny(file.Path, "\\:\x00") ||
			strings.EqualFold(first, "SKILL.md") {
			return fmt.Errorf("reject skill file %q: %w", file.Path, agent.ErrInvalidSkillPath)
		}
		key := strings.ToLower(file.Path)
		if _, exists := paths[key]; exists {
			return fmt.Errorf("duplicate skill file %q: %w", file.Path, agent.ErrInvalidSkillPath)
		}
		paths[key] = struct{}{}
	}
	for file := range paths {
		for parent := path.Dir(file); parent != "."; parent = path.Dir(parent) {
			if _, exists := paths[parent]; exists {
				return fmt.Errorf("skill file %q conflicts with directory %q: %w", parent, file, agent.ErrInvalidSkillPath)
			}
		}
	}
	return nil
}
