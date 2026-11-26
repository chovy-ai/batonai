package feishu

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync/atomic"
	"testing"
	"time"

	larkevent "github.com/larksuite/oapi-sdk-go/v3/event"
	"github.com/larksuite/oapi-sdk-go/v3/event/dispatcher/callback"
	larkim "github.com/larksuite/oapi-sdk-go/v3/service/im/v1"

	"github.com/chovy-ai/batonai/daemon/internal/infra/im"
)

func TestDecodeMessageReceive(t *testing.T) {
	t.Parallel()
	now := time.UnixMilli(1700000000000).UTC()

	// Self/bot sender must be ignored.
	selfEvt := &larkim.P2MessageReceiveV1{
		Event: &larkim.P2MessageReceiveV1Data{
			Sender:  &larkim.EventSender{SenderType: new("app")},
			Message: &larkim.EventMessage{MessageId: new("om_self"), ChatId: new("oc_1")},
		},
	}
	if _, ok := decodeMessageReceive("bot-1", "ou_bot", selfEvt, now); ok {
		t.Fatal("expected app sender to be dropped")
	}

	// Group text message mentioning bot + another user, inside a topic thread.
	grpEvt := &larkim.P2MessageReceiveV1{
		EventV2Base: &larkevent.EventV2Base{Header: &larkevent.EventHeader{EventID: "ev_1"}},
		Event: &larkim.P2MessageReceiveV1Data{
			Sender: &larkim.EventSender{
				SenderType: new("user"),
				SenderId:   &larkim.UserId{OpenId: new("ou_alice")},
			},
			Message: &larkim.EventMessage{
				MessageId:   new("om_1"),
				ChatId:      new("oc_grp"),
				ChatType:    new("group"),
				ThreadId:    new("omt_99"),
				MessageType: new("text"),
				Content:     new(`{"text":"@_user_1 hello @_user_2"}`),
				Mentions: []*larkim.MentionEvent{
					{Key: new("@_user_1"), Id: &larkim.UserId{OpenId: new("ou_bot")}, Name: new("Baton")},
					{Key: new("@_user_2"), Id: &larkim.UserId{OpenId: new("ou_bob")}, Name: new("Bob")},
				},
			},
		},
	}
	msg, ok := decodeMessageReceive("bot-1", "ou_bot", grpEvt, now)
	if !ok {
		t.Fatal("expected group message to decode")
	}
	if !msg.MentionedBot || msg.ChatType != im.ChatTypeGroup || msg.ThreadID != "omt_99" {
		t.Fatalf("unexpected decoded metadata: %+v", msg)
	}
	if msg.Text != "hello @Bob" {
		t.Fatalf("expected stripped mention text %q, got %q", "hello @Bob", msg.Text)
	}

	// Rich text post with embedded image.
	postEvt := &larkim.P2MessageReceiveV1{
		Event: &larkim.P2MessageReceiveV1Data{
			Sender: &larkim.EventSender{SenderType: new("user"), SenderId: &larkim.UserId{OpenId: new("ou_alice")}},
			Message: &larkim.EventMessage{
				MessageId:   new("om_2"),
				ChatId:      new("oc_dm"),
				ChatType:    new("p2p"),
				MessageType: new("post"),
				Content:     new(`{"title":"Bug","content":[[{"tag":"text","text":"See screenshot"},{"tag":"img","image_key":"img_abc"}]]}`),
			},
		},
	}
	postMsg, ok := decodeMessageReceive("bot-1", "ou_bot", postEvt, now)
	if !ok || !strings.Contains(postMsg.Text, "Bug\nSee screenshot") || len(postMsg.Media) != 1 || postMsg.Media[0].ResourceID != "img_abc" {
		t.Fatalf("unexpected post decode: %+v", postMsg)
	}
}

