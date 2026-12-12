#!/usr/bin/env python3
"""Builds, copies and verifies the T3 Code source staged under vendor/t3code/.

Every file is read from the upstream Git object database at BASELINE, never from
a working tree, so the result does not depend on what is checked out there.

    python3 t3_vendor.py build  --upstream <clone> --out MANIFEST.tsv
    python3 t3_vendor.py copy   --upstream <clone> --manifest MANIFEST.tsv --dest vendor/t3code
    python3 t3_vendor.py verify --manifest MANIFEST.tsv --dest vendor/t3code
    python3 t3_vendor.py report --upstream <clone>

Python 3.9 or later, standard library only. Exit status is 0 on success and 1
when a check fails; the reason is printed to stderr.
"""

import argparse
import hashlib
import json
import os
import posixpath
import re
import subprocess
import sys

BASELINE = "7289d3243567d0331fe58805db17135e15070b1a"
WEB = "apps/web/src"
PACKAGES = "packages"
HEADER = ["path", "sha256", "module", "kind", "lines", "status"]
# Files the port adds next to the copied tree. They are not upstream files.
LOCAL_FILES = {"README.md", "MANIFEST.tsv"}
EXTRA = [
    ("LICENSE", "meta", "license"),
    (WEB + "/index.css", "theme", "style"),
    # The English source strings and upstream's Chinese translation, keyed by the same hash.
    (WEB + "/i18n/translations/en.json", "i18n", "text"),
    (WEB + "/i18n/translations/zh.json", "i18n", "text"),
]

