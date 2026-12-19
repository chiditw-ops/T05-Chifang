"""Outbound desktop connector for an optional company-operated field gateway."""
from __future__ import annotations

import http.client
import json
import os
import re
import socket
import threading
import time
from urllib.parse import urlsplit

LIMIT = 4 * 1024 * 1024
WAIT = 7
BRIDGE = '/field/bridge/'
HANDSHAKE = 'CF-FIELD-28-1'


def config(url, key):
    url = url.strip().rstrip('/')
    p = urlsplit(url)
    if (not p.hostname or p.path or p.query or p.fragment or p.username is not None
            or not re.fullmatch(r'[a-zA-Z0-9.-]+(?::[0-9]{1,5})?', p.netloc)
            or p.port == 0 or url != p.scheme + '://' + p.netloc):
        raise ValueError('CF_FIELD_URL')
    if p.scheme != 'https' and not (p.scheme == 'http' and p.hostname in ('127.0.0.1', 'localhost')):
        raise ValueError('CF_FIELD_URL')
    if not re.fullmatch(r'[a-zA-Z0-9_-]{32,128}', key):
        raise ValueError('CF_FIELD_KEY')
    return url


def encode(value):
    return json.dumps(value, ensure_ascii=False, allow_nan=False,
                      separators=(',', ':')).encode('utf-8')


class Connector:
    def __init__(self, callback, url, key):
        self.callback = callback
        self._key = key
        self._stop = threading.Event()
        self._lock = threading.Lock()
        self._connections = set()
        self._threads = []
        self._seen = 0
        self._origin = ''
        self._issue = '正在连接公司收件服务。'
        try:
            self._origin = config(url, key)
        except ValueError:
            self._issue = '请检查公司收件服务的 HTTPS 地址和连接密钥。'
            return
        for i in range(2):
            t = threading.Thread(target=self._run, name='T05-field-' + str(i), daemon=True)
            self._threads.append(t)
            t.start()

    @property
    def url(self):
        if self._seen and not self._stop.is_set() and time.monotonic() - self._seen < 3 * WAIT:
            return self._origin
        return ''

    @property
    def notice(self):
        return '' if self.url else self._issue or '公司收件服务连接中断，正在重试。'

    def close(self):
        self._stop.set()
        with self._lock:
            active = list(self._connections)
        for connection in active:
            try:
                if connection.sock:
                    connection.sock.shutdown(socket.SHUT_RDWR)
            except (OSError, AttributeError):
                pass
        for t in self._threads:
            if t is not threading.current_thread():
                t.join(.25)

    def _post(self, route, data):
        p = urlsplit(self._origin)
        transport = http.client.HTTPSConnection if p.scheme == 'https' else http.client.HTTPConnection
        # Use the configured origin only. Do not follow redirects or use a system proxy.
        connection = transport(p.hostname, p.port, timeout=WAIT + 12)
        with self._lock:
            if self._stop.is_set():
                raise OSError()
            self._connections.add(connection)
        try:
            connection.request('POST', BRIDGE + route, encode(data), {
                'Authorization': 'Bearer ' + self._key,
                'Content-Type': 'application/json', 'Host': p.netloc,
                'Connection': 'close'
            })
            response = connection.getresponse()
            if response.status in (401, 403):
                raise PermissionError()
            if response.status != 200:
                raise OSError()
            raw = response.read(LIMIT + 4097)
            if len(raw) > LIMIT + 4096:
                raise ValueError()
            result = json.loads(raw)
            if result.get('protocol') != HANDSHAKE:
                raise ValueError()
            self._seen = time.monotonic()
            return result
        finally:
            connection.close()
            with self._lock:
                self._connections.discard(connection)

    def _run(self):
        delay = 1
        while not self._stop.is_set():
            try:
                self._post('ready', {})
                while not self._stop.is_set():
                    ticket = self._post('take', {})
                    if self._stop.is_set() or 'id' not in ticket:
                        continue
                    op, data = ticket.get('op'), ticket.get('data')
                    if (op not in ('info', 'upload') or not isinstance(data, dict)
                            or not re.fullmatch(r'[a-f0-9]{32}', ticket['id'])):
                        raise ValueError()
                    try:
                        status, result = self.callback(op, data)
                        if not isinstance(result, dict) or len(encode(result)) > LIMIT - 1024:
                            raise ValueError()
                    except Exception:
                        status, result = 503, {'error': '工作台暂时无法处理，请稍后重试。'}
                    self._post('reply', {'id': ticket['id'], 'status': status, 'data': result})
                    del ticket, data, result
                    delay = 1
            except PermissionError:
                self._issue = '收件服务拒绝连接，请核对公司连接密钥和域名。'
            except Exception:
                self._issue = '公司收件服务暂不可用，正在重试。'
            self._stop.wait(delay)
            delay = min(delay * 2, 15)


def start(callback):
    """Return None if unconfigured. callback(op, payload) returns (status, dict)."""
    url, key = os.getenv('CF_FIELD_URL', ''), os.getenv('CF_FIELD_KEY', '')
    return Connector(callback, url, key) if url or key else None
