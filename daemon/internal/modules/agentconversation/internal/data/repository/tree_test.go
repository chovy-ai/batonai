package repository

import (
	"context"
	"errors"
	"slices"
	"testing"

	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/contract"
	db "github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/internal/data/persistence"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/internal/data/runtime"
	"github.com/chovy-ai/batonai/shared/errs"
)

func (h *harness) itemRow(sessionID, itemID string) db.SessionItem {
	h.t.Helper()
	row, err := h.q().GetItem(h.t.Context(), db.GetItemParams{SessionID: sessionID, ItemID: itemID})
	if err != nil {
		h.t.Fatal(err)
	}
	return row
}

func childInput(id, parent, root string) *contract.ChildInput {
	return &contract.ChildInput{
		ID: id, ParentSessionID: parent, RootSessionID: root, AgentID: "worker",
		Provider: contract.ProviderScripted, Cwd: "/work/child", Title: "Review",
	}
}

func TestCreateChildUnderDepthOneParent(t *testing.T) {
	t.Parallel()
	h := newHarness(t, 10)
	root := h.mainSession()
	parent := h.insertSession(root, root)
	if _, err := h.engine.CreateChild(t.Context(), childInput("child-1", parent, root)); !errors.Is(err, contract.ErrNoRunningTurn) {
		t.Fatalf("create child without a running parent turn = %v", err)
	}
	running := h.start(parent, "delegate")
	if _, err := h.engine.CreateChild(t.Context(), childInput("child-1", parent, parent)); !errors.Is(err, errs.ErrInvalidArgument) {
		t.Fatalf("create child with the wrong root = %v", err)
	}
	child, err := h.engine.CreateChild(t.Context(), childInput("child-1", parent, root))
	if err != nil || child.SessionID != "child-1" || child.ParentItemID == "" {
		t.Fatalf("create child = %+v, %v", child, err)
	}
	row := h.session("child-1")
	if row.TitleState != contract.TitleManual || row.Title != "Review" || row.ParentItemID.String != child.ParentItemID ||
		row.AgentID.String != "worker" || row.Cwd != "/work/child" {
		t.Fatalf("child row = %+v", row)
	}
	entry := h.itemRow(parent, child.ParentItemID)
	if entry.TurnID != running || entry.Kind != string(contract.ItemDelegation) {
		t.Fatalf("delegation entry = %+v", entry)
	}
	state, err := h.engine.State(t.Context(), "child-1")
	if err != nil || state.Depth != 2 || state.RootSessionID != root || state.Running {
		t.Fatalf("child state = %+v, %v", state, err)
	}
	second, err := h.engine.AddChildEntry(t.Context(), parent, "child-1")
	if err != nil || second == "" || second == child.ParentItemID {
		t.Fatalf("add child entry = %q, %v", second, err)
	}
	if again := h.itemRow(parent, second); again.TurnID != running || again.Payload == entry.Payload {
		t.Fatalf("re-dispatch entry = %+v", again)
	}
	if _, err := h.engine.AddChildEntry(t.Context(), root, "child-1"); !errors.Is(err, contract.ErrNoRunningTurn) {
		t.Fatalf("add entry to an idle parent = %v", err)
	}
	other := h.insertSession(root, root)
	h.start(other, "other")
	if _, err := h.engine.AddChildEntry(t.Context(), other, "child-1"); !errors.Is(err, contract.ErrDelegationNotFound) {
		t.Fatalf("add entry under another parent = %v", err)
	}
	if err := h.engine.InterruptTurn(t.Context(), parent, running); err != nil {
		t.Fatal(err)
	}
	if _, err := h.engine.CreateChild(t.Context(), childInput("child-2", parent, root)); !errors.Is(err, contract.ErrNoRunningTurn) {
		t.Fatalf("create child under an interrupt request = %v", err)
	}
}

func TestSessionReads(t *testing.T) {
	t.Parallel()
	h := newHarness(t, 10)
	root := h.mainSession()
	first := h.insertSession(root, root)
	second := h.insertSession(root, root)
	h.exec(`UPDATE session SET cwd = '/a' WHERE id = ?`, first)
	h.exec(`UPDATE session SET cwd = '/b', created_at = created_at + 1 WHERE id = ?`, second)
	many, err := h.engine.GetMany(t.Context(), []string{second, "missing", root, second})
	if err != nil || len(many) != 2 || many[0].ID != second || many[1].ID != root {
		t.Fatalf("get many = %+v, %v", many, err)
	}
	children, err := h.engine.ChildSessions(t.Context(), root)
	if err != nil || len(children) != 2 || children[0].ID != first || children[1].Depth != 1 {
		t.Fatalf("child sessions = %+v, %v", children, err)
	}
	cwds, err := h.engine.RecentChildCwds(t.Context(), 5)
	if err != nil || !slices.Equal(cwds, []string{"/b", "/a"}) {
		t.Fatalf("recent child cwds = %v, %v", cwds, err)
	}
	if _, err := h.engine.RecentChildCwds(t.Context(), 0); !errors.Is(err, errs.ErrInvalidArgument) {
		t.Fatalf("recent child cwds without a limit = %v", err)
	}
	if _, err := h.engine.Get(t.Context(), "missing"); !errors.Is(err, contract.ErrNotFound) {
		t.Fatalf("get a missing session = %v", err)
	}
}

