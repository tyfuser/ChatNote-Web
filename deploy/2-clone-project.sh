#!/bin/bash
# ============================================================
# ChatNote-Web 克隆项目脚本
# ============================================================

set -e

# 配置 - 请修改为你的 GitHub 仓库地址
GITHUB_REPO="https://github.com/你的用户名/ChatNote-Web.git"
DEPLOY_DIR="/var/www/ChatNote-Web"

echo "=========================================="
echo "克隆 ChatNote-Web 项目"
echo "=========================================="

# 创建部署目录
echo "[1/3] 创建部署目录..."
sudo mkdir -p /var/www
cd /var/www

# 克隆项目
echo "[2/3] 克隆项目代码..."
if [ -d "$DEPLOY_DIR" ]; then
    echo "目录已存在，执行 git pull..."
    cd $DEPLOY_DIR
    sudo git pull
else
    sudo git clone $GITHUB_REPO
fi

# 设置权限
echo "[3/3] 设置目录权限..."
sudo chown -R $USER:$USER $DEPLOY_DIR

echo "=========================================="
echo "项目克隆完成！"
echo "项目目录: $DEPLOY_DIR"
echo "=========================================="
