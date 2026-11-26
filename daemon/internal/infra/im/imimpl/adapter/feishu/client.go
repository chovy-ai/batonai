package feishu

import (
	"context"
	"fmt"
	"io"
	"net/http"
	"path/filepath"
	"strings"
	"sync"
	"time"

	lark "github.com/larksuite/oapi-sdk-go/v3"
	larkcore "github.com/larksuite/oapi-sdk-go/v3/core"
	"github.com/larksuite/oapi-sdk-go/v3/event/dispatcher"
	"github.com/larksuite/oapi-sdk-go/v3/event/dispatcher/callback"
	larkim "github.com/larksuite/oapi-sdk-go/v3/service/im/v1"
	larkws "github.com/larksuite/oapi-sdk-go/v3/ws"

	"github.com/chovy-ai/batonai/daemon/internal/infra/im"
	"github.com/chovy-ai/batonai/daemon/internal/infra/im/imimpl"
	"github.com/chovy-ai/batonai/daemon/internal/shared/safego"
)

const (
	sleepWatchTick      = 10 * time.Second
	sleepJumpThreshold  = 25 * time.Second
	wsReconnectCooldown = 2 * time.Second
)

type botConn struct {
	adapter *Adapter
	botID   string
	creds   Credentials
	client  *lark.Client
	sink    im.BotSink

	mu        sync.RWMutex
	botOpenID string
	wsClient  *larkws.Client
	closed    bool
}

var _ imimpl.BotConnection = (*botConn)(nil)

func newBotConn(adapter *Adapter, botID string, creds Credentials, botOpenID string, sink im.BotSink) *botConn {
	return &botConn{
		adapter:   adapter,
		botID:     botID,
		creds:     creds,
		client:    adapter.newOpenAPIClient(creds),
		sink:      sink,
		botOpenID: botOpenID,
	}
}

func (c *botConn) Run(ctx context.Context) error {
	// Fail-fast credential probe before establishing long-lived WS connection.
	probe, err := c.adapter.probeBotInfo(ctx, c.client, c.creds.AppID)
	if err != nil {
		return err
	}
	c.mu.Lock()
	c.botOpenID = probe.BotExternalID
	c.mu.Unlock()
	c.emitStatus(ctx, im.StatusConnecting, "")

	for {
		select {
		case <-ctx.Done():
			return nil
		default:
		}
		runErr := c.runOnce(ctx)
		if c.isClosed() {
			return nil
		}
		select {
		case <-ctx.Done():
			return nil
		default:
		}
		if runErr != nil {
			c.adapter.opts.Logger.WarnContext(ctx, "feishu ws session ended, recycling", "bot_id", c.botID, "error", runErr)
			c.emitStatus(ctx, im.StatusReconnecting, runErr.Error())
		}
		timer := time.NewTimer(wsReconnectCooldown)
		select {
		case <-ctx.Done():
			timer.Stop()
			return nil
		case <-timer.C:
		}
	}
}

