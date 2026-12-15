#!/usr/bin/env python3
"""Zero-dependency catalog helper for BatonAI sandbox template manifests.

Discovers, validates, queries, and builds GitHub Actions matrices from
deploy/sandboxes/<id>/template.yaml files.
"""

from __future__ import annotations

import argparse
import json
import pathlib
import re
import sys
from typing import Any

ID_RE = re.compile(r"^[a-z0-9][a-z0-9-]*$")
VALID_KINDS = {"agent"}
VALID_INSTANCE_TYPES = {"default", "vm"}
VALID_BINARIES = {"agent-sandbox", "executor"}
SHARED_TRIGGER_PREFIXES = (
    "sandboxes/",
    "daemon/",
    "shared/",
)
SHARED_TRIGGER_EXACT = {
    "go.work",
    "go.work.sum",
    "deploy/sandboxes/build.sh",
    "deploy/sandboxes/verify.sh",
    "deploy/sandboxes/templates.py",
    ".github/workflows/deploy-sandbox-agent37.yml",
}


def _strip_comment(line: str) -> str:
    in_single = False
    in_double = False
    escaped = False
    out: list[str] = []
    for ch in line:
        if escaped:
            out.append(ch)
            escaped = False
            continue
        if in_double and ch == "\\":
            out.append(ch)
            escaped = True
            continue
        if ch == "'" and not in_double:
            in_single = not in_single
        elif ch == '"' and not in_single:
            in_double = not in_double
        elif ch == "#" and not in_single and not in_double:
            if not out or out[-1].isspace():
                break
        out.append(ch)
    return "".join(out).rstrip()


def _parse_scalar(raw: str) -> Any:
    raw = raw.strip()
    if raw == "":
        return ""
    if len(raw) >= 2 and raw[0] == '"' and raw[-1] == '"':
        return json.loads(raw)
    if len(raw) >= 2 and raw[0] == "'" and raw[-1] == "'":
        return raw[1:-1].replace("''", "'")
    if raw == "true":
        return True
    if raw == "false":
        return False
    if raw == "null":
        return None
    if re.fullmatch(r"-?[0-9]+", raw):
        return int(raw)
    if raw == "[]":
        return []
    if raw == "{}":
        return {}
    return raw


def parse_simple_yaml(text: str, source: pathlib.Path) -> dict[str, Any]:
    """Parse a clean, indentation-based subset of YAML used by template.yaml."""
    raw_lines: list[tuple[int, int, str]] = []
    for lineno, line in enumerate(text.splitlines(), start=1):
        if "\t" in line:
            raise ValueError(f"{source}:{lineno}: tabs are not allowed in YAML")
        cleaned = _strip_comment(line)
        if not cleaned.strip():
            continue
        indent = len(cleaned) - len(cleaned.lstrip(" "))
        raw_lines.append((lineno, indent, cleaned.strip()))

    def parse_block(idx: int, min_indent: int) -> tuple[Any, int]:
        if idx >= len(raw_lines):
            return {}, idx
        lineno, indent, content = raw_lines[idx]
        if content.startswith("- ") or content == "-":
            items: list[Any] = []
            while idx < len(raw_lines):
                ln, ind, text_line = raw_lines[idx]
                if ind < min_indent:
                    break
                if ind != indent or not (text_line.startswith("- ") or text_line == "-"):
                    raise ValueError(f"{source}:{ln}: unexpected list indentation or item")
                rest = text_line[2:].strip() if text_line.startswith("- ") else ""
                idx += 1
                if rest:
                    items.append(_parse_scalar(rest))
                else:
                    if idx < len(raw_lines) and raw_lines[idx][1] > ind:
                        child, idx = parse_block(idx, raw_lines[idx][1])
                        items.append(child)
                    else:
                        items.append(None)
            return items, idx

        mapping: dict[str, Any] = {}
        while idx < len(raw_lines):
            ln, ind, text_line = raw_lines[idx]
            if ind < min_indent:
                break
            if ind != indent:
                raise ValueError(f"{source}:{ln}: unexpected indentation {ind}, expected {indent}")
            if ":" not in text_line:
                raise ValueError(f"{source}:{ln}: expected key: value, got {text_line!r}")
            key, _, val = text_line.partition(":")
            key = key.strip()
            val = val.strip()
            if not key:
                raise ValueError(f"{source}:{ln}: empty key")
            if key in mapping:
                raise ValueError(f"{source}:{ln}: duplicate key {key!r}")
            idx += 1
            if val != "":
                mapping[key] = _parse_scalar(val)
            else:
                if idx < len(raw_lines) and raw_lines[idx][1] > ind:
                    child, idx = parse_block(idx, raw_lines[idx][1])
                    mapping[key] = child
                else:
                    mapping[key] = {}
        return mapping, idx

    result, next_idx = parse_block(0, 0)
    if next_idx != len(raw_lines) or not isinstance(result, dict):
        raise ValueError(f"{source}: top-level document must be a YAML mapping")
    return result


