# Agents, skills, memory and sessions

`DefinitionService` exposes user-created definitions. An agent uses a provider, settings, instructions, skills and one optional avatar. The definition remains readable after archiving. `ListAgents` selects either active or archived definitions. An uploaded avatar is retained under the agent ID in the same transaction that saves the definition. Updating or clearing the avatar replaces the reference in that transaction.

Conversation starters pair a label and prompt. A supplied list replaces the previous list, with up to three entries. Labels allow 1–80 characters and prompts allow 1–4000 characters. Both reject whitespace-only input. Invalid starters return `206023`; invalid agent descriptions return `206024`.

`SkillService` creates an empty skill body, updates the body and supporting files, and manages runtime skill discovery; `DefinitionService` manages the agent's skill attachments and disabled runtime skills. Existing attachments keep their enabled state when the caller replaces the attachment list. Deleting a skill cascades to its files and attachments. `ListSkills` returns the agents using each skill. `GetSkill` returns the supporting files.

Internal launch skill loading reads enabled attachments, skill bodies and files from one SQLite snapshot. Agent sessions use that result on each send. Runtime skill discovery delegates to `infra/agentrun`; saving an agent uses the same infra contract to validate custom launch arguments and environment variables.

`SessionService` creates lazy sessions. A session keeps its original provider and its own settings. Each send uses the agent's current instructions, skills and MCP configuration. The first accepted turn supplies the default title. The session and its runtime record are written or deleted in one transaction. Provider callbacks and startup recovery publish committed events and session list changes.

`MemoryService` manages the agent's Markdown entries and trash. Reads of active and trashed entries return the full Markdown document. `WriteMemoryDocument` edits an existing entry using its YAML title, description and Markdown body. The daemon sets source and timestamps. A supplied version must match the current entry for the write to succeed. Omitting the version overwrites the existing entry. `GetMemoryIndex` returns the complete current `MEMORY.md` and its absolute directory. Each session freezes the same index format on its first send, keeping only the newest entries that fit within 8 KB, and advances its told state only after a send commits. The memory tool route uses a signed session token. The tool's agent is derived from the session and deleting the session revokes access.

Database writes participate in an existing store transaction. Memory writes are serialized by agent. Business failures return a registered status and trace ID.
