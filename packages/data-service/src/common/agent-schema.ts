import { z } from 'zod';
import { agentProvider, stringMap, timestamp } from './agent-response';

const string = z.string();
const strings = z.array(string);
const starters = z.array(z.object({ label: string, prompt: string }));
const mcpConfig = z.object({
  mcpServers: z.record(
    string,
    z.object({ command: string, args: strings, env: stringMap, url: string }),
  ),
});

const agentInput = z.object({
  name: string,
  description: string,
  avatar: string.optional(),
  provider: agentProvider,
  instructions: string,
  model: string.optional(),
  reasoningEffort: string.optional(),
  serviceTier: string.optional(),
  permissionMode: string,
  customEnv: stringMap,
  customArgs: strings,
  mcpConfig: mcpConfig.optional(),
  conversationStarters: starters,
});

export const agentInputSchema = agentInput.partial();
export const agentSchema = agentInput.extend({
  agentId: string.min(1),
  disabledRuntimeSkills: strings,
  archivedAt: timestamp.optional(),
  createdAt: timestamp,
  updatedAt: timestamp,
  skills: z.array(z.object({ skillId: string.min(1), enabled: z.boolean() })),
});
