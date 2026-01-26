# ChatNote-Web 阿里云部署指南

## 部署步骤

### 前置条件

1. 已购买阿里云 ECS 云服务器 (Ubuntu 22.04)
2. 已购买阿里云 RDS PostgreSQL (或在 ECS 上自建)
3. 已将代码推送到 GitHub

### 在服务器上执行

SSH 连接到服务器后，按顺序执行以下脚本：

```bash
# 1. 配置服务器环境
bash 1-setup-server.sh

# 2. 克隆项目 (需要先修改脚本中的 GitHub 地址)
bash 2-clone-project.sh

# 3. 配置后端环境变量
cd /var/www/ChatNote-Web/backend
cp .env.example .env
nano .env  # 填写数据库连接等信息

# 4. 部署后端
bash 3-deploy-backend.sh

# 5. 配置前端 API 地址
cd /var/www/ChatNote-Web/frontend
echo 'VITE_API_URL=http://你的域名或IP/api' > .env.production

# 6. 部署前端
bash 4-deploy-frontend.sh

# 7. 配置 Nginx
bash 5-config-nginx.sh

# 8. (可选) 配置 HTTPS
bash 6-setup-https.sh
```

### 后端环境变量说明

在 `/var/www/ChatNote-Web/backend/.env` 中配置：

```env
# 数据库连接 (RDS 内网地址)
DATABASE_URL="postgresql://用户名:密码@rm-xxx.pg.rds.aliyuncs.com:5432/chatnote"

# JWT 密钥 (随机字符串)
JWT_SECRET="your-super-secret-jwt-key-change-this"

# 环境
NODE_ENV=production
PORT=3001

# 前端地址
FRONTEND_URL="http://你的域名或IP"
```

### 日常运维

```bash
# 查看后端日志
pm2 logs chatnote-backend

# 重启后端
pm2 restart chatnote-backend

# 查看 Nginx 日志
sudo tail -f /var/log/nginx/error.log

# 更新代码后快速部署
bash quick-update.sh
```

### 如果 RDS 不支持 pgvector

在 ECS 上自建 PostgreSQL：

```bash
# 安装
sudo apt install -y postgresql-15 postgresql-15-pgvector

# 配置
sudo -u postgres psql
CREATE USER chatnote WITH PASSWORD '你的密码';
CREATE DATABASE chatnote OWNER chatnote;
\c chatnote
CREATE EXTENSION vector;
\q

# 修改 DATABASE_URL 为本地连接
DATABASE_URL="postgresql://chatnote:密码@localhost:5432/chatnote"
```

## 安全组配置

确保阿里云安全组开放以下端口：

| 端口 | 用途 |
|------|------|
| 22 | SSH |
| 80 | HTTP |
| 443 | HTTPS |

*注意：后端端口 3001 不需要对外开放，通过 Nginx 反向代理访问*
