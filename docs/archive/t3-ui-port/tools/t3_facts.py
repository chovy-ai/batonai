#!/usr/bin/env python3
"""Extracts the facts a rewrite card needs from the staged T3 Code source.

    python3 t3_facts.py text     --root vendor/t3code --module A2 > a2-text.tsv
    python3 t3_facts.py icons    --root vendor/t3code --baton . > icons.tsv
    python3 t3_facts.py classes  --root vendor/t3code --module C1 > c1-classes.tsv
    python3 t3_facts.py parts    --root vendor/t3code > c1-parts.tsv
    python3 t3_facts.py controls --root vendor/t3code --baton . > c1-controls.tsv
    python3 t3_facts.py tokens   --root vendor/t3code > tokens.tsv

--root is a tree laid out like the upstream repository (vendor/t3code/ after
phase one). --module may be repeated; without it every module is read. Output
is tab-separated with a header row. Python 3.9 or later, standard library only.

The extraction is textual. It lists what to look at; it does not replace reading
the file. Rows are sorted, so two runs over the same tree give the same bytes.
"""

import argparse
import json
import os
import posixpath
import re
import sys

WEB = "apps/web/src"
CONTROLS = WEB + "/components/ui/"

# Mirrors scripts/arch/ui-boundaries.mjs (UI-COLOR-01, UI-RADIUS-01) and
# scripts/arch/ui-content.mjs (UI-ARBITRARY-01). Update both together.
COLOR_LITERAL = re.compile(
    r"#(?:[\da-f]{8}|[\da-f]{6}|[\da-f]{4}|[\da-f]{3})(?![\w-])"
    r"|\b(?:rgb|rgba|hsl|hsla|hwb|lab|lch|oklab|oklch|color|color-mix)\(",
    re.I,
)
COLOR_UTILITY = re.compile(
    r"^(?:bg|text|border|divide|outline|ring|ring-offset|fill|stroke|accent|caret|decoration|from|via|to|shadow)"
    r"-(?:black|white|(?:slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)-\d+)(?:$|/)"
)
RADIUS_UTILITY = re.compile(
    r"^rounded(?:-(?:s|e|t|r|b|l|ss|se|es|ee|tl|tr|br|bl))?(?:-(none|xs|sm|md|lg|xl|full|\(--baton-radius-[\w-]+\)))?$"
)
ARBITRARY_UTILITY = re.compile(r"^!?(?:-?[\w@/-]+-\[.+\]|\[[a-z-]+:.+\])!?$", re.I)
STRING = re.compile(r'"((?:[^"\\\n]|\\.)*)"|\'((?:[^\'\\\n]|\\.)*)\'|`((?:[^`\\]|\\.)*)`')

# Controls that are helpers of another control share its directory.
CONTROL_DIRECTORY = {
    "sidebarState": "sidebar",
    "toast.logic": "toast",
    "toastHelpers": "toast",
    "anchoredCopyToast": "toast",
    "dialog-styles": "dialog",
    "portal-container": "overlay-support",
    "open-popups": "overlay-support",
    "closing-positioner": "overlay-support",
}


def fail(message):
    print("error: " + message, file=sys.stderr)
    sys.exit(1)


def kebab(name):
    name = re.sub(r"[._]", "-", name)
    name = re.sub(r"([a-z0-9])([A-Z])", r"\1-\2", name)
    name = re.sub(r"([A-Z]+)([A-Z][a-z])", r"\1-\2", name)
    return name.lower()


def load(args, kinds=("source",)):
    manifest = args.manifest or os.path.join(args.root, "MANIFEST.tsv")
    if not os.path.isfile(manifest):
        fail(f"{manifest} not found; pass --manifest")
    with open(manifest, encoding="utf8") as handle:
        rows = [line.split("\t") for line in handle.read().split("\n")[1:] if line]
    modules = set(getattr(args, "module", None) or [])
    known = set(row[2] for row in rows)
    if modules - known:
        fail("unknown module " + ", ".join(sorted(modules - known)) + "; known: " + ", ".join(sorted(known)))
    files = []
    for path, _digest, module, kind, _lines, _status in rows:
        if kind not in kinds or not re.search(r"\.tsx?$", path):
            continue
        if modules and module not in modules:
            continue
        full = os.path.join(args.root, *path.split("/"))
        if not os.path.isfile(full):
            continue
        with open(full, encoding="utf8") as handle:
            files.append((path, module, handle.read()))
    return sorted(files)


