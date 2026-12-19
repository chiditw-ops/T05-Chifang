"""Run with python -B field28/test_gateway.py. Local test, no external traffic."""
from concurrent.futures import ThreadPoolExecutor
import http.client
import json
import os
import secrets
import threading
import time
import unittest
from unittest.mock import patch

if __package__:
    from . import connector, gateway
else:
    import connector
    import gateway


class TestGateway(unittest.TestCase):
    def setUp(self):
        self.key = secrets.token_urlsafe(32)
        self.srv = gateway.Gateway('http://127.0.0.1', self.key, port=0, phone=b'<html>field</html>')
        self.host = '127.0.0.1:' + str(self.srv.server_port)
        self.url = self.srv.origin = 'http://' + self.host
        threading.Thread(target=self.srv.serve_forever, args=(.05,), daemon=True).start()
        self.addCleanup(self.srv.server_close)
        self.addCleanup(self.srv.shutdown)
        self.pending = {}
        self.token = secrets.token_urlsafe(32)

    def mock(self, op, data):
        if data['token'] != self.token:
            return 410, {'error': '失效'}
        if op == 'upload':
            self.pending[data['device']] = data['photo']
            return 200, {'ok': True}
        if op == 'info':
            return 200, {'submitted': data['device'] in self.pending}
        raise AssertionError(op)

    def req(self, path, value=None, **headers):
        c = http.client.HTTPConnection(self.host, timeout=12)
        h = {'Origin': self.url, 'Content-Type': 'application/json', **headers}
        if h['Origin'] is None:
            h.pop('Origin')
        try:
            c.request('POST' if value is not None else 'GET', path,
                      None if value is None else connector.encode(value), h)
            r = c.getresponse()
            content = r.read()
            return r.status, content if r.status == 200 and path == '/field' else json.loads(content)
        finally:
            c.close()

    def connect(self):
        with patch.dict(os.environ, CF_FIELD_URL=self.url, CF_FIELD_KEY=self.key):
            link = connector.start(self.mock)
        self.addCleanup(link.close)
        for _ in range(100):
            if link.url:
                break
            time.sleep(.03)
        self.assertEqual(link.url, self.url)
        self.assertEqual(link.notice, '')
        return link

    def test_contact(self):
        self.assertEqual(self.req('/field'), (200, self.srv.phone))
        data = {'token': self.token, 'device': 'A'}
        self.assertEqual(self.req('/field/api/info', data)[0], 503)
        link = self.connect()
        self.assertEqual(self.req('/field/api/info', data), (200, {'submitted': False}))
        self.assertEqual(self.req('/field/api/info', dict(data, token='invalid'))[0], 410)
        b64 = 'data:image/jpeg;base64,' + 'A' * 3495256
        self.assertEqual(self.req('/field/api/upload', dict(data, photo=b64)), (200, {'ok': True}))
        self.assertTrue(self.pending['A'] == b64)
        self.assertEqual(self.req('/field/api/info', data), (200, {'submitted': True}))
        self.assertEqual(self.req('/field/api/info', dict(data, device='B')), (200, {'submitted': False}))
        self.assertFalse(self.srv.jobs)
        link.close()
        self.assertEqual(link.url, '')

    def test_auth(self):
        self.assertEqual(self.req('/field', Host='invalid')[0], 404)
        self.assertEqual(self.req('/api/field28/list', {})[0], 403)
        self.assertEqual(self.req('/field/api/review', {})[0], 403)
        self.assertEqual(self.req('/field/api/info', {}, Origin='https://invalid')[0], 403)
        self.assertEqual(self.req('/field/bridge/take', {}, Origin=None)[0], 403)
        self.assertEqual(self.req('/field/bridge/reply', {}, Origin=None, Authorization='Bearer wrong')[0], 403)
        self.assertEqual(self.req('/field/bridge/ready', {}, Authorization='Bearer ' + self.key)[0], 403)
        self.assertEqual(self.req('/field/api/info', {'value': 'x' * 5000})[0], 413)
        self.assertFalse(self.srv.available())
        for url in ('http://example.com', 'https://x.com/a', 'https://user@host'):
            with self.assertRaises(ValueError):
                connector.config(url, self.key)
        with patch.dict(os.environ, CF_FIELD_KEY='', CF_FIELD_URL=''):
            self.assertIsNone(connector.start(self.mock))

    def test_concurrent(self):
        self.connect()
        def upload(i):
            return self.req('/field/api/upload', {'token': self.token, 'device': str(i), 'photo': 'image' + str(i)})
        with ThreadPoolExecutor(max_workers=5) as pool:
            self.assertTrue(all(r[0] == 200 for r in pool.map(upload, range(10))))
        self.assertTrue(all(self.pending[str(i)] == 'image' + str(i) for i in range(10)))
        self.assertFalse(self.srv.jobs)


if __name__ == '__main__':
    unittest.main()