func (c *botConn) SendMessage(ctx context.Context, msg *im.OutboundMessage) (im.MessageReceipt, error) {
	msgType, content, err := buildOutboundContent(msg.Kind, msg.Title, msg.Text, msg.Footer, msg.MentionSenderID, msg.Interaction, msg.ImageKeys)
	if err != nil {
		return im.MessageReceipt{}, err
	}
	if msg.ReplyToMessageRef != "" {
		req := larkim.NewReplyMessageReqBuilder().
			MessageId(msg.ReplyToMessageRef).
			Body(larkim.NewReplyMessageReqBodyBuilder().
				MsgType(msgType).
				Content(content).
				ReplyInThread(msg.InThread).
				Build()).
			Build()
		resp, err := c.client.Im.Message.Reply(ctx, req)
		if err != nil {
			return im.MessageReceipt{}, classifyAPIError(err, im.ErrSendFailed)
		}
		if !resp.Success() {
			return im.MessageReceipt{}, classifyRespError(resp.CodeError, resp.StatusCode, im.ErrSendFailed)
		}
		if resp.Data == nil || resp.Data.MessageId == nil {
			return im.MessageReceipt{}, fmt.Errorf("%w: missing message_id in reply response", im.ErrSendFailed)
		}
		return im.MessageReceipt{MessageRef: *resp.Data.MessageId}, nil
	}

	req := larkim.NewCreateMessageReqBuilder().
		ReceiveIdType("chat_id").
		Body(larkim.NewCreateMessageReqBodyBuilder().
			ReceiveId(msg.ChatID).
			MsgType(msgType).
			Content(content).
			Build()).
		Build()
	resp, err := c.client.Im.Message.Create(ctx, req)
	if err != nil {
		return im.MessageReceipt{}, classifyAPIError(err, im.ErrSendFailed)
	}
	if !resp.Success() {
		return im.MessageReceipt{}, classifyRespError(resp.CodeError, resp.StatusCode, im.ErrSendFailed)
	}
	if resp.Data == nil || resp.Data.MessageId == nil {
		return im.MessageReceipt{}, fmt.Errorf("%w: missing message_id in create response", im.ErrSendFailed)
	}
	return im.MessageReceipt{MessageRef: *resp.Data.MessageId}, nil
}

func (c *botConn) EditMessage(ctx context.Context, edit *im.OutboundEdit) error {
	_, content, err := buildOutboundContent(edit.Kind, edit.Title, edit.Text, edit.Footer, edit.MentionSenderID, edit.Interaction, edit.ImageKeys)
	if err != nil {
		return err
	}
	req := larkim.NewPatchMessageReqBuilder().
		MessageId(edit.MessageRef).
		Body(larkim.NewPatchMessageReqBodyBuilder().Content(content).Build()).
		Build()
	resp, err := c.client.Im.Message.Patch(ctx, req)
	if err != nil {
		return classifyAPIError(err, im.ErrSendFailed)
	}
	if !resp.Success() {
		return classifyRespError(resp.CodeError, resp.StatusCode, im.ErrSendFailed)
	}
	return nil
}

func (c *botConn) AddReaction(ctx context.Context, messageRef, emoji string) error {
	if strings.TrimSpace(emoji) == "" {
		emoji = "THUMBSUP"
	}
	req := larkim.NewCreateMessageReactionReqBuilder().
		MessageId(messageRef).
		Body(larkim.NewCreateMessageReactionReqBodyBuilder().
			ReactionType(larkim.NewEmojiBuilder().EmojiType(emoji).Build()).
			Build()).
		Build()
	resp, err := c.client.Im.MessageReaction.Create(ctx, req)
	if err != nil {
		return classifyAPIError(err, im.ErrSendFailed)
	}
	if !resp.Success() {
		return classifyRespError(resp.CodeError, resp.StatusCode, im.ErrSendFailed)
	}
	return nil
}

func (c *botConn) DownloadMedia(ctx context.Context, media *im.MediaRef) (im.MediaStream, error) {
	resType := "file"
	if media.Kind == im.MediaKindImage {
		resType = "image"
	}
	req := larkim.NewGetMessageResourceReqBuilder().
		MessageId(media.MessageRef).
		FileKey(media.ResourceID).
		Type(resType).
		Build()
	resp, err := c.client.Im.MessageResource.Get(ctx, req)
	if err != nil {
		return im.MediaStream{}, classifyAPIError(err, im.ErrMediaDownloadFailed)
	}
	if !resp.Success() {
		return im.MediaStream{}, classifyRespError(resp.CodeError, resp.StatusCode, im.ErrMediaDownloadFailed)
	}
	if resp.File == nil {
		return im.MediaStream{}, fmt.Errorf("%w: empty resource stream", im.ErrMediaDownloadFailed)
	}
	name := resp.FileName
	if name == "" {
		name = media.FileName
	}
	if name == "" {
		name = media.ResourceID
	}
	mimeType := media.MimeType
	if mimeType == "" {
		mimeType = "application/octet-stream"
	}
	return im.MediaStream{
		Body:     io.NopCloser(resp.File),
		FileName: name,
		MimeType: mimeType,
	}, nil
}

