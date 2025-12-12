# AI Chatbot 项目文档

<p align="center">
  <img alt="Next.js 和 App Router 的 AI 聊天机器人" src="../app/(chat)/opengraph-image.png">
  <h1 align="center">Chat SDK</h1>
</p>

<p align="center">
  Chat SDK 是一个基于 Next.js 和 AI SDK 构建的免费开源模板，帮助您快速构建强大的聊天机器人应用。
</p>

---

## 📚 目录

- [项目概述](#项目概述)
- [技术栈](#技术栈)
- [系统要求](#系统要求)
- [本地环境配置](#本地环境配置)
- [快速启动](#快速启动)
- [数据库配置](#数据库配置)
- [环境变量说明](#环境变量说明)
- [项目结构](#项目结构)
- [开发指南](#开发指南)
- [常见问题](#常见问题)

---

## 项目概述

这是一个功能完整的 AI 聊天应用，支持：
- 多模型聊天（支持 xAI Grok、OpenAI 等）
- 用户认证系统
- 聊天历史持久化
- 实时流式响应
- 可恢复流（Resumable Streams）
- 文档/代码生成功能

---

## 技术栈

| 技术 | 说明 |
|------|------|
| **Next.js 16** | React 全栈框架，使用 App Router |
| **AI SDK** | Vercel 的统一 AI 接口库 |
| **PostgreSQL** | 数据持久化存储 |
| **Redis** | 可恢复流状态存储（可选） |
| **Drizzle ORM** | TypeScript-first 的 ORM |
| **Auth.js** | 身份认证方案 |
| **Tailwind CSS** | 样式框架 |
| **shadcn/ui** | UI 组件库 |

---

## 系统要求

- **Node.js**: >= 18.x
- **pnpm**: >= 8.x（推荐使用 pnpm 作为包管理器）
- **PostgreSQL**: >= 14.x
- **Redis**: >= 7.x（可选，用于可恢复流功能）

---

## 本地环境配置

### 1. 使用 Podman 部署 PostgreSQL

```bash
# 创建 PostgreSQL 容器
podman run -d \
  --name my-postgres \
  -e POSTGRES_USER=root \
  -e POSTGRES_PASSWORD=123456 \
  -e POSTGRES_DB=chatbot \
  -p 5432:5432 \
  -v postgres_data:/var/lib/postgresql/data \
  postgres:16

# 验证容器运行状态
podman ps

# 查看 PostgreSQL 日志
podman logs postgres-chatbot
```

### 2. 使用 Podman 部署 Redis（可选）

```bash
# 创建 Redis 容器
podman run -d \
  --name my-redis \
  -p 6379:6379 \
  -v redis_data:/data \
  redis:7-alpine redis-server --appendonly yes

# 验证容器运行状态
podman ps

# 测试 Redis 连接
podman exec -it redis-chatbot redis-cli ping
# 应返回 PONG
```

### 3. 创建 Podman Pod（推荐）

为了更好地管理服务，可以创建一个 Pod：

```bash
# 创建 Pod
podman pod create --name chatbot-pod -p 5432:5432 -p 6379:6379

# 在 Pod 中运行 PostgreSQL
podman run -d --pod chatbot-pod \
  --name postgres-chatbot \
  -e POSTGRES_USER=chatbot \
  -e POSTGRES_PASSWORD=your_password \
  -e POSTGRES_DB=chatbot \
  -v postgres_data:/var/lib/postgresql/data \
  postgres:16

# 在 Pod 中运行 Redis
podman run -d --pod chatbot-pod \
  --name redis-chatbot \
  -v redis_data:/data \
  redis:7-alpine redis-server --appendonly yes
```

---

## 快速启动

### 1. 克隆项目

```bash
git clone <repository-url>
cd ai-chatbot
```

### 2. 安装依赖

```bash
pnpm install
```

### 3. 配置环境变量

复制环境变量示例文件：

```bash
cp .env.example .env.local
```

编辑 `.env.local` 文件，配置必要的环境变量（详见[环境变量说明](#环境变量说明)）。

### 4. 运行数据库迁移

```bash
pnpm db:migrate
```

### 5. 启动开发服务器

```bash
pnpm dev
```

应用将在 [http://localhost:3000](http://localhost:3000) 启动。

---

## 数据库配置

### PostgreSQL 连接配置

在 `.env.local` 中配置 PostgreSQL 连接：

```env
# 使用 Podman 本地部署的 PostgreSQL
POSTGRES_URL=postgres://chatbot:your_password@localhost:5432/chatbot
```

### 数据库模式

项目使用 Drizzle ORM 管理数据库模式，主要表结构包括：

| 表名 | 说明 |
|------|------|
| `User` | 用户信息表 |
| `Chat` | 聊天会话表 |
| `Message_v2` | 消息记录表（新版） |
| `Vote_v2` | 消息投票表 |
| `Document` | 文档存储表 |
| `Suggestion` | AI 建议表 |

### 数据库命令

```bash
# 生成迁移文件
pnpm db:generate

# 执行迁移
pnpm db:migrate

# 推送模式到数据库（开发环境）
pnpm db:push

# 从数据库拉取模式
pnpm db:pull

# 检查迁移状态
pnpm db:check

# 打开 Drizzle Studio（数据库可视化）
pnpm db:studio
```

### Redis 配置（可选）

Redis 用于支持可恢复流（Resumable Streams）功能，当用户刷新页面时可以恢复正在进行的 AI 响应。

```env
# 使用 Podman 本地部署的 Redis
REDIS_URL=redis://localhost:6379
```

> **注意**: 如果不配置 Redis，应用仍可正常运行，但会禁用可恢复流功能。

---

## 环境变量说明

| 变量名 | 必填 | 说明 |
|--------|------|------|
| `AUTH_SECRET` | ✅ | 认证密钥，用于加密会话 |
| `POSTGRES_URL` | ✅ | PostgreSQL 数据库连接 URL |
| `AI_GATEWAY_API_KEY` | ⚠️ | AI Gateway API 密钥（非 Vercel 部署必填） |
| `BLOB_READ_WRITE_TOKEN` | ⚠️ | Vercel Blob 存储令牌（文件上传功能） |
| `REDIS_URL` | ❌ | Redis 连接 URL（可恢复流功能） |

### 生成 AUTH_SECRET

```bash
# 使用 OpenSSL 生成
openssl rand -base64 32

# 或访问 https://generate-secret.vercel.app/32
```

### 完整的 .env.local 示例

```env
# 认证密钥（必填）
AUTH_SECRET=your_generated_secret_here

# PostgreSQL 数据库（必填）
POSTGRES_URL=postgres://chatbot:your_password@localhost:5432/chatbot

# AI Gateway API（非 Vercel 部署必填）
# 获取地址：https://vercel.com/ai-gateway
AI_GATEWAY_API_KEY=your_api_key

# Vercel Blob 存储（可选，用于文件上传）
# https://vercel.com/docs/vercel-blob
BLOB_READ_WRITE_TOKEN=your_blob_token

# Redis（可选，用于可恢复流）
REDIS_URL=redis://localhost:6379
```

---

## 项目结构

```
ai-chatbot/
├── app/                      # Next.js App Router
│   ├── (auth)/              # 认证相关页面和逻辑
│   │   ├── login/           # 登录页面
│   │   ├── register/        # 注册页面
│   │   ├── auth.ts          # Auth.js 配置
│   │   └── actions.ts       # 认证 Server Actions
│   ├── (chat)/              # 聊天功能
│   │   ├── api/             # API 路由
│   │   │   └── chat/        # 聊天 API
│   │   ├── chat/            # 聊天页面
│   │   └── page.tsx         # 首页
│   ├── globals.css          # 全局样式
│   └── layout.tsx           # 根布局
│
├── artifacts/               # AI 生成的工件类型
│   ├── code/               # 代码工件
│   ├── image/              # 图片工件
│   ├── sheet/              # 表格工件
│   └── text/               # 文本工件
│
├── components/              # React 组件
│   ├── ui/                 # shadcn/ui 基础组件
│   ├── elements/           # 聊天元素组件
│   ├── chat.tsx            # 聊天主组件
│   ├── message.tsx         # 消息组件
│   └── ...                 # 其他组件
│
├── hooks/                   # 自定义 React Hooks
│   ├── use-artifact.ts     # 工件管理
│   ├── use-messages.tsx    # 消息管理
│   └── ...
│
├── lib/                     # 工具库
│   ├── ai/                 # AI 相关逻辑
│   │   ├── models.ts       # 模型定义
│   │   ├── providers.ts    # AI 提供商配置
│   │   ├── prompts.ts      # 系统提示词
│   │   └── tools/          # AI 工具函数
│   ├── db/                 # 数据库
│   │   ├── schema.ts       # Drizzle 模式定义
│   │   ├── queries.ts      # 数据库查询
│   │   ├── migrate.ts      # 迁移脚本
│   │   └── migrations/     # SQL 迁移文件
│   └── utils.ts            # 通用工具函数
│
├── public/                  # 静态资源
├── tests/                   # 测试文件
│   ├── e2e/                # E2E 测试
│   └── ...
│
├── drizzle.config.ts        # Drizzle ORM 配置
├── next.config.ts           # Next.js 配置
├── package.json             # 项目依赖
└── tsconfig.json            # TypeScript 配置
```

---

## 开发指南

### 添加新的 AI 模型

1. 编辑 `lib/ai/providers.ts` 添加新的语言模型：

```typescript
import { gateway } from "@ai-sdk/gateway";

export const myProvider = customProvider({
  languageModels: {
    "chat-model": gateway.languageModel("xai/grok-2-vision-1212"),
    // 添加新模型
    "my-new-model": gateway.languageModel("provider/model-name"),
  },
});
```

2. 在 `lib/ai/models.ts` 中注册模型信息：

```typescript
export const chatModels: ChatModel[] = [
  // ... 现有模型
  {
    id: "my-new-model",
    name: "我的新模型",
    description: "新模型的描述",
  },
];
```

### 添加新的 AI 工具

在 `lib/ai/tools/` 目录下创建新的工具文件：

```typescript
// lib/ai/tools/my-tool.ts
import { tool } from "ai";
import { z } from "zod";

export const myTool = tool({
  description: "工具描述",
  parameters: z.object({
    param1: z.string().describe("参数1描述"),
  }),
  execute: async ({ param1 }) => {
    // 工具逻辑
    return { result: "工具执行结果" };
  },
});
```

### 数据库操作

在 `lib/db/queries.ts` 中添加新的数据库查询：

```typescript
import { db } from "./helpers/connection";
import { user, chat } from "./schema";

export async function myQuery() {
  return await db.select().from(user);
}
```

### 运行测试

```bash
# 运行所有测试
pnpm test

# 运行 E2E 测试
pnpm exec playwright test

# 运行特定测试文件
pnpm exec playwright test tests/e2e/chat.spec.ts
```

### 代码规范

```bash
# 检查代码规范
pnpm lint

# 自动修复格式问题
pnpm format
```

---

## 常见问题

### 1. 数据库连接失败

**问题**: 启动时报错 `POSTGRES_URL is not defined`

**解决方案**:
- 确保 `.env.local` 文件存在且包含正确的 `POSTGRES_URL`
- 确保 PostgreSQL 容器正在运行：`podman ps`
- 检查连接字符串格式是否正确

### 2. Redis 连接警告

**问题**: 控制台显示 `Resumable streams are disabled due to missing REDIS_URL`

**解决方案**:
- 这只是一个警告，不影响核心功能
- 如需启用可恢复流，配置 `REDIS_URL` 环境变量
- 确保 Redis 容器正在运行

### 3. AI Gateway 认证失败

**问题**: AI 请求返回 401 或认证错误

**解决方案**:
- 确保设置了正确的 `AI_GATEWAY_API_KEY`
- 在 [Vercel AI Gateway](https://vercel.com/ai-gateway) 获取 API 密钥
- Vercel 部署会自动使用 OIDC 令牌

### 4. 数据库迁移失败

**问题**: 运行 `pnpm db:migrate` 时报错

**解决方案**:
```bash
# 检查数据库连接
podman exec -it postgres-chatbot psql -U chatbot -d chatbot -c "SELECT 1"

# 确保数据库存在
podman exec -it postgres-chatbot createdb -U chatbot chatbot

# 重新运行迁移
pnpm db:migrate
```

### 5. 端口冲突

**问题**: 5432 或 6379 端口被占用

**解决方案**:
```bash
# 查看端口占用
lsof -i :5432
lsof -i :6379

# 使用不同端口
podman run -d -p 5433:5432 ... # PostgreSQL 使用 5433
podman run -d -p 6380:6379 ... # Redis 使用 6380

# 更新 .env.local 中的连接字符串
POSTGRES_URL=postgres://chatbot:password@localhost:5433/chatbot
REDIS_URL=redis://localhost:6380
```

---

## 相关资源

- [Next.js 文档](https://nextjs.org/docs)
- [AI SDK 文档](https://ai-sdk.dev/docs/introduction)
- [Drizzle ORM 文档](https://orm.drizzle.team/docs/overview)
- [Auth.js 文档](https://authjs.dev)
- [shadcn/ui 文档](https://ui.shadcn.com)
- [Vercel AI Gateway](https://vercel.com/docs/ai-gateway)

---

## 许可证

本项目基于 MIT 许可证开源，详见 [LICENSE](../LICENSE) 文件。
