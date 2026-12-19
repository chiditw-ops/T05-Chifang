"""Multi-project regression tests. Each case uses its own temporary database.

Run python -B -m unittest -v test_projects. Transport tests use in-memory
streams and do not open a socket, a browser, a model connection or a user DB.
"""
from contextlib import closing
from copy import deepcopy
from email.message import Message
import io
import json
from pathlib import Path
import sqlite3
import tempfile
from types import SimpleNamespace
import unittest
from unittest.mock import patch

import workspace_db as store


ORIGIN = "http://127.0.0.1:18760"
DEFAULT = store.DEFAULT
TOKEN = "a" * 32
IMAGE_A = b"\xff\xd8" + b"A" * 16 + b"\xff\xd9"
IMAGE_B = b"\xff\xd8" + b"B" * 16 + b"\xff\xd9"


def encode(message, data=b""):
    return json.dumps(message, ensure_ascii=False).encode("utf-8") + b"\n" + data


def drawing(token=TOKEN):
    return {"items": [{"id": "P01", "asset": token, "file": "P01.jpg"}]}


def proposal(rev="rev_A"):
    return {"title": "春季展", "sourceRev": rev,
            "planSummary": {"points": 2, "pointNames": ["入口", "舞台"], "placed": 100}}


def receipt(code=DEFAULT, rev=7, source="rev_A"):
    return {
        "format": "CF-FIELD-1", "roomId": "room_A", "projectId": code,
        "sourceRev": source, "rev": rev,
        "points": [
            {"name": "入口", "status": 1, "by": "甲班", "ticket": None},
            {"name": "舞台", "status": 3, "by": "乙班",
             "ticket": {"owner": "乙班", "state": "open", "due": "2026-12-19T15:00"}}
        ]
    }