def emit(header, rows):
    out = sys.stdout
    out.write("\t".join(header) + "\n")
    for row in rows:
        out.write("\t".join(str(cell).replace("\t", " ").replace("\n", " ") for cell in row) + "\n")


def line_of(text, offset):
    return text.count("\n", 0, offset) + 1


def string_literals(text):
    for match in STRING.finditer(text):
        yield match.start(), next(g for g in match.groups() if g is not None)


# --- text -------------------------------------------------------------------

TEMPLATE = r"`((?:[^`\\]|\\.)*)`"
CONTEXT = r"\(\s*\{\s*(?:context|\$context)\s*:\s*(?:\"((?:[^\"\\]|\\.)*)\"|'((?:[^'\\]|\\.)*)')[^}]*\}\s*\)"
TEXT_FORMS = [
    ("gt`", re.compile(r"\bgt" + TEMPLATE)),
    ("gt({})`", re.compile(r"\bgt" + CONTEXT + TEMPLATE)),
    ("msg`", re.compile(r"\bmsg" + TEMPLATE)),
    ("msg({})`", re.compile(r"\bmsg" + CONTEXT + TEMPLATE)),
    ("msg()", re.compile(r"\bmsg\(\s*(?:\"((?:[^\"\\\n]|\\.)*)\"|'((?:[^'\\\n]|\\.)*)')")),
    ("<T>", re.compile(r"<T(?:\s[^>]*)?>([\s\S]*?)</T>")),
]


def normalise(text):
    """Reduces a source string to the form used as a catalog lookup key."""
    text = re.sub(r"\$\{\{\s*(\w+)\s*(?::[^}]*)?\}\}", r"{\1}", text)
    text = re.sub(r"\$\{[^}]*\}", "{}", text)
    text = re.sub(r"<Var(?:\s[^>]*)?>[\s\S]*?</Var>|<Var[^>]*/>", "{}", text)
    text = re.sub(r"\{\s*\"\s*\"\s*\}|\{\s*' '\s*\}", " ", text)
    text = re.sub(r"<[^>]+>", "", text)
    return re.sub(r"\s+", " ", text).strip()


def flatten(value):
    if isinstance(value, str):
        return value
    if isinstance(value, list):
        # A variable is a one-element list holding its name.
        if len(value) == 1 and isinstance(value[0], str):
            return "{" + value[0] + "}"
        return "".join(flatten(item) for item in value)
    if isinstance(value, dict):
        return flatten(value.get("c", value.get("children", "")))
    return ""


def catalogs(root):
    base = os.path.join(root, *WEB.split("/"), "i18n", "translations")
    try:
        with open(os.path.join(base, "en.json"), encoding="utf8") as handle:
            english = json.load(handle)
        with open(os.path.join(base, "zh.json"), encoding="utf8") as handle:
            chinese = json.load(handle)
    except OSError:
        return {}
    lookup = {}
    for key, value in english.items():
        flat = re.sub(r"\s+", " ", flatten(value)).strip()
        loose = re.sub(r"\{\w*\}", "{}", flat)
        translated = re.sub(r"\s+", " ", flatten(chinese.get(key, ""))).strip()
        lookup.setdefault(flat, translated)
        lookup.setdefault(loose, translated)
    return lookup


def command_text(args):
    lookup = catalogs(args.root)
    rows = []
    for path, module, text in load(args):
        for form, pattern in TEXT_FORMS:
            for match in pattern.finditer(text):
                groups = [g for g in match.groups() if g is not None]
                if not groups:
                    continue
                context = groups[0] if len(groups) > 1 else ""
                english = normalise(groups[-1])
                if not english:
                    continue
                chinese = lookup.get(english) or lookup.get(re.sub(r"\{\w*\}", "{}", english), "")
                rows.append((module, path, line_of(text, match.start()), form, context, english, chinese))
    emit(["module", "file", "line", "form", "context", "english", "upstream_zh"], sorted(set(rows)))


