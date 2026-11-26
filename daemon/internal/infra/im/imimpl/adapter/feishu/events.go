package feishu

import (
	"encoding/json"
	"strconv"
	"strings"
	"time"

	"github.com/larksuite/oapi-sdk-go/v3/event/dispatcher/callback"
	larkim "github.com/larksuite/oapi-sdk-go/v3/service/im/v1"

	"github.com/chovy-ai/batonai/daemon/internal/infra/im"
)

func decodeMessageReceive(botID, botOpenID string, event *larkim.P2MessageReceiveV1, now time.Time) (im.InboundMessage, bool) {
	if event == nil || event.Event == nil || event.Event.Message == nil {
		return im.InboundMessage{}, false
	}
	sender := event.Event.Sender
	if sender != nil {
		if deref(sender.SenderType) == "app" || deref(sender.SenderType) == "bot" {
			return im.InboundMessage{}, false
		}
		if sender.SenderId != nil && botOpenID != "" && deref(sender.SenderId.OpenId) == botOpenID {
			return im.InboundMessage{}, false
		}
	}

	msg := event.Event.Message
	msgID := deref(msg.MessageId)
	chatID := deref(msg.ChatId)
	if msgID == "" || chatID == "" {
		return im.InboundMessage{}, false
	}

	chatType := im.ChatTypeP2P
	if deref(msg.ChatType) == string(im.ChatTypeGroup) {
		chatType = im.ChatTypeGroup
	}

	senderOpenID := ""
	if sender != nil && sender.SenderId != nil {
		senderOpenID = deref(sender.SenderId.OpenId)
	}

	eventID := ""
	if event.EventV2Base != nil && event.EventV2Base.Header != nil {
		eventID = event.EventV2Base.Header.EventID
	}

	receivedAt := parseMillisTime(deref(msg.CreateTime), now)
	text, media := parseMessageContent(msgID, deref(msg.MessageType), deref(msg.Content))
	mentionedBot := hasBotMention(msg.Mentions, botOpenID)
	text = stripBotMentions(text, msg.Mentions, botOpenID)

	return im.InboundMessage{
		BotID:             botID,
		ExternalEventID:   eventID,
		ExternalMessageID: msgID,
		ChatType:          chatType,
		ChatID:            chatID,
		ThreadID:          deref(msg.ThreadId),
		RootMessageID:     deref(msg.RootId),
		ParentMessageID:   deref(msg.ParentId),
		SenderID:          senderOpenID,
		Text:              strings.TrimSpace(text),
		MentionedBot:      mentionedBot,
		Media:             media,
		ReceivedAt:        receivedAt,
	}, true
}

func decodeCardAction(botID string, event *callback.CardActionTriggerEvent, now time.Time) (im.InboundAction, bool) {
	if event == nil || event.Event == nil || event.Event.Action == nil {
		return im.InboundAction{}, false
	}
	val := event.Event.Action.Value
	interactionID, okID := val["interaction_id"].(string)
	actionValue, okVal := val["action_value"].(string)
	if !okID || !okVal || interactionID == "" || actionValue == "" {
		return im.InboundAction{}, false
	}
	eventID := ""
	if event.EventV2Base != nil && event.EventV2Base.Header != nil {
		eventID = event.EventV2Base.Header.EventID
	}
	chatID := ""
	messageRef := ""
	if event.Event.Context != nil {
		chatID = event.Event.Context.OpenChatID
		messageRef = event.Event.Context.OpenMessageID
	}
	senderID := ""
	if event.Event.Operator != nil {
		senderID = event.Event.Operator.OpenID
	}
	return im.InboundAction{
		BotID:           botID,
		ExternalEventID: eventID,
		InteractionID:   interactionID,
		ActionValue:     actionValue,
		ChatID:          chatID,
		MessageRef:      messageRef,
		SenderID:        senderID,
		ReceivedAt:      now,
	}, true
}

func buildCardActionResponse(ack im.ActionAck) *callback.CardActionTriggerResponse {
	resp := &callback.CardActionTriggerResponse{}
	if ack.Toast != "" {
		toastType := ack.ToastType
		if toastType == "" {
			toastType = "info"
		}
		resp.Toast = &callback.Toast{
			Type:    toastType,
			Content: ack.Toast,
		}
	}
	if ack.UpdatedCard != nil {
		resp.Card = &callback.Card{
			Type: "raw",
			Data: buildInteractionCard(ack.UpdatedCard),
		}
	}
	return resp
}