func TestDeleteCascadeRunsHooksAndReleasesFiles(t *testing.T) {
	t.Parallel()
	h := newHarness(t, 10)
	root := h.mainSession()
	child := h.insertSession(root, root)
	grandchild := h.insertSession(child, root)
	h.start(grandchild, "work")
	var seen []string
	h.engine.BeforeDelete(func(_ context.Context, s contract.Session) error {
		seen = append(seen, "first:"+s.ID)
		return nil
	})
	h.engine.BeforeDelete(func(_ context.Context, s contract.Session) error {
		if s.ID == grandchild && s.RunningTurnID == "" {
			return errors.New("hook did not see the session before the delete")
		}
		seen = append(seen, "second:"+s.ID)
		return nil
	})
	if err := h.engine.DeleteChild(t.Context(), root); !errors.Is(err, contract.ErrDelegationNotFound) {
		t.Fatalf("delete a main session as a child = %v", err)
	}
	if err := h.engine.DeleteChild(t.Context(), "missing"); !errors.Is(err, contract.ErrDelegationNotFound) {
		t.Fatalf("delete a missing child = %v", err)
	}
	if len(seen) != 0 {
		t.Fatalf("hooks ran for a refused delete: %v", seen)
	}
	if err := h.engine.DeleteConversation(t.Context(), root); err != nil {
		t.Fatal(err)
	}
	want := []string{"first:" + root, "second:" + root, "first:" + child, "second:" + child, "first:" + grandchild, "second:" + grandchild}
	if !slices.Equal(seen, want) {
		t.Fatalf("hook order = %v", seen)
	}
	released := h.files.releasedOwners()
	for _, id := range []string{root, child, grandchild} {
		owner := runtime.FileOwner(id)
		if !slices.Contains(released, owner.Kind+"/"+owner.ID) {
			t.Fatalf("files of %s not released: %v", id, released)
		}
	}
	for _, id := range []string{root, child, grandchild} {
		if _, err := h.engine.Get(t.Context(), id); !errors.Is(err, contract.ErrNotFound) {
			t.Fatalf("session %s survived the delete: %v", id, err)
		}
	}
	if len(h.agents.closed) != 1 {
		t.Fatalf("closed provider sessions = %v", h.agents.closed)
	}
}

func TestDeleteChildKeepsParent(t *testing.T) {
	t.Parallel()
	h := newHarness(t, 10)
	root := h.mainSession()
	child := h.insertSession(root, root)
	if err := h.engine.DeleteChild(t.Context(), child); err != nil {
		t.Fatal(err)
	}
	if _, err := h.engine.Get(t.Context(), root); err != nil {
		t.Fatalf("parent after deleting the child: %v", err)
	}
	if _, err := h.engine.Get(t.Context(), child); !errors.Is(err, contract.ErrNotFound) {
		t.Fatalf("deleted child = %v", err)
	}
}

func TestDispatchHeldRetriesAgentSessions(t *testing.T) {
	t.Parallel()
	h := newHarness(t, 10)
	root := h.mainSession()
	child := h.insertSession(root, root)
	h.exec(`UPDATE session SET agent_id = 'worker' WHERE id = ?`, child)
	// Preparation holds the submission while the root is archived; restoring the root behind the
	// module's back leaves it queued until DispatchHeld.
	h.exec(`UPDATE session SET archived = 1 WHERE id = ?`, root)
	if out, err := h.engine.Send(t.Context(), child, &contract.SendInput{Text: "held", Kind: contract.MessageKindDelegation}); err != nil || out.TurnID != "" {
		t.Fatalf("send while held = %+v, %v", out, err)
	}
	h.drain()
	h.exec(`UPDATE session SET archived = 0 WHERE id = ?`, root)
	if err := h.engine.DispatchHeld(t.Context(), ""); !errors.Is(err, errs.ErrInvalidArgument) {
		t.Fatalf("dispatch without an agent = %v", err)
	}
	if err := h.engine.DispatchHeld(t.Context(), "worker"); err != nil {
		t.Fatal(err)
	}
	h.drain()
	if h.agents.sendCount() != 1 || h.agents.lastSend().in.Text != "held" {
		t.Fatalf("held submission not dispatched: %d sends", h.agents.sendCount())
	}
}

func TestVerifyToken(t *testing.T) {
	t.Parallel()
	h := newHarness(t, 10)
	root := h.mainSession()
	child := h.insertSession(root, root)
	h.exec(`UPDATE session SET agent_id = 'worker' WHERE id = ?`, child)
	token := fakeCredentials{}.Sign(contract.TokenSubject(child))
	identity, err := h.engine.VerifyToken(t.Context(), child, token)
	if err != nil || identity.SessionID != child || identity.Kind != contract.KindDelegation || identity.AgentID != "worker" {
		t.Fatalf("verify token = %+v, %v", identity, err)
	}
	if _, err := h.engine.VerifyToken(t.Context(), root, token); !errors.Is(err, contract.ErrInvalidSessionToken) {
		t.Fatalf("token of another session = %v", err)
	}
	if _, err := h.engine.VerifyToken(t.Context(), child, ""); !errors.Is(err, contract.ErrInvalidSessionToken) {
		t.Fatalf("empty token = %v", err)
	}
	if err := h.engine.DeleteChild(t.Context(), child); err != nil {
		t.Fatal(err)
	}
	if _, err := h.engine.VerifyToken(t.Context(), child, token); !errors.Is(err, contract.ErrInvalidSessionToken) {
		t.Fatalf("token of a deleted session = %v", err)
	}
}
