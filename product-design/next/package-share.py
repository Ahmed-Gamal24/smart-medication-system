"""Build a standalone fictional design ZIP for a static hosting upload.

Run from any directory: python3 product-design/next/package-share.py
Nothing is uploaded. Only the explicit design and licensed font allowlist is copied.
"""

from hashlib import sha256
from html.parser import HTMLParser
from pathlib import Path
import re
import shutil
from urllib.parse import unquote, urlsplit
from zipfile import ZIP_DEFLATED, ZipFile


SOURCE = Path(__file__).resolve().parent
PROJECT = SOURCE.parents[1]
DESTINATION = PROJECT / ".local-build/dawak-design-share"
DESIGN_FILES = (
    "index.html", "app.html", "app.js", "review.js", "styles.css",
    "discovery.js", "discovery.css",
)
FONT_FILES = (
    "NotoSans-Regular.ttf", "NotoSans-Bold.ttf",
    "NotoSansArabicUI-Regular.ttf", "NotoSansArabicUI-Bold.ttf", "NOTICE.txt",
)


class References(HTMLParser):
    def __init__(self):
        super().__init__()
        self.paths = []

    def handle_starttag(self, _tag, attrs):
        self.paths.extend(value for key, value in attrs if key in ("src", "href") and value)


def main():
    fonts = DESTINATION / "assets/fonts"
    fonts.mkdir(parents=True, exist_ok=True)
    references = []
    for name in DESIGN_FILES:
        content = (SOURCE / name).read_text()
        if name == "styles.css":
            content = content.replace("../assets/fonts/", "assets/fonts/")
        if name == "index.html":
            content, changed = re.subn(
                r'<a href="\.\./index\.html">.*?</a>',
                '<span class="small muted">نموذج تفاعلي للمراجعة · بيانات افتراضية</span>',
                content, count=1, flags=re.DOTALL,
            )
            if changed != 1:
                raise SystemExit("Expected the previous-design link before packaging")
        (DESTINATION / name).write_text(content)
        if name.endswith(".html"):
            parser = References()
            parser.feed(content)
            references.extend(parser.paths)
        if name.endswith(".css"):
            references.extend(re.findall(r'url\([\"\']?([^\)\"\']+)', content))
        if name.endswith(".js"):
            references.extend(re.findall(r'from\s+[\"\']([^\"\']+)', content))
    for name in FONT_FILES:
        shutil.copyfile(SOURCE.parent / "assets/fonts" / name, fonts / name)
    for ref in references:
        parsed = urlsplit(ref)
        if parsed.scheme or parsed.netloc or not parsed.path:
            continue
        target = DESTINATION / unquote(parsed.path)
        if not target.resolve().is_relative_to(DESTINATION.resolve()) or not target.is_file():
            raise SystemExit(f"Missing or external local asset: {ref}")
    allowed = set(DESIGN_FILES) | {f"assets/fonts/{name}" for name in FONT_FILES}
    files = {p.relative_to(DESTINATION).as_posix(): p for p in DESTINATION.rglob("*") if p.is_file()}
    if set(files) != allowed:
        raise SystemExit("Unexpected files in the share directory; no ZIP was created")
    archive = DESTINATION.with_suffix(".zip")
    with ZipFile(archive, "w", ZIP_DEFLATED) as zipped:
        for name, path in sorted(files.items()):
            zipped.write(path, name)
    with ZipFile(archive) as zipped:
        if zipped.testzip() is not None or set(zipped.namelist()) != allowed:
            raise SystemExit("ZIP integrity or file allowlist verification failed")
    print(f"Share ZIP: {archive}")
    print(f"Verified: {len(files)} files, {len(references)} asset references")
    print(f"Bytes: {archive.stat().st_size}")
    print(f"SHA256: {sha256(archive.read_bytes()).hexdigest()}")


if __name__ == "__main__":
    main()