func TestDecodeCardActionAndBuildCards(t *testing.T) {
	t.Parallel()
	evt := &callback.CardActionTriggerEvent{
		EventV2Base: &larkevent.EventV2Base{Header: &larkevent.EventHeader{EventID: "ev_act"}},
		Event: &callback.CardActionTriggerRequest{
			Operator: &callback.Operator{OpenID: "ou_alice"},
			Context:  &callback.Context{OpenChatID: "oc_1", OpenMessageID: "om_card"},
			Action: &callback.CallBackAction{
				Value: map[string]any{"interaction_id": "int_1", "action_value": "approved"},
			},
		},
	}
	act, ok := decodeCardAction("bot-1", evt, time.Now())
	if !ok || act.InteractionID != "int_1" || act.ActionValue != "approved" || act.ChatID != "oc_1" {
		t.Fatalf("unexpected card action: %+v", act)
	}

	msgType, raw, err := buildOutboundContent(im.MessageKindMarkdownCard, "Baton", "Done!", "finished", "ou_alice", nil, nil)
	if err != nil || msgType != "interactive" {
		t.Fatalf("build markdown card: type=%s err=%v", msgType, err)
	}
	if !strings.Contains(raw, `"update_multi":true`) || !strings.Contains(raw, `<at id=ou_alice></at> Done!`) {
		t.Fatalf("markdown card missing update_multi or native mention: %s", raw)
	}

	_, resolvedRaw, err := buildOutboundContent(im.MessageKindInteractionCard, "", "", "", "", &im.InteractionCardView{
		InteractionID: "int_1",
		Title:         "Approve Bash",
		Summary:       "`ls -la`",
		StatusNote:    "Approved from Desktop",
		Resolved:      true,
		Options:       []im.InteractionOptionView{{Label: "Approve", Value: "approved"}},
	}, nil)
	if err != nil {
		t.Fatalf("build resolved interaction card: %v", err)
	}
	if strings.Contains(resolvedRaw, `"tag":"button"`) || !strings.Contains(resolvedRaw, `"update_multi":true`) {
		t.Fatalf("resolved card should remove buttons and keep update_multi: %s", resolvedRaw)
	}
}

func TestProbeBotInfoAndRegistrationRegionSwitch(t *testing.T) {
	t.Parallel()
	openSrv := newFakeOpenServer(t)
	feishuAccounts := newFakeFeishuAccountsServer(t)
	larkAccounts := newFakeLarkAccountsServer(t)

	adapter := NewWithOptions(&Options{
		FeishuOpenBaseURL: openSrv.URL,
		LarkOpenBaseURL:   openSrv.URL,
		FeishuAccountsURL: feishuAccounts.URL,
		LarkAccountsURL:   larkAccounts.URL,
		HTTPClient:        openSrv.Client(),
	})

	// TestBot happy path & invalid credentials path.
	probe, err := adapter.TestBot(t.Context(), im.BotConfig{
		Platform:        im.PlatformFeishu,
		CredentialsJSON: []byte(`{"app_id":"cli_ok","app_secret":"good","region":"feishu"}`),
	})
	if err != nil || probe.BotExternalID != "ou_real_bot" || probe.BotDisplayName != "Baton Helper" {
		t.Fatalf("unexpected probe: %+v err=%v", probe, err)
	}
	if _, err := adapter.TestBot(t.Context(), im.BotConfig{
		Platform:        im.PlatformFeishu,
		CredentialsJSON: []byte(`{"app_id":"cli_ok","app_secret":"bad","region":"feishu"}`),
	}); !errors.Is(err, im.ErrCredentialsInvalid) {
		t.Fatalf("expected ErrCredentialsInvalid, got %v", err)
	}

	// QR registration with automatic feishu -> lark region switch.
	session, err := adapter.BeginRegistration(t.Context(), im.BeginRegistrationRequest{
		RegistrationID: "reg-1",
		Platform:       im.PlatformFeishu,
		Region:         RegionFeishu,
		BotName:        "DevBot",
	})
	if err != nil {
		t.Fatalf("BeginRegistration: %v", err)
	}
	if !strings.Contains(session.Ticket().VerificationURI, "name=DevBot") || !strings.Contains(session.Ticket().VerificationURI, "source=go-sdk%2Fbatonai") {
		t.Fatalf("unexpected QR URL: %s", session.Ticket().VerificationURI)
	}
	// Shrink poll interval for fast test execution.
	regSess, ok := session.(*registrationSession)
	if !ok {
		t.Fatalf("unexpected session type %T", session)
	}
	regSess.interval = 10 * time.Millisecond

	done := make(chan im.RegistrationResult, 1)
	fail := make(chan string, 1)
	sink := &testRegSink{done: done, fail: fail}
	session.Poll(t.Context(), sink)

	select {
	case res := <-done:
		if res.AppKey != "cli_qr" || res.Region != RegionLark || res.BotExternalID != "ou_real_bot" || res.InstallerOpenID != "ou_installer" {
			t.Fatalf("unexpected registration result: %+v", res)
		}
	case reason := <-fail:
		t.Fatalf("registration failed unexpectedly: %s", reason)
	default:
		t.Fatal("registration did not complete")
	}
}