func (c *botConn) UploadMedia(ctx context.Context, req im.UploadMediaRequest) (string, error) {
	if req.Kind == im.MediaKindImage {
		apiReq := larkim.NewCreateImageReqBuilder().
			Body(larkim.NewCreateImageReqBodyBuilder().
				ImageType("message").
				Image(req.Body).
				Build()).
			Build()
		resp, err := c.client.Im.Image.Create(ctx, apiReq)
		if err != nil {
			return "", classifyAPIError(err, im.ErrMediaUploadFailed)
		}
		if !resp.Success() {
			return "", classifyRespError(resp.CodeError, resp.StatusCode, im.ErrMediaUploadFailed)
		}
		if resp.Data == nil || resp.Data.ImageKey == nil {
			return "", fmt.Errorf("%w: missing image_key", im.ErrMediaUploadFailed)
		}
		return *resp.Data.ImageKey, nil
	}
	fileType := feishuFileType(req.FileName)
	apiReq := larkim.NewCreateFileReqBuilder().
		Body(larkim.NewCreateFileReqBodyBuilder().
			FileType(fileType).
			FileName(req.FileName).
			File(req.Body).
			Build()).
		Build()
	resp, err := c.client.Im.File.Create(ctx, apiReq)
	if err != nil {
		return "", classifyAPIError(err, im.ErrMediaUploadFailed)
	}
	if !resp.Success() {
		return "", classifyRespError(resp.CodeError, resp.StatusCode, im.ErrMediaUploadFailed)
	}
	if resp.Data == nil || resp.Data.FileKey == nil {
		return "", fmt.Errorf("%w: missing file_key", im.ErrMediaUploadFailed)
	}
	return *resp.Data.FileKey, nil
}

func (c *botConn) Close(ctx context.Context) error {
	c.mu.Lock()
	c.closed = true
	wsClient := c.wsClient
	c.mu.Unlock()
	if wsClient != nil {
		if err := wsClient.CloseAndWait(ctx); err != nil {
			return fmt.Errorf("close feishu ws client: %w", err)
		}
	}
	return nil
}

func (c *botConn) runOnce(ctx context.Context) error {
	sessionCtx, cancelSession := context.WithCancel(ctx)
	defer cancelSession()

	handler := dispatcher.NewEventDispatcher("", "").
		OnP2MessageReceiveV1(func(evCtx context.Context, event *larkim.P2MessageReceiveV1) error {
			msg, ok := decodeMessageReceive(c.botID, c.currentBotOpenID(), event, c.adapter.opts.Clock.Now())
			if !ok || c.sink == nil {
				return nil
			}
			return c.sink.OnInboundMessage(evCtx, &msg)
		}).
		OnP2CardActionTrigger(func(evCtx context.Context, event *callback.CardActionTriggerEvent) (*callback.CardActionTriggerResponse, error) {
			action, ok := decodeCardAction(c.botID, event, c.adapter.opts.Clock.Now())
			if !ok || c.sink == nil {
				return &callback.CardActionTriggerResponse{}, nil
			}
			ack, actErr := c.sink.OnInboundAction(evCtx, &action)
			if actErr != nil {
				c.adapter.opts.Logger.WarnContext(evCtx, "feishu card action rejected", "bot_id", c.botID, "error", actErr)
				return &callback.CardActionTriggerResponse{
					Toast: &callback.Toast{Type: "error", Content: "Action failed"},
				}, nil
			}
			return buildCardActionResponse(ack), nil
		})

	wsClient := larkws.NewClient(
		c.creds.AppID,
		c.creds.AppSecret,
		larkws.WithEventHandler(handler),
		larkws.WithDomain(c.adapter.openBaseURL(c.creds.Region)),
		larkws.WithLogLevel(larkcore.LogLevelWarn),
	)
	wsClient.SetOnReady(func() { c.emitStatus(sessionCtx, im.StatusConnected, "") })
	wsClient.SetOnReconnecting(func() { c.emitStatus(sessionCtx, im.StatusReconnecting, "") })
	wsClient.SetOnReconnected(func() { c.emitStatus(sessionCtx, im.StatusConnected, "") })
	wsClient.SetOnDisconnected(func() { c.emitStatus(sessionCtx, im.StatusReconnecting, "disconnected") })
	wsClient.SetOnError(func(wsErr error) {
		if wsErr != nil {
			c.adapter.opts.Logger.WarnContext(sessionCtx, "feishu ws error", "bot_id", c.botID, "error", wsErr)
		}
	})

	c.mu.Lock()
	if c.closed {
		c.mu.Unlock()
		return nil
	}
	c.wsClient = wsClient
	c.mu.Unlock()
	defer func() {
		c.mu.Lock()
		if c.wsClient == wsClient {
			c.wsClient = nil
		}
		c.mu.Unlock()
		wsClient.Close()
	}()

	// Monitor wall-clock jumps (e.g. macOS lid sleep/wake) and recycle half-open sockets.
	doneWatch := make(chan struct{})
	defer close(doneWatch)
	safego.Go(func() {
		c.watchSleepWake(sessionCtx, doneWatch, cancelSession)
	}, func(recovered any) {
		c.adapter.opts.Logger.ErrorContext(sessionCtx, "feishu sleep watcher panicked", "bot_id", c.botID, "error", safego.Recovered(recovered))
	})

	if err := wsClient.Start(sessionCtx); err != nil {
		return fmt.Errorf("%w: %w", im.ErrConnectionFailed, err)
	}
	return nil
}