# Ordered: the first rule that matches a path under apps/web/src names its module.
RULES = [
    ("G4", r"^components/pullRequest/(guide/|PullRequestStack|PullRequestGuideTab|pullRequestStackSnapshot)|usePullRequestStack"),
    ("G5", r"^components/pullRequest/(ThreadPullRequestsPanel|LinkPullRequestDialog|PullRequestLinkPreview|PullRequestThreadLinks|useThreadLinkedPullRequest|PullRequestCandidatePicker|pullRequestLinkContextMenu|pullRequestProjectAssignment)|^components/chat/(ThreadDetailsPr|usePullRequestDraftThread)|^components/(PullRequestThreadDialog|PullRequestContextDetails)"),
    ("G2", r"^components/pullRequest/(PullRequestsPage|PullRequestsColumn|PullRequestList|PullRequestRow|PullRequestCompactFilterMenu|PullRequestsUnavailable|pullRequestList|usePullRequestListView|pullRequestSavedViews|usePullRequestIntentPrefetch|PullRequestGhosts|PullRequestSpeedActions)|^routes/_chat\.pull-requests"),
    ("G3", r"^components/pullRequest/"),
    ("G6", r"^components/(diffs/|DiffPanel|DiffWorkerPool|DiffFilePathCopy)|^diffPanelStore|^diffFileActions|^components/chat/DiffStatLabel|^reviewCommentContext|^lib/(diff|review)"),
    ("G1", r"^components/(GitActionsControl|BranchToolbar|BranchPicker|WorktreeBaseBranchPicker|WorktreeRepositoriesControl|WorktreeLayoutApproval|PreviousWorktreeItem|SourceControl)|^components/chat/(WorktreeSetupCard|useWorktreeSetup|ThreadWorkspaceDialog|ThreadRepositorySections)|^sourceControlPresentation|^worktree|^state/(git|vcs|sourceControl)|^threadRepositoryPinsStore"),
    ("G7", r"^components/issue/|^routes/_chat\.issues|^components/chat/ThreadDetailsIssueRows|^state/issue"),
    ("A2", r"^components/(Sidebar|sidebar/|threadActionMenu|ThreadStatusIndicators|SavedViewsMenu|CustomSnooze|customSnooze|ThreadGroupDialog|ThreadHoverCard|ThreadChipHoverCard|Project(Favicon|Monogram|PinButton|EnvironmentBadge|ComboboxRow)|NoProjectsHero|AddProjectToMachine|threadSidebarWidth)|^sidebar|^threadSelectionStore|^advanceToNextThread|^settleAndAdvance|^environmentGrouping"),
    ("A9", r"^components/CommandPalette|^commandPalette"),
    ("A8", r"^components/chat/(ComposerPendingApproval|ComposerPendingUserInput|TimelinePendingApproval|usePendingThreadRequests|SecretRequestCard|LinkRequestCard|HandoffRequestCard|FeedbackRequestCard|ChildThreadApprovals|ApprovalText|PushHooksApproval|McpSignIn)|^pendingUserInput|^questionAttachments|^components/permissions/"),
    ("A7", r"^components/chat/(Model|ProviderModelPicker|TraitsPicker|TraitsSpeed|ComposerModelEffort|EffortGlyph|runtimeModeConfig|Provider|providerIconUtils|modelPickerKeys|useApplyThreadModelPick|useComposerProviderModel|composerProviderState|ComposerAddProvider|composerModelMentions|useMultipleModelSend|ComposerUsageLimits|UsageLimitRecovery|useUsageLimitsPanel)|^provider(Instances|Models|AuthDelivery)|^modelSelection|^components/usage/"),
    ("A6", r"^components/chat/(useComposerSend|chatViewSend|ComposerPrimaryActions|QueuedRunsControl|useQueuedRunEdit|queuedMessageEdit|optimisticUserMessages|composerSend|composerSubmission|useForceStopThread|ComposerHeldSend|useLocalDispatchState|pendingDraftWork)"),
    ("A5", r"^components/chat/(ChatComposer|Composer|composer|useComposer|CollapsedComposerPrompt|CompactComposerControls|ReadOnlyComposerBar|preparingComposerImages|restingComposer|useRestingComposer|useSystemComposerBanners|usePasteToFocusComposer|useFocusComposerOnThreadOpen|usePromptSuggestion|TerminalContextInlineChip|UserMessageContextChips|threadContextDr|ThreadContextDragGhost|folderDrop|workspaceFileDrop|SkillInlineText|FileTagChip|freshSessionArms)|^components/(ComposerPromptEditorTiptap|composer|ComposerContext|ContextChip|contextChipParts|contextPresentationRegistry|EnvironmentContextChip|ThreadContextChip|ThreadLinkPicker)|^composer|^promptStashStore|^providerSkillSearch"),
    ("A4b", r"^components/chat/(TimelineWork|TimelineToolActivity|V2|WorkLog|ProposedPlanCard|CommandOutputPanel|ShellCommandBlock|File(Read|Search|Tool)|useFileReadHighlighting|BackgroundWorkDetails|ThreadSubagentsPanel|threadSubagentsPanel|ProviderSubagentBar|SubagentTooltip|NativeChildWork|TimelineV2|compaction|AgentElapsed|WorkflowOpeningBlock|ThreadLineageWorkflowRow)|^components/CommandBlock|^proposedPlan|^state/v2ItemSupport"),
    ("A4a", r"^components/(ChatMarkdown)|^components/chat/(Markdown|markdown|ChatMarkdownMedia|TimelineUserMessageRow|TimelineAssistantRows|AssistantCitation|assistantCitation|useAssistantCitation|citationProcedure|AssistantSelectionToolbar|MessageCopyButton|MermaidDiagram|tablePng|ExpandedImage|ZoomableImage|ImageAnnotationOverlay|HtmlRender|Highlighted|UserMessageReviewComment|copySnapshot|hostImageUrl|useTallEnoughToFold|externalLinkContextMenu|useAttachmentPreviewHandoff|SnapShotAttachment|ReadAloud)|^markdown/|^components/media/|^components/promptLinks/"),
    ("A3", r"^components/chat/(MessagesTimeline|ThreadTimeline|ReadOnlyThreadTimeline|Timeline|timeline|useTimeline|pageScrollController|ThreadFind|threadFind|useThreadFind|ThreadVisitWatermark|turnDetailAnnouncement|ThreadActivityAnnouncer)|^components/FindBar"),
    ("A10", r"^components/chat/(ThreadDetails|threadDetails|ThreadRelationship|ThreadServersPanel|ThreadAutomationsPanel|ThreadNow|ThreadStatusLine)|^threadDetailsExpandedStore"),
    ("B2", r"^components/(ThreadTerminalDrawer|PersistentThreadTerminals|terminal/)|^terminal|^components/chat/(ChatTerminalDrawers|useChatTerminalActions)|^state/terminal|^portDiscovery"),
    ("B1", r"^components/files/|^file|^lib/file"),
    ("B3", r"^components/(preview/|device/)|^browser|^preview|^state/(preview|device|portForwards)"),
    ("B4", r"^components/settings/|^routes/_chat\.settings|^editor|^keybinding|^theme|^appearance|^vscodeTheme"),
    ("B5", r"^speech/|^components/chat/(Voice|GlobalVoiceInput)"),
    ("B6", r"^components/(cloud/|clerk/|auth/|guest/|onboarding/|workflows/|mcp/|desktop/|search/)|^cloud/|^onboarding/|^routes/(welcome|pair|connect|approve|guest|_chat\.(workflows|usage))|^components/chat/(Guest|guest|McpApp|mcpApp|ChatGptSharing|LinkedThread|SideThreadPane|useSideChat|ThreadHandoff|useHandoffProject|GuestShare)"),
    ("C1", r"^components/ui/"),
    ("A1", r"^components/(ChatView|AppSidebarLayout|ThreadRouteView|RightPanel|AppRouteModal|WorkspacePage|WorkspaceBreadcrumb|NoActiveThreadState|PageEmptyState|HostedEmptyState|ThreadPopoutHost|DialogWindow|LazyRootDialogs|HistorySwipe|RenderErrorBoundary)|^components/chat/|^routes/|^AppRoot|^appInit|^router|^rightPanel|^threadRoutes|^uiStateStore|^closedViewStore|^reopenClosedView|^threadPopout"),
    ("C2", r"^(state|connection|rpc|environments)/"),
    ("C3", r".*"),
]
RULES = [(name, re.compile(pattern)) for name, pattern in RULES]

