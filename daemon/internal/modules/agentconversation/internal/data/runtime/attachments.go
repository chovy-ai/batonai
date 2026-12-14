package runtime

import (
	"context"
	"fmt"

	"github.com/chovy-ai/batonai/daemon/internal/infra/cloudresource"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/contract"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/internal/biz/conversation"
)

// Attachments adapts cloudresource to the engine; every failure wraps
// contract.ErrAttachmentUnavailable.
type Attachments struct {
	resources cloudresource.Service
}

var _ conversation.Attachments = (*Attachments)(nil)

// NewAttachments builds the adapter without IO.
func NewAttachments(resources cloudresource.Service) *Attachments {
	return &Attachments{resources: resources}
}

// Fetch downloads the attachments and pairs each local path with the attachment's name and mime
// type snapshot.
func (a *Attachments) Fetch(ctx context.Context, attachments []contract.Attachment) ([]contract.ProviderAttachment, error) {
	ids := make([]string, len(attachments))
	for i := range attachments {
		ids[i] = attachments[i].ResourceID
	}
	paths, err := a.resources.Fetch(ctx, ids)
	if err != nil {
		return nil, fmt.Errorf("fetch attachments: %w: %w", contract.ErrAttachmentUnavailable, err)
	}
	out := make([]contract.ProviderAttachment, len(attachments))
	for i := range attachments {
		out[i] = contract.ProviderAttachment{Path: paths[i], MimeType: attachments[i].MimeType, Name: attachments[i].Name}
	}
	return out, nil
}
