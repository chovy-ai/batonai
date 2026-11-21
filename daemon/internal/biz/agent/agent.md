# Agents and skills

`AgentService` exposes user-created definitions. An agent uses a provider, settings, instructions, skills and one optional avatar. The definition remains readable after archiving. `ListAgents` selects either active or archived definitions. An uploaded avatar is retained under the agent ID in the same transaction that saves the definition. Updating or clearing the avatar replaces the reference in that transaction.

`SkillService` creates an empty skill body, updates the body and supporting files, and manages the agent's skill attachments and disabled runtime skills. Existing attachments keep their enabled state when the caller replaces the attachment list. Deleting a skill cascades to its files and attachments. `ListSkills` returns the agents using each skill. `GetSkill` returns the supporting files.

`SkillsForLaunch` reads enabled attachments, skill bodies and files from one SQLite snapshot. Agent sessions will use that result on each send. Runtime skill discovery delegates to `platform/agentrun`; saving an agent uses the same platform contract to validate custom launch arguments and environment variables.

Writes are safe to call concurrently and participate in an existing store transaction. Business failures return the registered status and a trace ID. The Connect handlers are registered under the daemon's existing authenticated routes.
