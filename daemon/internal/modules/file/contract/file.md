# File operations

`POST /files` accepts a raw request body, a MIME type in `Content-Type`, and a URI-encoded filename in `X-File-Name`. It requires the daemon bearer token. `FileService/ImportFile` copies a local image. Both operations cap content at 25 MiB and return its `file_id`, name, MIME type, and size.

`GET /files/{id}` supports byte ranges. It requires a `key` query parameter derived by applying HMAC-SHA256 with the bearer token to the label `batonai:file` and hex-encoding the result. The renderer derives this value using WebCrypto.
