package ws

import (
	"testing"

	"google.golang.org/protobuf/proto"

	"github.com/chovy-ai/batonai/daemon/internal/platform/native"
	"github.com/chovy-ai/batonai/daemon/internal/platform/stream"
	daemonv1 "github.com/chovy-ai/batonai/shared/gen/batonai/daemon/v1"
)

func TestServerFrameTranslatesPublishedPayloads(t *testing.T) {
	t.Parallel()
	tests := []struct {
		name string
		in   stream.Frame
		want *daemonv1.ServerFrame
	}{
		{
			"protocol error",
			stream.Frame{Error: &stream.Error{Code: 100002, Msg: "invalid stream frame"}},
			&daemonv1.ServerFrame{Kind: &daemonv1.ServerFrame_Error{
				Error: &daemonv1.StreamError{Code: 100002, Msg: "invalid stream frame"},
			}},
		},
		{
			"change",
			stream.Frame{Seq: 1, Event: &stream.Event{Topic: "tasks"}},
			&daemonv1.ServerFrame{Seq: 1, Kind: &daemonv1.ServerFrame_Event{Event: &daemonv1.Event{Topic: "tasks"}}},
		},
		{
			"bytes",
			stream.Frame{Seq: 2, Event: &stream.Event{Topic: "tasks"}, Payload: struct {
				State string `json:"state"`
			}{"updated"}},
			&daemonv1.ServerFrame{Seq: 2, Kind: &daemonv1.ServerFrame_Event{Event: &daemonv1.Event{Topic: "tasks", Payload: `{"state":"updated"}`}}},
		},
		{
			"notification",
			stream.Frame{Seq: 3, Payload: native.Request{ID: "notify", Notification: &native.Notification{Title: "Done", Body: "Saved", Destination: "task"}}},
			&daemonv1.ServerFrame{Seq: 3, Kind: &daemonv1.ServerFrame_NativeRequest{NativeRequest: &daemonv1.NativeRequest{
				RequestId: "notify", Operation: &daemonv1.NativeRequest_ShowNotification{ShowNotification: &daemonv1.ShowNotification{Title: "Done", Body: "Saved", Destination: "task"}},
			}}},
		},
		{
			"badge",
			stream.Frame{Payload: native.Request{ID: "badge", Badge: &native.Badge{Count: 3}}},
			&daemonv1.ServerFrame{Kind: &daemonv1.ServerFrame_NativeRequest{NativeRequest: &daemonv1.NativeRequest{
				RequestId: "badge", Operation: &daemonv1.NativeRequest_SetBadge{SetBadge: &daemonv1.SetBadge{Count: 3}},
			}}},
		},
		{
			"tray",
			stream.Frame{Payload: native.Request{ID: "tray", Tray: &native.Tray{Visible: true, Tooltip: "Ready"}}},
			&daemonv1.ServerFrame{Kind: &daemonv1.ServerFrame_NativeRequest{NativeRequest: &daemonv1.NativeRequest{
				RequestId: "tray", Operation: &daemonv1.NativeRequest_SetTray{SetTray: &daemonv1.SetTray{Visible: true, Tooltip: "Ready"}},
			}}},
		},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			t.Parallel()
			got, err := serverFrame(tc.in)
			if err != nil || !proto.Equal(got, tc.want) {
				t.Fatalf("convert frame: got %v, want %v, error %v", got, tc.want, err)
			}
		})
	}
}

func TestServerFrameRejectsUnknownPayload(t *testing.T) {
	t.Parallel()
	for _, frame := range []stream.Frame{
		{Event: &stream.Event{Topic: "tasks"}, Payload: make(chan struct{})},
		{Payload: "unsupported"},
	} {
		if message, err := serverFrame(frame); err == nil || message != nil {
			t.Fatalf("unknown payload produced %v and error %v", message, err)
		}
	}
}
