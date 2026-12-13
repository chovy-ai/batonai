package conversation

import "github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/contract"

// The engine implements every service of the module's contract.
var (
	_ contract.ConversationService = (*Engine)(nil)
	_ contract.QueueService        = (*Engine)(nil)
	_ contract.Sessions            = (*Engine)(nil)
)
