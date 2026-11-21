# Stored files

The store streams uploads into a private temporary file, enforces the caller's byte limit, and computes a SHA-256 digest in the same pass. Identical content shares one file ID and keeps the name recorded by the first upload. An import uses the same write path after checking the local source and media type.

`Retain` records a reference from an owner to a file. `Release` removes all references for that owner. Both join the caller's write transaction. `Put` and `Import` own their transactions. File bytes stay available after the last owner releases them.
