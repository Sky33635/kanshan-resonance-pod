#!/usr/bin/env bash
set -euo pipefail

APP_DIR="${APP_DIR:-/opt/kanshan-pod}"
DEPLOY_KEY_PATH="$HOME/.ssh/github_actions_deploy"

echo "=================================================="
echo " 看山同频舱 · 阿里云 Ubuntu 服务器一键初始化脚本"
echo "=================================================="

if [ "${EUID:-$(id -u)}" -ne 0 ]; then
  echo "请使用 root 权限运行此脚本：sudo bash scripts/server_init.sh"
  exit 1
fi

echo "[1/6] 更新软件源并安装基础工具 (curl, git, rsync, build-essential, python3, nginx)..."
export DEBIAN_FRONTEND=noninteractive
apt-get update -y
apt-get install -y curl git rsync build-essential python3 nginx ca-certificates gnupg

echo "[2/6] 检查并安装 Node.js 22 LTS..."
NEED_NODE=1
if command -v node >/dev/null 2>&1; then
  NODE_MAJOR=$(node -v | sed -E 's/^v([0-9]+).*/\1/')
  if [ "${NODE_MAJOR:-0}" -ge 20 ]; then
    NEED_NODE=0
    echo "已安装 Node.js $(node -v)，跳过安装。"
  fi
fi

if [ "$NEED_NODE" -eq 1 ]; then
  curl -fsSL https://deb.nodesource.com/setup_22.x | bash -
  apt-get install -y nodejs
  echo "已安装 Node.js $(node -v)"
fi

echo "[3/6] 配置 npm 淘宝镜像并安装 PM2..."
npm config set registry https://registry.npmmirror.com
npm install -g pm2
pm2 startup systemd -u root --hp /root >/dev/null 2>&1 || true

echo "[4/6] 创建应用目录 ${APP_DIR}..."
mkdir -p "${APP_DIR}"

echo "[5/6] 配置 Nginx 反向代理（80 端口 -> 127.0.0.1:3000，无域名直接通过 IP 访问）..."
cat >/etc/nginx/sites-available/kanshan-pod <<'EOF'
server {
    listen 80 default_server;
    listen [::]:80 default_server;
    server_name _;

    client_max_body_size 10M;

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_cache_bypass $http_upgrade;
    }
}
EOF

rm -f /etc/nginx/sites-enabled/default
ln -sf /etc/nginx/sites-available/kanshan-pod /etc/nginx/sites-enabled/kanshan-pod
nginx -t
systemctl enable nginx
systemctl reload nginx

echo "[6/6] 生成 GitHub Actions 专用 SSH 部署密钥..."
mkdir -p "$HOME/.ssh"
chmod 700 "$HOME/.ssh"
touch "$HOME/.ssh/authorized_keys"
chmod 600 "$HOME/.ssh/authorized_keys"

if [ ! -f "$DEPLOY_KEY_PATH" ]; then
  ssh-keygen -t ed25519 -C "github-actions-kanshan-pod" -N "" -f "$DEPLOY_KEY_PATH" >/dev/null
fi

PUB_KEY=$(cat "${DEPLOY_KEY_PATH}.pub")
if ! grep -qF "$PUB_KEY" "$HOME/.ssh/authorized_keys"; then
  echo "$PUB_KEY" >> "$HOME/.ssh/authorized_keys"
fi

PUBLIC_IP=$(curl -s --max-time 3 https://ifconfig.me || hostname -I | awk '{print $1}')

echo ""
echo "=================================================="
echo " 初始化完成！请完成以下最后 2 步："
echo "=================================================="
echo "1) 登录阿里云控制台 -> ECS 安全组 -> 入方向放行 TCP 80 端口（以及 22 端口）"
echo "2) 打开 GitHub 仓库 Settings -> Secrets and variables -> Actions，新增 3 个 Secret："
echo "   - SERVER_HOST : ${PUBLIC_IP}"
echo "   - SERVER_USER : root"
echo "   - SERVER_SSH_KEY : 请完整复制下方私钥内容（包含 BEGIN 与 END 两行）："
echo "--------------------------------------------------"
cat "$DEPLOY_KEY_PATH"
echo "--------------------------------------------------"
