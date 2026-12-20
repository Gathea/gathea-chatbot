#!/usr/bin/env python3
"""Génère les index RAG complets (découpés en extraits/chunks) pour Gathea Chatbot.

Zéro dépendance tierce (stdlib Python pure).
Produit :
  - gaillard-thierry.fr/outils/gathea-chatbot/gathea-rag-index.json
  - gaillard-thierry.com/tools/gathea-chatbot/gathea-rag-index.json
"""

from __future__ import annotations

import html
import json
import re
from html.parser import HTMLParser
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent

SKIP_DIRS = {"amp", "app", "styles", "fonts", "images", "videos", "audios", "pdf", "pwa"}
SKIP_FILES = {
    "contact.html",
    "error-404.html",
    "plan-de-site.html",
    "sitemap.html",
    "mentions-legales.html",
    "legal-notice.html",
    "politique-de-confidentialite.html",
    "privacy-policy.html",
    "carte-de-visite.html",
}

BLOCK_TAGS = {"p", "li", "h1", "h2", "h3", "h4", "blockquote", "td", "th", "figcaption"}
IGNORE_TAGS = {"script", "style", "svg", "noscript", "header", "footer", "nav", "aside", "dialog", "button", "form"}
HEADING_TAGS = {"h1", "h2", "h3"}

MAX_CHUNK_CHARS = 550
MIN_CHUNK_CHARS = 45

NOISE_PATTERNS = [
    r"Retour en haut",
    r"Back to top",
    r"Lire le résumé généré par l['’]IA",
    r"Read the AI-generated summary",
    r"Ajouter aux favoris Google",
    r"Add to Google bookmarks",
    r"Calcul en cours\.\.\.",
    r"Cliquer pour accéder (?:au chapitre|à la rubrique|aux certifications) souhaité[es]?",
    r"Travailler avec Thierry",
    r"Work with Thierry",
    r"Désolé, mais votre navigateur ne prend pas en charge les vidéos HTML5\.",
    r"Sorry, your browser does not support HTML5 video\.",
    r"©\s*Gathea\s*(?:/\s*ChatGPT)?",
]
NOISE_RE = re.compile("|".join(NOISE_PATTERNS), re.IGNORECASE)


def clean_text(text: str) -> str:
    text = html.unescape(text)
    text = text.replace("\xa0", " ")
    text = NOISE_RE.sub(" ", text)
    text = re.sub(r"\s+", " ", text).strip(" -–—·|")
    return text


class PageExtractor(HTMLParser):
    def __init__(self) -> None:
        super().__init__()
        self.in_title = False
        self.in_main = False
        self.has_main = False
        self.ignore_depth = 0
        self.current_block_tag: str | None = None
        self.current_buf: list[str] = []
        self.title_buf: list[str] = []
        self.current_section = ""
        self.segments: list[tuple[str, str]] = []  # (section, text)

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        tag = tag.lower()
        if tag == "title":
            self.in_title = True
            return
        if tag == "main":
            self.in_main = True
            self.has_main = True
            return
        if tag in IGNORE_TAGS:
            self.ignore_depth += 1
            return
        if self.ignore_depth > 0:
            return
        if tag in BLOCK_TAGS:
            self._flush_block()
            self.current_block_tag = tag

    def handle_endtag(self, tag: str) -> None:
        tag = tag.lower()
        if tag == "title":
            self.in_title = False
            return
        if tag == "main":
            self._flush_block()
            self.in_main = False
            return
        if tag in IGNORE_TAGS and self.ignore_depth > 0:
            self.ignore_depth -= 1
            return
        if self.ignore_depth > 0:
            return
        if tag == self.current_block_tag:
            self._flush_block()

    def handle_data(self, data: str) -> None:
        if self.in_title:
            self.title_buf.append(data)
            return
        if self.ignore_depth > 0:
            return
        if self.current_block_tag:
            self.current_buf.append(data)

    def _flush_block(self) -> None:
        if not self.current_block_tag:
            return
        tag = self.current_block_tag
        text = clean_text("".join(self.current_buf))
        self.current_block_tag = None
        self.current_buf = []
        if not text:
            return
        if tag in HEADING_TAGS and len(text) <= 140:
            self.current_section = text
            return
        if self.has_main and not self.in_main:
            return
        if len(text) >= 20:
            self.segments.append((self.current_section, text))

    def get_title(self) -> str:
        return clean_text("".join(self.title_buf))