class ProjectsTest(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory(prefix="chifang-projects-")
        self.addCleanup(tmp.cleanup)
        root = Path(tmp.name)
        self.db = root / "test-only.sqlite3"
        patches = patch.multiple(store, DATA=root, DB=self.db)
        patches.start()
        self.addCleanup(patches.stop)
        self.assertEqual(store.DB.parent, root)
        self.assertFalse(self.db.exists())

    def call(self, job, op, project=DEFAULT, *, expected=200, binary=b"", **params):
        message = {"project": project, "op": op, **params}
        code, reply = store.transact(job, encode(message, binary))
        self.assertEqual(code, expected, f"{job} {op} {project}: {reply!r}"[:300])
        return reply

    def portfolio(self, op="detail", project=DEFAULT, **params):
        return self.call("projects", op, project, **params)

    def save(self, job, value, project=DEFAULT, *, version=0, **params):
        return self.call(job, "save", project, value=value, version=version, **params)

    def create(self, name="独立项目", **params):
        return self.portfolio("create", name=name, **params)["project"]["code"]

    def http(self, msg, *, headers=None, host_ok=True, job="projects"):
        data = encode(msg)
        request = Message()
        for k, v in {"Origin": ORIGIN, "X-Chifang": "workspace",
                     "Content-Type": "application/octet-stream", "Content-Length": str(len(data)),
                     **(headers or {})}.items():
            if v is not None:
                request[k] = v
        web = SimpleNamespace(
            path="/api/work/" + job, headers=request, rfile=io.BytesIO(data),
            valid=lambda: host_ok, connection=SimpleNamespace(settimeout=lambda _: None),
            send=lambda body, mime=None, code=200: (code, body),
        )
        return store.handle(web, ORIGIN)

    def test_legacy_migration_once_keeps_original_rows_and_blobs(self):
        stamp = "2026-12-18T01:23:45+00:00"
        original = [
            ("26", 7, json.dumps({"title": "旧场地"}), stamp),
            ("27", 3, json.dumps({"name": "报价", "base": [], "quote": []}), stamp),
            ("28", 9, None, stamp),
            ("29", 4, json.dumps(drawing()), stamp),
        ]
        with closing(sqlite3.connect(self.db)) as db, db:
            db.execute("CREATE TABLE current_job(job TEXT PRIMARY KEY,revision INTEGER,payload TEXT,updated_utc TEXT)")
            db.execute("CREATE TABLE artwork(token TEXT PRIMARY KEY,body BLOB)")
            db.executemany("INSERT INTO current_job VALUES(?,?,?,?)", original)
            db.execute("INSERT INTO artwork VALUES(?,?)", (TOKEN, IMAGE_A))
        dashboard = self.portfolio()
        self.assertEqual(dashboard["project"]["name"], "旧场地")
        self.assertFalse(store.external_allowed(DEFAULT))
        self.assertEqual(len(dashboard["projects"]), 1)
        self.assertEqual(len(dashboard["events"]), 4)
        for job, version, raw, _ in original:
            self.assertEqual(self.call(job, "read"), {
                "version": version, "value": json.loads(raw) if raw else None
            })
        self.assertEqual(self.call("29", "file", asset=TOKEN), IMAGE_A)
        self.assertEqual(self.portfolio()["events"], dashboard["events"])
        self.save("26", {"title": "升级后编辑"}, version=7)
        self.save("29", None, version=4)
        self.assertEqual(self.call("26", "read")["value"]["title"], "升级后编辑")
        self.call("29", "file", asset=TOKEN, expected=404)
        with closing(sqlite3.connect(self.db)) as db:
            self.assertEqual(db.execute("SELECT * FROM current_job ORDER BY job").fetchall(), original)
            self.assertEqual(db.execute("SELECT * FROM artwork").fetchall(), [(TOKEN, IMAGE_A)])

    def test_first_project_private_and_missing_gateway_header_denied(self):
        import assist
        self.assertFalse(store.external_allowed(DEFAULT))
        self.portfolio("edit", name="已授权", private=False, version=1)
        self.assertTrue(store.external_allowed(DEFAULT))
        web = SimpleNamespace(headers={})
        self.assertFalse(assist.Web.allow_external(web))
        web.headers["X-CF-Project"] = DEFAULT
        self.assertTrue(assist.Web.allow_external(web))
        self.portfolio("archive", version=2)
        self.assertFalse(assist.Web.allow_external(web))

    def test_receipt_point_names_and_legacy_count_only(self):
        self.save("26", proposal())
        wrong = receipt()
        wrong["points"][1]["name"] = "未列出的点位"
        self.portfolio("field", report=wrong, expected=422)
        self.assertNotIn("field", self.portfolio()["jobs"])
        reordered = receipt()
        reordered["points"].reverse()
        self.portfolio("field", report=reordered)
        project = self.create()
        legacy = proposal()
        del legacy["planSummary"]["pointNames"]
        self.save("26", legacy, project)
        old = receipt(project)
        old["points"][1]["name"] = "原版手填名称"
        self.portfolio("field", project, report=old)
        old.update(points=old["points"][:1], rev=8)
        self.portfolio("field", project, seen=1, report=old, expected=422)

    def test_project_scoped_images_allow_same_token_but_never_share_bytes(self):
        beta = self.create()
        self.save("29", drawing(), binary=IMAGE_A, files=[{"asset": TOKEN, "size": len(IMAGE_A)}])
        self.assertIsNone(self.call("29", "read", beta)["value"])
        self.call("29", "file", beta, asset=TOKEN, expected=404)
        with self.assertRaises(ValueError):
            self.save("29", drawing(), beta)
        self.save("29", drawing(), beta, binary=IMAGE_B, files=[{"asset": TOKEN, "size": len(IMAGE_B)}])
        self.assertEqual(self.call("29", "file", asset=TOKEN), IMAGE_A)
        self.assertEqual(self.call("29", "file", beta, asset=TOKEN), IMAGE_B)
        self.save("29", None, version=1)
        self.call("29", "file", asset=TOKEN, expected=404)
        self.assertEqual(self.call("29", "file", beta, asset=TOKEN), IMAGE_B)
        self.assertNotIn("29", self.portfolio()["jobs"])
        self.assertEqual(self.portfolio(project=beta)["jobs"]["29"]["total"], 1)

    def test_truncated_multi_image_save_rolls_back_all_changes(self):
        self.save("29", drawing(), binary=IMAGE_A, files=[{"asset": TOKEN, "size": len(IMAGE_A)}])
        snapshot = self.portfolio()
        rows = [{"id": char, "file": char + ".jpg", "asset": char * 32} for char in "bc"]
        parts = [{"asset": row["asset"], "size": len(IMAGE_B)} for row in rows]
        with self.assertRaises(ValueError):
            self.save("29", {"items": rows}, version=1, files=parts, binary=IMAGE_B + IMAGE_B[:-1])
        self.assertEqual(self.portfolio(), snapshot)
        self.assertEqual(self.call("29", "file", asset=TOKEN), IMAGE_A)
        for row in rows:
            self.call("29", "file", asset=row["asset"], expected=404)

    def test_permissions_archive_restore_and_metadata_versions(self):
        beta = self.create()
        self.assertFalse(store.external_allowed(beta))
        for code in (None, "", "CF-123", "CF-9999", "invalid"):
            self.assertFalse(store.external_allowed(code))
        self.portfolio("edit", beta, name="已授权", version=1, private=False)
        self.assertTrue(store.external_allowed(beta))
        self.portfolio("archive", beta, version=1, expected=409)
        self.save("26", proposal(), beta)
        view = self.portfolio("archive", beta, version=2)
        self.assertEqual(view["project"]["archived"], 1)
        self.assertFalse(store.external_allowed(beta))
        self.save("26", None, beta, version=1, expected=409)
        self.portfolio("field", beta, report=receipt(beta), expected=409)
        self.assertEqual(self.call("26", "read", beta)["value"], proposal())
        self.portfolio("restore", beta, version=2, expected=409)
        view = self.portfolio("restore", beta, version=3)
        self.assertEqual(view["project"]["archived"], 0)
        self.assertTrue(store.external_allowed(beta))
        self.save("26", proposal("rev_B"), beta, version=1)
        self.portfolio("edit", beta, name="仅本机", private=True, version=4)
        self.assertFalse(store.external_allowed(beta))
        self.portfolio("edit", beta, name="过期", private=False, version=4, expected=409)
        self.assertFalse(store.external_allowed(beta))
        self.assertEqual(self.portfolio(project=beta)["project"]["name"], "仅本机")

    def test_stale_writes_and_source_revision_propagation(self):
        beta = self.create()
        self.save("26", proposal())
        for job, val in [
            ("27", {"name": "报价", "base": [], "quote": []}),
            ("28", {"name": "验收", "rows": []}),
            ("29", {"items": [{"id": "P01"}]}),
        ]:
            self.save(job, {**val, "sourceRev": "rev_A"})
        self.portfolio("field", report=receipt())
        linked = ("27", "28", "29", "field")
        first = self.portfolio("check")
        self.assertTrue(all(not first["jobs"][k]["outdated"] for k in linked))
        self.save("26", proposal("rev_B"), version=1)
        self.save("26", proposal("rev_C"), version=1, expected=409)
        changed = self.portfolio("check")
        self.assertEqual(changed["sourceRev"], "rev_B")
        self.assertTrue(all(changed["jobs"][k]["outdated"] for k in linked))
        self.assertEqual(self.portfolio("check", beta)["jobs"], {})
        self.save("26", None, version=2)
        cleared = self.portfolio("check")
        self.assertTrue(cleared["linked"])
        self.assertTrue(all(cleared["jobs"][k]["outdated"] for k in linked))

    def test_local_api_rejects_untrusted_origin_header_and_oversize(self):
        msg = {"op": "create", "name": "仅测试"}
        for bad in [{"Origin": None}, {"Origin": "http://localhost:18760"}, {"X-Chifang": None},
                    {"X-Chifang": "other"}, {"Content-Type": "text/plain"}, {"Transfer-Encoding": "chunked"}]:
            with self.subTest(headers=bad):
                self.assertEqual(self.http(msg, headers=bad)[0], 403)
        self.assertEqual(self.http(msg, host_ok=False)[0], 403)
        self.assertEqual(self.http(msg, headers={"Content-Length": str(store.MiB + 1)})[0], 413)
        self.assertFalse(self.db.exists())
        self.assertEqual(self.http(msg)[0], 200)
        self.assertEqual(len(self.portfolio()["projects"]), 2)

    def test_receipt_import_rejects_wrong_project_old_source_replays_and_stale_window(self):
        report = receipt()
        self.portfolio("field", report=report, expected=409)
        self.save("26", proposal())
        self.portfolio("field", report=receipt(self.create()), expected=422)
        self.portfolio("field", report=receipt(source="rev_old"), expected=409)
        accepted = self.portfolio("field", report=report, seen=0)
        field = accepted["jobs"]["field"]
        self.assertEqual((field["version"], field["total"], field["done"]), (1, 2, 1))
        self.assertEqual(field["points"][1]["owner"], "乙班")
        for replay, seen in [(report, 1), (receipt(rev=6), 1), (receipt(rev=8), 0)]:
            self.portfolio("field", report=replay, seen=seen, expected=409)
        self.assertEqual(self.portfolio(), accepted)
        updated = receipt(rev=8)
        updated["points"][1].update(status=1, ticket={"state": "closed"})
        view = self.portfolio("field", report=updated, seen=1)
        self.assertEqual(view["jobs"]["field"]["done"], 2)
        self.assertEqual(view["jobs"]["field"]["version"], 2)
        self.save("26", proposal("rev_B"), version=1)
        self.portfolio("field", report=receipt(rev=9), seen=2, expected=409)
        self.assertTrue(self.portfolio("check")["jobs"]["field"]["outdated"])

    def test_invalid_receipts_leave_previous_summary_and_journal_unchanged(self):
        self.save("26", proposal())
        accepted = self.portfolio("field", report=receipt())
        raw = receipt(rev=8)
        invalid = [
            {**raw, "format": "unrecognized"}, {**raw, "rev": True},
            {**raw, "rev": -1}, {**raw, "points": []}, {**raw, "points": raw["points"][:1]},
            {**raw, "roomId": "含 空格"}, {**raw, "points": raw["points"] * 41},
        ]
        for kwargs in [{"status": True}, {"status": 5}, {"name": " 入口 "}, {"name": ""},
                       {"ticket": {"state": "unknown"}}, {"name": "x" * 41}]:
            wrong = deepcopy(raw)
            wrong["points"][1].update(kwargs)
            invalid.append(wrong)
        for idx, report in enumerate(invalid):
            with self.subTest(case=idx):
                self.assertEqual(self.http({"op": "field", "report": report, "seen": 1})[0], 422)
        self.assertEqual(self.portfolio(), accepted)

    def test_summaries_do_not_export_image_bytes_or_ticket_details_to_journal(self):
        self.save("28", {"name": "现场", "rows": [
            {"name": "入口", "live": "image-marker", "ref": "image-marker", "diff": 1, "auto": 1},
            {"name": "背景"},
            {"name": "舞台", "live": "image-marker", "ticket": {"state": "open", "owner": "工单责任人"}},
            {"name": "导视", "live": "image-marker", "ticket": {"state": "review"}},
        ]})
        self.save("29", {"items": [{"id": "P01"}], "printSummary": {
            "issued": 1, "units": 11, "stale": 0, "pending": 0, "reprints": 1}})
        data = self.portfolio()
        summary = data["jobs"]["28"]
        self.assertEqual([summary[k] for k in ["done", "missing", "wrong", "review"]], [1] * 4)
        self.assertEqual(len(summary["tickets"]), 2)
        self.assertEqual(data["jobs"]["29"]["units"], 11)
        self.assertNotIn("image-marker", json.dumps(data))
        self.assertNotIn("工单责任人", json.dumps(data["events"], ensure_ascii=False))


if __name__ == "__main__":
    unittest.main()