# --- icons ------------------------------------------------------------------


def lucide_imports(text):
    for match in re.finditer(r"import\s*(?:type\s*)?\{([^}]*)\}\s*from\s*[\"']lucide-react[\"']", text):
        for part in match.group(1).split(","):
            part = re.sub(r"^type\s+", "", part.strip())
            if part:
                yield part.split(" as ")[0].strip()


def command_icons(args):
    exported = set()
    icons_entry = os.path.join(args.baton, "packages", "ui", "src", "icons.ts")
    if os.path.isfile(icons_entry):
        with open(icons_entry, encoding="utf8") as handle:
            exported = set(re.findall(r"\b([A-Z]\w+)\b", handle.read()))
    uses = {}
    for path, module, text in load(args):
        for name in set(lucide_imports(text)):
            # Lucide exports every icon twice, as `Check` and `CheckIcon`.
            export = name if name == "LucideProps" else re.sub(r"Icon$", "", name) or name
            entry = uses.setdefault(export, [set(), set(), set()])
            entry[0].add(name)
            entry[1].add(path)
            entry[2].add(module)
    rows = []
    for export, (names, paths, modules) in sorted(uses.items()):
        kind = "type" if export == "LucideProps" else "icon"
        rows.append(
            (export, kind, " ".join(sorted(names)), "yes" if export in exported else "no", len(paths), " ".join(sorted(modules)))
        )
    emit(["export_as", "kind", "lucide", "in_baton_icons", "files", "modules"], rows)


# --- classes ----------------------------------------------------------------


def class_findings(text):
    for _offset, literal in string_literals(text):
        if COLOR_LITERAL.search(literal) and not re.search(r"\s", literal.strip()):
            yield "color", literal.strip()
        for word in literal.split():
            utility = word.split(":")[-1].strip("!")
            if COLOR_UTILITY.match(utility):
                yield "color", utility
            elif COLOR_LITERAL.search(word):
                yield "color", utility
            if utility.startswith("rounded"):
                allowed = RADIUS_UTILITY.match(utility)
                if not (allowed and allowed.group(1)):
                    yield "radius", utility
            if ARBITRARY_UTILITY.match(word.split(":")[-1]) and not utility.startswith("rounded"):
                yield "arbitrary", utility


def command_classes(args):
    found = {}
    for path, module, text in load(args):
        for rule, value in class_findings(text):
            entry = found.setdefault((rule, value), [0, set(), path])
            entry[0] += 1
            entry[1].add(module)
    rows = [
        (rule, value, count, " ".join(sorted(modules)), sample)
        for (rule, value), (count, modules, sample) in sorted(found.items())
    ]
    emit(["rule", "value", "uses", "modules", "first_file"], rows)


# --- controls ---------------------------------------------------------------


def definitions(text):
    """Top-level definitions of a control file: (name, kind, exported, lines)."""
    exported = set()
    for match in re.finditer(r"^export\s*(?:type\s*)?\{([^}]*)\}", text, re.M):
        for part in match.group(1).split(","):
            part = re.sub(r"^type\s+", "", part.strip())
            if part:
                exported.add(part.split(" as ")[0].strip())
    aliases = re.findall(r"(\w+)\s+as\s+(\w+)", " ".join(re.findall(r"^export\s*\{([^}]*)\}", text, re.M)))
    pattern = re.compile(
        r"^(export\s+)?(?:default\s+)?(?:declare\s+)?(async\s+)?(function|const|let|type|interface|class|enum)\s+(\w+)",
        re.M,
    )
    found = list(pattern.finditer(text))
    result = []
    for index, match in enumerate(found):
        name, keyword = match.group(4), match.group(3)
        end = found[index + 1].start() if index + 1 < len(found) else len(text)
        body = text[match.start() : end]
        head = body.split("\n\n", 1)[0]
        if keyword in ("type", "interface"):
            kind = "type"
        elif re.match(r"use[A-Z]", name):
            kind = "hook"
        elif re.search(r"=\s*cva\(", head):
            kind = "variants"
        elif re.search(r"=\s*(?:React\.)?createContext\b", head):
            kind = "context"
        elif re.match(r"[A-Z]", name) and keyword == "function":
            kind = "component"
        elif re.match(r"[A-Z]", name) and re.search(r"=\s*[A-Z]\w*(?:\.[A-Z]\w*)+\s*;", head):
            # `const DialogPortal = DialogPrimitive.Portal;` re-exports a primitive part.
            kind = "primitive"
        elif re.match(r"[A-Z]", name) and re.search(r"=>|memo\(|forwardRef\(", head) and re.search(r"<[A-Za-z]", body):
            kind = "component"
        else:
            kind = "helper"
        result.append((name, kind, bool(match.group(1)) or name in exported, body.count("\n") + 1))
    return result, aliases


