package feishu

import (
	"bytes"
	"encoding/json"
	"fmt"
	"strings"

	"github.com/chovy-ai/batonai/daemon/internal/infra/im"
)

func marshalJSONNoEscape(v any) (string, error) {
	var buf bytes.Buffer
	enc := json.NewEncoder(&buf)
	enc.SetEscapeHTML(false)
	if err := enc.Encode(v); err != nil {
		return "", fmt.Errorf("encode json: %w", err)
	}
	return strings.TrimSuffix(buf.String(), "\n"), nil
}

type feishuCard struct {
	Schema string         `json:"schema"`
	Config feishuCardCfg  `json:"config"`
	Header *feishuHeader  `json:"header,omitempty"`
	Body   feishuCardBody `json:"body"`
}

type feishuCardCfg struct {
	WideScreenMode bool `json:"wide_screen_mode"`
	UpdateMulti    bool `json:"update_multi"`
}

type feishuHeader struct {
	Title    feishuPlainText `json:"title"`
	Template string          `json:"template,omitempty"`
}

type feishuPlainText struct {
	Tag     string `json:"tag"`
	Content string `json:"content"`
}

type feishuCardBody struct {
	Elements []any `json:"elements"`
}

// buildOutboundContent returns (msgType, contentJSON) for a Feishu message or edit.
func buildOutboundContent(kind im.MessageKind, title, text, footer, mentionSenderID string, interaction *im.InteractionCardView, imageKeys []string) (string, string, error) {
	switch kind {
	case im.MessageKindPlainText:
		body := strings.TrimSpace(text)
		if mentionSenderID != "" {
			body = fmt.Sprintf(`<at user_id=%q></at> %s`, mentionSenderID, body)
		}
		raw, err := marshalJSONNoEscape(map[string]string{"text": body})
		if err != nil {
			return "", "", fmt.Errorf("marshal feishu text: %w", err)
		}
		return "text", raw, nil
	case im.MessageKindInteractionCard:
		card := buildInteractionCard(interaction)
		raw, err := marshalJSONNoEscape(card)
		if err != nil {
			return "", "", fmt.Errorf("marshal feishu interaction card: %w", err)
		}
		return "interactive", raw, nil
	case im.MessageKindMarkdownCard:
		card := buildMarkdownCard(title, text, footer, mentionSenderID, imageKeys)
		raw, err := marshalJSONNoEscape(card)
		if err != nil {
			return "", "", fmt.Errorf("marshal feishu markdown card: %w", err)
		}
		return "interactive", raw, nil
	default:
		card := buildMarkdownCard(title, text, footer, mentionSenderID, imageKeys)
		raw, err := marshalJSONNoEscape(card)
		if err != nil {
			return "", "", fmt.Errorf("marshal feishu default card: %w", err)
		}
		return "interactive", raw, nil
	}
}

func buildMarkdownCard(title, text, footer, mentionSenderID string, imageKeys []string) feishuCard {
	bodyText := strings.TrimSpace(text)
	if bodyText == "" {
		bodyText = "…"
	}
	if mentionSenderID != "" {
		bodyText = fmt.Sprintf("<at id=%s></at> %s", mentionSenderID, bodyText)
	}
	elements := make([]any, 0, 2+len(imageKeys))
	elements = append(elements, map[string]any{
		"tag":     "markdown",
		"content": bodyText,
	})
	for _, key := range imageKeys {
		if strings.TrimSpace(key) == "" {
			continue
		}
		elements = append(elements, map[string]any{
			"tag":     "img",
			"img_key": key,
			"alt":     feishuPlainText{Tag: "plain_text", Content: "image"},
		})
	}
	if strings.TrimSpace(footer) != "" {
		elements = append(elements, map[string]any{
			"tag":     "markdown",
			"content": fmt.Sprintf("<font color='grey'>%s</font>", strings.TrimSpace(footer)),
		})
	}
	card := feishuCard{
		Schema: "2.0",
		Config: feishuCardCfg{
			WideScreenMode: true,
			UpdateMulti:    true,
		},
		Body: feishuCardBody{Elements: elements},
	}
	if strings.TrimSpace(title) != "" {
		card.Header = &feishuHeader{
			Title:    feishuPlainText{Tag: "plain_text", Content: strings.TrimSpace(title)},
			Template: "blue",
		}
	}
	return card
}

func buildInteractionCard(view *im.InteractionCardView) feishuCard {
	if view == nil {
		return buildMarkdownCard("Interaction", "", "", "", nil)
	}
	template := "orange"
	if view.Resolved {
		template = "green"
	}
	title := strings.TrimSpace(view.Title)
	if title == "" {
		title = "Action Required"
	}
	elements := make([]any, 0, 3+len(view.Options))
	if strings.TrimSpace(view.Summary) != "" {
		elements = append(elements, map[string]any{
			"tag":     "markdown",
			"content": view.Summary,
		})
	}
	if !view.Resolved && len(view.Options) > 0 {
		for _, opt := range view.Options {
			btnType := "default"
			switch opt.Style {
			case "primary":
				btnType = "primary"
			case "danger":
				btnType = "danger"
			}
			label := opt.Label
			if opt.Description != "" {
				label = fmt.Sprintf("%s — %s", opt.Label, opt.Description)
			}
			elements = append(elements, map[string]any{
				"tag":  "button",
				"type": btnType,
				"text": feishuPlainText{Tag: "plain_text", Content: label},
				"value": map[string]any{
					"interaction_id": view.InteractionID,
					"action_value":   opt.Value,
				},
			})
		}
	}
	if strings.TrimSpace(view.StatusNote) != "" {
		elements = append(elements, map[string]any{
			"tag":     "markdown",
			"content": fmt.Sprintf("<font color='grey'>%s</font>", strings.TrimSpace(view.StatusNote)),
		})
	}
	return feishuCard{
		Schema: "2.0",
		Config: feishuCardCfg{
			WideScreenMode: true,
			UpdateMulti:    true,
		},
		Header: &feishuHeader{
			Title:    feishuPlainText{Tag: "plain_text", Content: title},
			Template: template,
		},
		Body: feishuCardBody{Elements: elements},
	}
}
