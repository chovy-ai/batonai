package agentrunimpl

import (
	"path/filepath"
	"testing"

	"github.com/chovy-ai/batonai/daemon/internal/infra/store/migrations"
	"github.com/chovy-ai/batonai/daemon/internal/shared/store/migrate"
	"github.com/chovy-ai/batonai/daemon/internal/shared/store/sqlite"
)

func TestQueueMigrationPreservesRevisionAndHistory(t *testing.T) {
	t.Parallel()
	database, err := sqlite.Open(t.Context(), filepath.Join(t.TempDir(), "before.sqlite3"), false)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() {
		if err := database.Close(); err != nil {
			t.Error(err)
		}
	})
	files, err := migrate.Read(migrations.Files)
	if err != nil {
		t.Fatal(err)
	}
	if err := migrate.Apply(t.Context(), database, 0, files[:28]); err != nil {
		t.Fatal(err)
	}
	fixture := []string{
		`INSERT INTO file(id,sha256,path,name,mime_type,size,created_at) VALUES('file','digest','/file','image','image/png',1,1)`,
		`INSERT INTO file_ref(file_id,owner_kind,owner_id,created_at) VALUES('file','agentconversation','conversation',1),('file','session','session',1)`,
		`INSERT INTO session(id,owner_kind,owner_id,provider,cwd,permission_mode,kind,create_status,created_at,updated_at) VALUES('session','agentconversation','conversation','codex','/repo','default','main','ready',1,1)`,
		`INSERT INTO conversation(id,session_id,kind,queue_revision,queue_count,queue_paused,created_at,updated_at) VALUES('conversation','session','main',41,1,1,1,1)`,
		`INSERT INTO submission(id,conversation_id,position,item,status,created_at,client_request_id) VALUES('old','conversation',41,'{"text":"lost waiting"}','queued',1,'old-request')`,
		`INSERT INTO turn(id,session_id,seq,status,started_at) VALUES('turn','session',1,'completed',1)`,
		`INSERT INTO message(id,session_id,turn_id,role,text,paths,steered,submission_id,kind,created_at) VALUES('message','session','turn','user','history','[]',0,'sent','',1)`,
		`INSERT INTO event(session_id,seq,type,final,payload,created_at) VALUES('session',1,'queue.updated',1,'{"revision":41}',1)`,
	}
	for _, statement := range fixture {
		if _, err := database.ExecContext(t.Context(), statement); err != nil {
			t.Fatal(err)
		}
	}
	if err := migrate.Apply(t.Context(), database, 28, files[:29]); err != nil {
		t.Fatal(err)
	}
	checks := map[string]int64{
		`SELECT count(*) FROM file_ref WHERE owner_kind='agentconversation'`:                        0,
		`SELECT count(*) FROM file_ref WHERE owner_kind='session' AND owner_id='session'`:           1,
		`SELECT count(*) FROM sqlite_schema WHERE name IN ('agentrun_queue','agentrun_submission')`: 2,
		`SELECT revision FROM agentrun_queue WHERE session_id='session'`:                            41,
		`SELECT paused+queued_count FROM agentrun_queue WHERE session_id='session'`:                 0,
		`SELECT count(*) FROM agentrun_submission`:                                                  0,
		`SELECT count(*) FROM sqlite_schema WHERE name='submission'`:                                0,
		`SELECT count(*) FROM pragma_table_info('conversation') WHERE name IN ('queue_revision','queue_paused','queue_error_code','queue_error_msg','queue_priority_target','queue_priority_turn','queue_priority_ready','queue_priority_resume')`: 0,
		`SELECT count(*) FROM conversation WHERE id='conversation' AND queue_count=0`: 1,
		`SELECT count(*) FROM message WHERE text='history'`:                           1,
		`SELECT count(*) FROM event WHERE payload='{"revision":41}'`:                  1,
	}
	for query, want := range checks {
		var got int64
		if err := database.QueryRowContext(t.Context(), query).Scan(&got); err != nil {
			t.Fatal(err)
		}
		if got != want {
			t.Fatalf("%s = %d want %d", query, got, want)
		}
	}
}
