package agentconversationimpl

import (
	"crypto/sha256"
	"database/sql"
	"encoding/hex"
	"fmt"

	"github.com/chovy-ai/batonai/shared/errs"
)

type requestReceipt struct {
	id          sql.NullString
	fingerprint sql.NullString
}

func newRequestReceipt(id string, payload any) (requestReceipt, error) {
	if id == "" {
		return requestReceipt{}, nil
	}
	if len(id) > 128 {
		return requestReceipt{}, errs.ErrInvalidArgument
	}
	body, err := encode(payload)
	if err != nil {
		return requestReceipt{}, err
	}
	checksum := sha256.Sum256([]byte(body))
	return requestReceipt{id: stringValue(id), fingerprint: stringValue(hex.EncodeToString(checksum[:]))}, nil
}

func (r requestReceipt) verify(stored sql.NullString) error {
	if r.fingerprint != stored {
		return fmt.Errorf("client request ID belongs to different content: %w", errs.ErrInvalidArgument)
	}
	return nil
}
