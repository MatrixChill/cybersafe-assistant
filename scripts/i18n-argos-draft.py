"""Optional, offline machine-translation drafts for untranslated CyberSafe text.

Development tool only. It is not a dependency of the app, the service or the
installer, and nothing it writes is applied to source code. Every line it
produces is a draft that a person must review before copying it into a
text(PT, EN) call.

Setup (once, in a separate virtual environment, Python 3.11 or 3.12):
    py -3.11 -m venv .venv-argos
    .venv-argos\\Scripts\\python -m pip install argostranslate==1.9.6
    .venv-argos\\Scripts\\python -c "import argostranslate.package as p; p.update_package_index(); \
        p.install_from_path(next(x for x in p.get_available_packages() if x.from_code=='pt' and x.to_code=='en').download())"

Usage:
    npm run -s i18n:audit > i18n.json
    .venv-argos\\Scripts\\python -I scripts/i18n-argos-draft.py i18n.json > i18n-drafts.json

Why drafts only: on a 60-string sample from this repository, Argos 1.9.6
(pt->en 1.9) matched the reviewed translation exactly in 11 cases and changed
the meaning of several security messages (for example "Ligar a proteção à mão"
became "Connecting handheld protection"). See docs/i18n/README.md.
"""
import json
import re
import sys

# Placeholders such as {name} or {count, plural} must survive untouched.
PLACEHOLDER = re.compile(r"\{[^{}]+\}")
# Same spirit as securityTerms in scripts/i18n-audit.mjs: these drafts need
# a semantic review against the security glossary, not just a language check.
SECURITY = re.compile(
    r"prote|quarenten|amea|assinatura|consent|cobertura|falh|erro|indispon|veredic|"
    r"elimin|desativ|confian|detet|malware|v[ií]rus|bloque|permiss|privacidade|risco",
    re.I,
)
# Text that is data, not interface copy: identifiers, codes, paths, hashes.
NOT_COPY = re.compile(
    r"^(?:[A-Z0-9_]{3,}|[\w.-]+[/\\][\w./\\-]+|[0-9a-f]{32,}|[a-z]+(?:-[a-z]+)+|https?://\S+)$"
)


def mask(text):
    found = PLACEHOLDER.findall(text)
    for index, token in enumerate(found):
        text = text.replace(token, f"__P{index}__", 1)
    return text, found


def unmask(text, found):
    for index, token in enumerate(found):
        text = text.replace(f"__P{index}__", token)
    return text


def main():
    if len(sys.argv) != 2:
        sys.exit("usage: i18n-argos-draft.py <audit.json>")
    import argostranslate.translate as translate

    translator = translate.get_translation_from_codes("pt", "en")
    with open(sys.argv[1], encoding="utf-8") as handle:
        audit = json.load(handle)
    drafts = []
    for row in audit["candidates"]:
        value = row["value"].strip()
        if row.get("reuse") or not value or NOT_COPY.match(value):
            continue
        masked, found = mask(value)
        draft = unmask(translator.translate(masked), found)
        placeholders_ok = sorted(PLACEHOLDER.findall(draft)) == sorted(found)
        drafts.append({
            "file": row["file"],
            "line": row["line"],
            "pt": value,
            "draft_en": draft,
            "status": "draft-needs-review",
            "security_review": bool(SECURITY.search(value)),
            "placeholders_ok": placeholders_ok,
        })
    out = open(sys.stdout.fileno(), "w", encoding="utf-8", closefd=False)
    json.dump({"tool": "argostranslate 1.9.6 (pt->en)", "drafts": drafts},
              out, ensure_ascii=False, indent=1)
    out.write("\n")
    out.flush()


if __name__ == "__main__":
    main()