P0 = {"A1", "A2", "A3", "A4a", "A4b", "A5", "A6", "A7", "A8", "A10"}
# The closure may enter these modules. Every other module is a cut edge.
FOLLOW = P0 | {"C1", "C3"}
EXCLUDE = re.compile(
    r"^components/usage/"
    r"|^components/sidebar/(updateEverything|useUpdateEverything|UpdateEverything|SidebarUpdate|DesktopUpdateStatus|SidebarProviderUpdatePill)"
    r"|GitHubStarPrompt"
    r"|^components/T3(Wordmark|AppIcon)\."
)

# D11: subpaths of @t3tools/client-runtime and @t3tools/shared that are business
# logic and stay upstream. Everything else that P0 imports is UI logic and is copied.
BUSINESS_CLIENT_RUNTIME = re.compile(
    r"^@t3tools/client-runtime/(state/(?!thread-status$|thread-sort$|turn-item-presentation$|subagent-display$|provider-instance-display$|thread-activity-announcement$|context-window$|item-support$)"
    r"|environment|errors|connection|rpc|operations|source-control-clients|side-thread|handoff|link-request|linked-thread|thread-pull-request|pull-request|issue-links|change-request-links|worktree-setup|secret-request|feedback-request|voice-input|read-aloud|provider-clients|providerSkills|providerUpdateRequiredModels|providerSubProviders|connect-device-notices|host-pressure-dismissals|load-balancing|saved-views|search-query-history|navigation-entries|project-favicon-cache|workspace-basename-lookup|relay|device|authorization|platform|preview|mcpApps|zip)"
)
BUSINESS_SHARED = re.compile(
    r"^@t3tools/shared/(serverSettings|connectAuth|remote|releaseResource|cliRelease|codexAuthHandoff|t3ProjectFile|projectScripts|projectScriptsCopy|cloneUrl|mcpApp|triagePrompt|speech|terminalOutput|terminalLabelsCopy|preview|pullRequestAnchor|threadPullRequests|composerPullRequestMatches|reviewCommentFormat|projectSettings|semver|routineSpan|agentTools|t3McpToolPresentation|threadTranscript|filePreview|favicon|projectFavicon|usageLimits|usageLimitsCopy|threadSearch|claudeCompaction|codexArtifactTemplates|codexArtifactTemplatesCopy|assistantInsights)$"
)
UI_LOGIC_PACKAGES = ("client-runtime", "shared")

IMPORT = re.compile(
    r"""(?:^|\n)\s*(?:import|export)\s+(type\s+)?[^;]*?from\s+["']([^"']+)["']"""
    r"""|import\(\s*["']([^"']+)["']\s*\)"""
    r"""|(?:^|\n)\s*import\s+["']([^"']+)["']"""
)
SOURCE = re.compile(r"\.tsx?$")
TEST_SUFFIXES = (".test.ts", ".test.tsx", ".browser.test.tsx")


def fail(message):
    print("error: " + message, file=sys.stderr)
    sys.exit(1)


