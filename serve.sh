#!/usr/bin/env bash
# 供应链看板 · 内网预览（仅开发调试用，不对外发布）
# 用法：./serve.sh [端口]  默认 5173
set -e

DIR="$(cd "$(dirname "$0")" && pwd)"
PORT="${1:-5173}"

cd "$DIR"

echo "供应链看板 · 内网预览"

exec python3 serve.py --port "${PORT}"
