#!/bin/bash
# ============================================================
# ChatNote-Web Nginx 配置脚本
# ============================================================

set -e

echo "=========================================="
echo "配置 Nginx"
echo "=========================================="

# 获取域名或 IP
echo "请输入你的域名或服务器公网 IP:"
read SERVER_NAME

# 创建 Nginx 配置
echo "[1/3] 创建 Nginx 配置..."
sudo tee /etc/nginx/sites-available/chatnote > /dev/null << EOF
server {
    listen 80;
    server_name $SERVER_NAME;

    # 前端静态文件
    location / {
        root /var/www/html;
        index index.html;
        try_files \$uri \$uri/ /index.html;
    }

    # 后端 API 代理
    location /api {
        proxy_pass http://127.0.0.1:3001;
        proxy_http_version 1.1;
        proxy_set_header Upgrade \$http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host \$host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_cache_bypass \$http_upgrade;
        proxy_read_timeout 300s;
        proxy_connect_timeout 75s;
    }
}
EOF

# 启用配置
echo "[2/3] 启用配置..."
sudo ln -sf /etc/nginx/sites-available/chatnote /etc/nginx/sites-enabled/
sudo rm -f /etc/nginx/sites-enabled/default

# 测试并重载配置
echo "[3/3] 测试并重载 Nginx..."
sudo nginx -t
sudo systemctl reload nginx

echo "=========================================="
echo "Nginx 配置完成！"
echo "访问地址: http://$SERVER_NAME"
echo "=========================================="
