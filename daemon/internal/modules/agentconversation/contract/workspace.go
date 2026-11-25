package contract

import "context"

// ProviderPermission is the user's explicit default for one local provider.
type ProviderPermission struct {
	Provider Provider
	Mode     PermissionMode
}

// FolderProject groups local conversations by working directory.
type FolderProject struct {
	ID          string
	Path        string
	Title       string
	Default     bool
	IconDataURL string
}

// WorkspaceDirectory lists entries in a folder under the conversation's working directory.
type WorkspaceDirectory struct {
	Path      string
	Entries   []WorkspaceEntry
	Truncated bool
}

// WorkspaceEntry identifies a file or directory by a root-relative path.
type WorkspaceEntry struct {
	Name string
	Path string
	Kind string
}

// WorkspaceFile holds bounded text or image bytes for preview.
type WorkspaceFile struct {
	Path      string
	MIMEType  string
	Content   []byte
	Truncated bool
}

// WorkspaceAccess identifies a path in the conversation directory or under one selected preview grant.
type WorkspaceAccess struct {
	Path    string
	GrantID string
}

// WorkspaceLookup identifies an exact resource with bounded candidates from saved conversation content.
type WorkspaceLookup struct {
	Path       string
	Kind       string
	Hints      []string
	Incomplete bool
}

// WorkspaceLocation describes the authorized target or a user-actionable lookup problem.
type WorkspaceLocation struct {
	Location *WorkspaceGrant
	Problem  string
}

// WorkspaceGrant holds the exact file or folder the user selected for one conversation.
type WorkspaceGrant struct {
	ID   string
	Root string
	Path string
	Kind string
}

// WorkspaceService provides safe workspace browsing, preview grants, folder projects, and provider permission defaults.
type WorkspaceService interface {
	SaveProviderPermission(context.Context, string, ProviderPermission) error
	AddFolderProject(context.Context, string) (FolderProject, error)
	ListWorkspaceDirectory(context.Context, string, WorkspaceAccess) (WorkspaceDirectory, error)
	ReadWorkspaceFile(context.Context, string, WorkspaceAccess) (WorkspaceFile, error)
	LocateWorkspaceResource(context.Context, string, WorkspaceLookup) (WorkspaceLocation, error)
	GrantWorkspacePreview(ctx context.Context, id, path, kind string) (WorkspaceGrant, error)
}
