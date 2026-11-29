package storeimpl

import (
	"database/sql"
	"path/filepath"
	"testing"

	"github.com/chovy-ai/batonai/daemon/internal/infra/store/migrations"
	"github.com/chovy-ai/batonai/daemon/internal/shared/store/migrate"
	"github.com/chovy-ai/batonai/daemon/internal/shared/store/sqlite"
)

func TestDelegationUpgradePreservesReportsQueueAndLineage(t *testing.T) {
	t.Parallel()
	db, err := sqlite.Open(t.Context(), filepath.Join(t.TempDir(), "delegation-upgrade.sqlite3"), false)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() {
		if err := db.Close(); err != nil {
			t.Error(err)
		}
	})
	files, err := migrate.Read(migrations.Files)
	if err != nil {
		t.Fatal(err)
	}
	applyDelegationMigration(t, db, files, 0, 29)
	seedLegacyDelegations(t, db)
	applyDelegationMigration(t, db, files, 29, 30)
	checkDelegationMigration(t, db, map[string]int64{
		`SELECT hidden_count FROM agentrun_queue WHERE session_id='parent'`:                  1,
		`SELECT revision FROM agentrun_queue WHERE session_id='parent'`:                      41,
		`SELECT count(*) FROM agentrun_submission WHERE context=''`:                          3,
		`SELECT count(*) FROM pragma_table_info('session') WHERE name='running_delegations'`: 0,
	})
	applyDelegationMigration(t, db, files, 30, 31)
	checkDelegationMigration(t, db, map[string]int64{
		`SELECT count(*) FROM agent_session WHERE id='legacy-agent-chat' AND source='im'`: 1,
	})
	applyDelegationMigration(t, db, files, 31, 32)
	checkBackfilledDelegations(t, db)
	applyDelegationMigration(t, db, files, 32, 33)
	checkDelegationMigration(t, db, map[string]int64{
		`SELECT count(*) FROM pragma_table_info('conversation') WHERE name='parent_conversation_id'`:                            0,
		`SELECT count(*) FROM sqlite_schema WHERE name='conversation_parent'`:                                                   0,
		`SELECT count(*) FROM session WHERE kind='delegation' AND parent_session_id='parent' AND parent_item_id='entry-' || id`: 4,
		`SELECT count(*) FROM session WHERE id='native-child' AND kind='subagent' AND parent_session_id='parent'`:               1,
		`SELECT count(*) FROM conversation WHERE id='parent-conversation' AND queue_count=1`:                                    1,
	})
	version, err := migrate.Version(t.Context(), db)
	if err != nil || version != 33 {
		t.Fatalf("migration version = %d, want 33: %v", version, err)
	}
	// Reopening the already upgraded database must neither duplicate rounds nor bump queues again.
	applyDelegationMigration(t, db, files, version, 33)
	checkBackfilledDelegations(t, db)
}

func applyDelegationMigration(t *testing.T, db *sql.DB, files []migrate.File, from, to int) {
	t.Helper()
	if err := migrate.Apply(t.Context(), db, from, files[:to]); err != nil {
		t.Fatalf("upgrade %d to %d: %v", from, to, err)
	}
}

