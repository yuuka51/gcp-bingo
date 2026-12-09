#!/usr/bin/env python3
"""Generate a local Google Cloud icon inventory and bingo topic JSON from official ZIPs."""

import argparse
import json
import re
import shutil
import stat
import unicodedata
import zipfile
from pathlib import Path, PurePosixPath

MAX_ENTRY_SIZE = 10 * 1024 * 1024
MAX_TOTAL_SIZE = 100 * 1024 * 1024
ALLOWED_EXTENSIONS = {".svg", ".png"}


def slugify(name):
    normalized = unicodedata.normalize("NFKC", name).strip()
    words = re.sub(r"([a-z0-9])([A-Z])", r"\1 \2", normalized)
    words = words.replace("&", " and ").replace("_", " ")
    slug = re.sub(r"[^a-z0-9]+", "-", words.lower()).strip("-")
    return slug


def display_name(member_name):
    parts = PurePosixPath(member_name).parts
    if len(parts) < 4:
        return None
    return unicodedata.normalize("NFKC", parts[-3]).replace(" _ ", " & ").strip()


def safe_icon_members(archive):
    total_size = 0
    for info in archive.infolist():
        path = PurePosixPath(info.filename)
        if path.is_absolute() or ".." in path.parts:
            raise ValueError(f"安全でないZIPパスです: {info.filename}")
        mode = info.external_attr >> 16
        if stat.S_ISLNK(mode):
            raise ValueError(f"シンボリックリンクは展開できません: {info.filename}")
        if info.is_dir() or path.suffix.lower() not in ALLOWED_EXTENSIONS:
            continue
        if info.file_size > MAX_ENTRY_SIZE:
            raise ValueError(f"アイコンが上限を超えています: {info.filename}")
        total_size += info.file_size
        if total_size > MAX_TOTAL_SIZE:
            raise ValueError("ZIP内のアイコン合計サイズが上限を超えています")
        yield info


def read_archive(zip_path, source, records, unsupported):
    with zipfile.ZipFile(zip_path) as archive:
        for info in safe_icon_members(archive):
            name = display_name(info.filename)
            key = slugify(name or "")
            if not name or not key:
                unsupported.append({"source": source, "archivePath": info.filename, "reason": "表示名を正規化できません"})
                continue
            record = records.setdefault(key, {"iconKey": key, "name": name, "source": source, "files": {}})
            if record["name"] != name:
                unsupported.append({"source": source, "archivePath": info.filename, "reason": f"iconKey {key} が {record['name']} と重複します"})
                continue
            extension = PurePosixPath(info.filename).suffix.lower().removeprefix(".")
            if extension in record["files"]:
                unsupported.append({"source": source, "archivePath": info.filename, "reason": f"{extension.upper()} が重複しています"})
                continue
            record["files"][extension] = (archive, info)

        # ZipFile must remain open while bytes are copied, so materialize them here.
        for record in records.values():
            if record["source"] != source:
                continue
            for extension, value in list(record["files"].items()):
                if isinstance(value, tuple):
                    _, info = value
                    record["files"][extension] = archive.read(info)


def write_json(path, value):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(value, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--category-zip", type=Path, default=Path.home() / "Downloads/category-icons.zip")
    parser.add_argument("--core-zip", type=Path, default=Path.home() / "Downloads/core-products-icons.zip")
    parser.add_argument("--output", type=Path, default=Path("generated/gcp-icons"))
    args = parser.parse_args()

    for path in (args.category_zip, args.core_zip):
        if not path.is_file():
            parser.error(f"ZIPが見つかりません: {path}")

    output = args.output.resolve()
    if output.exists():
        shutil.rmtree(output)
    records = {}
    unsupported = []
    read_archive(args.category_zip, "category", records, unsupported)
    read_archive(args.core_zip, "core-product", records, unsupported)

    inventory = []
    topics = []
    icons_dir = output / "icons"
    icons_dir.mkdir(parents=True)
    for key in sorted(records):
        record = records[key]
        formats = sorted(record["files"])
        for extension, content in record["files"].items():
            (icons_dir / f"{key}.{extension}").write_bytes(content)
        inventory.append({"iconKey": key, "name": record["name"], "source": record["source"], "formats": formats})
        topics.append({"id": key, "name": record["name"], "desc": "Google Cloud公式アイコン集に収録されているサービスまたはカテゴリ。", "iconKey": key})

    write_json(output / "icon-names.json", inventory)
    write_json(output / "topics.json", topics)
    write_json(output / "unsupported-names.json", unsupported)
    print(f"{len(inventory)}件を生成、未対応{len(unsupported)}件: {output}")


if __name__ == "__main__":
    main()
