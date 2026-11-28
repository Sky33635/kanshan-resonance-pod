#!/usr/bin/env bash
set -euo pipefail

TOKEN="${1:-}"
REPO_URL="${2:-https://github.com/nczracing/kanshan-resonance-pod}"
RUNNER_DIR="/opt/actions-runner"
RUNNER_NAME="aliyun-kanshan-prod"
RUNNER_LABELS="self-hosted,linux,aliyun"

if [ "${EUID:-$(id -u)}" -ne 0 ]; then
  echo "请使用 root 权限运行此脚本：sudo bash scripts/install_runner.sh <RUNNER_TOKEN>"
  exit 1
fi

if [ -z "$TOKEN" ]; then
  echo "缺少 GitHub Runner 注册 Token！"
  echo "用法: sudo bash scripts/install_runner.sh <RUNNER_TOKEN> [REPO_URL]"
  echo "请先打开 ${REPO_URL}/settings/actions/runners/new 复制 Token。"
  exit 1
fi

echo "=================================================="
echo " 看山同频舱 · 绑定阿里云 Self-Hosted Runner"
echo "=================================================="

mkdir -p "$RUNNER_DIR"
cd "$RUNNER_DIR"

if [ -f "./svc.sh" ]; then
  echo "[1/5] 检测到已有 Runner 服务，先停止旧服务..."
  ./svc.sh stop >/dev/null 2>&1 || true
  ./svc.sh uninstall >/dev/null 2>&1 || true
fi

echo "[2/5] 获取最新 GitHub Actions Linux x64 Runner 版本..."
LATEST_TAG=$(curl -fsSL https://api.github.com/repos/actions/runner/releases/latest | grep -oE '"tag_name":\s*"v[^"]+"' | head -n 1 | sed -E 's/.*"v([^"]+)".*/\1/' || true)
RUNNER_VER="${LATEST_TAG:-2.323.0}"
TARBALL="actions-runner-linux-x64-${RUNNER_VER}.tar.gz"
DOWNLOAD_URL="https://github.com/actions/runner/releases/download/v${RUNNER_VER}/${TARBALL}"

echo "[3/5] 下载并解压 Runner v${RUNNER_VER}..."
curl -fSL --retry 3 -o "$TARBALL" "$DOWNLOAD_URL"
tar xzf "$TARBALL"
rm -f "$TARBALL"

echo "[4/5] 注册 Runner (${RUNNER_NAME} | labels: ${RUNNER_LABELS})..."
export RUNNER_ALLOW_RUNASROOT=1
./config.sh \
  --unattended \
  --replace \
  --url "$REPO_URL" \
  --token "$TOKEN" \
  --name "$RUNNER_NAME" \
  --labels "$RUNNER_LABELS"

cat > "${RUNNER_DIR}/.env" <<'EOF'
RUNNER_ALLOW_RUNASROOT=1
PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin
EOF

echo "[5/5] 安装并启动 systemd 常驻服务..."
./svc.sh install root
./svc.sh start
./svc.sh status || true

echo ""
echo "=================================================="
echo " 绑定完成！请到以下页面确认 Runner 状态为绿灯 Idle："
echo " ${REPO_URL}/settings/actions/runners"
echo "=================================================="
