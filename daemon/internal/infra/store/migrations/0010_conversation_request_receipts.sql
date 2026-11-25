CREATE TABLE conversation_creation_receipt (
  client_request_id TEXT PRIMARY KEY,
  conversation_id TEXT NOT NULL,
  request_fingerprint TEXT NOT NULL
);

ALTER TABLE submission ADD COLUMN client_request_id TEXT;
ALTER TABLE submission ADD COLUMN request_fingerprint TEXT;
CREATE UNIQUE INDEX submission_request ON submission (conversation_id, client_request_id) WHERE client_request_id IS NOT NULL;