class Upstream:
    """Reads paths and blobs of the baseline commit from a clone."""

    def __init__(self, root):
        self.root = root
        if not os.path.isdir(root):
            fail(f"{root} is not a directory")
        kind = self._git("cat-file", "-t", BASELINE, check=False).strip()
        if kind != "commit":
            fail(f"{root} does not contain commit {BASELINE}; run `git fetch origin` in it")
        listing = self._git("ls-tree", "-r", "--name-only", "-z", BASELINE)
        self.paths = set(p for p in listing.split("\0") if p)
        self._cache = {}

    def _git(self, *args, check=True):
        result = subprocess.run(["git", "-C", self.root, *args], capture_output=True)
        if check and result.returncode != 0:
            fail(result.stderr.decode().strip())
        return result.stdout.decode()

    def read(self, path):
        if path not in self._cache:
            result = subprocess.run(
                ["git", "-C", self.root, "cat-file", "blob", f"{BASELINE}:{path}"],
                capture_output=True,
            )
            if result.returncode != 0:
                fail(f"cannot read {path} at {BASELINE}")
            self._cache[path] = result.stdout
        return self._cache[path]

    def text(self, path):
        return self.read(path).decode("utf8")

    def resolve(self, base):
        for suffix in ("", ".ts", ".tsx", "/index.ts", "/index.tsx"):
            if base + suffix in self.paths:
                return base + suffix
        return None


class Resolver:
    def __init__(self, upstream):
        self.upstream = upstream
        self._exports = {}

    def package(self, specifier):
        match = re.match(r"^@t3tools/([^/]+)(?:/(.*))?$", specifier)
        if not match:
            return None
        name, subpath = match.group(1), match.group(2)
        root = f"{PACKAGES}/{name}"
        manifest = root + "/package.json"
        if manifest not in self.upstream.paths:
            return None
        if name not in self._exports:
            self._exports[name] = json.loads(self.upstream.text(manifest)).get("exports") or {}
        target = self._exports[name].get("./" + subpath if subpath else ".")
        while isinstance(target, dict):
            target = target.get("types") or target.get("import") or target.get("default")
        if isinstance(target, str):
            found = self.upstream.resolve(posixpath.normpath(root + "/" + target))
            if found:
                return found
        return self.upstream.resolve(f"{root}/src/{subpath or 'index'}")

    def local(self, importer, specifier):
        if specifier.startswith("~/"):
            return self.upstream.resolve(WEB + "/" + specifier[2:])
        if specifier.startswith("."):
            return self.upstream.resolve(
                posixpath.normpath(posixpath.dirname(importer) + "/" + specifier)
            )
        return None


def imports(source):
    for match in IMPORT.finditer(source):
        yield bool(match.group(1)), match.group(2) or match.group(3) or match.group(4)


def module_of(relative):
    for name, pattern in RULES:
        if pattern.search(relative):
            return name
    raise AssertionError(relative)


def is_business(specifier):
    return bool(BUSINESS_CLIENT_RUNTIME.search(specifier) or BUSINESS_SHARED.search(specifier))


