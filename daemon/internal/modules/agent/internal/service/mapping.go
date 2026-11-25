package service

import (
	"math"

	"google.golang.org/protobuf/types/known/timestamppb"

	"github.com/chovy-ai/batonai/daemon/internal/modules/agent/contract"
	v1 "github.com/chovy-ai/batonai/shared/gen/batonai/daemon/v1"
)

func agentInput(input *v1.AgentInput) *contract.Input {
	if input == nil {
		return nil
	}
	out := contract.Input{
		Name: input.Name, Description: input.Description, Avatar: input.Avatar,
		Provider: input.Provider, Instructions: input.Instructions,
		Settings: contract.SettingsPatch{
			Model: input.Model, ReasoningEffort: input.ReasoningEffort,
			ServiceTier: input.ServiceTier, PermissionMode: input.PermissionMode,
		},
	}
	if customEnv := input.GetCustomEnv(); customEnv != nil {
		out.CustomEnv = new(customEnv.GetValues())
	}
	if customArgs := input.GetCustomArgs(); customArgs != nil {
		out.CustomArgs = new(customArgs.GetValues())
	}
	if config := input.GetMcpConfig(); config != nil {
		servers := make(map[string]contract.MCPServer, len(config.GetMcpServers()))
		for name, server := range config.GetMcpServers() {
			servers[name] = contract.MCPServer{
				Command: server.GetCommand(), Args: server.GetArgs(), Env: server.GetEnv(), URL: server.GetUrl(),
			}
		}
		out.MCPConfig = &contract.MCPConfig{Servers: servers}
	}
	if starters := input.GetConversationStarters(); starters != nil {
		value := make([]contract.ConversationStarter, 0, len(starters.GetValues()))
		for _, starter := range starters.GetValues() {
			value = append(value, contract.ConversationStarter{Label: starter.GetLabel(), Prompt: starter.GetPrompt()})
		}
		out.ConversationStarters = &value
	}
	if input.MaxConcurrentTasks != nil {
		value := int(input.GetMaxConcurrentTasks())
		out.MaxConcurrentTasks = &value
	}
	return &out
}

func agentView(value *contract.Agent) *v1.Agent {
	config := &value.Config
	out := &v1.Agent{
		AgentId: value.ID, Name: config.Name, Description: config.Description, Avatar: optionalString(config.Avatar),
		Provider: string(config.Provider), Instructions: config.Instructions, Model: optionalString(config.Settings.Model),
		ReasoningEffort: optionalString(config.Settings.ReasoningEffort), ServiceTier: optionalString(config.Settings.ServiceTier),
		PermissionMode: string(config.Settings.PermissionMode), CustomEnv: config.CustomEnv, CustomArgs: config.CustomArgs,
		DisabledRuntimeSkills: value.DisabledRuntimeSkills,
		MaxConcurrentTasks:    int32(min(max(config.MaxConcurrentTasks, 0), math.MaxInt32)),
		CreatedAt:             timestamppb.New(value.CreatedAt), UpdatedAt: timestamppb.New(value.UpdatedAt),
	}
	if value.ArchivedAt != nil {
		out.ArchivedAt = timestamppb.New(*value.ArchivedAt)
	}
	if config.MCPConfig.Servers != nil {
		out.McpConfig = &v1.McpConfig{McpServers: make(map[string]*v1.McpServer, len(config.MCPConfig.Servers))}
		for name, server := range config.MCPConfig.Servers {
			out.McpConfig.McpServers[name] = &v1.McpServer{
				Command: server.Command, Args: server.Args, Env: server.Env, Url: server.URL,
			}
		}
	}
	out.ConversationStarters = mapSlice(config.ConversationStarters, func(starter *contract.ConversationStarter) *v1.ConversationStarter {
		return &v1.ConversationStarter{Label: starter.Label, Prompt: starter.Prompt}
	})
	for _, link := range value.Skills {
		out.Skills = append(out.Skills, &v1.AgentSkill{SkillId: link.SkillID, Enabled: link.Enabled})
	}
	return out
}

func optionalString(value string) *string {
	if value == "" {
		return nil
	}
	return &value
}

func skillView(value *contract.Skill) *v1.Skill {
	out := &v1.Skill{
		SkillId: value.ID, Name: value.Name, Description: value.Description, Content: value.Content,
		CreatedAt: timestamppb.New(value.CreatedAt), UpdatedAt: timestamppb.New(value.UpdatedAt),
	}
	for _, file := range value.Files {
		out.Files = append(out.Files, &v1.SkillFile{Path: file.Path, Content: file.Content})
	}
	return out
}

func skillUpdate(input *v1.UpdateSkillRequest) contract.SkillUpdate {
	out := contract.SkillUpdate{Name: input.Name, Description: input.Description, Content: input.Content}
	if list := input.GetFiles(); list != nil {
		files := make([]contract.SkillFile, 0, len(list.GetFiles()))
		for _, file := range list.GetFiles() {
			files = append(files, contract.SkillFile{Path: file.GetPath(), Content: file.GetContent()})
		}
		out.Files = &files
	}
	return out
}