func (c *botConn) watchSleepWake(ctx context.Context, stop <-chan struct{}, cancelSession context.CancelFunc) {
	ticker := time.NewTicker(sleepWatchTick)
	defer ticker.Stop()
	lastWall := time.Now().Round(0)
	for {
		select {
		case <-ctx.Done():
			return
		case <-stop:
			return
		case <-ticker.C:
			nowWall := time.Now().Round(0)
			if nowWall.Sub(lastWall) > sleepJumpThreshold {
				c.adapter.opts.Logger.InfoContext(ctx, "detected host sleep/wake jump, recycling feishu ws", "bot_id", c.botID)
				cancelSession()
				return
			}
			lastWall = nowWall
		}
	}
}

func (c *botConn) emitStatus(ctx context.Context, status im.RuntimeStatus, lastErr string) {
	if c.sink == nil {
		return
	}
	now := c.adapter.opts.Clock.Now()
	st := im.BotStatus{
		BotID:         c.botID,
		Status:        status,
		LastError:     lastErr,
		BotExternalID: c.currentBotOpenID(),
		UpdatedAt:     now,
	}
	if status == im.StatusConnected {
		st.ConnectedAt = &now
	}
	c.sink.OnStatus(ctx, &st)
}

func (c *botConn) currentBotOpenID() string {
	c.mu.RLock()
	defer c.mu.RUnlock()
	return c.botOpenID
}

func (c *botConn) isClosed() bool {
	c.mu.RLock()
	defer c.mu.RUnlock()
	return c.closed
}

func classifyRespError(codeErr larkcore.CodeError, statusCode int, fallback error) error {
	if statusCode == http.StatusTooManyRequests || codeErr.Code == 99991400 {
		return fmt.Errorf("%w: feishu code=%d msg=%s", im.ErrRateLimited, codeErr.Code, codeErr.Msg)
	}
	if codeErr.Code == 230025 {
		return fmt.Errorf("%w: feishu code=%d msg=%s", im.ErrMessageTooLarge, codeErr.Code, codeErr.Msg)
	}
	return fmt.Errorf("%w: feishu code=%d msg=%s", fallback, codeErr.Code, codeErr.Msg)
}

func feishuFileType(name string) string {
	switch strings.ToLower(strings.TrimPrefix(filepath.Ext(name), ".")) {
	case "opus":
		return "opus"
	case "mp4":
		return "mp4"
	case "pdf":
		return "pdf"
	case "doc", "docx":
		return "doc"
	case "xls", "xlsx":
		return "xls"
	case "ppt", "pptx":
		return "ppt"
	default:
		return "stream"
	}
}