func newFakeOpenServer(t *testing.T) *httptest.Server {
	t.Helper()
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch r.URL.Path {
		case "/open-apis/auth/v3/tenant_access_token/internal":
			var body struct {
				AppID     string `json:"app_id"`
				AppSecret string `json:"app_secret"`
			}
			if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
				http.Error(w, err.Error(), http.StatusBadRequest)
				return
			}
			if body.AppSecret == "bad" {
				writeJSONBody(t, w, `{"code":10014,"msg":"invalid secret"}`)
				return
			}
			writeJSONBody(t, w, `{"code":0,"tenant_access_token":"t-123","expire":7200}`)
		case "/open-apis/bot/v3/info":
			writeJSONBody(t, w, `{"code":0,"bot":{"open_id":"ou_real_bot","app_name":"Baton Helper"}}`)
		default:
			http.NotFound(w, r)
		}
	}))
	t.Cleanup(srv.Close)
	return srv
}

func newFakeFeishuAccountsServer(t *testing.T) *httptest.Server {
	t.Helper()
	var polls atomic.Int32
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if err := r.ParseForm(); err != nil {
			http.Error(w, err.Error(), http.StatusBadRequest)
			return
		}
		switch r.FormValue("action") {
		case "begin":
			writeJSONBody(t, w, `{"device_code":"dc_1","verification_uri_complete":"https://accounts.feishu.cn/qr?code=1","interval":1,"expires_in":300}`)
		case "poll":
			if polls.Add(1) == 1 {
				writeJSONBody(t, w, `{"user_info":{"tenant_brand":"lark"},"error":"authorization_pending"}`)
				return
			}
			writeJSONBody(t, w, `{"error":"authorization_pending"}`)
		}
	}))
	t.Cleanup(srv.Close)
	return srv
}

func newFakeLarkAccountsServer(t *testing.T) *httptest.Server {
	t.Helper()
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if err := r.ParseForm(); err != nil {
			http.Error(w, err.Error(), http.StatusBadRequest)
			return
		}
		if r.FormValue("action") == "poll" {
			writeJSONBody(t, w, `{"client_id":"cli_qr","client_secret":"sec_qr","user_info":{"open_id":"ou_installer","tenant_brand":"lark"}}`)
			return
		}
		http.NotFound(w, r)
	}))
	t.Cleanup(srv.Close)
	return srv
}

func writeJSONBody(t *testing.T, w http.ResponseWriter, body string) {
	t.Helper()
	if _, err := w.Write([]byte(body)); err != nil {
		t.Errorf("write fake response: %v", err)
	}
}

type testRegSink struct {
	done chan im.RegistrationResult
	fail chan string
}

func (s *testRegSink) OnCompleted(_ context.Context, res *im.RegistrationResult) { s.done <- *res }
func (s *testRegSink) OnFailed(_ context.Context, reason string, _ error)        { s.fail <- reason }
