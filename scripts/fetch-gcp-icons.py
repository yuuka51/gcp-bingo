#!/usr/bin/env python3
"""Download the official Google Cloud icon ZIPs and place SVGs named by iconKey.

The iconKey -> ZIP entry mapping lives in scripts/icon-sources.json. Icons are
never committed; CD runs this script before `firebase deploy`.
"""
import argparse
import json
import re
import sys
import tempfile
import urllib.request
import zipfile
from pathlib import Path, PurePosixPath

REPOSITORY_ROOT = Path(__file__).resolve().parent.parent
DEFAULT_SOURCES = REPOSITORY_ROOT / "scripts/icon-sources.json"
ZIP_URLS = {
    "core": "https://services.google.com/fh/files/misc/core-products-icons.zip",
    "category": "https://services.google.com/fh/files/misc/category-icons.zip",
    "legacy": "https://services.google.com/fh/files/misc/google-cloud-legacy-icons.zip",
}
ZIP_FILENAMES = {
    "core": "core-products-icons.zip",
    "category": "category-icons.zip",
    "legacy": "google-cloud-legacy-icons.zip",
}
MAX_ZIP_SIZE = 100 * 1024 * 1024
MAX_SVG_SIZE = 1024 * 1024
ICON_KEY = re.compile(r"^[a-z0-9]+(?:-[a-z0-9]+)*$")
# <img> では実行されないが、配信するファイルとして危険な要素は受け付けない
UNSAFE_SVG = re.compile(rb"<script|<foreignObject|javascript:|\son[a-z]+\s*=", re.IGNORECASE)


def load_sources(path):
    sources = json.loads(Path(path).read_text(encoding="utf-8"))
    if not isinstance(sources, dict) or not sources:
        raise ValueError("icon-sources.json が空か、オブジェクトではありません")
    for key, entry in sources.items():
        if not ICON_KEY.match(key) or key == "placeholder":
            raise ValueError(f"使えないiconKeyです: {key}")
        if not isinstance(entry, dict) or entry.get("zip") not in ZIP_URLS or not entry.get("name"):
            raise ValueError(f"{key}: zip(core/category/legacy) と name が必要です")
    return sources


def download(url, destination):
    with urllib.request.urlopen(url, timeout=60) as response:
        if response.geturl().split("/")[2] != "services.google.com":
            raise ValueError(f"想定外の取得元へリダイレクトされました: {response.geturl()}")
        size = 0
        with open(destination, "wb") as out:
            while chunk := response.read(1024 * 1024):
                size += len(chunk)
                if size > MAX_ZIP_SIZE:
                    raise ValueError(f"ZIPが上限サイズを超えています: {url}")
                out.write(chunk)


def svg_members(archive):
    """Yield (path, info) for safe SVG members, skipping macOS metadata."""
    for info in archive.infolist():
        path = PurePosixPath(info.filename)
        if path.is_absolute() or ".." in path.parts:
            raise ValueError(f"安全でないZIPパスです: {info.filename}")
        if info.is_dir() or path.suffix.lower() != ".svg" or "__MACOSX" in path.parts or path.name.startswith("._"):
            continue
        yield path, info


def find_member(archive, zip_kind, name):
    candidates = []
    for path, info in svg_members(archive):
        parts = path.parts
        if zip_kind in ("core", "category"):
            # <Top>/<Name>/SVG/<file>.svg
            if len(parts) >= 4 and parts[-2] == "SVG" and parts[-3] == name:
                candidates.append(info)
        elif len(parts) >= 2 and parts[-2] == name and path.stem == name:
            # <name>/<name>.svg
            candidates.append(info)
    if len(candidates) != 1:
        return None, len(candidates)
    return candidates[0], 1


def read_svg(archive, info):
    if info.file_size > MAX_SVG_SIZE:
        raise ValueError(f"SVGが上限サイズを超えています: {info.filename}")
    content = archive.read(info)
    head = content.lstrip()[:200].lower()
    if not (head.startswith(b"<svg") or head.startswith(b"<?xml")) or b"<svg" not in content[:2000].lower():
        raise ValueError(f"SVGではありません: {info.filename}")
    if UNSAFE_SVG.search(content):
        raise ValueError(f"SVGに許可しない要素が含まれています: {info.filename}")
    return content


def fetch(sources, output, zip_dir=None):
    output = Path(output)
    if not output.is_dir():
        raise ValueError(f"出力先ディレクトリがありません: {output}")
    needed = sorted({entry["zip"] for entry in sources.values()})
    errors = []
    written = 0
    with tempfile.TemporaryDirectory() as temporary:
        archives = {}
        try:
            for kind in needed:
                if zip_dir:
                    zip_path = Path(zip_dir) / ZIP_FILENAMES[kind]
                else:
                    zip_path = Path(temporary) / ZIP_FILENAMES[kind]
                    download(ZIP_URLS[kind], zip_path)
                archives[kind] = zipfile.ZipFile(zip_path)
            for key, entry in sorted(sources.items()):
                info, count = find_member(archives[entry["zip"]], entry["zip"], entry["name"])
                if info is None:
                    errors.append(f"{key}: {entry['zip']} ZIPに '{entry['name']}' のSVGが{count}件あります(1件である必要があります)")
                    continue
                try:
                    content = read_svg(archives[entry["zip"]], info)
                except ValueError as error:
                    errors.append(f"{key}: {error}")
                    continue
                (output / f"{key}.svg").write_bytes(content)
                written += 1
        finally:
            for archive in archives.values():
                archive.close()
    return written, errors


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path, default=REPOSITORY_ROOT / "public/icons")
    parser.add_argument("--sources", type=Path, default=DEFAULT_SOURCES)
    parser.add_argument("--zip-dir", type=Path, help="ダウンロード済みZIPのディレクトリ(省略時は公式URLから取得)")
    args = parser.parse_args()
    try:
        sources = load_sources(args.sources)
        written, errors = fetch(sources, args.output, args.zip_dir)
    except (OSError, ValueError, zipfile.BadZipFile) as error:
        print(f"エラー: {error}", file=sys.stderr)
        return 1
    for message in errors:
        print(f"エラー: {message}", file=sys.stderr)
    print(f"公式アイコン {written}/{len(sources)} 件を {args.output} に配置しました")
    return 1 if errors else 0


if __name__ == "__main__":
    sys.exit(main())
