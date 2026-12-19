"""Exercise the field inbox against a disposable project database only."""
import base64
from contextlib import closing
from datetime import timedelta
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch

from . import inbox


def jpeg_url(raw):
    return "data:image/jpeg;base64," + base64.b64encode(raw).decode("ascii")


class InboxTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        raw = (Path(__file__).resolve().parents[1] / "src" / "cover.jpg").read_bytes()
        cls.photo = jpeg_url(raw)
        # Offline transfer fixture with a JPEG COM segment. This test checks
        # file identity, not whether the scene changed between photographs.
        cls.second = jpeg_url(raw[:2] + b"\xff\xfe\x00\x08second" + raw[2:])

    def setUp(self):
        tmp = TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        root = Path(tmp.name)
        isolated = patch.multiple(inbox.work, DATA=root, DB=root / "test.sqlite3")
        isolated.start()
        self.addCleanup(isolated.stop)
        inbox.ensure()
        self.project = {"project": inbox.work.DEFAULT}
        self.plan = dict(self.project, title="展会", points=["入口", "舞台"])
        code = self.run_request(inbox.desktop, "publish", self.plan)
        self.employee = dict(token=code["_token"], device="1" * 32)
        self.submission = dict(self.employee, by="小王", note="已安装", nonce="2" * 32,
                               point=code["points"][0]["id"], photo=self.photo)

    def run_request(self, handler, op, payload, expected=200):
        status, body = inbox.run(handler, op, payload)
        self.assertEqual(status, expected, body.get("error", op))
        if expected != 200:
            self.assertIn("error", body)
        return body

    def upload(self, expected=200, **updates):
        return self.run_request(inbox.employee, "upload", dict(self.submission, **updates), expected)

    def review(self, rid, expected=200, **updates):
        data = dict(self.project, id=rid, reviewer="负责人", status="approved", comment="已确认")
        return self.run_request(inbox.desktop, "review", {**data, **updates}, expected)

    def info(self, expected=200, **updates):
        data = self.run_request(inbox.employee, "info", dict(self.employee, **updates), expected)
        return data.get("submissions", [])

    def test_idempotent_retry_and_duplicate_point(self):
        first = self.upload()
        self.assertEqual(self.upload(), first)
        self.upload(409, note="不同的内容")
        self.upload(409, nonce="3" * 32)
        self.assertEqual([r["id"] for r in self.info()], [first["id"]])

    def test_invalid_upload_never_creates_a_record(self):
        for bad in ("", "data:image/jpeg;base64,!", jpeg_url(b"X" * 200)):
            self.upload(422, photo=bad)
        self.upload(413, photo=jpeg_url(b"X" * 30))
        self.upload(422, by="")
        self.upload(422, note="X" * 301)
        self.upload(422, status="approved")
        self.upload(409, point="unknown")
        self.assertEqual(self.info(), [])

    def test_only_own_receipts_and_no_staff_photo_or_review_access(self):
        rid = self.upload()["id"]
        self.assertEqual(self.info(device="b" * 32), [])
        self.upload(device="b" * 32)
        self.assertEqual(len(self.info()), 1)
        for key in ("photo", "device", "digest", "token"):
            self.assertNotIn(key, self.info()[0])
        for op in ("photo", "review", "publish", "list", "revoke"):
            self.run_request(inbox.employee, op, dict(self.employee, id=rid), 403)
        photo = self.run_request(inbox.desktop, "photo", dict(self.project, id=rid))
        self.assertEqual(photo["photo"], self.photo)
        self.assertEqual(len(self.run_request(inbox.desktop, "list", self.project)["submissions"]), 2)

    def test_project_isolation(self):
        self.run_request(inbox.desktop, "list", {"project": "invalid"}, 422)
        self.run_request(inbox.desktop, "list", {"project": "CF-9876"}, 404)
        rid = self.upload()["id"]
        with closing(inbox.work.connect()) as db, db:
            db.execute("""INSERT INTO projects(code,name,client,due,archived,version,updated,private)
                          VALUES ('CF-0002','第二展会','','',0,1,'',1)""")
        self.run_request(inbox.desktop, "photo", {"project": "CF-0002", "id": rid}, 404)
        self.review(rid, 409, project="CF-0002")
        self.assertEqual(self.info()[0]["status"], "pending")

    def test_return_retake_and_final_approval(self):
        first = self.upload()["id"]
        self.review(first, 422, reviewer=" ")
        self.review(first, 422, status="rejected", comment=" ")
        self.review(first, 422, status="pending")
        self.review(first, status="rejected", comment="补拍全景")
        self.assertEqual(self.info()[0]["comment"], "补拍全景")
        self.review(first, 409)
        self.upload(409, nonce="4" * 32)
        second = self.upload(nonce="4" * 32, photo=self.second)["id"]
        self.review(second)
        self.review(second, 409, status="rejected")
        self.upload(409, nonce="5" * 32)
        records = {r["id"]: r["status"] for r in self.info()}
        self.assertEqual(records, {first: "rejected", second: "approved"})

    def test_rotation_expiry_and_revocation_preserve_history(self):
        first = self.upload()["id"]
        code = self.run_request(inbox.desktop, "publish", self.plan)
        self.info(410)
        self.upload(410)
        self.assertEqual(self.info(token=code["_token"])[0]["id"], first)
        with patch.object(inbox, "now", return_value=inbox.now() + timedelta(hours=25)):
            self.info(410, token=code["_token"])
            self.assertFalse(inbox.live())
        self.run_request(inbox.desktop, "revoke", self.project)
        self.info(410, token=code["_token"])
        self.assertFalse(inbox.live())
        self.review(first)

    def test_archive_blocks_staff_and_decisions(self):
        rid = self.upload()["id"]
        with closing(inbox.work.connect()) as db, db:
            db.execute("UPDATE projects SET archived=1 WHERE code=?", (self.project["project"],))
        self.assertFalse(inbox.live())
        self.info(410)
        self.upload(410)
        self.review(rid, 409)
        self.run_request(inbox.desktop, "publish", self.plan, 409)
        state = self.run_request(inbox.desktop, "list", self.project)
        self.assertTrue(state["archived"])
        self.assertFalse(state["active"])
        self.assertEqual(state["submissions"][0]["status"], "pending")


if __name__ == "__main__":
    unittest.main()
