"""Offline tests: a fresh temporary database, no network or model credentials."""
from pathlib import Path
import tempfile
import unittest
import json
from unittest.mock import patch
import workspace_db as store

class StoreTest(unittest.TestCase):
    def setUp(self):
        tmp=tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        root=Path(tmp.name)
        patcher=patch.multiple(store,DATA=root,DB=root/"workspace.sqlite3")
        patcher.start()
        self.addCleanup(patcher.stop)

    def request(self,job,body,binary=b""):
        return store.transact(job,json.dumps(body).encode()+b"\n"+binary)

    def test_jobs_and_stale_update(self):
        values={"26":{"title":"布局 A"},"27":{"name":"报价 B","quote":[],"base":[]},"28":{"name":"现场 C","rows":[]}}
        for job,value in values.items():
            change={"op":"save","version":0,"value":value}
            self.assertEqual(self.request(job,change)[0],200)
            self.assertEqual(self.request(job,change)[0],409)
        for job,value in values.items():
            self.assertEqual(self.request(job,{"op":"read"})[1],{"version":1,"value":value})

    def test_binary_restore_and_delete(self):
        token="a"*32
        jpg=b"\xff\xd8"+b"x"*20+b"\xff\xd9"
        change={"op":"save","version":0,"value":{"items":[{"id":"P1","asset":token,"file":"P1.jpg"}]},"files":[{"asset":token,"size":len(jpg)}]}
        with self.assertRaises(ValueError):
            self.request("29",change,jpg[:-2])
        self.assertEqual(self.request("29",change,jpg)[0],200)
        read={"op":"file","asset":token}
        self.assertEqual(self.request("29",read),(200,jpg))
        self.assertEqual(self.request("29",{"op":"save","version":1,"value":None})[0],200)
        self.assertEqual(self.request("29",read)[0],404)

if __name__=="__main__":
    unittest.main()

