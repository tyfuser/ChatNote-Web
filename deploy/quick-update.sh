#!/bin/bash
# ============================================================
# ChatNote-Web 快速更新脚本
# 用于代码更新后重新部署
# ============================================================

set -e

DEPLOY_DIR="/var/www/ChatNote-Web"
# GitHub 镜像代理（国内服务器使用）
GITHUB_MIRROR="https://ghproxy.com/"

echo "=========================================="
echo "ChatNote-Web 快速更新"
echo "=========================================="

cd $DEPLOY_DIR

# 拉取最新代码
echo "[1/4] 拉取最新代码..."
# 获取原始远程地址
ORIGINAL_URL=$(git remote get-url origin)
# 如果是 GitHub 地址且未使用镜像，则通过镜像拉取
if [[ "$ORIGINAL_URL" == https://github.com/* ]] && [[ "$ORIGINAL_URL" != *"ghproxy.com"* ]]; then
    echo "使用镜像加速: ${GITHUB_MIRROR}"
    git pull "${GITHUB_MIRROR}${ORIGINAL_URL}"
else
    git pull
fi

# 更新后端
echo "[2/4] 更新后端..."
cd backend
npm install
npm run build
pm2 restart chatnote-backend

# 更新前端
echo "[3/4] 更新前端..."
cd ../frontend
npm install
npm run build
sudo cp -r dist/* /var/www/html/

# 重载 Nginx
echo "[4/4] 重载 Nginx..."
sudo systemctl reload nginx

echo "=========================================="
echo "更新完成！"
echo "=========================================="