def analyse(upstream):
    resolver = Resolver(upstream)
    web = sorted(
        p[len(WEB) + 1 :]
        for p in upstream.paths
        if p.startswith(WEB + "/")
        and SOURCE.search(p)
        and ".test." not in p
        and not p.endswith(".d.ts")
        and "routeTree.gen" not in p
    )
    module = {relative: module_of(relative) for relative in web}

    selected = set(r for r in web if module[r] in P0 and not EXCLUDE.search(r))
    queue = sorted(selected)
    specifiers = {}
    cut = {}
    while queue:
        relative = queue.pop()
        path = WEB + "/" + relative
        for type_only, specifier in imports(upstream.text(path)):
            if specifier.startswith("@t3tools/"):
                entry = specifiers.setdefault(specifier, [0, 0])
                entry[0] += 1
                entry[1] += 1 if type_only else 0
                continue
            target = resolver.local(path, specifier)
            if not target or not target.startswith(WEB + "/"):
                continue
            target = target[len(WEB) + 1 :]
            if target not in module:
                continue
            if module[target] in FOLLOW:
                if target not in selected and not EXCLUDE.search(target):
                    selected.add(target)
                    queue.append(target)
            else:
                cut.setdefault(module[target], {}).setdefault(target, 0)
                cut[module[target]][target] += 1

    kept, dropped = [], []
    for specifier in sorted(specifiers):
        package = specifier.split("/")[1]
        if package in UI_LOGIC_PACKAGES and not is_business(specifier):
            kept.append(specifier)
        else:
            dropped.append(specifier)

    package_files = set()
    queue = [resolver.package(s) for s in kept]
    unresolved = [s for s, f in zip(kept, queue) if f is None]
    while queue:
        path = queue.pop()
        if not path or path in package_files:
            continue
        package_files.add(path)
        for _type_only, specifier in imports(upstream.text(path)):
            if specifier.startswith("."):
                target = resolver.local(path, specifier)
                if target and SOURCE.search(target):
                    queue.append(target)

    tests = set()
    for relative in selected:
        stem = SOURCE.sub("", WEB + "/" + relative)
        tests.update(stem + s for s in TEST_SUFFIXES if stem + s in upstream.paths)
    package_tests = set()
    for path in package_files:
        candidate = SOURCE.sub("", path) + ".test.ts"
        if candidate in upstream.paths:
            package_tests.add(candidate)

    rows = {}

    def add(path, name, kind):
        data = upstream.read(path)
        lines = data.count(b"\n") + (1 if data and not data.endswith(b"\n") else 0)
        rows[path] = [path, hashlib.sha256(data).hexdigest(), name, kind, str(lines), "pending"]

    for relative in selected:
        add(WEB + "/" + relative, module[relative], "source")
    for path in tests:
        owner = next(
            (r for r in selected if SOURCE.sub("", WEB + "/" + r) == re.sub(r"(\.browser)?\.test\.tsx?$", "", path)),
            None,
        )
        add(path, module[owner] if owner else module_of(path[len(WEB) + 1 :]), "test")
    for path in package_files:
        add(path, "pkg:" + path.split("/")[1], "source")
    for path in package_tests:
        add(path, "pkg:" + path.split("/")[1], "test")
    for path, name, kind in EXTRA:
        add(path, name, kind)

    return {
        "rows": [rows[p] for p in sorted(rows)],
        "web": web,
        "module": module,
        "selected": selected,
        "cut": cut,
        "kept": kept,
        "dropped": dropped,
        "unresolved": unresolved,
        "specifiers": specifiers,
    }


def read_manifest(path):
    with open(path, encoding="utf8") as handle:
        lines = handle.read().split("\n")
    if lines and lines[-1] == "":
        lines.pop()
    if not lines or lines[0].split("\t") != HEADER:
        fail(f"{path} does not start with the header {' '.join(HEADER)}")
    rows = [line.split("\t") for line in lines[1:]]
    for number, row in enumerate(rows, start=2):
        if len(row) != len(HEADER):
            fail(f"{path}:{number} has {len(row)} columns, expected {len(HEADER)}")
    return rows


def format_manifest(rows):
    return "".join("\t".join(row) + "\n" for row in [HEADER, *rows])


def command_build(args):
    result = analyse(Upstream(args.upstream))
    text = format_manifest(result["rows"])
    if args.check:
        with open(args.check, encoding="utf8") as handle:
            current = handle.read()
        # The status column changes as modules are rewritten; compare the rest.
        strip = lambda t: [line.rsplit("\t", 1)[0] for line in t.split("\n")]
        if strip(current) != strip(text):
            fail(f"{args.check} differs from the manifest generated at {BASELINE}")
        print(f"ok: {args.check} matches the generated manifest ({len(result['rows'])} files)")
        return
    with open(args.out, "w", encoding="utf8", newline="") as handle:
        handle.write(text)
    print(f"wrote {args.out}: {len(result['rows'])} files")


def command_copy(args):
    upstream = Upstream(args.upstream)
    rows = read_manifest(args.manifest)
    if os.path.exists(args.dest) and os.listdir(args.dest):
        fail(f"{args.dest} exists and is not empty; copy only into an empty directory")
    for path, digest, *_rest in rows:
        data = upstream.read(path)
        if hashlib.sha256(data).hexdigest() != digest:
            fail(f"{path}: upstream content does not match the manifest")
        target = os.path.join(args.dest, *path.split("/"))
        os.makedirs(os.path.dirname(target), exist_ok=True)
        with open(target, "wb") as handle:
            handle.write(data)
    print(f"copied {len(rows)} files into {args.dest}")


