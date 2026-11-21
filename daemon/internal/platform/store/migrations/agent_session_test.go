package migrations

import (
	"database/sql"
	_ "embed"
	"path/filepath"
	"testing"

	"github.com/chovy-ai/batonai/daemon/internal/infra/store/migrate"
	"github.com/chovy-ai/batonai/daemon/internal/infra/store/sqlite"
)

//go:embed pending/0004_agent_session.sql
var agentSessionSQL string

func TestAgentSessionUpgrade(t *testing.T) {
	t.Parallel()
	ctx := t.Context()
	db, err := sqlite.Open(ctx, filepath.Join(t.TempDir(), "upgrade.db"), false)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() {
		if err := db.Close(); err != nil {
			t.Error(err)
		}
	})
	files, err := migrate.Read(Files)
	if err != nil {
		t.Fatal(err)
	}
	if err := migrate.Apply(ctx, db, 0, files[:3]); err != nil {
		t.Fatal(err)
	}
	const seed = `
INSERT INTO conversation (id, kind, source_conversation_id, provider, native_ref, session_id, cwd,
  permission_mode, create_status, side_instructions, active_turn_id, last_seq, queue_paused, queue_error_code,
  queue_error_msg, queue_count, list_seq, pending_interactions, created_at, updated_at)
VALUES
  ('c','main',NULL,'scripted','native','handle','/work','default','ready','instructions','t2',5,1,201041,'old',1,7,1,1,2),
  ('child','fork','c','scripted',NULL,NULL,'/work','default','ready',NULL,NULL,0,0,NULL,NULL,0,8,0,2,2);
UPDATE conversation_list_counter SET last_seq = 8;
INSERT INTO turn (id, conversation_id, seq, status, error_code, error_msg, started_at)
VALUES ('t1','c',1,'failed',201031,'old',1), ('t2','c',2,'running',NULL,NULL,2),
       ('t3','c',3,'interrupted',201032,'old',2);
INSERT INTO message (id, conversation_id, turn_id, role, text, created_at)
VALUES ('m','c','t1','user','input',1), ('a','c','t1','assistant','reply',2);
INSERT INTO submission (id, conversation_id, position, item, status, message_id, reserved_for_conversation_id, created_at)
VALUES ('s','c',1,'{}','attached','m',NULL,1), ('q','c',2,'{}','queued',NULL,'child',2);
INSERT INTO file (id, sha256, path, name, mime_type, size, created_at)
VALUES ('input','input','input','input','image/png',1,1), ('output','output','output','output','image/png',1,2);
INSERT INTO file_ref (file_id, owner_kind, owner_id, created_at)
VALUES ('input','agentconversation','c',1), ('output','agentconversation','c',2);
INSERT INTO message_file (message_id, file_id, name, mime_type, size, position)
VALUES ('m','input','input','image/png',1,0);
INSERT INTO event (conversation_id, seq, turn_id, type, payload, created_at)
VALUES ('c',1,'t1','turn.completed','{"reason":{"code":201031,"msg":"old"}}',1),
       ('c',2,'t1','item.started','{"kind":"image","file_id":"output"}',2),
       ('c',3,'t1','item.completed','{"kind":"image","file_id":"output"}',2),
       ('c',4,NULL,'queue.updated','{"reason":{"code":201041,"msg":"old"},"revision":1}',2),
       ('c',5,'t3','turn.completed','{"reason":{"code":201032,"msg":"old"}}',2);
INSERT INTO interaction (id, conversation_id, turn_id, kind, payload, status, created_at)
VALUES ('i','c','t2','question','{}','pending',2);
`
	if _, err := db.ExecContext(ctx, seed); err != nil {
		t.Fatal(err)
	}
	if err := migrate.Apply(ctx, db, 3, append(files[:3:3], migrate.File{Version: 4, SQL: agentSessionSQL})); err != nil {
		t.Fatal(err)
	}
	for _, check := range []struct {
		query string
		want  int
	}{
		{"SELECT count(*) FROM pragma_foreign_key_check", 0},
		{"SELECT count(*) FROM session", 2},
		{"SELECT count(*) FROM conversation", 2},
		{"SELECT count(*) FROM turn", 3},
		{"SELECT count(*) FROM message", 2},
		{"SELECT count(*) FROM message_file", 1},
		{"SELECT count(*) FROM event", 5},
		{"SELECT count(*) FROM interaction", 1},
		{"SELECT count(*) FROM submission", 2},
		{"SELECT count(*) FROM file_ref", 4},
		{"SELECT last_seq FROM conversation_list_counter", 8},
		{"SELECT count(*) FROM session WHERE id = 'c' AND owner_kind = 'agentconversation' AND owner_id = 'c' AND handle = 'handle' AND instructions = 'instructions' AND active_turn_id = 't2' AND last_seq = 5 AND pending_interactions = 1", 1},
		{"SELECT count(*) FROM session WHERE id = 'child' AND source_session_id = 'c'", 1},
		{"SELECT count(*) FROM conversation WHERE id = 'c' AND session_id = 'c' AND list_seq = 7 AND queue_error_code = 202014 AND queue_error_msg = 'daemon restarted'", 1},
		{"SELECT count(*) FROM submission WHERE id = 'q' AND reserved_for_conversation_id = 'child'", 1},
		{"SELECT count(*) FROM message WHERE session_id = 'c' AND ((id = 'm' AND submission_id = 's') OR (id = 'a' AND submission_id = ''))", 2},
		{"SELECT count(*) FROM turn WHERE (error_code = 202012 AND error_msg = 'concurrent agent turn limit reached') OR (error_code = 202013 AND error_msg = 'turn was interrupted')", 2},
		{"SELECT count(*) FROM event WHERE (json_extract(payload, '$.reason.code') = 202012 AND json_extract(payload, '$.reason.msg') = 'concurrent agent turn limit reached') OR (json_extract(payload, '$.reason.code') = 202013 AND json_extract(payload, '$.reason.msg') = 'turn was interrupted') OR (json_extract(payload, '$.reason.code') = 202014 AND json_extract(payload, '$.reason.msg') = 'daemon restarted')", 3},
		{"SELECT count(*) FROM file_ref WHERE owner_kind = 'session' AND owner_id = 'c' AND file_id IN ('input','output')", 2},
	} {
		checkMigrationCount(t, db, check.query, check.want)
	}
}

func checkMigrationCount(t *testing.T, db *sql.DB, query string, want int) {
	t.Helper()
	var got int
	if err := db.QueryRowContext(t.Context(), query).Scan(&got); err != nil {
		t.Fatalf("%s: %v", query, err)
	}
	if got != want {
		t.Errorf("%s: got %d, want %d", query, got, want)
	}
}
