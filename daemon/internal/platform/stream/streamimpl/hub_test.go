package streamimpl

import (
	"log/slog"
	"testing"
	"time"

	"github.com/chovy-ai/batonai/daemon/internal/infra/clock"

	"github.com/chovy-ai/batonai/daemon/internal/platform/stream"
)

func connect(t *testing.T, hub *Hub, audience stream.Audience) stream.Client {
	t.Helper()
	client, err := hub.Connect(audience)
	if err != nil {
		t.Fatal(err)
	}
	return client
}

func delivery(t *testing.T, client stream.Client) stream.Delivery {
	t.Helper()
	select {
	case frames := <-client.Deliveries():
		return frames
	default:
		t.Fatal("expected a stream delivery")
		return nil
	}
}

func TestReplayFilteringResyncAndAudience(t *testing.T) {
	t.Parallel()
	now := clock.NewManual(time.Now())
	hub := New(now, slog.New(slog.DiscardHandler))
	renderer := connect(t, hub, stream.Renderer)
	subscribe(t, renderer, "task")
	renderer.Resume(0)
	main := connect(t, hub, stream.Main)
	main.Resume(0)
	publish := func(topic string) {
		t.Helper()
		if err := hub.Publish(topic, nil); err != nil {
			t.Fatal(err)
		}
	}
	publish("ignored")
	publish("task")
	if err := hub.PublishTo(stream.Main, "badge"); err != nil {
		t.Fatal(err)
	}
	if got := delivery(t, main); len(got) != 1 || got[0].Payload != "badge" {
		t.Fatalf("native request missing: %+v", got)
	}
	if got := delivery(t, renderer); len(got) != 1 || got[0].Event == nil || got[0].Seq != 2 {
		t.Fatalf("wrong renderer delivery: %+v", got)
	}
	if len(renderer.Deliveries()) != 0 || len(main.Deliveries()) != 0 {
		t.Fatal("unexpected extra message or crossed audiences")
	}
	renderer.Close()
	renderer = connect(t, hub, stream.Renderer)
	subscribe(t, renderer, "task")
	renderer.Resume(1)
	if got := delivery(t, renderer); len(got) != 1 || got[0].Seq != 2 {
		t.Fatalf("wrong replay: %+v", got)
	}
	_ = connect(t, hub, stream.Main)
	select {
	case <-main.Done():
	default:
		t.Fatal("old main connection was retained")
	}
	now.Advance(maxAge)
	stale := connect(t, hub, stream.Renderer)
	subscribe(t, stale, "task")
	stale.Resume(1)
	if got := delivery(t, stale); len(got) != 1 || !got[0].Resync || got[0].Seq != 2 {
		t.Fatalf("wanted resync: %+v", got)
	}
	stale.Resume(2)
	publish("task")
	if got := delivery(t, stale); got[0].Seq != 3 {
		t.Fatalf("did not resume after resync: %+v", got)
	}
}

func TestSlowConsumerIsDisconnected(t *testing.T) {
	t.Parallel()
	hub := New(clock.System{}, slog.New(slog.DiscardHandler))
	renderer := connect(t, hub, stream.Renderer)
	subscribe(t, renderer, "task")
	renderer.Resume(0)
	for range maxQueue + 1 {
		if err := hub.Publish("task", nil); err != nil {
			t.Fatal(err)
		}
	}
	select {
	case <-renderer.Done():
		if renderer.CloseCode() != stream.BackpressureCode {
			t.Fatalf("wrong close code: %d", renderer.CloseCode())
		}
	default:
		t.Fatal("slow renderer still subscribed")
	}
	reconnected := connect(t, hub, stream.Renderer)
	subscribe(t, reconnected, "task")
	reconnected.Resume(0)
	if got := delivery(t, reconnected); len(got) != maxQueue+1 || got[0].Seq != 1 {
		t.Fatalf("wrong replay backlog: %d", len(got))
	}
}

func subscribe(t *testing.T, client stream.Client, topic string) {
	t.Helper()
	client.Subscribe([]string{topic})
	got := delivery(t, client)
	if len(got) != 1 || len(got[0].Subscribed) != 1 || got[0].Subscribed[0] != topic {
		t.Fatalf("unexpected subscription confirmation: %#v", got)
	}
}