func parseMessageContent(msgID, msgType, raw string) (string, []im.MediaRef) {
	switch msgType {
	case "text":
		var payload struct {
			Text string `json:"text"`
		}
		if err := json.Unmarshal([]byte(raw), &payload); err == nil {
			return payload.Text, nil
		}
		return raw, nil
	case "post":
		return flattenPostContent(msgID, raw)
	case "image":
		var payload struct {
			ImageKey string `json:"image_key"`
		}
		if err := json.Unmarshal([]byte(raw), &payload); err == nil && payload.ImageKey != "" {
			return "[image]", []im.MediaRef{{
				Kind:       im.MediaKindImage,
				MessageRef: msgID,
				ResourceID: payload.ImageKey,
				FileName:   payload.ImageKey + ".png",
				MimeType:   "image/png",
			}}
		}
		return "[image]", nil
	case "file", "audio", "media", "video":
		var payload struct {
			FileKey  string `json:"file_key"`
			FileName string `json:"file_name"`
			ImageKey string `json:"image_key"`
		}
		if err := json.Unmarshal([]byte(raw), &payload); err == nil && payload.FileKey != "" {
			name := payload.FileName
			if name == "" {
				name = payload.FileKey
			}
			return "[" + msgType + ": " + name + "]", []im.MediaRef{{
				Kind:       im.MediaKindFile,
				MessageRef: msgID,
				ResourceID: payload.FileKey,
				FileName:   name,
				MimeType:   "application/octet-stream",
			}}
		}
		return "[" + msgType + "]", nil
	default:
		return "", nil
	}
}

type postElement struct {
	Tag      string `json:"tag"`
	Text     string `json:"text"`
	Href     string `json:"href"`
	UserName string `json:"user_name"`
	ImageKey string `json:"image_key"`
}

func flattenPostContent(msgID, raw string) (string, []im.MediaRef) {
	var direct struct {
		Title   string          `json:"title"`
		Content [][]postElement `json:"content"`
	}
	if err := json.Unmarshal([]byte(raw), &direct); err != nil {
		return "", nil
	}
	var lines []string
	var media []im.MediaRef
	if title := strings.TrimSpace(direct.Title); title != "" {
		lines = append(lines, title)
	}
	for _, paragraph := range direct.Content {
		line, paraMedia := flattenPostParagraph(msgID, paragraph)
		if line != "" {
			lines = append(lines, line)
		}
		media = append(media, paraMedia...)
	}
	return strings.Join(lines, "\n"), media
}

func flattenPostParagraph(msgID string, paragraph []postElement) (string, []im.MediaRef) {
	var buf strings.Builder
	var media []im.MediaRef
	for _, elem := range paragraph {
		switch elem.Tag {
		case "text":
			buf.WriteString(elem.Text)
		case "a":
			if elem.Text != "" {
				buf.WriteString(elem.Text)
			} else {
				buf.WriteString(elem.Href)
			}
		case "at":
			if elem.UserName != "" {
				buf.WriteString("@")
				buf.WriteString(elem.UserName)
			}
		case "img":
			if elem.ImageKey != "" {
				media = append(media, im.MediaRef{
					Kind:       im.MediaKindImage,
					MessageRef: msgID,
					ResourceID: elem.ImageKey,
					FileName:   elem.ImageKey + ".png",
					MimeType:   "image/png",
				})
			}
		}
	}
	return strings.TrimSpace(buf.String()), media
}

func hasBotMention(mentions []*larkim.MentionEvent, botOpenID string) bool {
	for _, m := range mentions {
		if m == nil {
			continue
		}
		if botOpenID != "" && m.Id != nil && deref(m.Id.OpenId) == botOpenID {
			return true
		}
		if botOpenID == "" && deref(m.MentionedType) == "bot" {
			return true
		}
	}
	return false
}

func stripBotMentions(text string, mentions []*larkim.MentionEvent, botOpenID string) string {
	out := text
	for _, m := range mentions {
		if m == nil {
			continue
		}
		key := deref(m.Key)
		if key == "" {
			continue
		}
		isBot := (botOpenID != "" && m.Id != nil && deref(m.Id.OpenId) == botOpenID) ||
			(botOpenID == "" && deref(m.MentionedType) == "bot")
		if isBot {
			out = strings.ReplaceAll(out, key, "")
			continue
		}
		if name := deref(m.Name); name != "" {
			out = strings.ReplaceAll(out, key, "@"+name)
		}
	}
	return strings.TrimSpace(out)
}

func parseMillisTime(raw string, fallback time.Time) time.Time {
	ms, err := strconv.ParseInt(strings.TrimSpace(raw), 10, 64)
	if err != nil || ms <= 0 {
		return fallback
	}
	return time.UnixMilli(ms).UTC()
}

func deref(s *string) string {
	if s == nil {
		return ""
	}
	return *s
}