func seedLegacyDelegations(t *testing.T, db *sql.DB) {
	t.Helper()
	statements := []string{
		`INSERT INTO session(id,owner_kind,owner_id,provider,cwd,permission_mode,kind,create_status,running_delegations,created_at,updated_at)
		 VALUES('parent','agentconversation','parent-conversation','codex','/repo','default','main','ready',4,1,20),
		 ('agent-runtime','agent','legacy-agent-chat','codex','/repo','default','main','ready',0,1,20)`,
		`INSERT INTO session(id,owner_kind,owner_id,provider,cwd,permission_mode,kind,create_status,parent_session_id,parent_item_id,created_at,updated_at)
		 VALUES('reported','agentconversation','reported-conversation','codex','/repo','default','delegation','ready','parent','entry-reported',2,20),
		 ('pending','agentconversation','pending-conversation','claude','/repo','default','delegation','ready','parent','entry-pending',3,21),
		 ('cancelled','agentconversation','cancelled-conversation','codex','/repo','default','delegation','ready','parent','entry-cancelled',4,22),
		 ('unstarted','agentconversation','unstarted-conversation','codex','/repo','default','delegation','ready','parent','entry-unstarted',5,23),
		 ('native-child','agentconversation','parent-conversation','codex','/repo','default','subagent','ready','parent','native-entry',6,24)`,
		`INSERT INTO conversation(id,session_id,kind,title,parent_conversation_id,queue_count,created_at,updated_at)
		 VALUES('parent-conversation','parent','main','Parent',NULL,2,1,20),
		 ('reported-conversation','reported','main','Already delivered','parent-conversation',0,2,20),
		 ('pending-conversation','pending','main','Waiting report','parent-conversation',0,3,21),
		 ('cancelled-conversation','cancelled','main','Cancelled task','parent-conversation',0,4,22),
		 ('unstarted-conversation','unstarted','main','Not started','parent-conversation',0,5,23)`,
		`INSERT INTO agent(id,name,provider,created_at,updated_at) VALUES('agent','Existing agent','codex',1,20)`,
		`INSERT INTO agent_session(id,agent_id,session_id,created_at,updated_at)
		 VALUES('legacy-agent-chat','agent','agent-runtime',1,20)`,
		`INSERT INTO turn(id,session_id,seq,status,error_code,started_at,ended_at)
		 VALUES('reported-first','reported',1,'completed',NULL,2,10),
		 ('reported-later','reported',2,'running',NULL,11,NULL),
		 ('pending-first','pending',1,'completed',NULL,3,12),
		 ('cancelled-first','cancelled',1,'interrupted',202016,4,13)`,
		`INSERT INTO message(id,session_id,turn_id,role,text,steered,submission_id,created_at)
		 VALUES('steer','reported','reported-first','user','Steered',1,'steer-submission',1),
		 ('first-input','reported','reported-first','user','Assigned task',0,'first-submission',2),
		 ('later-input','reported','reported-later','user','User followup',0,'later-submission',11),
		 ('pending-input','pending','pending-first','user','Pending task',0,'pending-submission',3)`,
		`INSERT INTO event(session_id,seq,item_id,type,final,payload,created_at)
		 VALUES('parent',1,'entry-reported','item.completed',1,'{"kind":"delegation","status":"completed"}',10),
		 ('parent',2,'entry-pending','item.completed',1,'{"kind":"delegation","status":"completed"}',12)`,
		`INSERT INTO agentrun_queue(session_id,revision,paused,error_code,error_msg,queued_count)
		 VALUES('parent',41,1,202019,'preserve pause',2),('reported',7,0,NULL,NULL,0)`,
		`INSERT INTO agentrun_submission(id,session_id,position,item,status,created_at)
		 VALUES('visible','parent',1,'{"text":"Keep this user message"}','queued',15),
		 ('old-wake','parent',2,'{"text":"Legacy result","kind":"delegation","child_conversation_id":"pending-conversation"}','queued',16),
		 ('sent-wake','parent',0,'{"text":"Already delivered","kind":"delegation","child_conversation_id":"reported-conversation"}','attached',14)`,
	}
	for i, statement := range statements {
		if _, err := db.ExecContext(t.Context(), statement); err != nil {
			t.Fatalf("legacy fixture statement %d: %v", i, err)
		}
	}
}

func checkBackfilledDelegations(t *testing.T, db *sql.DB) {
	t.Helper()
	checkDelegationMigration(t, db, map[string]int64{
		`SELECT count(*) FROM delegation_task`:  4,
		`SELECT count(*) FROM delegation_round`: 4,
		`SELECT count(*) FROM delegation_task WHERE child_session_id='pending' AND parent_session_id='parent' AND target_kind='provider' AND target_id='claude' AND title='Waiting report' AND created_at=3`: 1,
		`SELECT count(*) FROM delegation_round WHERE child_session_id='reported' AND round=1 AND submission_id='first-submission' AND turn_id='reported-first' AND status='completed' AND reported_at=20`:    1,
		`SELECT count(*) FROM delegation_round WHERE child_session_id='pending' AND turn_id='pending-first' AND submission_id='pending-submission' AND status='completed' AND reported_at IS NULL`:           1,
		`SELECT count(*) FROM delegation_round WHERE child_session_id='cancelled' AND status='cancelled' AND turn_id='cancelled-first'`:                                                                      1,
		`SELECT count(*) FROM delegation_round WHERE child_session_id='unstarted' AND status='queued' AND turn_id IS NULL AND submission_id=''`:                                                              1,
		// Only the undispatched result remains eligible for recovery reporting.
		`SELECT count(*) FROM delegation_round WHERE status='completed' AND reported_at IS NULL`:                                                                                                1,
		`SELECT count(*) FROM delegation_round WHERE continued=0 AND continue_submission_id IS NULL AND wake_submission_id IS NULL`:                                                             4,
		`SELECT count(*) FROM agentrun_submission WHERE id='old-wake' AND status='removed'`:                                                                                                     1,
		`SELECT count(*) FROM agentrun_submission WHERE id='sent-wake' AND status='attached'`:                                                                                                   1,
		`SELECT count(*) FROM agentrun_submission WHERE id='visible' AND status='queued' AND json_extract(item,'$.text')='Keep this user message'`:                                              1,
		`SELECT count(*) FROM agentrun_queue WHERE session_id='parent' AND revision=42 AND queued_count=1 AND hidden_count=0 AND paused=1 AND error_code=202019 AND error_msg='preserve pause'`: 1,
		`SELECT count(*) FROM agentrun_queue WHERE session_id='reported' AND revision=8 AND queued_count=0 AND hidden_count=0`:                                                                  1,
		`SELECT count(*) FROM event WHERE session_id='parent'`:                                                                                                                                  2,
		`SELECT count(*) FROM message WHERE id IN ('steer','first-input','later-input','pending-input')`:                                                                                        4,
	})
}

func checkDelegationMigration(t *testing.T, db *sql.DB, checks map[string]int64) {
	t.Helper()
	for query, want := range checks {
		var got int64
		if err := db.QueryRowContext(t.Context(), query).Scan(&got); err != nil {
			t.Fatalf("query %s: %v", query, err)
		}
		if got != want {
			t.Errorf("%s = %d, want %d", query, got, want)
		}
	}
}
