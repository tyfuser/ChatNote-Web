#!/bin/bash
# ============================================================
# ChatNote-Web HTTPS 配置脚本 (使用 Let's Encrypt)
# 注意: 需要有域名才能使用此脚本
# ============================================================

set -e

echo "=========================================="
echo "配置 HTTPS (Let's Encrypt)"
echo "=========================================="

echo "请输入你的域名 (例如: chatnote.example.com):"
read DOMAIN

echo "请输入你的邮箱 (用于证书到期提醒):"
read EMAIL

# 安装 Certbot
echo "[1/2] 安装 Certbot..."
sudo apt install -y certbot python3-certbot-nginx

# 获取证书并配置 Nginx
echo "[2/2] 获取 SSL 证书..."
sudo certbot --nginx -d $DOMAIN --email $EMAIL --agree-tos --non-interactive

echo "=========================================="
echo "HTTPS 配置完成！"
echo "访问地址: https://$DOMAIN"
echo "证书将自动续期"
echo "=========================================="
