#!/bin/bash
# ============================================================
# ChatNote-Web 快速更新脚本
# 用于代码更新后重新部署
# ============================================================

set -e

DEPLOY_DIR="/var/www/ChatNote-Web"

# 设置代理环境变量（使用本地 mihomo 代理）
export http_proxy="http://127.0.0.1:7890"
export https_proxy="http://127.0.0.1:7890"
export HTTP_PROXY="http://127.0.0.1:7890"
export HTTPS_PROXY="http://127.0.0.1:7890"

echo "=========================================="
echo "ChatNote-Web 快速更新"
echo "=========================================="
echo "使用本地代理: http://127.0.0.1:7890"

cd $DEPLOY_DIR

# 拉取最新代码
echo "[1/4] 拉取最新代码..."
git pull origin main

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
