package lab

import (
	"log/slog"
	"path/filepath"
	"strconv"
	"testing"
)

func TestOldRegistryRecordIsInvalid(t *testing.T) {
	t.Parallel()
	root := t.TempDir()
	service := New(root, slog.New(slog.DiscardHandler))
	home := filepath.Join(root, "instances", "fixture")
	old := []byte(`{"ID":"fixture","Home":` + strconv.Quote(home) + `,"State":"stopped","Owned":true}`)
	if err := service.loadRecord("fixture", old); err == nil {
		t.Fatal("accepted a legacy registry record")
	}
}
