import importlib.util
import json
import stat
import tempfile
import unittest
import zipfile
from pathlib import Path
from unittest import mock


SCRIPT_PATH = Path(__file__).resolve().parents[1] / "scripts/generate-gcp-icon-topics.py"
SPEC = importlib.util.spec_from_file_location("generate_gcp_icon_topics", SCRIPT_PATH)
GENERATOR = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(GENERATOR)


class GcpIconGeneratorTest(unittest.TestCase):
    def write_zip(self, path, entries):
        with zipfile.ZipFile(path, "w", compression=zipfile.ZIP_DEFLATED) as archive:
            for name, content in entries:
                archive.writestr(name, content)

    def valid_archives(self, root):
        category = root / "category-icons.zip"
        core = root / "core-products-icons.zip"
        self.write_zip(
            category,
            [
                ("Category Icons/Compute/SVG/Compute-512-color.svg", b"<svg>compute</svg>"),
                ("Category Icons/Compute/PNG/Compute-512-color.png", b"png-compute"),
                ("Category Icons/Compute/SVG/duplicate.svg", b"<svg>duplicate</svg>"),
                ("orphan.svg", b"<svg>orphan</svg>"),
            ],
        )
        self.write_zip(
            core,
            [("Unique Icons/Cloud Run/SVG/CloudRun-512-color.svg", b"<svg>cloud-run</svg>")],
        )
        return category, core

    def test_generation_accounts_for_every_detected_icon_and_replaces_own_output(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            category, core = self.valid_archives(root)
            output = root / "output"

            generated, inventory, unsupported = GENERATOR.generate(category, core, output)

            self.assertEqual(generated, output.resolve())
            self.assertEqual([item["name"] for item in inventory], ["Cloud Run", "Compute"])
            detected_count = 5
            listed_count = sum(len(item["formats"]) for item in inventory) + len(unsupported)
            self.assertEqual(listed_count, detected_count)
            self.assertEqual(len(unsupported), 2)
            self.assertTrue((output / GENERATOR.OUTPUT_MARKER).is_file())
            self.assertEqual(
                sorted(path.name for path in (output / "icons").iterdir()),
                ["cloud-run.svg", "compute.png", "compute.svg"],
            )

            topics = json.loads((output / "topics.json").read_text(encoding="utf-8"))
            self.assertEqual(
                topics,
                [
                    {
                        "id": item["iconKey"],
                        "name": item["name"],
                        "desc": "Google Cloud公式アイコン集に収録されているサービスまたはカテゴリ。",
                        "iconKey": item["iconKey"],
                    }
                    for item in inventory
                ],
            )

            (output / "stale.txt").write_text("stale", encoding="utf-8")
            GENERATOR.generate(category, core, output)
            self.assertFalse((output / "stale.txt").exists())

    def test_rejects_parent_and_absolute_zip_paths(self):
        with tempfile.TemporaryDirectory() as directory:
            for member_name in ("../evil.svg", "/absolute/evil.svg"):
                with self.subTest(member_name=member_name):
                    archive_path = Path(directory) / f"unsafe-{abs(hash(member_name))}.zip"
                    self.write_zip(archive_path, [(member_name, b"<svg/>")])
                    with zipfile.ZipFile(archive_path) as archive:
                        with self.assertRaisesRegex(ValueError, "安全でないZIPパス"):
                            list(GENERATOR.safe_icon_members(archive))

    def test_rejects_zip_symlinks(self):
        with tempfile.TemporaryDirectory() as directory:
            archive_path = Path(directory) / "symlink.zip"
            link = zipfile.ZipInfo("Category Icons/Compute/SVG/link.svg")
            link.create_system = 3
            link.external_attr = (stat.S_IFLNK | 0o777) << 16
            with zipfile.ZipFile(archive_path, "w") as archive:
                archive.writestr(link, "target.svg")

            with zipfile.ZipFile(archive_path) as archive:
                with self.assertRaisesRegex(ValueError, "シンボリックリンク"):
                    list(GENERATOR.safe_icon_members(archive))

    def test_rejects_per_entry_and_total_size_over_limits(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            archive_path = root / "sizes.zip"
            self.write_zip(
                archive_path,
                [
                    ("Category Icons/Compute/SVG/one.svg", b"1234"),
                    ("Category Icons/Compute/PNG/two.png", b"5678"),
                ],
            )

            with zipfile.ZipFile(archive_path) as archive:
                with mock.patch.object(GENERATOR, "MAX_ENTRY_SIZE", 3):
                    with self.assertRaisesRegex(ValueError, "アイコンが上限"):
                        list(GENERATOR.safe_icon_members(archive))
            with zipfile.ZipFile(archive_path) as archive:
                with mock.patch.object(GENERATOR, "MAX_ENTRY_SIZE", 10), mock.patch.object(
                    GENERATOR, "MAX_TOTAL_SIZE", 7
                ):
                    with self.assertRaisesRegex(ValueError, "合計サイズが上限"):
                        list(GENERATOR.safe_icon_members(archive))

    def test_refuses_unmarked_existing_and_repository_custom_outputs(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            category, core = self.valid_archives(root)
            unrelated = root / "unrelated"
            unrelated.mkdir()
            sentinel = unrelated / "keep.txt"
            sentinel.write_text("keep", encoding="utf-8")

            with self.assertRaisesRegex(ValueError, "生成済みと確認できない"):
                GENERATOR.generate(category, core, unrelated)
            self.assertEqual(sentinel.read_text(encoding="utf-8"), "keep")

            repository_custom = GENERATOR.REPOSITORY_ROOT / "generated/other-icons"
            with self.assertRaisesRegex(ValueError, "リポジトリ内の出力先"):
                GENERATOR.validate_output_path(repository_custom, (category, core))

    def test_refuses_dangerous_output_and_output_containing_input(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            category, core = self.valid_archives(root)
            with self.assertRaisesRegex(ValueError, "危険な出力先"):
                GENERATOR.validate_output_path(Path.cwd(), (category, core))

            output = root / "contains-input"
            output.mkdir()
            nested_category = output / "category-icons.zip"
            self.write_zip(nested_category, [("Category Icons/Compute/SVG/icon.svg", b"<svg/>")])
            with self.assertRaisesRegex(ValueError, "入力ZIPを含む"):
                GENERATOR.validate_output_path(output, (nested_category, core))


if __name__ == "__main__":
    unittest.main()
