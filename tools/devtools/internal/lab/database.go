package lab

import (
	"context"
	"database/sql"
	"database/sql/driver"
	"encoding/json"
	"errors"
	"fmt"
	"net/url"
	"os"
	"path/filepath"
	"strings"
	"time"

	"connectrpc.com/connect"
	"modernc.org/sqlite"

	labv1 "github.com/chovy-ai/batonai/shared/gen/batonai/lab/v1"
)

// QueryDatabase reads up to 1000 rows using a restricted read-only SQLite connection.
func (s *Service) QueryDatabase(ctx context.Context, req *connect.Request[labv1.QueryDatabaseRequest]) (*connect.Response[labv1.QueryDatabaseResponse], error) {
	entry, err := s.artifactHome(req.Msg.GetId())
	if err != nil {
		return nil, err
	}
	db, err := readDB(entry.Home, true)
	if err != nil {
		return nil, rpcError(connect.CodeFailedPrecondition, err)
	}
	ctx, cancel := context.WithTimeout(ctx, 5*time.Second)
	defer cancel()
	data, queryErr := query(ctx, db, req.Msg.GetSql())
	if err := errors.Join(queryErr, db.Close()); err != nil {
		return nil, rpcError(connect.CodeInvalidArgument, err)
	}
	return connect.NewResponse(&labv1.QueryDatabaseResponse{Json: data}), nil
}

func readDB(home string, restricted bool) (*sql.DB, error) {
	path := filepath.Join(home, "data", databaseFile)
	info, err := os.Lstat(path)
	if err != nil {
		return nil, fmt.Errorf("inspect instance database: %w", err)
	}
	if !info.Mode().IsRegular() {
		return nil, errors.New("instance database must be a regular file")
	}
	dsn := url.URL{Scheme: "file", Path: path, RawQuery: "mode=ro&_pragma=busy_timeout(5000)"}
	driver := &sqlite.Driver{}
	if restricted {
		dsn.RawQuery += "&_pragma=query_only(1)"
		driver.RegisterConnectionHook(authorizeQuery)
	}
	db := sql.OpenDB(sqliteConnector{driver: driver, dsn: dsn.String()})
	db.SetMaxOpenConns(1)
	return db, nil
}

type sqliteConnector struct {
	driver *sqlite.Driver
	dsn    string
}

func (c sqliteConnector) Driver() driver.Driver { return c.driver }
func (c sqliteConnector) Connect(_ context.Context) (driver.Conn, error) {
	conn, err := c.driver.Open(c.dsn)
	if err != nil {
		return nil, fmt.Errorf("connect to SQLite: %w", err)
	}
	return conn, nil
}

func authorizeQuery(conn sqlite.ExecQuerierContext, _ string) error {
	auth, ok := conn.(sqlite.AuthorizerRegisterer)
	if !ok {
		return errors.New("SQLite connection has no statement authorizer")
	}
	err := auth.RegisterAuthorizer(func(action sqlite.AuthorizerActionCode, _, function, _, _ string) sqlite.AuthorizerReturnCode {
		if action == sqlite.AuthSelect || action == sqlite.AuthRead || action == sqlite.AuthRecursive ||
			(action == sqlite.AuthFunction && !strings.EqualFold(function, "load_extension")) {
			return sqlite.AuthorizerOK
		}
		return sqlite.AuthorizerDeny
	})
	if err != nil {
		return fmt.Errorf("restrict SQLite statements: %w", err)
	}
	return nil
}

func query(ctx context.Context, db *sql.DB, statement string) (_ []byte, err error) {
	rows, err := db.QueryContext(ctx, statement)
	if err != nil {
		return nil, fmt.Errorf("run read-only SQL: %w", err)
	}
	defer func() { err = errors.Join(err, rows.Close()) }()
	columns, err := rows.Columns()
	if err != nil {
		return nil, fmt.Errorf("list query columns: %w", err)
	}
	data := make([][]any, 0)
	const limit = 1000
	for len(data) < limit && rows.Next() {
		row := make([]any, len(columns))
		dest := make([]any, len(columns))
		for i := range row {
			dest[i] = &row[i]
		}
		if err := rows.Scan(dest...); err != nil {
			return nil, fmt.Errorf("read query row: %w", err)
		}
		data = append(data, row)
	}
	truncated := len(data) == limit && rows.Next()
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("iterate read-only results: %w", err)
	}
	result, err := json.Marshal(map[string]any{"columns": columns, "rows": data, "truncated": truncated})
	if err != nil {
		return nil, fmt.Errorf("encode query result: %w", err)
	}
	return result, nil
}

// SaveSnapshot writes a consistent snapshot to the evidence directory.
func (s *Service) SaveSnapshot(ctx context.Context, req *connect.Request[labv1.SaveSnapshotRequest]) (*connect.Response[labv1.SaveSnapshotResponse], error) {
	entry, err := s.artifactHome(req.Msg.GetId())
	if err != nil {
		return nil, err
	}
	if err := snapshot(ctx, entry.Home); err != nil {
		return nil, rpcError(connect.CodeInternal, err)
	}
	return connect.NewResponse(&labv1.SaveSnapshotResponse{File: "snapshot.sqlite3"}), nil
}

func snapshot(ctx context.Context, home string) (err error) {
	dir := filepath.Join(home, "run", "evidence")
	if err := os.MkdirAll(dir, 0o700); err != nil {
		return fmt.Errorf("create evidence directory: %w", err)
	}
	file, err := os.CreateTemp(dir, ".snapshot-")
	if err != nil {
		return fmt.Errorf("reserve snapshot file: %w", err)
	}
	tmp := file.Name()
	defer func() {
		if fileErr := os.Remove(tmp); fileErr != nil && !errors.Is(fileErr, os.ErrNotExist) {
			err = errors.Join(err, fileErr)
		}
	}()
	if err := file.Close(); err != nil {
		return fmt.Errorf("close reserved snapshot file: %w", err)
	}
	db, err := readDB(home, false)
	if err != nil {
		return err
	}
	_, execErr := db.ExecContext(ctx, "VACUUM INTO ?", tmp)
	if err := errors.Join(execErr, db.Close()); err != nil {
		return fmt.Errorf("snapshot committed SQLite contents: %w", err)
	}
	if err := os.Rename(tmp, filepath.Join(dir, "snapshot.sqlite3")); err != nil {
		return fmt.Errorf("publish database snapshot: %w", err)
	}
	return nil
}