def load_templates(sandboxes_dir: pathlib.Path) -> list[dict[str, Any]]:
    if not sandboxes_dir.is_dir():
        raise ValueError(f"sandboxes directory does not exist: {sandboxes_dir}")

    templates: list[dict[str, Any]] = []
    for entry in sorted(sandboxes_dir.iterdir()):
        if not entry.is_dir() or entry.name.startswith("."):
            continue
        manifest = entry / "template.yaml"
        if not manifest.is_file():
            continue
        data = parse_simple_yaml(manifest.read_text(encoding="utf-8"), manifest)
        tpl = normalize_and_validate_one(data, entry, manifest)
        templates.append(tpl)

    validate_catalog(templates)
    templates.sort(key=lambda t: (not t["is_default"], t["id"]))
    return templates


def normalize_and_validate_one(
    data: dict[str, Any], template_dir: pathlib.Path, manifest: pathlib.Path
) -> dict[str, Any]:
    tpl_id = str(data.get("id", "")).strip()
    if not tpl_id or not ID_RE.fullmatch(tpl_id):
        raise ValueError(f"{manifest}: invalid id {tpl_id!r}")
    if tpl_id != template_dir.name:
        raise ValueError(f"{manifest}: id {tpl_id!r} must match directory name {template_dir.name!r}")

    display_name = str(data.get("display_name", "")).strip()
    if not display_name:
        raise ValueError(f"{manifest}: display_name is required")

    description = str(data.get("description", "")).strip()
    kind = str(data.get("kind", "")).strip()
    if kind not in VALID_KINDS:
        raise ValueError(f"{manifest}: unsupported kind {kind!r}")

    is_default = data.get("is_default", False)
    if not isinstance(is_default, bool):
        raise ValueError(f"{manifest}: is_default must be a boolean")

    tags_raw = data.get("tags", [])
    if not isinstance(tags_raw, list) or not all(isinstance(x, str) and x.strip() for x in tags_raw):
        raise ValueError(f"{manifest}: tags must be a list of non-empty strings")
    tags = [x.strip() for x in tags_raw]

    agent37 = data.get("agent37")
    if not isinstance(agent37, dict):
        raise ValueError(f"{manifest}: agent37 section is required")
    template_name = str(agent37.get("template_name", "")).strip()
    if not template_name or not ID_RE.fullmatch(template_name):
        raise ValueError(f"{manifest}: invalid agent37.template_name {template_name!r}")

    default_port = agent37.get("default_port", 8080)
    if not isinstance(default_port, int) or default_port <= 0 or default_port > 65535:
        raise ValueError(f"{manifest}: invalid agent37.default_port {default_port!r}")

    instance_type = str(agent37.get("instance_type", "default")).strip()
    if instance_type not in VALID_INSTANCE_TYPES:
        raise ValueError(f"{manifest}: invalid agent37.instance_type {instance_type!r}")

    build = data.get("build")
    if not isinstance(build, dict):
        raise ValueError(f"{manifest}: build section is required")
    dockerfile = str(build.get("dockerfile", "Dockerfile")).strip()
    dockerfile_path = template_dir / dockerfile
    if not dockerfile_path.is_file():
        raise ValueError(f"{manifest}: dockerfile not found at {dockerfile_path}")

    local_tag = str(build.get("local_tag", f"batonai-{tpl_id}-sandbox:local")).strip()
    binaries_raw = build.get("binaries", ["agent-sandbox", "executor"])
    if not isinstance(binaries_raw, list) or not binaries_raw:
        raise ValueError(f"{manifest}: build.binaries must be a non-empty list")
    binaries: list[str] = []
    for b in binaries_raw:
        bs = str(b).strip()
        if bs not in VALID_BINARIES:
            raise ValueError(f"{manifest}: unknown binary {bs!r} in build.binaries")
        binaries.append(bs)

    build_args_raw = build.get("build_args", {})
    if not isinstance(build_args_raw, dict):
        raise ValueError(f"{manifest}: build.build_args must be a mapping")
    build_args = {str(k): str(v) for k, v in build_args_raw.items()}

    verify = data.get("verify", {})
    if not isinstance(verify, dict):
        raise ValueError(f"{manifest}: verify section must be a mapping")
    check_command = str(verify.get("check_command", "")).strip()

    return {
        "id": tpl_id,
        "dir": str(template_dir),
        "display_name": display_name,
        "description": description,
        "kind": kind,
        "vendor": "agent37",
        "is_default": is_default,
        "tags": tags,
        "agent37": {
            "template_name": template_name,
            "default_port": default_port,
            "instance_type": instance_type,
        },
        "build": {
            "dockerfile": dockerfile,
            "dockerfile_path": str(dockerfile_path),
            "local_tag": local_tag,
            "binaries": binaries,
            "build_args": build_args,
        },
        "verify": {
            "check_command": check_command,
        },
    }


