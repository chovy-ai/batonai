package contract

import "context"

// CreationInput describes the session being created, or the session whose native session is
// being opened.
type CreationInput struct {
	Kind     Kind
	AgentID  string
	Provider Provider
}

// CreationResult decides the session's agent_id and the Home of a newly opened native session.
type CreationResult struct {
	AgentID string
	Home    string
}

// CreationHook runs inside the create transaction, and again whenever a native session is opened
// (to get Home). It only reads. With no hook registered the input AgentID is used and Home is "".
type CreationHook func(ctx context.Context, in CreationInput) (CreationResult, error)

// TurnTrigger is why a queued submission is being dispatched.
type TurnTrigger string

// Dispatch triggers.
const (
	TriggerSubmit   TurnTrigger = "submit"   // dispatched by its own submission
	TriggerNext     TurnTrigger = "next"     // the previous turn completed
	TriggerPriority TurnTrigger = "priority" // selected by send_now
	TriggerResume   TurnTrigger = "resume"   // continues detached interactions; never held
)

// TurnSlot fixes the merge order of turn sources, whatever the registration order.
type TurnSlot int

// Turn source slots, merged in this order.
const (
	SlotDefinition TurnSlot = iota // agent: instructions, skills, MCP servers of the definition
	SlotMemory                     // memory: reminder context and memory tools
	SlotDelegation                 // delegation: tools and @-target context
	slotCount
)

// TurnSlots lists every slot in merge order.
func TurnSlots() []TurnSlot { return []TurnSlot{SlotDefinition, SlotMemory, SlotDelegation} }

// Valid reports whether s is a defined slot.
func (s TurnSlot) Valid() bool { return s >= SlotDefinition && s < slotCount }

// TurnSource contributes to a turn inside the provider-callback or dispatch write transaction. It
// only reads and must not return recoverable errors: an error pauses the session's queue.
type TurnSource func(ctx context.Context, in TurnInput) (TurnPart, error)

// TurnInput is the authoritative state given to every TurnSource; a source must not read the
// session again. Submission is the dispatched queue item and Item its decoded content (with the
// raw Mentions). Compact marks a compaction turn, which has no submission.
type TurnInput struct {
	Session    Session
	FirstTurn  bool
	Submission Submission
	Item       SubmitItem
	Trigger    TurnTrigger
	Compact    bool
}

// TurnPart is one source's contribution. Hold keeps the submission queued (ignored for
// TriggerResume). Context is provider-only text. AfterCommit runs after the turn's transaction
// commits.
type TurnPart struct {
	Hold        bool
	Context     string
	Launch      LaunchPart
	AfterCommit func()
}

// LaunchPart is one source's launch configuration. Instructions of the slots are joined with a
// blank line, lists are appended, and on an Env key collision the later slot wins.
type LaunchPart struct {
	Instructions          string
	Skills                []Skill
	DisabledRuntimeSkills []string
	MCPServers            []MCPServer
	Tools                 []LaunchTool
	Env                   map[string]string
	Args                  []string
}

// LaunchTool is a daemon-owned tool server: this module runs the daemon executable with Args and
// the session's endpoint, certificate fingerprint, session ID and token, and auto-approves Tools
// (full tool names).
type LaunchTool struct {
	Name  string
	Args  []string
	Tools []string
}

// Environment variables given to every daemon-owned tool server.
const (
	ToolEnvEndpoint = "BATONAI_ENDPOINT"
	ToolEnvCert     = "BATONAI_CERT_SHA256"
	ToolEnvSession  = "BATONAI_SESSION"
	ToolEnvToken    = "BATONAI_TOKEN"
)
