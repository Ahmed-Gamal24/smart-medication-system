import importlib.util
import io
import tempfile
import unittest
import zipfile
from pathlib import Path
from unittest.mock import patch

spec = importlib.util.spec_from_file_location(
    "backend_audit", Path(__file__).resolve().parents[1] / "audit_backend_dependencies.py"
)
audit = importlib.util.module_from_spec(spec)
spec.loader.exec_module(audit)


class RuntimeAuditTest(unittest.TestCase):
    def package(self, files):
        buffer = io.BytesIO()
        with zipfile.ZipFile(buffer, "w") as archive:
            for name, data in files.items():
                archive.writestr(name, data)
        buffer.seek(0)
        return buffer

    def artifact(self, repository, group, data):
        path = repository / group / "guard/1.2.3/guard-1.2.3.jar"
        path.parent.mkdir(parents=True)
        path.write_bytes(data)

    def test_inventory_requires_matching_packaged_bytes(self):
        with tempfile.TemporaryDirectory() as directory:
            repo = Path(directory)
            self.artifact(repo, "example/clinical", b"original")
            result = audit.inventory(
                self.package({"BOOT-INF/lib/guard-1.2.3.jar": b"original"}), repo
            )
            self.assertEqual(result[0]["package"], "example.clinical:guard")
            self.assertEqual(result[0]["version"], "1.2.3")
            with self.assertRaisesRegex(ValueError, "Cannot uniquely identify"):
                audit.inventory(
                    self.package({"BOOT-INF/lib/guard-1.2.3.jar": b"modified"}), repo
                )

    def test_ambiguous_coordinates_cannot_pass(self):
        with tempfile.TemporaryDirectory() as directory:
            repo = Path(directory)
            self.artifact(repo, "example/clinical", b"same")
            self.artifact(repo, "another/group", b"same")
            with self.assertRaisesRegex(ValueError, "Cannot uniquely identify"):
                audit.inventory(self.package({"BOOT-INF/lib/guard-1.2.3.jar": b"same"}), repo)

    def test_empty_or_unidentified_runtime_cannot_pass(self):
        with tempfile.TemporaryDirectory() as directory:
            for files in [{"README": b"not an executable"}, {"BOOT-INF/lib/unknown.jar": b"jar"}]:
                with self.subTest(files=list(files)), self.assertRaises(ValueError):
                    audit.inventory(self.package(files), Path(directory))

    def test_incomplete_or_invalid_advisory_responses_cannot_pass(self):
        library = {"package": "example:guard", "version": "1.2.3"}
        responses = [
            [], {}, {"results": []}, {"results": [None]},
            {"results": [{"next_page_token": "more"}]},
            {"results": [{"vulns": "invalid"}]},
            {"results": [{"vulns": [{}]}]},
            {"results": [{"vulns": [{"id": 42}]}]},
        ]
        for response in responses:
            with self.subTest(response=response), patch.object(audit, "request_json", return_value=response):
                with self.assertRaises(ValueError):
                    audit.audit([library])

    def test_batches_preserve_advisory_to_dependency_mapping(self):
        libraries = [{"package": f"example:artifact-{i}", "version": "1.0"} for i in range(101)]
        with patch.object(audit, "request_json", side_effect=[
            {"results": [{} for _ in range(100)]},
            {"results": [{"vulns": [{"id": "GHSA-test-fixture"}]}]},
        ]) as request:
            findings = audit.audit(libraries)
        self.assertEqual(request.call_count, 2)
        self.assertEqual(findings, [{**libraries[-1], "advisories": ["GHSA-test-fixture"]}])
        self.assertEqual(request.call_args.args[1]["queries"][0]["package"]["name"],
                         "example:artifact-100")

    def test_no_known_advisories_passes_complete_response(self):
        with patch.object(audit, "request_json", return_value={"results": [{}]}):
            self.assertEqual(audit.audit([{"package": "example:guard", "version": "1.0"}]), [])


if __name__ == "__main__":
    unittest.main()
