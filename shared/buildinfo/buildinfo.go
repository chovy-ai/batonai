// Package buildinfo stores build metadata injected by the build command.
package buildinfo

// Version is the release or development version.
var Version = "dev"

// Commit is the source revision.
var Commit = "unknown"

// Channel distinguishes developer builds from packaged releases.
var Channel = "dev"
