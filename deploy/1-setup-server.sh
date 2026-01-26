#!/bin/bash
# ============================================================
# ChatNote-Web 服务器环境配置脚本
# 在阿里云 ECS (Ubuntu 22.04) 上运行此脚本
# ============================================================

set -e

echo "=========================================="
echo "ChatNote-Web 服务器环境配置"
echo "=========================================="

# 更新系统
echo "[1/5] 更新系统..."
sudo apt update && sudo apt upgrade -y

# 安装 Node.js 20
echo "[2/5] 安装 Node.js 20..."
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt install -y nodejs

# 验证 Node.js 安装
node --version
npm --version

# 安装 Nginx
echo "[3/5] 安装 Nginx..."
sudo apt install -y nginx

# 安装 Git
echo "[4/5] 安装 Git..."
sudo apt install -y git

# 安装 PM2
echo "[5/5] 安装 PM2..."
sudo npm install -g pm2

echo "=========================================="
echo "环境配置完成！"
echo "Node.js: $(node --version)"
echo "npm: $(npm --version)"
echo "PM2: $(pm2 --version)"
echo "Nginx: $(nginx -v 2>&1)"
echo "=========================================="