def build_chunks_for_site(site_dir: Path, out_file: Path, exclude_subpaths: set[str]) -> None:
    chunks: list[dict[str, str]] = []
    pages_indexed = 0

    for html_path in sorted(site_dir.rglob("*.html")):
        rel = html_path.relative_to(site_dir)
        parts = rel.parts
        if any(p in SKIP_DIRS for p in parts[:-1]):
            continue
        if rel.name in SKIP_FILES:
            continue
        rel_posix = rel.as_posix()
        if any(rel_posix.startswith(prefix) for prefix in exclude_subpaths):
            continue

        raw = html_path.read_text(encoding="utf-8", errors="ignore")
        if re.search(r'<meta[^>]+name=["\']robots["\'][^>]+noindex', raw, re.IGNORECASE):
            continue

        # Si la page n'a pas de balise <main>, on la traite quand même
        parser = PageExtractor()
        parser.feed(raw)
        title = parser.get_title()
        if not title:
            continue

        url = "/" if rel_posix == "index.html" else "/" + rel_posix.replace("/index.html", "/")
        if url != "/" and url.endswith("index.html"):
            url = "/" + rel_posix[:-10]

        page_chunks: list[dict[str, str]] = []
        buf_section = ""
        buf_text = ""

        for section, text in parser.segments:
            if section != buf_section and len(buf_text) >= MIN_CHUNK_CHARS:
                page_chunks.append({"u": url, "t": title, "s": buf_section, "x": buf_text})
                buf_text = ""
            if not buf_text:
                buf_section = section
                buf_text = text
            elif len(buf_text) + 1 + len(text) <= MAX_CHUNK_CHARS:
                buf_text = f"{buf_text} {text}"
            else:
                page_chunks.append({"u": url, "t": title, "s": buf_section, "x": buf_text})
                buf_section = section
                buf_text = text

            # Sécurité si un seul paragraphe est très long
            while len(buf_text) > MAX_CHUNK_CHARS * 1.4:
                cut = buf_text.rfind(" ", 0, MAX_CHUNK_CHARS)
                if cut < 200:
                    cut = MAX_CHUNK_CHARS
                page_chunks.append({"u": url, "t": title, "s": buf_section, "x": buf_text[:cut].strip()})
                buf_text = buf_text[cut:].strip()

        if len(buf_text) >= MIN_CHUNK_CHARS:
            page_chunks.append({"u": url, "t": title, "s": buf_section, "x": buf_text})

        if page_chunks:
            pages_indexed += 1
            chunks.extend(page_chunks)

    out_file.parent.mkdir(parents=True, exist_ok=True)
    out_file.write_text(json.dumps(chunks, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    size_kb = out_file.stat().st_size / 1024
    print(f"[RAG] {site_dir.name}: {pages_indexed} pages -> {len(chunks)} extraits ({size_kb:.1f} Ko) -> {out_file}")


def main() -> None:
    build_chunks_for_site(
        ROOT / "gaillard-thierry.fr",
        ROOT / "gaillard-thierry.fr" / "outils" / "gathea-chatbot" / "gathea-rag-index.json",
        exclude_subpaths={"outils/gathea-chatbot/", "carte-de-visite/"},
    )
    build_chunks_for_site(
        ROOT / "gaillard-thierry.com",
        ROOT / "gaillard-thierry.com" / "tools" / "gathea-chatbot" / "gathea-rag-index.json",
        exclude_subpaths={"tools/gathea-chatbot/"},
    )


if __name__ == "__main__":
    main()
