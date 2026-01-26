#!/bin/bash
# ============================================================
# ChatNote-Web 前端部署脚本
# ============================================================

set -e

DEPLOY_DIR="/var/www/ChatNote-Web"
FRONTEND_DIR="$DEPLOY_DIR/frontend"
NGINX_HTML="/var/www/html"

echo "=========================================="
echo "部署 ChatNote-Web 前端"
echo "=========================================="

cd $FRONTEND_DIR

# 检查 .env.production 文件
if [ ! -f ".env.production" ]; then
    echo "警告: .env.production 文件不存在"
    echo "请输入你的后端 API 地址 (例如: http://your-domain.com/api):"
    read API_URL
    echo "VITE_API_URL=$API_URL" > .env.production
    echo "已创建 .env.production"
fi

# 安装依赖
echo "[1/3] 安装依赖..."
npm install

# 构建项目
echo "[2/3] 构建项目..."
npm run build

# 复制到 Nginx 目录
echo "[3/3] 部署到 Nginx..."
sudo rm -rf $NGINX_HTML/*
sudo cp -r dist/* $NGINX_HTML/

echo "=========================================="
echo "前端部署完成！"
echo "静态文件已部署到: $NGINX_HTML"
echo "=========================================="
