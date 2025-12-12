# 开发者文档

本文档为 AI Chatbot 项目的详细开发指南，面向需要深入了解项目架构和进行二次开发的开发者。

---

## 📚 目录

- [架构概览](#架构概览)
- [核心模块详解](#核心模块详解)
- [AI 集成](#ai-集成)
- [数据库设计](#数据库设计)
- [认证系统](#认证系统)
- [API 设计](#api-设计)
- [状态管理](#状态管理)
- [组件开发](#组件开发)
- [测试指南](#测试指南)
- [性能优化](#性能优化)
- [部署指南](#部署指南)

---

## 架构概览

### 技术架构图

```
┌─────────────────────────────────────────────────────────────┐
│                        前端层 (Next.js)                      │
│  ┌─────────────┐  ┌─────────────┐  ┌─────────────────────┐  │
│  │   Pages     │  │ Components  │  │    Hooks            │  │
│  │  (App Router)│  │ (React)     │  │ (Client State)      │  │
│  └─────────────┘  └─────────────┘  └─────────────────────┘  │
└─────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────┐
│                        服务端层                              │
│  ┌─────────────┐  ┌─────────────┐  ┌─────────────────────┐  │
│  │   API Routes│  │Server Actions│  │   Server Components │  │
│  │  (REST API) │  │  (Mutations) │  │   (Data Fetching)   │  │
│  └─────────────┘  └─────────────┘  └─────────────────────┘  │
└─────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────┐
│                        数据层                                │
│  ┌─────────────┐  ┌─────────────┐  ┌─────────────────────┐  │
│  │ PostgreSQL  │  │    Redis    │  │    Vercel Blob      │  │
│  │  (主数据库)  │  │ (流状态缓存)│  │   (文件存储)         │  │
│  └─────────────┘  └─────────────┘  └─────────────────────┘  │
└─────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────┐
│                        外部服务                              │
│  ┌─────────────┐  ┌─────────────┐  ┌─────────────────────┐  │
│  │  AI Gateway │  │   xAI API   │  │   Other Providers   │  │
│  │  (Vercel)   │  │  (Grok)     │  │  (OpenAI, etc.)     │  │
│  └─────────────┘  └─────────────┘  └─────────────────────┘  │
└─────────────────────────────────────────────────────────────┘
```

### 请求流程

1. **用户输入** → 前端组件捕获
2. **发起请求** → API Route `/api/chat`
3. **认证检查** → Auth.js 验证会话
4. **AI 调用** → AI SDK 流式调用
5. **响应流** → Server-Sent Events (SSE)
6. **状态保存** → PostgreSQL + Redis
7. **UI 更新** → React 状态更新

---

## 核心模块详解

### 1. 聊天 API (`app/(chat)/api/chat/route.ts`)

这是整个应用的核心 API，处理所有聊天请求：

```typescript
// 主要功能：
// 1. 请求验证和解析
// 2. 用户认证
// 3. 消息限制检查
// 4. AI 模型调用
// 5. 流式响应处理
// 6. 消息持久化

export async function POST(request: Request) {
  // 1. 解析请求体
  const requestBody = postRequestBodySchema.parse(await request.json());
  
  // 2. 认证检查
  const session = await auth();
  if (!session?.user) {
    return new ChatSDKError("unauthorized:chat").toResponse();
  }
  
  // 3. 速率限制
  const messageCount = await getMessageCountByUserId({ id: session.user.id });
  if (messageCount > entitlements.maxMessagesPerDay) {
    return new ChatSDKError("rate_limit:chat").toResponse();
  }
  
  // 4. 调用 AI 模型
  const result = streamText({
    model: myProvider.languageModel(selectedChatModel),
    messages: convertToModelMessages(messages),
    tools: { ... },
  });
  
  // 5. 返回流式响应
  return result.toDataStreamResponse();
}
```

### 2. 数据库模块 (`lib/db/`)

#### 模式定义 (`schema.ts`)

```typescript
// 用户表
export const user = pgTable("User", {
  id: uuid("id").primaryKey().defaultRandom(),
  email: varchar("email", { length: 64 }).notNull(),
  password: varchar("password", { length: 64 }),
});

// 聊天表
export const chat = pgTable("Chat", {
  id: uuid("id").primaryKey().defaultRandom(),
  createdAt: timestamp("createdAt").notNull(),
  title: text("title").notNull(),
  userId: uuid("userId").references(() => user.id),
  visibility: varchar("visibility", { enum: ["public", "private"] }),
});

// 消息表 (v2)
export const message = pgTable("Message_v2", {
  id: uuid("id").primaryKey().defaultRandom(),
  chatId: uuid("chatId").references(() => chat.id),
  role: varchar("role").notNull(),
  parts: json("parts").notNull(),        // 消息部分（文本、工具调用等）
  attachments: json("attachments").notNull(), // 附件
  createdAt: timestamp("createdAt").notNull(),
});
```

#### 查询函数 (`queries.ts`)

```typescript
// 常用查询示例
export async function getChatById({ id }: { id: string }) {
  return await db.select().from(chat).where(eq(chat.id, id));
}

export async function saveMessages({ messages }: { messages: DBMessage[] }) {
  return await db.insert(message).values(messages);
}
```

### 3. AI 提供商 (`lib/ai/providers.ts`)

```typescript
import { gateway } from "@ai-sdk/gateway";
import { customProvider, wrapLanguageModel } from "ai";

// 生产环境使用 AI Gateway
export const myProvider = customProvider({
  languageModels: {
    // 通用聊天模型
    "chat-model": gateway.languageModel("xai/grok-2-vision-1212"),
    
    // 推理模型（带思维链）
    "chat-model-reasoning": wrapLanguageModel({
      model: gateway.languageModel("xai/grok-3-mini"),
      middleware: extractReasoningMiddleware({ tagName: "think" }),
    }),
    
    // 标题生成模型
    "title-model": gateway.languageModel("xai/grok-2-1212"),
    
    // 工件生成模型
    "artifact-model": gateway.languageModel("xai/grok-2-1212"),
  },
});
```

---

## AI 集成

### 模型配置

项目通过 Vercel AI Gateway 统一管理多个 AI 提供商：

```typescript
// lib/ai/models.ts
export const chatModels: ChatModel[] = [
  {
    id: "chat-model",
    name: "Grok Vision",
    description: "支持视觉和文本的多模态模型",
  },
  {
    id: "chat-model-reasoning",
    name: "Grok Reasoning",
    description: "使用思维链进行复杂推理",
  },
];
```

### 切换到其他模型提供商

如需使用 OpenAI 或其他提供商，修改 `providers.ts`：

```typescript
import { openai } from "@ai-sdk/openai";

export const myProvider = customProvider({
  languageModels: {
    "chat-model": openai("gpt-4-turbo"),
    "chat-model-reasoning": openai("o1-preview"),
  },
});
```

### AI 工具 (Function Calling)

项目内置了多个 AI 工具：

#### 1. 创建文档工具 (`lib/ai/tools/create-document.ts`)

```typescript
export const createDocument = tool({
  description: "创建一个新文档",
  parameters: z.object({
    title: z.string().describe("文档标题"),
    content: z.string().describe("文档内容"),
    type: z.enum(["text", "code", "sheet"]).describe("文档类型"),
  }),
  execute: async ({ title, content, type }) => {
    // 创建文档逻辑
    return { documentId: "..." };
  },
});
```

#### 2. 获取天气工具 (`lib/ai/tools/get-weather.ts`)

```typescript
export const getWeather = tool({
  description: "获取指定位置的天气信息",
  parameters: z.object({
    location: z.string().describe("城市名称"),
  }),
  execute: async ({ location }) => {
    // 调用天气 API
    return { temperature: 25, condition: "晴" };
  },
});
```

### 添加自定义工具

```typescript
// lib/ai/tools/my-custom-tool.ts
import { tool } from "ai";
import { z } from "zod";

export const myCustomTool = tool({
  description: "我的自定义工具描述",
  parameters: z.object({
    input: z.string().describe("输入参数"),
  }),
  execute: async ({ input }) => {
    // 你的业务逻辑
    return { output: `处理结果: ${input}` };
  },
});

// 在 route.ts 中注册工具
const result = streamText({
  model: ...,
  tools: {
    myCustomTool,
    // 其他工具...
  },
});
```

### 系统提示词 (`lib/ai/prompts.ts`)

```typescript
export const systemPrompt = ({ hints }: { hints?: RequestHints }) => `
你是一个有帮助的 AI 助手。

${hints?.location ? `用户位置: ${hints.location}` : ""}
${hints?.timezone ? `用户时区: ${hints.timezone}` : ""}

请用友好、专业的方式回答用户问题。
`;
```

---

## 数据库设计

### ER 图

```
┌──────────────┐       ┌──────────────┐       ┌──────────────┐
│     User     │       │     Chat     │       │  Message_v2  │
├──────────────┤       ├──────────────┤       ├──────────────┤
│ id (PK)      │       │ id (PK)      │       │ id (PK)      │
│ email        │──1:N─→│ userId (FK)  │──1:N─→│ chatId (FK)  │
│ password     │       │ title        │       │ role         │
└──────────────┘       │ createdAt    │       │ parts        │
                       │ visibility   │       │ attachments  │
                       │ lastContext  │       │ createdAt    │
                       └──────────────┘       └──────────────┘
                              │
                              │1:N
                              ▼
                       ┌──────────────┐       ┌──────────────┐
                       │   Document   │       │  Suggestion  │
                       ├──────────────┤       ├──────────────┤
                       │ id (PK)      │       │ id (PK)      │
                       │ chatId (FK)  │       │ documentId   │
                       │ title        │       │ content      │
                       │ content      │       │ createdAt    │
                       │ type         │       └──────────────┘
                       │ createdAt    │
                       └──────────────┘
```

### 迁移管理

```bash
# 创建新迁移
pnpm db:generate

# 应用迁移
pnpm db:migrate

# 查看数据库
pnpm db:studio
```

### 添加新表

1. 在 `lib/db/schema.ts` 添加表定义：

```typescript
export const myNewTable = pgTable("MyNewTable", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: varchar("name", { length: 255 }).notNull(),
  createdAt: timestamp("createdAt").notNull().defaultNow(),
});

export type MyNewTable = InferSelectModel<typeof myNewTable>;
```

2. 生成并运行迁移：

```bash
pnpm db:generate
pnpm db:migrate
```

---

## 认证系统

### Auth.js 配置

项目使用 Auth.js (NextAuth v5) 进行身份认证：

```typescript
// app/(auth)/auth.ts
export const { handlers, auth, signIn, signOut } = NextAuth({
  providers: [
    Credentials({
      async authorize({ email, password }) {
        const users = await getUser(email);
        if (users.length === 0) return null;
        
        const passwordsMatch = await compare(password, users[0].password);
        if (!passwordsMatch) return null;
        
        return { id: users[0].id, email, type: "regular" };
      },
    }),
  ],
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        token.id = user.id;
        token.type = user.type;
      }
      return token;
    },
    async session({ session, token }) {
      session.user.id = token.id;
      session.user.type = token.type;
      return session;
    },
  },
});
```

### 用户类型

```typescript
export type UserType = "guest" | "regular";

// 不同用户类型的权限
export const entitlementsByUserType = {
  guest: {
    maxMessagesPerDay: 10,
  },
  regular: {
    maxMessagesPerDay: 100,
  },
};
```

### 保护路由

```typescript
// 在 Server Component 中
import { auth } from "@/app/(auth)/auth";

export default async function ProtectedPage() {
  const session = await auth();
  
  if (!session?.user) {
    redirect("/login");
  }
  
  return <div>Protected Content</div>;
}

// 在 API Route 中
export async function GET() {
  const session = await auth();
  
  if (!session?.user) {
    return new Response("Unauthorized", { status: 401 });
  }
  
  // 处理请求...
}
```

---

## API 设计

### 主要 API 端点

| 端点 | 方法 | 说明 |
|------|------|------|
| `/api/chat` | POST | 发送聊天消息 |
| `/api/chat/[id]` | GET | 获取聊天历史 |
| `/api/chat/[id]` | DELETE | 删除聊天 |
| `/api/vote` | POST | 提交消息投票 |
| `/api/document` | POST | 创建/更新文档 |
| `/api/files/upload` | POST | 上传文件 |

### 请求/响应格式

#### POST /api/chat

请求：
```typescript
{
  id: string;           // 聊天 ID
  message: {
    role: "user";
    content: string;
    attachments?: Attachment[];
  };
  selectedChatModel: string;
  selectedVisibilityType: "public" | "private";
}
```

响应：Server-Sent Events (SSE) 流

### 错误处理

```typescript
// lib/errors.ts
export class ChatSDKError extends Error {
  constructor(public code: string) {
    super(code);
  }
  
  toResponse() {
    const status = this.getStatusCode();
    return new Response(this.message, { status });
  }
  
  private getStatusCode() {
    if (this.code.startsWith("unauthorized")) return 401;
    if (this.code.startsWith("forbidden")) return 403;
    if (this.code.startsWith("rate_limit")) return 429;
    return 400;
  }
}

// 使用
return new ChatSDKError("rate_limit:chat").toResponse();
```

---

## 状态管理

### 服务端状态

使用 React Server Components 和 Server Actions：

```typescript
// Server Action 示例
"use server";

export async function generateTitle({ message }: { message: ChatMessage }) {
  const result = await generateText({
    model: myProvider.languageModel("title-model"),
    prompt: `为以下消息生成标题: ${message.content}`,
  });
  
  return result.text;
}
```

### 客户端状态

使用自定义 Hooks：

```typescript
// hooks/use-messages.tsx
export function useMessages({ chatId }: { chatId: string }) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  
  const sendMessage = async (content: string) => {
    setIsLoading(true);
    // 发送消息逻辑...
    setIsLoading(false);
  };
  
  return { messages, isLoading, sendMessage };
}
```

### 流式状态管理

```typescript
// components/data-stream-handler.tsx
export function DataStreamHandler() {
  const { data } = useChat();
  
  useEffect(() => {
    // 处理流式数据
    for (const item of data) {
      if (item.type === "tool-call") {
        // 处理工具调用
      }
    }
  }, [data]);
  
  return null;
}
```

---

## 组件开发

### 组件结构

```
components/
├── ui/              # 基础 UI 组件 (shadcn/ui)
├── elements/        # 聊天相关元素
├── chat.tsx         # 聊天主组件
├── message.tsx      # 消息组件
└── ...
```

### 创建新组件

```typescript
// components/my-component.tsx
"use client";

import { cn } from "@/lib/utils";

interface MyComponentProps {
  title: string;
  className?: string;
}

export function MyComponent({ title, className }: MyComponentProps) {
  return (
    <div className={cn("p-4 rounded-lg bg-background", className)}>
      <h2 className="text-lg font-semibold">{title}</h2>
    </div>
  );
}
```

### 使用 shadcn/ui

```bash
# 添加新组件
npx shadcn@latest add button
npx shadcn@latest add dialog
```

---

## 测试指南

### E2E 测试 (Playwright)

```typescript
// tests/e2e/chat.spec.ts
import { test, expect } from "@playwright/test";

test("用户可以发送消息", async ({ page }) => {
  await page.goto("/");
  
  // 输入消息
  await page.fill('[data-testid="message-input"]', "Hello");
  await page.click('[data-testid="send-button"]');
  
  // 验证响应
  await expect(page.locator('[data-testid="message"]')).toBeVisible();
});
```

### 运行测试

```bash
# 运行所有测试
pnpm test

# 运行特定测试
pnpm exec playwright test chat.spec.ts

# UI 模式
pnpm exec playwright test --ui

# 生成测试报告
pnpm exec playwright test --reporter=html
```

---

## 性能优化

### 1. 流式响应

使用 AI SDK 的流式 API 减少首字节时间：

```typescript
const result = streamText({
  model: ...,
  messages: ...,
});

return result.toDataStreamResponse();
```

### 2. 数据库优化

```typescript
// 使用索引
export const chat = pgTable("Chat", {
  userId: uuid("userId").references(() => user.id),
}, (table) => ({
  userIdIdx: index("chat_user_id_idx").on(table.userId),
}));

// 分页查询
export async function getChats({ userId, limit, offset }) {
  return await db
    .select()
    .from(chat)
    .where(eq(chat.userId, userId))
    .limit(limit)
    .offset(offset);
}
```

### 3. 缓存策略

```typescript
import { unstable_cache } from "next/cache";

const getCachedData = unstable_cache(
  async (id: string) => {
    return await fetchData(id);
  },
  ["my-cache-key"],
  { revalidate: 3600 } // 1 小时
);
```

---

## 部署指南

### Vercel 部署（推荐）

1. 连接 GitHub 仓库到 Vercel
2. 配置环境变量
3. 自动部署

### 自托管部署

```bash
# 构建
pnpm build

# 运行
pnpm start
```

### Docker 部署

```dockerfile
FROM node:20-alpine

WORKDIR /app
COPY . .

RUN npm install -g pnpm
RUN pnpm install
RUN pnpm build

EXPOSE 3000
CMD ["pnpm", "start"]
```

```bash
# 构建镜像
podman build -t ai-chatbot .

# 运行容器
podman run -d \
  --name ai-chatbot \
  -p 3000:3000 \
  --env-file .env.local \
  ai-chatbot
```

---

## 扩展阅读

- [Next.js App Router 文档](https://nextjs.org/docs/app)
- [AI SDK 完整指南](https://ai-sdk.dev/docs)
- [Drizzle ORM 教程](https://orm.drizzle.team/docs/overview)
- [Auth.js 迁移指南](https://authjs.dev/getting-started/migrating-to-v5)
