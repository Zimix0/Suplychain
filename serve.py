#!/usr/bin/env python3
"""内网服务：静态预览 + 共享数据接口。

- 静态文件加 no-store，避免迭代更新后浏览器仍用旧缓存；
- /api/state 返回全部集合，页面打开时拉取，实现多人共享同一份数据；
- /api/collection/<name>/item 与 /delete 按记录增量写入，避免整表覆盖；
- 数据落在 data/store.json（可用备份/迁移），前端在无接口时自动退化为 localStorage。
"""
import argparse
import http.server
import json
import os
import socket
import threading
from urllib.parse import urlparse

NO_STORE = ('.html', '.js', '.css', '.json')
ROOT = os.path.dirname(os.path.abspath(__file__))
DATA_DIR = os.path.join(ROOT, 'data')
STORE_PATH = os.path.join(DATA_DIR, 'store.json')
COLLECTIONS = ('orders', 'receipts', 'demands', 'suppliers', 'materials', 'sources', 'plans', 'projects', 'users')
KEY_FIELDS = {'orders': 'po', 'receipts': 'id', 'demands': 'id', 'suppliers': 'name', 'materials': 'sku', 'plans': 'id', 'projects': 'id', 'users': 'id'}
LOCK = threading.Lock()
MAX_BODY = 2 * 1024 * 1024


def now_text():
    import datetime
    return datetime.datetime.now().strftime('%Y-%m-%d %H:%M')


def key_of(name, item):
    if name == 'sources':
        return f"{item.get('sku', '')}|{item.get('supplier', '')}"
    return str(item.get(KEY_FIELDS.get(name, 'id'), ''))


def load_store():
    try:
        with open(STORE_PATH, 'r', encoding='utf-8') as f:
            data = json.load(f)
        if isinstance(data, dict) and isinstance(data.get('cols'), dict):
            return data
    except (OSError, ValueError):
        pass
    return {'cols': {}, 'updatedAt': ''}


def save_store(store):
    os.makedirs(DATA_DIR, exist_ok=True)
    tmp = STORE_PATH + '.tmp'
    with open(tmp, 'w', encoding='utf-8') as f:
        json.dump(store, f, ensure_ascii=False, indent=1)
    os.replace(tmp, STORE_PATH)


def items_of(store, name):
    col = store['cols'].get(name)
    items = col.get('items') if isinstance(col, dict) else None
    return list(items) if isinstance(items, list) else []


class Handler(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        path = self.path.split('?')[0]
        if path.endswith(NO_STORE) or path.endswith('/'):
            self.send_header('Cache-Control', 'no-store, max-age=0')
        super().end_headers()

    def log_message(self, fmt, *args):
        pass

    # ---------- 接口工具 ----------
    def send_json(self, payload, status=200):
        body = json.dumps(payload, ensure_ascii=False).encode('utf-8')
        self.send_response(status)
        self.send_header('Content-Type', 'application/json; charset=utf-8')
        self.send_header('Content-Length', str(len(body)))
        self.send_header('Cache-Control', 'no-store, max-age=0')
        self.end_headers()
        self.wfile.write(body)

    def read_json(self):
        length = int(self.headers.get('Content-Length') or 0)
        if length <= 0 or length > MAX_BODY:
            raise ValueError('bad body length')
        return json.loads(self.rfile.read(length).decode('utf-8'))

    def api_parts(self):
        return [p for p in urlparse(self.path).path.split('/') if p]

    # ---------- 路由 ----------
    def do_GET(self):
        path = urlparse(self.path).path
        if path == '/api/state':
            with LOCK:
                store = load_store()
            cols = {name: {'items': items_of(store, name)} for name in COLLECTIONS}
            return self.send_json({'updatedAt': store.get('updatedAt', ''), 'cols': cols})
        if path.startswith('/data/'):
            return self.send_error(404)
        return super().do_GET()

    def do_POST(self):
        parts = self.api_parts()
        if len(parts) != 4 or parts[0] != 'api' or parts[1] != 'collection':
            return self.send_json({'error': 'not found'}, 404)
        name, op = parts[2], parts[3]
        if name not in COLLECTIONS:
            return self.send_json({'error': 'unknown collection'}, 404)
        try:
            payload = self.read_json()
        except (ValueError, json.JSONDecodeError):
            return self.send_json({'error': 'bad json'}, 400)

        with LOCK:
            store = load_store()
            items = items_of(store, name)
            index = {key_of(name, x): i for i, x in enumerate(items)}
            if op == 'item':
                rows = payload.get('items') if isinstance(payload, dict) else None
                if not isinstance(rows, list):
                    return self.send_json({'error': 'items must be a list'}, 400)
                for row in rows:
                    if not isinstance(row, dict):
                        continue
                    key = key_of(name, row)
                    if key in index:
                        items[index[key]] = row
                    else:
                        index[key] = len(items)
                        items.append(row)
            elif op == 'delete':
                keys = payload.get('keys') if isinstance(payload, dict) else None
                drop = set(keys or [])
                items = [x for x in items if key_of(name, x) not in drop]
            else:
                return self.send_json({'error': 'unknown op'}, 404)
            store['cols'][name] = {'items': items}
            store['updatedAt'] = now_text()
            save_store(store)
            return self.send_json({'ok': True, 'count': len(items), 'updatedAt': store['updatedAt']})

    def do_PUT(self):
        parts = self.api_parts()
        if len(parts) != 3 or parts[0] != 'api' or parts[1] != 'collection':
            return self.send_json({'error': 'not found'}, 404)
        name = parts[2]
        if name not in COLLECTIONS:
            return self.send_json({'error': 'unknown collection'}, 404)
        try:
            payload = self.read_json()
        except (ValueError, json.JSONDecodeError):
            return self.send_json({'error': 'bad json'}, 400)
        if not isinstance(payload, list):
            return self.send_json({'error': 'body must be an array'}, 400)
        with LOCK:
            store = load_store()
            store['cols'][name] = {'items': payload}
            store['updatedAt'] = now_text()
            save_store(store)
            return self.send_json({'ok': True, 'count': len(payload), 'updatedAt': store['updatedAt']})


def lan_ip():
    try:
        s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        s.connect(('8.8.8.8', 80))
        ip = s.getsockname()[0]
        s.close()
        return ip
    except OSError:
        return '127.0.0.1'


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('-p', '--port', type=int, default=5173)
    args = ap.parse_args()
    addr = ('0.0.0.0', args.port)
    with http.server.ThreadingHTTPServer(addr, Handler) as httpd:
        print(f'本机访问  http://127.0.0.1:{args.port}')
        print(f'内网访问  http://{lan_ip()}:{args.port}')
        print(f'共享数据  {os.path.relpath(STORE_PATH, ROOT)}（多人访问同一份数据）')
        print('按 Ctrl+C 停止')
        try:
            httpd.serve_forever()
        except KeyboardInterrupt:
            print('\n已停止')


if __name__ == '__main__':
    main()
