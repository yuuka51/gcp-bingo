#!/usr/bin/env python3
"""Generate a local Google Cloud icon inventory and bingo topic JSON from official ZIPs."""

import argparse
import json
import re
import shutil
import stat
import tempfile
import unicodedata
import uuid
import zipfile
from pathlib import Path, PurePosixPath

MAX_ENTRY_SIZE = 10 * 1024 * 1024
MAX_TOTAL_SIZE = 100 * 1024 * 1024
ALLOWED_EXTENSIONS = {".svg", ".png"}
OUTPUT_MARKER = ".gcp-icon-generator-output"
REPOSITORY_ROOT = Path(__file__).resolve().parent.parent
DEFAULT_OUTPUT = REPOSITORY_ROOT / "generated/gcp-icons"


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
            record["files"][extension] = archive.read(info)


def write_json(path, value):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(value, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def is_generated_output(output):
    if (output / OUTPUT_MARKER).is_file():
        return True
    legacy_entries = {"icons", "icon-names.json", "topics.json", "unsupported-names.json"}
    return (
        {path.name for path in output.iterdir()} == legacy_entries
        and (output / "icons").is_dir()
        and all((output / name).is_file() for name in legacy_entries - {"icons"})
    )


def validate_output_path(output, zip_paths):
    output = output.resolve()
    cwd = Path.cwd().resolve()
    home = Path.home().resolve()
    filesystem_root = Path(output.anchor)
    if output in {filesystem_root, home, cwd} or output in cwd.parents:
        raise ValueError(f"危険な出力先は指定できません: {output}")
    if output.is_relative_to(REPOSITORY_ROOT) and output != DEFAULT_OUTPUT:
        raise ValueError(f"リポジトリ内の出力先は {DEFAULT_OUTPUT} のみ指定できます: {output}")
    for zip_path in zip_paths:
        if zip_path.resolve().is_relative_to(output):
            raise ValueError(f"入力ZIPを含むディレクトリは出力先にできません: {output}")
    if output.exists():
        if not output.is_dir():
            raise ValueError(f"出力先がディレクトリではありません: {output}")
        if not is_generated_output(output):
            raise ValueError(f"生成済みと確認できない既存ディレクトリは置換できません: {output}")
    return output


def build_output(output, records, unsupported):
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
    (output / OUTPUT_MARKER).write_text("このディレクトリは generate-gcp-icon-topics.py が生成しました。\n", encoding="utf-8")
    return inventory


def replace_output(output, records, unsupported):
    output.parent.mkdir(parents=True, exist_ok=True)
    temporary = Path(tempfile.mkdtemp(prefix=f".{output.name}.tmp-", dir=output.parent))
    backup = None
    try:
        inventory = build_output(temporary, records, unsupported)
        if output.exists():
            backup = output.with_name(f".{output.name}.backup-{uuid.uuid4().hex}")
            output.rename(backup)
        try:
            temporary.rename(output)
        except Exception:
            if backup is not None:
                backup.rename(output)
            raise
        if backup is not None:
            shutil.rmtree(backup)
        return inventory
    finally:
        if temporary.exists():
            shutil.rmtree(temporary)


def generate(category_zip, core_zip, output):
    zip_paths = (category_zip.resolve(), core_zip.resolve())
    for path in zip_paths:
        if not path.is_file():
            raise ValueError(f"ZIPが見つかりません: {path}")
    output = validate_output_path(output, zip_paths)

    records = {}
    unsupported = []
    read_archive(zip_paths[0], "category", records, unsupported)
    read_archive(zip_paths[1], "core-product", records, unsupported)
    inventory = replace_output(output, records, unsupported)
    return output, inventory, unsupported


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--category-zip", type=Path, default=Path.home() / "Downloads/category-icons.zip")
    parser.add_argument("--core-zip", type=Path, default=Path.home() / "Downloads/core-products-icons.zip")
    parser.add_argument("--output", type=Path, default=DEFAULT_OUTPUT)
    args = parser.parse_args()

    try:
        output, inventory, unsupported = generate(args.category_zip, args.core_zip, args.output)
    except (OSError, ValueError, zipfile.BadZipFile) as error:
        parser.error(str(error))
    print(f"{len(inventory)}件を生成、未対応{len(unsupported)}件: {output}")


if __name__ == "__main__":
    main()
