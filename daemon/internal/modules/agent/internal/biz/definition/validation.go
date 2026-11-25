package definition

import (
	"fmt"
	"strings"
	"unicode"
	"unicode/utf8"

	"github.com/chovy-ai/batonai/daemon/internal/modules/agent/contract"
	"github.com/chovy-ai/batonai/shared/errs"
)

func (d *AgentDefinition) applyAgentInput(cfg *contract.Config, input *contract.Input) error {
	if input == nil {
		input = &contract.Input{}
	}
	apply(&cfg.Name, input.Name)
	apply(&cfg.Description, input.Description)
	apply(&cfg.Avatar, input.Avatar)
	apply(&cfg.Instructions, input.Instructions)
	apply(&cfg.CustomEnv, input.CustomEnv)
	apply(&cfg.CustomArgs, input.CustomArgs)
	apply(&cfg.MCPConfig, input.MCPConfig)
	apply(&cfg.ConversationStarters, input.ConversationStarters)
	apply(&cfg.MaxConcurrentTasks, input.MaxConcurrentTasks)
	if cfg.MaxConcurrentTasks == 0 {
		cfg.MaxConcurrentTasks = contract.DefaultMaxConcurrentTasks
	}
	if cfg.MaxConcurrentTasks < contract.MinMaxConcurrentTasks || cfg.MaxConcurrentTasks > contract.MaxMaxConcurrentTasks {
		return fmt.Errorf("max_concurrent_tasks must be between %d and %d: %w", contract.MinMaxConcurrentTasks, contract.MaxMaxConcurrentTasks, errs.ErrInvalidArgument)
	}
	if input.Provider != nil {
		cfg.Provider = contract.Provider(*input.Provider)
	}

	cfg.Name = strings.TrimSpace(cfg.Name)
	if cfg.Name == "" || !utf8.ValidString(cfg.Name) || strings.ContainsRune(cfg.Name, 0) {
		return contract.ErrInvalidAgentName
	}
	if !utf8.ValidString(cfg.Description) || utf8.RuneCountInString(cfg.Description) > 255 {
		return contract.ErrInvalidAgentDescription
	}
	if starters := input.ConversationStarters; starters != nil {
		if err := validateConversationStarters(*starters); err != nil {
			return err
		}
	}
	switch cfg.Provider {
	case contract.ProviderClaude, contract.ProviderCodex, contract.ProviderAntigravity, contract.ProviderScripted:
	default:
		return fmt.Errorf("unsupported agent provider: %w", errs.ErrInvalidArgument)
	}
	settings, ok := cfg.Settings.WithPatch(input.Settings)
	if !ok {
		return fmt.Errorf("unsupported permission mode: %w", errs.ErrInvalidArgument)
	}
	cfg.Settings = settings

	if emoji, ok := strings.CutPrefix(cfg.Avatar, "emoji:"); ok && !validEmoji(emoji) {
		return fmt.Errorf("avatar must specify a single emoji: %w", contract.ErrInvalidAgentAvatar)
	}
	if _, reserved := cfg.MCPConfig.Servers["batonai_memory"]; reserved {
		return fmt.Errorf("MCP server name batonai_memory is reserved: %w", contract.ErrInvalidAgentLaunch)
	}
	if _, reserved := cfg.MCPConfig.Servers["batonai_issue"]; reserved {
		return fmt.Errorf("MCP server name batonai_issue is reserved: %w", contract.ErrInvalidAgentLaunch)
	}
	if err := d.launch.ValidateLaunch(cfg.Provider, cfg.CustomArgs, cfg.CustomEnv); err != nil {
		return fmt.Errorf("validate agent launch: %w: %w", contract.ErrInvalidAgentLaunch, err)
	}
	return nil
}

func validateConversationStarters(starters []contract.ConversationStarter) error {
	if len(starters) > 3 {
		return fmt.Errorf("agent can have at most three conversation starters: %w", contract.ErrInvalidConversationStarter)
	}
	for i, starter := range starters {
		if !validStarterField(starter.Label, 80) {
			return fmt.Errorf("conversation starter %d label must contain 1–80 characters: %w", i+1, contract.ErrInvalidConversationStarter)
		}
		if !validStarterField(starter.Prompt, 4000) {
			return fmt.Errorf("conversation starter %d prompt must contain 1–4000 characters: %w", i+1, contract.ErrInvalidConversationStarter)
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
	if base, ok := strings.CutSuffix(value, "⃣"); ok {
		base = strings.TrimSuffix(base, "️")
		return len(base) == 1 && strings.IndexByte("#*0123456789", base[0]) >= 0
	}
	for part := range strings.SplitSeq(value, string(rune(0x200d))) {
		part = strings.TrimSuffix(part, "️")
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

func isAvatarFile(avatar string) bool { return avatar != "" && !strings.HasPrefix(avatar, "emoji:") }

func apply[T any](current, supplied *T) {
	if supplied != nil {
		*current = *supplied
	}
}
