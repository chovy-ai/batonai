# Agents, skills, memory and sessions

`AgentService` exposes user-created definitions. An agent uses a provider, settings, instructions, skills and one optional avatar. The definition remains readable after archiving. `ListAgents` selects either active or archived definitions. An uploaded avatar is retained under the agent ID in the same transaction that saves the definition. Updating or clearing the avatar replaces the reference in that transaction.

Conversation starters pair a label and prompt. A supplied list replaces the previous list, with up to three entries. Labels allow 1–80 characters and prompts allow 1–4000 characters. Both reject whitespace-only input. Invalid starters return `206023`; invalid agent descriptions return `206024`.

`SkillService` creates an empty skill body, updates the body and supporting files, and manages the agent's skill attachments and disabled runtime skills. Existing attachments keep their enabled state when the caller replaces the attachment list. Deleting a skill cascades to its files and attachments. `ListSkills` returns the agents using each skill. `GetSkill` returns the supporting files.

`SkillsForLaunch` reads enabled attachments, skill bodies and files from one SQLite snapshot. Agent sessions use that result on each send. Runtime skill discovery delegates to `platform/agentrun`; saving an agent uses the same platform contract to validate custom launch arguments and environment variables.

`AgentSessionService` creates lazy sessions. A session keeps its original provider and its own settings. Each send uses the agent's current instructions, skills and MCP configuration. The first accepted turn supplies the default title. The session and its runtime record are written or deleted in one transaction. Provider callbacks and startup recovery publish committed events and session list changes.

`AgentMemoryService` manages the agent's Markdown entries and trash. Updates can carry the last observed timestamp for conflict detection. Each session freezes its first memory index and advances its told state only after a send commits. The memory tool route uses a signed session token. The tool's agent is derived from the session and deleting the session revokes access.

Database writes participate in an existing store transaction. Memory writes are serialized by agent. Business failures return a registered status and trace ID.
