import importlib.util
import unittest
from pathlib import Path

spec = importlib.util.spec_from_file_location(
    "android_elf", Path(__file__).resolve().parents[1] / "verify_android_elf.py"
)
elf = importlib.util.module_from_spec(spec)
spec.loader.exec_module(elf)


class AndroidElfAlignmentTest(unittest.TestCase):
    def test_aligned_load_and_relro_pass(self):
        self.assertEqual(elf.verify_headers("""
LOAD 0x000000 0x000000 0x000000 0x004000 0x004000 R E 0x4000
LOAD 0x004000 0x004000 0x004000 0x004000 0x008000 RW 0x4000
GNU_RELRO 0x004000 0x004000 0x004000 0x004000 0x004000 R 0x1
"""), {"loadSegments": 2, "relroSegments": 1})

    def test_four_kilobyte_load_alignment_fails(self):
        with self.assertRaisesRegex(ValueError, "at least 16 KB"):
            elf.verify_headers("LOAD 0x0 0x0 0x0 0x1000 0x1000 R E 0x1000")

    def test_page_incongruent_file_offset_fails(self):
        with self.assertRaisesRegex(ValueError, "page-congruent"):
            elf.verify_headers("LOAD 0x1000 0x2000 0x2000 0x1000 0x1000 RW 0x4000")

    def test_relro_cannot_protect_subsequent_writable_data(self):
        with self.assertRaisesRegex(ValueError, "subsequent writable"):
            elf.verify_headers("""
LOAD 0x0000 0x0000 0x0000 0x4000 0x8000 RW 0x4000
GNU_RELRO 0x0000 0x0000 0x0000 0x1000 0x1000 R 0x1
""")

    def test_separate_relro_only_load_may_end_within_page(self):
        result = elf.verify_headers("""
LOAD 0x000000 0x000000 0x000000 0x000680 0x000680 R E 0x4000
LOAD 0x000680 0x004680 0x004680 0x0001d8 0x000980 RW 0x4000
LOAD 0x004000 0x008000 0x008000 0x001000 0x001000 RW 0x4000
GNU_RELRO 0x000680 0x004680 0x004680 0x0001d8 0x000980 R 0x1
""")
        self.assertEqual(result["relroSegments"], 1)

    def test_missing_or_malformed_headers_fail(self):
        for output in ["", "LOAD malformed", "LOAD 0xNO 0x0 0x0 0x0 0x0 R 0x4000"]:
            with self.subTest(output=output), self.assertRaises(ValueError):
                elf.verify_headers(output)


if __name__ == "__main__":
    unittest.main()
