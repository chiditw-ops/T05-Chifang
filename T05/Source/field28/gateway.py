"""Run on a company host behind an HTTPS reverse proxy, never the admin port."""
from __future__ import annotations

import hmac
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
import os
from pathlib import Path
import re
import secrets
import threading
import time

if __package__:
    from .connector import config, encode, LIMIT, WAIT, BRIDGE, HANDSHAKE
else:
    from connector import config, encode, LIMIT, WAIT, BRIDGE, HANDSHAKE


class Gateway(ThreadingHTTPServer):
    daemon_threads = True
    request_queue_size = 32

    def __init__(self, url, key, port=18782, phone=None):
        self.origin = config(url, key)
        self.secret = ('Bearer ' + key).encode()
        self.phone = phone if phone is not None else Path(__file__).with_name('phone.html').read_bytes()
        self.cv = threading.Condition()
        self.jobs = {}
        self.last_poll = None
        self.workers = threading.BoundedSemaphore(32)
        self.bodies = threading.BoundedSemaphore(8)
        self.stopped = False
        super().__init__(('127.0.0.1', port), Handler)

    def process_request(self, request, addr):
        if not self.workers.acquire(False):
            self.shutdown_request(request)
            return
        try:
            super().process_request(request, addr)
        except BaseException:
            self.workers.release()
            raise

    def process_request_thread(self, request, addr):
        try:
            super().process_request_thread(request, addr)
        finally:
            self.workers.release()

    def handle_error(self, *args):
        # Never include request contents, keys, or submitted images in logs.
        pass

    def server_close(self):
        with self.cv:
            self.stopped = True
            self.cv.notify_all()
        super().server_close()

    def available(self):
        return self.last_poll is not None and time.monotonic() - self.last_poll < 2 * WAIT

    def handoff(self, op, data):
        uid = secrets.token_hex(16)
        job = {'id': uid, 'op': op, 'data': data}
        with self.cv:
            if not self.available():
                return 503, {'error': '公司工作台暂未在线，请联系负责人开启工作台后重试。'}
            self.jobs[uid] = job
            try:
                self.cv.notify_all()
                self.cv.wait_for(lambda: self.stopped or 'response' in job, 35)
                return job.get('response', (504, {'error': '尚未收到工作台回执，请保留本页并重试。'}))
            finally:
                self.jobs.pop(uid, None)

    def bridge(self, route, payload):
        with self.cv:
            self.last_poll = time.monotonic()
            if route == 'take':
                self.cv.wait_for(lambda: self.stopped or any('data' in v for v in self.jobs.values()), WAIT)
                self.last_poll = time.monotonic()
                for job in self.jobs.values():
                    if 'data' in job:
                        return {'id': job['id'], 'op': job['op'], 'data': job.pop('data')}
            elif route == 'reply':
                response = payload['data']
                status = payload['status']
                if not isinstance(response, dict) or type(status) is not int or not (status in (200, 201) or 400 <= status <= 599):
                    raise ValueError()
                job = self.jobs.get(payload['id'])
                if job and 'response' not in job and 'data' not in job:
                    job['response'] = (status, response)
                    self.cv.notify_all()
        return {}


class Handler(BaseHTTPRequestHandler):
    server_version = 'Field'
    sys_version = ''

    def setup(self):
        super().setup()
        self.connection.settimeout(35)

    def log_message(self, *args):
        pass

    def send_data(self, code, value):
        html = isinstance(value, bytes)
        body = value if html else encode(value)
        self.send_response(code)
        self.send_header('Content-Type', ('text/html' if html else 'application/json') + '; charset=utf-8')
        self.send_header('Content-Length', str(len(body)))
        self.send_header('Cache-Control', 'no-store')
        self.send_header('Referrer-Policy', 'no-referrer')
        self.send_header('X-Content-Type-Options', 'nosniff')
        self.send_header('Content-Security-Policy', "default-src 'none'; connect-src 'self'; img-src blob: data:; style-src 'unsafe-inline'; script-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'")
        self.end_headers()
        self.wfile.write(body)

    def reject(self, status=403, reason='请使用项目二维码访问。'):
        return self.send_data(status, {'error': reason})

    def valid(self):
        return self.headers.get_all('Host') == [self.server.origin.split('://', 1)[1]]

    def do_GET(self):
        if not self.valid() or self.path != '/field':
            return self.reject(404)
        return self.send_data(200, self.server.phone)

    def do_POST(self):
        srv = self.server
        if (not self.valid() or self.headers.get_content_type() != 'application/json'
                or 'Transfer-Encoding' in self.headers or len(self.headers.get_all('Content-Length', [])) != 1):
            return self.reject()
        bridge = self.path.startswith(BRIDGE)
        op = self.path.rsplit('/', 1)[-1]
        if bridge:
            if (self.path != BRIDGE + op or op not in ('ready', 'take', 'reply')
                    or 'Origin' in self.headers
                    or not hmac.compare_digest(self.headers.get('Authorization', '').encode(), srv.secret)):
                return self.reject()
        elif (self.path not in ('/field/api/info', '/field/api/upload')
                or self.headers.get_all('Origin') != [srv.origin]):
            return self.reject()
        length = self.headers['Content-Length']
        if not re.fullmatch(r'[0-9]{1,8}', length) or int(length) > (LIMIT if op in ('upload', 'reply') else 4096):
            return self.reject(413, '提交数据过大，请缩小照片。')
        if not bridge and not srv.bodies.acquire(False):
            return self.reject(429, '当前提交较多，请稍后重试。')
        try:
            raw = self.rfile.read(int(length))
            if len(raw) != int(length):
                return self.reject(400)
            data = json.loads(raw.decode('utf-8'))
            del raw
            if not isinstance(data, dict):
                return self.reject(400)
            if bridge:
                return self.send_data(200, {'protocol': HANDSHAKE, **srv.bridge(op, data)})
            if not isinstance(data.get('token'), str) or not 1 <= len(data['token']) <= 256:
                return self.reject()
            if len(encode(data)) > LIMIT:
                return self.reject(413)
            return self.send_data(*srv.handoff(op, data))
        except (KeyError, TypeError, ValueError, OverflowError, RecursionError):
            return self.reject(400, '提交格式无效，请刷新页面。')
        finally:
            if not bridge:
                srv.bodies.release()


if __name__ == '__main__':
    try:
        server = Gateway(os.getenv('CF_FIELD_URL', ''), os.getenv('CF_FIELD_KEY', ''),
                         port=int(os.getenv('CF_FIELD_PORT', '18782')))
    except (OSError, ValueError):
        raise SystemExit('请检查 HTTPS 域名、密钥、监听端口和 phone.html。')
    with server:
        print('尺方手机收件服务已启动，仅监听 127.0.0.1。', flush=True)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass
