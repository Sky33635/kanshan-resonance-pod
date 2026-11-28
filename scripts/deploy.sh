#!/usr/bin/env bash
set -euo pipefail

export PATH="/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin:$PATH"

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
APP_DIR="$(cd "${SCRIPT_DIR}/.." && pwd)"
cd "$APP_DIR"

echo "[deploy] 工作目录: $APP_DIR"

if [ ! -f ".env.local" ] && [ -f ".env.example" ]; then
  echo "[deploy] 首次部署，从 .env.example 生成默认 .env.local（离线演示模式）..."
  cp .env.example .env.local
fi

echo "[deploy] 安装生产依赖..."
npm ci --registry=https://registry.npmmirror.com || npm ci

echo "[deploy] 校验并预热 SQLite 数据库（幂等模式，保留已有时间胶囊）..."
npx tsx scripts/seed_articles.ts

echo "[deploy] 构建 Next.js 生产包..."
npm run build

echo "[deploy] 平滑重启 PM2 服务..."
pm2 startOrReload ecosystem.config.cjs --update-env
pm2 save

echo "[deploy] 执行健康检查 (http://127.0.0.1:3000/api/article/parse)..."
for i in $(seq 1 15); do
  if curl -sf http://127.0.0.1:3000/api/article/parse >/dev/null; then
    echo "[deploy] 健康检查通过！服务已上线。"
    exit 0
  fi
  sleep 1
done

echo "[deploy] 健康检查超时，打印最近日志："
pm2 logs kanshan-pod --lines 40 --nostream || true
exit 1
