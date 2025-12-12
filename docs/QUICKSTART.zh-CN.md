# 快速启动指南

本指南帮助你在 5 分钟内启动 AI Chatbot 项目。

---

## 前置条件

- Node.js >= 18
- pnpm >= 8
- Podman 或 Docker（用于运行数据库）

---

## 一键启动脚本

### macOS / Linux

创建并运行以下脚本：

```bash
#!/bin/bash
# setup.sh - AI Chatbot 快速启动脚本

set -e

echo "🚀 AI Chatbot 快速启动"
echo "========================"

# 1. 检查依赖
echo "📦 检查依赖..."
command -v node >/dev/null 2>&1 || { echo "❌ 需要 Node.js"; exit 1; }
command -v pnpm >/dev/null 2>&1 || { echo "❌ 需要 pnpm，运行: npm install -g pnpm"; exit 1; }
command -v podman >/dev/null 2>&1 || { echo "❌ 需要 Podman"; exit 1; }

# 2. 启动数据库
echo "🐘 启动 PostgreSQL..."
podman run -d \
  --name postgres-chatbot \
  -e POSTGRES_USER=chatbot \
  -e POSTGRES_PASSWORD=chatbot123 \
  -e POSTGRES_DB=chatbot \
  -p 5432:5432 \
  postgres:16 2>/dev/null || echo "PostgreSQL 容器已存在"

echo "📕 启动 Redis..."
podman run -d \
  --name redis-chatbot \
  -p 6379:6379 \
  redis:7-alpine 2>/dev/null || echo "Redis 容器已存在"

# 等待数据库就绪
echo "⏳ 等待数据库就绪..."
sleep 5

# 3. 配置环境变量
if [ ! -f .env.local ]; then
  echo "⚙️ 创建环境变量配置..."
  cat > .env.local << EOF
# 认证密钥
AUTH_SECRET=$(openssl rand -base64 32)

# PostgreSQL 数据库
POSTGRES_URL=postgres://chatbot:chatbot123@localhost:5432/chatbot

# Redis（可选，用于可恢复流）
REDIS_URL=redis://localhost:6379

# AI Gateway API（需要自行获取）
# https://vercel.com/ai-gateway
# AI_GATEWAY_API_KEY=your_api_key_here

# Vercel Blob（可选，用于文件上传）
# BLOB_READ_WRITE_TOKEN=your_token_here
EOF
  echo "✅ 已创建 .env.local 文件"
else
  echo "⚠️ .env.local 已存在，跳过创建"
fi

# 4. 安装依赖
echo "📥 安装项目依赖..."
pnpm install

# 5. 运行数据库迁移
echo "🔄 运行数据库迁移..."
pnpm db:migrate

# 6. 启动开发服务器
echo ""
echo "✅ 配置完成！"
echo ""
echo "⚠️ 重要：请编辑 .env.local 添加 AI_GATEWAY_API_KEY"
echo "   获取地址：https://vercel.com/ai-gateway"
echo ""
echo "🎉 运行以下命令启动开发服务器："
echo "   pnpm dev"
echo ""
echo "🌐 应用将在 http://localhost:3000 启动"
```

运行脚本：

```bash
chmod +x setup.sh
./setup.sh
```

---

## 手动步骤

### 步骤 1：启动数据库

```bash
# 启动 PostgreSQL
podman run -d \
  --name postgres-chatbot \
  -e POSTGRES_USER=chatbot \
  -e POSTGRES_PASSWORD=chatbot123 \
  -e POSTGRES_DB=chatbot \
  -p 5432:5432 \
  postgres:16

# 启动 Redis（可选）
podman run -d \
  --name redis-chatbot \
  -p 6379:6379 \
  redis:7-alpine
```

### 步骤 2：配置环境变量

```bash
cp .env.example .env.local
```

编辑 `.env.local`：

```env
AUTH_SECRET=随机生成的密钥
POSTGRES_URL=postgres://chatbot:chatbot123@localhost:5432/chatbot
REDIS_URL=redis://localhost:6379
AI_GATEWAY_API_KEY=你的API密钥
```

### 步骤 3：安装依赖并启动

```bash
pnpm install
pnpm db:migrate
pnpm dev
```

---

## 验证安装

访问 http://localhost:3000，你应该看到：

1. ✅ 聊天界面加载成功
2. ✅ 可以注册/登录账户
3. ✅ 可以发送消息（需要配置 AI_GATEWAY_API_KEY）

---

## 常见问题快速解决

| 问题 | 解决方案 |
|------|----------|
| 端口 5432 被占用 | `podman run -p 5433:5432 ...` 然后更新 POSTGRES_URL |
| 数据库连接失败 | 检查容器状态：`podman ps` |
| AI 不响应 | 确认 AI_GATEWAY_API_KEY 配置正确 |

---

## 下一步

- 📖 阅读 [完整文档](./README.zh-CN.md)
- 🔧 查看 [开发者指南](./DEVELOPMENT.zh-CN.md)
- 🎨 自定义 AI 模型和工具