def command_verify(args):
    rows = read_manifest(args.manifest)
    expected = {row[0]: row for row in rows}
    present = set()
    for directory, _names, files in os.walk(args.dest):
        for name in files:
            relative = os.path.relpath(os.path.join(directory, name), args.dest)
            present.add(relative.replace(os.sep, "/"))
    problems = []
    for path in sorted(present - set(expected) - LOCAL_FILES):
        problems.append(f"not in the manifest: {path}")
    for path, row in sorted(expected.items()):
        if path not in present:
            if row[5] == "pending":
                problems.append(f"missing: {path}")
            continue
        if row[5] != "pending":
            problems.append(f"status is {row[5]} but the file is still present: {path}")
            continue
        with open(os.path.join(args.dest, *path.split("/")), "rb") as handle:
            if hashlib.sha256(handle.read()).hexdigest() != row[1]:
                problems.append(f"content changed: {path}")
    for problem in problems:
        print(problem, file=sys.stderr)
    if problems:
        fail(f"{len(problems)} problems in {args.dest}")
    pending = sum(1 for row in rows if row[5] == "pending")
    print(f"ok: {pending} pending files match the manifest, {len(rows) - pending} already removed")


def command_report(args):
    upstream = Upstream(args.upstream)
    result = analyse(upstream)
    rows = result["rows"]

    def total(predicate):
        chosen = [row for row in rows if predicate(row)]
        return len(chosen), sum(int(row[4]) for row in chosen)

    print(f"baseline {BASELINE}")
    print("manifest: %d files, %d lines" % total(lambda r: True))
    print("  web source: %d files, %d lines" % total(lambda r: r[3] == "source" and not r[2].startswith("pkg:")))
    print("  web tests: %d files, %d lines" % total(lambda r: r[3] == "test" and not r[2].startswith("pkg:")))
    print("  package source: %d files, %d lines" % total(lambda r: r[3] == "source" and r[2].startswith("pkg:")))
    print("  package tests: %d files, %d lines" % total(lambda r: r[3] == "test" and r[2].startswith("pkg:")))
    print("by module (source only):")
    for name in sorted(set(row[2] for row in rows)):
        print("  %-20s %4d files %7d lines" % ((name,) + total(lambda r: r[2] == name and r[3] == "source")))
    print(f"package subpaths imported by P0: {len(result['specifiers'])}; copied {len(result['kept'])}, left upstream {len(result['dropped'])}")
    if result["unresolved"]:
        print("unresolved kept subpaths: " + ", ".join(result["unresolved"]))
    controls = sorted(r for r in result["web"] if result["module"][r] == "C1")
    unused = [r for r in controls if r not in result["selected"]]
    print(f"controls: {len(controls)} files, {len(controls) - len(unused)} in the manifest; not used by P0: " + ", ".join(posixpath.basename(r) for r in unused))
    print("cut edges (imports from P0 into modules that are not copied):")
    for name in sorted(result["cut"]):
        files = result["cut"][name]
        print(f"  {name}: {sum(files.values())} imports of {len(files)} files")
    if args.json:
        with open(args.json, "w", encoding="utf8") as handle:
            json.dump(
                {
                    "kept": result["kept"],
                    "dropped": result["dropped"],
                    "cut": result["cut"],
                    "unusedControls": unused,
                },
                handle,
                indent=2,
                sort_keys=True,
            )
            handle.write("\n")


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    commands = parser.add_subparsers(dest="command", required=True)
    build = commands.add_parser("build", help="generate the manifest from the upstream baseline")
    build.add_argument("--upstream", required=True)
    group = build.add_mutually_exclusive_group(required=True)
    group.add_argument("--out")
    group.add_argument("--check", help="compare with an existing manifest instead of writing one")
    build.set_defaults(run=command_build)
    copy = commands.add_parser("copy", help="copy the files of a manifest out of the upstream baseline")
    copy.add_argument("--upstream", required=True)
    copy.add_argument("--manifest", required=True)
    copy.add_argument("--dest", required=True)
    copy.set_defaults(run=command_copy)
    verify = commands.add_parser("verify", help="compare a staged tree with its manifest")
    verify.add_argument("--manifest", required=True)
    verify.add_argument("--dest", required=True)
    verify.set_defaults(run=command_verify)
    report = commands.add_parser("report", help="print the counts behind the manifest")
    report.add_argument("--upstream", required=True)
    report.add_argument("--json")
    report.set_defaults(run=command_report)
    args = parser.parse_args()
    args.run(args)


if __name__ == "__main__":
    main()
