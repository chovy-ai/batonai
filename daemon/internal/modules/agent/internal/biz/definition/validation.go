package definition

import (
	"fmt"
	"strings"
	"unicode"
	"unicode/utf8"

	"github.com/chovy-ai/batonai/daemon/internal/modules/agent/contract"
	"github.com/chovy-ai/batonai/shared/errs"
)

func validateRouterInput(input *contract.Input) error {
	if input == nil {
		return nil
	}
	if input.Name != nil || input.Description != nil || input.Avatar != nil || input.Provider != nil ||
		input.Settings.Model != nil || input.Settings.ReasoningEffort != nil || input.Settings.ServiceTier != nil ||
		input.CustomEnv != nil || input.CustomArgs != nil || input.MCPConfig != nil {
		return fmt.Errorf("router allows editing instructions only: %w", errs.ErrInvalidArgument)
	}
	if input.Instructions != nil && !utf8.ValidString(*input.Instructions) {
		return fmt.Errorf("router instructions must be valid UTF-8: %w", errs.ErrInvalidArgument)
	}
	return nil
}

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
	switch cfg.Provider {
	case contract.ProviderClaude, contract.ProviderCodex, contract.ProviderAntigravity, contract.ProviderScripted:
	default:
		return fmt.Errorf("unsupported agent provider: %w", errs.ErrInvalidArgument)
	}
	cfg.Settings = cfg.Settings.WithPatch(input.Settings)

	if emoji, ok := strings.CutPrefix(cfg.Avatar, "emoji:"); ok && !validEmoji(emoji) {
		return fmt.Errorf("avatar must specify a single emoji: %w", contract.ErrInvalidAgentAvatar)
	}
	for _, reserved := range []string{"batonai_memory", "batonai_delegation"} {
		if _, used := cfg.MCPConfig.Servers[reserved]; used {
			return fmt.Errorf("MCP server name %s is reserved: %w", reserved, contract.ErrInvalidAgentLaunch)
		}
	}
	if err := d.launch.ValidateLaunch(cfg.Provider, cfg.CustomArgs, cfg.CustomEnv); err != nil {
		return fmt.Errorf("validate agent launch: %w: %w", contract.ErrInvalidAgentLaunch, err)
	}
	return nil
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
