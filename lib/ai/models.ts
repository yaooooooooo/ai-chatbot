export const DEFAULT_CHAT_MODEL: string = "qwen-turbo";

export type ChatModel = {
  id: string;
  name: string;
  description: string;
};

export const chatModels: ChatModel[] = [
  // 阿里云千问模型（国内可用，无需科学上网）
  {
    id: "qwen-max",
    name: "通义千问 Max",
    description: "阿里云最强大的千问模型，适合复杂任务",
  },
  {
    id: "qwen-plus",
    name: "通义千问 Plus",
    description: "平衡性能和成本的千问模型",
  },
  {
    id: "qwen-turbo",
    name: "通义千问 Turbo",
    description: "快速响应的千问模型",
  },
  // Google Gemini 模型（需要科学上网）
  {
    id: "gemini-flash",
    name: "Gemini 2.0 Flash",
    description: "Google 最新多模态模型，支持视觉和文本",
  },
  {
    id: "gemini-pro",
    name: "Gemini 1.5 Pro",
    description: "Google 高级模型，适合复杂推理和长上下文",
  },
];
