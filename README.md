# ChatNote Web Platform

ChatNote 浏览器插件的配套 Web 平台，提供笔记管理、知识卡片、社区分享和 AI 智能助手等功能。

## 功能特性

- **用户认证**: 邮箱密码注册、GitHub/Google OAuth 登录
- **笔记管理**: 对话记录管理、分区组织、Markdown 支持
- **知识卡片**: 从对话创建卡片、SM-2 间隔重复复习算法
- **社区分享**: 公开分享笔记/卡片、点赞评论收藏
- **AI 助手**: 基于 RAG 技术的智能问答，支持引用来源
- **数据同步**: 浏览器插件与 Web 平台双向同步

## 技术栈

### 后端
- **框架**: Express.js + TypeScript
- **ORM**: Prisma
- **数据库**: PostgreSQL + pgvector
- **认证**: Passport.js + JWT
- **AI**: OpenAI API

### 前端
- **框架**: React 19 + TypeScript
- **构建工具**: Vite
- **样式**: TailwindCSS
- **状态管理**: Zustand
- **路由**: React Router v7

## 快速开始

### 环境要求

- Node.js >= 18
- PostgreSQL >= 14 (需要 pgvector 扩展)
- npm 或 yarn

### 后端配置

1. 进入后端目录并安装依赖：

```bash
cd ChatNote-Web/backend
npm install
```

2. 配置环境变量（创建 `.env` 文件）：

```env
DATABASE_URL="postgresql://user:password@localhost:5432/chatnote"
JWT_SECRET="your-jwt-secret"
GITHUB_CLIENT_ID="your-github-client-id"
GITHUB_CLIENT_SECRET="your-github-client-secret"
GOOGLE_CLIENT_ID="your-google-client-id"
GOOGLE_CLIENT_SECRET="your-google-client-secret"
OPENAI_API_KEY="your-openai-api-key"
FRONTEND_URL="http://localhost:5173"
```

3. 初始化数据库：

```bash
# 安装 pgvector 扩展（在 PostgreSQL 中）
CREATE EXTENSION IF NOT EXISTS vector;

# 生成 Prisma Client
npm run db:generate

# 推送数据库结构
npm run db:push
```

4. 启动开发服务器：

```bash
npm run dev
```

后端服务将在 `http://localhost:3001` 启动。

### 前端配置

1. 进入前端目录并安装依赖：

```bash
cd ChatNote-Web/frontend
npm install
```

2. 启动开发服务器：

```bash
npm run dev
```

前端应用将在 `http://localhost:5173` 启动。

## 项目结构

```
ChatNote-Web/
├── backend/
│   ├── prisma/
│   │   └── schema.prisma      # 数据库模型
│   ├── src/
│   │   ├── config/            # 配置文件
│   │   ├── controllers/       # 控制器
│   │   ├── middlewares/       # 中间件
│   │   ├── routes/            # 路由
│   │   ├── services/          # 服务层
│   │   ├── utils/             # 工具函数
│   │   └── app.ts             # 入口文件
│   └── package.json
│
├── frontend/
│   ├── src/
│   │   ├── components/        # React 组件
│   │   ├── pages/             # 页面组件
│   │   ├── hooks/             # 自定义 Hooks
│   │   ├── services/          # API 服务
│   │   ├── stores/            # Zustand 状态
│   │   ├── types/             # TypeScript 类型
│   │   └── App.tsx            # 根组件
│   └── package.json
│
└── README.md
```

## API 端点

### 认证
- `POST /api/auth/register` - 注册
- `POST /api/auth/login` - 登录
- `GET /api/auth/me` - 获取当前用户
- `GET /api/auth/github` - GitHub OAuth
- `GET /api/auth/google` - Google OAuth

### 分区
- `GET /api/categories` - 获取所有分区
- `POST /api/categories` - 创建分区
- `PUT /api/categories/:id` - 更新分区
- `DELETE /api/categories/:id` - 删除分区

### 对话
- `GET /api/conversations` - 获取对话列表
- `GET /api/conversations/:id` - 获取对话详情
- `POST /api/conversations` - 创建对话
- `POST /api/conversations/sync` - 同步对话
- `PUT /api/conversations/:id` - 更新对话
- `DELETE /api/conversations/:id` - 删除对话

### 知识卡片
- `GET /api/cards` - 获取卡片列表
- `GET /api/cards/due` - 获取待复习卡片
- `POST /api/cards` - 创建卡片
- `POST /api/cards/:id/review` - 复习卡片
- `PUT /api/cards/:id` - 更新卡片
- `DELETE /api/cards/:id` - 删除卡片

### 社区
- `GET /api/shares` - 获取公开分享
- `POST /api/shares` - 创建分享
- `POST /api/shares/:id/like` - 点赞
- `POST /api/shares/:id/favorite` - 收藏
- `POST /api/shares/:id/comments` - 评论

### AI 助手
- `POST /api/ai/sessions` - 创建会话
- `POST /api/ai/sessions/:id/chat` - 发送消息
- `POST /api/ai/ask` - 快速提问

## 部署

### Docker 部署

即将提供 Docker Compose 配置...

### 手动部署

1. 构建后端：
```bash
cd backend
npm run build
```

2. 构建前端：
```bash
cd frontend
npm run build
```

3. 部署构建产物到服务器

## License

MIT
后端
cd /Users/tang/GitProj/Chat/ChatNote-Web/backend
npm run dev
前端
cd /Users/tang/GitProj/Chat/ChatNote-Web/frontend
npm run dev

cd /Users/tang/GitProj/Chat/ChatNote-Web
git remote add origin https://github.com/tyfuser/ChatNote-Web.git
git push -u origin main