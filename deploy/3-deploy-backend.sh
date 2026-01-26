#!/bin/bash
# ============================================================
# ChatNote-Web 后端部署脚本
# ============================================================

set -e

DEPLOY_DIR="/var/www/ChatNote-Web"
BACKEND_DIR="$DEPLOY_DIR/backend"

echo "=========================================="
echo "部署 ChatNote-Web 后端"
echo "=========================================="

cd $BACKEND_DIR

# 检查 .env 文件
if [ ! -f ".env" ]; then
    echo "错误: .env 文件不存在！"
    echo "请先复制 .env.example 并配置环境变量:"
    echo "  cp .env.example .env"
    echo "  nano .env"
    exit 1
fi

# 安装依赖
echo "[1/5] 安装依赖..."
npm install

# 生成 Prisma Client
echo "[2/5] 生成 Prisma Client..."
npm run db:generate

# 推送数据库结构
echo "[3/5] 推送数据库结构..."
npm run db:push

# 构建项目
echo "[4/5] 构建项目..."
npm run build

# 使用 PM2 启动/重启
echo "[5/5] 启动后端服务..."
if pm2 list | grep -q "chatnote-backend"; then
    pm2 restart chatnote-backend
else
    pm2 start dist/app.js --name chatnote-backend
fi

# 保存 PM2 配置
pm2 save

echo "=========================================="
echo "后端部署完成！"
echo "查看日志: pm2 logs chatnote-backend"
echo "=========================================="