def control_directory(path):
    stem = re.sub(r"\.tsx?$", "", posixpath.basename(path))
    return CONTROL_DIRECTORY.get(stem, kebab(stem)), stem


def command_parts(args):
    args.module = ["C1"]
    rows = []
    for path, _module, text in load(args):
        directory, _stem = control_directory(path)
        found, aliases = definitions(text)
        for name, kind, exported, lines in found:
            if kind == "type":
                target = "(with its owner)"
            elif not exported and kind != "component":
                target = "(with its user; own file when two parts use it)"
            else:
                # TS-CMP-05 treats every PascalCase export of a .tsx file as a component,
                # so contexts and re-exported primitives live in .ts files.
                extension = "tsx" if kind == "component" else "ts"
                target = f"packages/ui/src/components/{directory}/{kebab(name)}.{extension}"
            rows.append((posixpath.basename(path), name, kind, "yes" if exported else "no", lines, target))
        for original, alias in aliases:
            rows.append((posixpath.basename(path), alias, "alias of " + original, "yes", 0, "(same file as " + original + ")"))
    emit(["upstream", "name", "kind", "exported", "lines", "target"], rows)


def command_controls(args):
    args.module = None
    everything = load(args)
    existing = set()
    components = os.path.join(args.baton, "packages", "ui", "src", "components")
    if os.path.isdir(components):
        existing = set(os.listdir(components))
    importers = {}
    for path, _module, text in everything:
        for match in re.finditer(r"from\s+[\"']([^\"']+)[\"']", text):
            specifier = match.group(1)
            if specifier.startswith("~/"):
                target = WEB + "/" + specifier[2:]
            elif specifier.startswith("."):
                target = posixpath.normpath(posixpath.dirname(path) + "/" + specifier)
            else:
                continue
            if target.startswith(CONTROLS) and target != re.sub(r"\.tsx?$", "", path):
                importers.setdefault(posixpath.basename(target), set()).add(path)
    rows = []
    for path, module, text in everything:
        if module != "C1":
            continue
        directory, stem = control_directory(path)
        found, _aliases = definitions(text)
        specifiers = sorted(set(re.findall(r"from\s+[\"']([^\"']+)[\"']", text)))
        controls, helpers, packages = [], [], []
        for specifier in specifiers:
            if specifier.startswith("~/"):
                target = WEB + "/" + specifier[2:]
            elif specifier.startswith("."):
                target = posixpath.normpath(posixpath.dirname(path) + "/" + specifier)
            else:
                if not re.match(r"react($|/)|react-dom", specifier):
                    packages.append(specifier)
                continue
            if target.startswith(CONTROLS):
                controls.append(posixpath.basename(target))
            else:
                helpers.append(target[len(WEB) + 1 :])
        findings = sorted(set(class_findings(text)))
        users = importers.get(stem, set())
        rows.append(
            (
                posixpath.basename(path),
                directory,
                text.count("\n"),
                sum(1 for d in found if d[1] in ("component", "primitive")),
                "replace" if directory in existing else "new",
                len([u for u in users if not u.startswith(CONTROLS)]),
                " ".join(controls),
                " ".join(helpers),
                " ".join(packages),
                " ".join(sorted(set(lucide_imports(text)))),
                sum(len(p.findall(text)) for _f, p in TEXT_FORMS),
                len(re.findall(r"\bdark:", text)),
                " ".join(v for r, v in findings if r == "color"),
                " ".join(v for r, v in findings if r == "radius"),
            )
        )
    emit(
        ["upstream", "directory", "lines", "components", "baton", "used_by", "controls", "helpers", "packages", "icons", "strings", "dark", "colors", "radius"],
        rows,
    )


