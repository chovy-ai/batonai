# Agent conversations

A conversation stores provider settings, turns, messages, interactions, submissions, and the events that describe their changes. A native reference survives daemon restarts. A session ID refers to an active instance of the agent platform service.

`Submit` admits content in a write transaction. When the queue can run, that transaction creates the turn and user message and attaches the submission. Delivery runs through `platform/asyncjobqueue` after commit under the conversation topic key. Provider callbacks use the same write transactions and publish only committed changes.

Every conversation event has its own sequence. The list sequence tracks summary changes and deletions across all conversations. `GetConversation`, `ListTurns`, and `ListEvents` each use a read transaction. Completed turns include final events and the current state of their interactions.

The `conversations` topic publishes `conversation.summaries` and `conversation.deleted`. A `conversation/<id>` topic publishes `conversation.events`. Oversize event batches carry the latest sequence for Connect catch-up. The same event payload is stored in the database and returned by Connect. See the [wire samples](../../../../samples/agent-conversation).
