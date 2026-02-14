# 数据库迁移说明

## 微信小程序支持 - 用户表新增字段

为支持微信小程序登录，需要在 User 表中添加以下字段：

### 新增字段

```sql
ALTER TABLE "User" ADD COLUMN "wechatOpenId" TEXT UNIQUE;
ALTER TABLE "User" ADD COLUMN "wechatUnionId" TEXT UNIQUE;
```

### Prisma 迁移

如果使用 Prisma 迁移，已在 `schema.prisma` 中添加：

```prisma
model User {
  // ... 其他字段
  wechatOpenId  String?   @unique  // 微信小程序 openId
  wechatUnionId String?   @unique  // 微信开放平台 unionId
}
```

### 执行迁移

```bash
# 生成迁移文件
npx prisma migrate dev --name add_wechat_fields

# 或直接推送到数据库（开发环境）
npx prisma db push
```

### 环境变量

在 `.env` 文件中添加微信配置：

```env
WECHAT_APPID=your-miniprogram-appid
WECHAT_SECRET=your-miniprogram-secret
```

## 相关 API 端点

新增的认证端点：

| 端点 | 方法 | 说明 |
|------|------|------|
| `/api/auth/wechat` | POST | 微信登录（code 换 token） |
| `/api/auth/bindWechat` | POST | 绑定微信到已有账号 |
| `/api/auth/unbindWechat` | POST | 解绑微信账号 |
| `/api/auth/wechat/status` | GET | 检查微信配置状态 |
