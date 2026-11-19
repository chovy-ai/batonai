package main

import (
	"os"
	"path/filepath"
	"testing"

	labv1 "github.com/chovy-ai/batonai/shared/gen/batonai/lab/v1"
)

func TestAbsolutePathsResolveAgainstBatonctlDirectory(t *testing.T) {
	t.Parallel()
	wd, err := os.Getwd()
	if err != nil {
		t.Fatal(err)
	}
	request := &labv1.CreateInstanceRequest{DaemonPath: "bin/daemon", Home: "home", Snapshot: "../backup.sqlite3"}
	if err := absolutePaths(request); err != nil {
		t.Fatal(err)
	}
	for _, pair := range [][2]string{
		{request.GetDaemonPath(), filepath.Join(wd, "bin", "daemon")},
		{request.GetHome(), filepath.Join(wd, "home")},
		{request.GetSnapshot(), filepath.Join(filepath.Dir(wd), "backup.sqlite3")},
	} {
		if pair[0] != pair[1] {
			t.Errorf("resolved %q, want %q", pair[0], pair[1])
		}
	}
	empty := &labv1.CreateInstanceRequest{DaemonPath: "/opt/daemon"}
	if err := absolutePaths(empty); err != nil || empty.GetHome() != "" || empty.GetSnapshot() != "" || empty.GetDaemonPath() != "/opt/daemon" {
		t.Fatalf("absent paths must stay absent: %+v %v", empty, err)
	}
}
