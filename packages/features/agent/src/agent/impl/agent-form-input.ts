import type { McpServer } from '@batonai/data-service';
import { agentCoreMessages } from './i18n';

export function environmentEntries(rows: readonly { key: string; value: string }[]) {
  const entries = new Map<string, string>();
  for (const { key, value } of rows) {
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(key) || entries.has(key)) {
      return agentCoreMessages.t('errorInvalidEnvKey');
    }
    entries.set(key, value);
  }
  return Object.fromEntries(entries);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function strings(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item: unknown) => typeof item === 'string');
}

function environment(value: unknown): value is Record<string, string> {
  return isRecord(value) && Object.values(value).every((item) => typeof item === 'string');
}

export function parseMcpServer(json: string): { server: McpServer } | { error: string } {
  const invalid = { error: agentCoreMessages.t('errorInvalidMcpJson') };
  try {
    const config: unknown = JSON.parse(json);
    if (
      !isRecord(config) ||
      Object.keys(config).some((key) => !['command', 'args', 'env', 'url'].includes(key))
    ) {
      return invalid;
    }
    const { command = '', args = [], env = {}, url = '' } = config;
    if (
      typeof command !== 'string' ||
      !strings(args) ||
      !environment(env) ||
      typeof url !== 'string'
    ) {
      return invalid;
    }
    if (url && (command || args.length || Object.keys(env).length)) {
      return { error: agentCoreMessages.t('errorMcpSingleTransport') };
    }
    return { server: { command, args, env, url } };
  } catch {
    return invalid;
  }
}
