package main

import (
	"bufio"
	"bytes"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"os"
	"os/exec"
	"path/filepath"
	"testing"
	"time"
)

func TestDaemonLifecycle(t *testing.T) {
	binary := filepath.Join(t.TempDir(), "daemon")
	build := exec.Command("go", "build", "-o", binary, ".")
	if output, err := build.CombinedOutput(); err != nil {
		t.Fatalf("build: %v: %s", err, output)
	}
	t.Run("invalid config exits with code 2", func(t *testing.T) {
		for _, args := range [][]string{{}, {"--listen", "0.0.0.0:9000"}} {
			cmd := exec.Command(binary, args...)
			cmd.Env = []string{"PATH=" + os.Getenv("PATH")}
			err := cmd.Run()
			var exit *exec.ExitError
			if !errors.As(err, &exit) || exit.ExitCode() != 2 {
				t.Fatalf("exit: %v", err)
			}
		}
	})
	t.Run("handshake RPC and stdin EOF", func(t *testing.T) {
		cmd := exec.Command(binary, "--allowed-origin", "app://batonai")
		cmd.Env = append(os.Environ(), "BATONAI_DAEMON_TOKEN=lifecycle-test-token")
		stdin, err := cmd.StdinPipe()
		if err != nil {
			t.Fatal(err)
		}
		stdout, err := cmd.StdoutPipe()
		if err != nil {
			t.Fatal(err)
		}
		var stderr bytes.Buffer
		cmd.Stderr = &stderr
		if err := cmd.Start(); err != nil {
			t.Fatal(err)
		}
		t.Cleanup(func() { _ = cmd.Process.Kill() })
		ready := make(chan []byte, 1)
		go func() { line, _ := bufio.NewReader(stdout).ReadBytes('\n'); ready <- line }()
		var line []byte
		select {
		case line = <-ready:
		case <-time.After(5 * time.Second):
			t.Fatal("ready timeout")
		}
		var handshake struct {
			Event   string `json:"event"`
			Port    int    `json:"port"`
			Version string `json:"version"`
			PID     int    `json:"pid"`
		}
		if err := json.Unmarshal(line, &handshake); err != nil {
			t.Fatal(err)
		}
		if handshake.Event != "ready" || handshake.Port == 0 || handshake.PID != cmd.Process.Pid || handshake.Version == "" {
			t.Fatalf("bad handshake: %s", line)
		}
		client := &http.Client{Timeout: time.Second}
		address := "http://127.0.0.1:" + jsonNumber(handshake.Port) + "/batonai.daemon.v1.DaemonService/GetInfo"
		for _, token := range []string{"", "Bearer lifecycle-test-token"} {
			request, err := http.NewRequest(http.MethodPost, address, bytes.NewBufferString("{}"))
			if err != nil {
				t.Fatal(err)
			}
			request.Header.Set("Content-Type", "application/json")
			request.Header.Set("Authorization", token)
			response, err := client.Do(request)
			if err != nil {
				t.Fatal(err)
			}
			body, _ := io.ReadAll(response.Body)
			_ = response.Body.Close()
			want := 401
			if token != "" {
				want = 200
			}
			if response.StatusCode != want {
				t.Fatalf("RPC status %d: %s", response.StatusCode, body)
			}
			if want == 200 {
				var info map[string]any
				if err := json.Unmarshal(body, &info); err != nil || info["version"] != handshake.Version || info["pid"] != jsonNumber(handshake.PID) {
					t.Fatalf("RPC body: %s, error %v", body, err)
				}
			}
		}
		start := time.Now()
		if err := stdin.Close(); err != nil {
			t.Fatal(err)
		}
		done := make(chan error, 1)
		go func() { done <- cmd.Wait() }()
		select {
		case err := <-done:
			if err != nil {
				t.Fatalf("exit: %v %s", err, stderr.String())
			}
		case <-time.After(2 * time.Second):
			t.Fatal("stdin EOF shutdown exceeded 2 seconds")
		}
		t.Logf("stdin EOF shutdown: %s", time.Since(start))
	})
}
func jsonNumber(value int) string { out, _ := json.Marshal(value); return string(out) }
