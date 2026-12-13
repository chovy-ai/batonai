package session

import (
	"crypto/sha256"
	"encoding/hex"
	"fmt"

	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/contract"
	"github.com/chovy-ai/batonai/shared/errs"
)

// Receipt binds a client request ID to the SHA-256 fingerprint of its logical payload (B16).
type Receipt struct {
	ID          string
	Fingerprint string
}

// Fingerprint is the hex SHA-256 of data.
func Fingerprint(data []byte) string {
	sum := sha256.Sum256(data)
	return hex.EncodeToString(sum[:])
}

// NewReceipt fingerprints payload's JSON when id is set. An ID longer than contract.MaxRequestID
// fails with errs.ErrInvalidArgument.
func NewReceipt(id string, payload any) (Receipt, error) {
	if id == "" {
		return Receipt{}, nil
	}
	if len(id) > contract.MaxRequestID {
		return Receipt{}, errs.ErrInvalidArgument
	}
	body, err := EncodeJSON(payload)
	if err != nil {
		return Receipt{}, err
	}
	return Receipt{ID: id, Fingerprint: Fingerprint([]byte(body))}, nil
}

// Valid reports whether the caller supplied a request ID.
func (r Receipt) Valid() bool { return r.ID != "" }

// Verify checks a stored fingerprint: the same request ID with different content fails with
// errs.ErrInvalidArgument.
func (r Receipt) Verify(stored string) error {
	if r.Fingerprint != stored {
		return fmt.Errorf("client request ID belongs to different content: %w", errs.ErrInvalidArgument)
	}
	return nil
}

// CreatePayload is the fingerprinted content of CreateConversation.
type CreatePayload struct {
	Provider contract.Provider    `json:"provider"`
	Settings contract.Settings    `json:"settings"`
	First    *contract.SubmitItem `json:"first,omitempty"`
}