def validate_catalog(templates: list[dict[str, Any]]) -> None:
    if not templates:
        raise ValueError("no sandbox templates found (expected deploy/sandboxes/<id>/template.yaml)")
    seen_ids: set[str] = set()
    seen_vendor_names: set[str] = set()
    defaults_by_kind: dict[str, list[str]] = {}
    for t in templates:
        tid = t["id"]
        if tid in seen_ids:
            raise ValueError(f"duplicate template id {tid!r}")
        seen_ids.add(tid)

        vname = t["agent37"]["template_name"]
        if vname in seen_vendor_names:
            raise ValueError(f"duplicate agent37.template_name {vname!r}")
        seen_vendor_names.add(vname)

        if t["is_default"]:
            defaults_by_kind.setdefault(t["kind"], []).append(tid)

    for kind in {t["kind"] for t in templates}:
        defs = defaults_by_kind.get(kind, [])
        if len(defs) != 1:
            raise ValueError(f"kind {kind!r} must have exactly one is_default: true template, found {defs}")


def find_template(templates: list[dict[str, Any]], query: str) -> dict[str, Any]:
    q = query.strip()
    if not q:
        for t in templates:
            if t["is_default"]:
                return t
        return templates[0]
    for t in templates:
        if t["id"] == q or t["agent37"]["template_name"] == q:
            return t
    known = ", ".join(t["id"] for t in templates)
    raise ValueError(f"unknown sandbox template {q!r}; available: {known}")


def select_matrix(
    templates: list[dict[str, Any]], select: str | None, changed_files: list[str]
) -> list[dict[str, Any]]:
    chosen: list[dict[str, Any]]
    if select is not None:
        raw = select.strip()
        if not raw or raw.lower() == "all":
            chosen = list(templates)
        else:
            seen: set[str] = set()
            chosen = []
            for part in raw.split(","):
                part = part.strip()
                if not part:
                    continue
                tpl = find_template(templates, part)
                if tpl["id"] not in seen:
                    seen.add(tpl["id"])
                    chosen.append(tpl)
    else:
        rebuild_all = False
        affected_ids: set[str] = set()
        for f in changed_files:
            path = f.strip().lstrip("./")
            if not path:
                continue
            if path in SHARED_TRIGGER_EXACT or path.startswith(SHARED_TRIGGER_PREFIXES):
                rebuild_all = True
                break
            if path.startswith("deploy/sandboxes/"):
                rest = path[len("deploy/sandboxes/") :]
                first_seg = rest.split("/", 1)[0]
                if any(t["id"] == first_seg for t in templates):
                    affected_ids.add(first_seg)
        if rebuild_all:
            chosen = list(templates)
        else:
            chosen = [t for t in templates if t["id"] in affected_ids]

    return [
        {
            "id": t["id"],
            "display_name": t["display_name"],
            "template_name": t["agent37"]["template_name"],
            "default_port": str(t["agent37"]["default_port"]),
            "instance_type": t["agent37"]["instance_type"],
            "local_tag": t["build"]["local_tag"],
        }
        for t in chosen
    ]


def main() -> int:
    default_dir = pathlib.Path(__file__).resolve().parent
    parser = argparse.ArgumentParser(description="Inspect and validate BatonAI sandbox templates.")
    parser.add_argument(
        "--dir",
        type=pathlib.Path,
        default=default_dir,
        help="Path to deploy/sandboxes directory",
    )
    sub = parser.add_subparsers(dest="command", required=True)

    p_list = sub.add_parser("list", help="List available sandbox templates")
    p_list.add_argument("--json", action="store_true", help="Emit JSON array")
    p_list.add_argument("--ids", action="store_true", help="Emit template IDs one per line")

    p_get = sub.add_parser("get", help="Print JSON metadata for a single template")
    p_get.add_argument("template", nargs="?", default="", help="Template ID or Agent37 template_name (default: default template)")

    sub.add_parser("validate", help="Validate all template.yaml files")

    p_matrix = sub.add_parser("matrix", help="Emit GitHub Actions matrix JSON")
    p_matrix.add_argument("--select", default=None, help="Explicit selection ('all' or comma-separated IDs)")
    p_matrix.add_argument("--changed-files-stdin", action="store_true", help="Read newline-delimited changed file paths from stdin")
    p_matrix.add_argument("--changed-file", action="append", default=[], help="Changed file path (repeatable)")

    args = parser.parse_args()
    try:
        templates = load_templates(args.dir)
        if args.command == "validate":
            print(f"Validated {len(templates)} sandbox templates: {', '.join(t['id'] for t in templates)}")
            return 0
        if args.command == "list":
            if args.json:
                print(json.dumps(templates, indent=2))
            elif args.ids:
                for t in templates:
                    print(t["id"])
            else:
                for t in templates:
                    mark = " (default)" if t["is_default"] else ""
                    tags = ",".join(t["tags"])
                    print(
                        f"{t['id']:<18} agent37={t['agent37']['template_name']:<26} "
                        f"port={t['agent37']['default_port']} tags=[{tags}]{mark}"
                    )
            return 0
        if args.command == "get":
            tpl = find_template(templates, args.template)
            print(json.dumps(tpl, indent=2))
            return 0
        if args.command == "matrix":
            changed = list(args.changed_file)
            if args.changed_files_stdin:
                changed.extend(sys.stdin.read().splitlines())
            items = select_matrix(templates, args.select, changed)
            print(json.dumps(items, separators=(",", ":")))
            return 0
    except ValueError as err:
        print(f"error: {err}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
