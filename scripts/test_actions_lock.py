"""Offline regression tests for the alternative lockfile writer."""
from contextlib import redirect_stdout, redirect_stderr
from io import StringIO
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch
import actions_lock as lock


class TestWriter(unittest.TestCase):
    def test_pinned_sha_prefers_full_release_tag(self):
        sha = "a" * 40
        refs = {"refs/tags/" + key: sha for key in ("v4", "v4.1", "v4.1.2", "v4.1.3-g1234")}
        with patch.object(lock, "ls_remote", return_value=refs):
            self.assertEqual(lock.resolve_ref("sample/action", sha), ("v4.1.2", sha))
            with self.assertRaises(SystemExit):
                lock.resolve_ref("sample/action", "f" * 40)

    def test_annotated_tags(self):
        refs = "tag-object\trefs/tags/v1\ncommit\trefs/tags/v1^{}\n"
        with patch.object(lock, "run", return_value=refs), patch.object(lock, "_ls_remote", {}):
            self.assertEqual(lock.ls_remote("example/run"), {"refs/tags/v1": "commit"})

    def test_remote_composite(self):
        manifest = """runs:
  using: composite
  steps:
    - uses: EXAMPLE/build/linux@v2
    - uses: $/test
    - uses: docker://alpine
"""
        with patch.object(lock, "remote_action_yml", return_value=manifest):
            self.assertEqual(lock.nested_uses("example/root", "v1", "a" * 40, ""), [
                ("example/build", "linux", "v2"), ("example/root", "test", "v1")
            ])

    def test_local_cycle_and_parallel_steps(self):
        with TemporaryDirectory() as directory:
            action = Path(directory) / "local"
            action.mkdir()
            (action / "action.yaml").write_text(
                "runs:\n  using: composite\n  steps:\n    - uses: $/local\n    - uses: EXAMPLE/one@v1\n"
            )
            workflow = """jobs:
  shared:
    uses: example/run/.github/workflows/test.yml@main
  tests:
    steps:
      - uses: $/local
      - parallel:
          - uses: example/two@v2
"""
            refs = lock.workflow_uses(lock.load_yaml(workflow, "ci.yml"))
            self.assertEqual(lock.scan_uses(directory, "ci.yml", refs, set()), [
                ("example/one", "", "v1"), ("example/two", "", "v2")
            ])

    def test_reject_escape(self):
        with TemporaryDirectory() as directory, self.assertRaises(SystemExit):
            lock.scan_uses(directory, "ci.yml", [("$/../outside", True)], set())

    def test_bad_override(self):
        with TemporaryDirectory() as directory:
            (Path(directory) / ".github/workflows").mkdir(parents=True)
            for ref, owner in [("a" * 40, "1"), ("v1", "0")]:
                args = ["writer", directory, "--set", "sample/one@" + ref, "b" * 40, owner, "2"]
                with patch.object(lock.sys, "argv", args), self.assertRaises(SystemExit):
                    lock.main()

    def test_round_trip(self):
        with TemporaryDirectory() as directory:
            workflows = Path(directory) / ".github/workflows"
            workflows.mkdir(parents=True)
            workflow = workflows / "ci.yml"
            workflow.write_text("jobs:\n  check:\n    steps:\n      - uses: example/run@v1.0.0\n")
            args = ["actions_lock.py", directory, "--set", "example/run@v1.0.0", "a"*40, "1", "2"]
            with (patch.object(lock.sys, "argv", args),
                  patch.object(lock, "nested_uses", return_value=[]),
                  patch.object(lock.shutil, "which", return_value=None),
                  patch.object(lock, "run", side_effect=AssertionError("unexpected network")),
                  redirect_stderr(StringIO()), redirect_stdout(StringIO())):
                lock.main()
                target = workflows / "actions.lock"
                before = target.read_bytes()
                self.assertEqual(lock.read_lock(target)["example/run@v1.0.0"]["commit"], "sha1-"+"a"*40)
                args.append("--check")
                lock.main()
                workflow.write_text("jobs: {}\n")
                with self.assertRaises(SystemExit) as result:
                    lock.main()
                self.assertEqual(result.exception.code, 1)
                self.assertEqual(target.read_bytes(), before)


if __name__ == "__main__":
    unittest.main()