# --- tokens -----------------------------------------------------------------


def blocks(css, selector):
    """Yields the body of every top-level rule whose prelude equals selector."""
    for match in re.finditer(r"(?:^|\n)" + re.escape(selector) + r"\s*\{", css):
        depth, index = 1, match.end()
        while depth and index < len(css):
            depth += {"{": 1, "}": -1}.get(css[index], 0)
            index += 1
        yield css[match.end() : index - 1]


def declarations(body):
    body = re.sub(r"/\*[\s\S]*?\*/", "", body)
    dark = ""
    for nested in re.finditer(r"@variant\s+dark\s*\{", body):
        depth, index = 1, nested.end()
        while depth and index < len(body):
            depth += {"{": 1, "}": -1}.get(body[index], 0)
            index += 1
        dark += body[nested.end() : index - 1]
    light = re.sub(r"@variant\s+\w+\s*\{[^{}]*(?:\{[^{}]*\}[^{}]*)*\}", "", body)
    read = lambda source: {
        name: re.sub(r"\s+", " ", value).strip()
        for name, value in re.findall(r"(--[\w-]+)\s*:\s*([^;]+);", source)
    }
    return read(light), read(dark)


def command_tokens(args):
    path = os.path.join(args.root, *WEB.split("/"), "index.css")
    with open(path, encoding="utf8") as handle:
        css = handle.read()
    light, dark, sidebar_light, sidebar_dark, utilities = {}, {}, {}, {}, {}
    for body in blocks(css, ":root"):
        a, b = declarations(body)
        light.update(a)
        dark.update(b)
    for body in blocks(css, "[data-app-sidebar]"):
        a, b = declarations(body)
        sidebar_light.update(a)
        sidebar_dark.update(b)
    for body in blocks(css, "@theme inline"):
        for name, value in declarations(body)[0].items():
            source = re.fullmatch(r"var\((--[\w-]+)\)", value)
            if source and name.startswith("--color-"):
                utilities.setdefault(re.sub(r"^--contrast-", "--", source.group(1)), []).append(name[len("--color-") :])
    rows = []
    for name in sorted(set(light) | set(dark)):
        if name.startswith(("--contrast-", "--appearance-contrast-")):
            continue
        rows.append(
            (
                name,
                " ".join(utilities.get(name, [])),
                light.get(name, ""),
                dark.get(name, ""),
                sidebar_light.get(name, ""),
                sidebar_dark.get(name, ""),
            )
        )
    emit(["upstream", "tailwind_color", "light", "dark", "sidebar_light", "sidebar_dark"], rows)


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    commands = parser.add_subparsers(dest="command", required=True)
    for name, run, options in [
        ("text", command_text, ("module",)),
        ("icons", command_icons, ("module", "baton")),
        ("classes", command_classes, ("module",)),
        ("parts", command_parts, ()),
        ("controls", command_controls, ("baton",)),
        ("tokens", command_tokens, ()),
    ]:
        sub = commands.add_parser(name)
        sub.add_argument("--root", required=True, help="tree laid out like the upstream repository")
        sub.add_argument("--manifest", help="defaults to <root>/MANIFEST.tsv")
        if "module" in options:
            sub.add_argument("--module", action="append", help="module of the manifest; repeatable")
        if "baton" in options:
            sub.add_argument("--baton", default=".", help="BatonAI repository root")
        sub.set_defaults(run=run)
    args = parser.parse_args()
    args.run(args)


if __name__ == "__main__":
    main()
