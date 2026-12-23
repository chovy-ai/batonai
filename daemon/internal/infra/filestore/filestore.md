# Stored files

The store streams uploads into a private temporary file, enforces the caller's `MaxBytes` limit (`ErrTooLarge` `204002`), and computes a SHA-256 digest in the same pass. Identical content shares one file ID and keeps the name recorded by the first upload. An import uses the same write path after checking the local source and media type.

## Caller Semantics

- **`Put` / `Import`**：own their write transactions and perform local filesystem IO (staging + rename), so do not call them inside an active `store.InTx`. `Import` requires an absolute path resolving via symlinks to a regular file (`ErrInvalidSource` `204003`), sniffs the media type from the first 512 bytes, and runs `CheckMimeType` before copying.
- **`Get` / `Open`**：return `ErrNotFound` (`204001`) when no record exists for the file ID. `Get` reads from the caller's active transaction if present, otherwise the read-only pool. Callers must close `Content.Body` returned by `Open`.
- **`Retain` / `Release`**：participate in the caller's write transaction when one exists (otherwise open their own `InTx`). `Retain` is idempotent (`ON CONFLICT DO NOTHING`) for a `(file_id, owner_kind, owner_id)` tuple; `Release` removes all references for `(owner_kind, owner_id)` and succeeds with no error when none exist. File bytes remain on disk after the last owner releases them.
