import { gateway } from "@ai-sdk/gateway";
import { google } from "@ai-sdk/google";
import { createOpenAI } from "@ai-sdk/openai";
import {
  customProvider,
  extractReasoningMiddleware,
  wrapLanguageModel,
} from "ai";
import { isTestEnvironment } from "../constants";

// 配置千问（阿里云通义千问）
// 使用 OpenAI 兼容接口
const qwen = createOpenAI({
  name: "qwen",
  apiKey: process.env.QWEN_API_KEY || "",
  baseURL: process.env.QWEN_BASE_URL || "https://dashscope.aliyuncs.com/compatible-mode/v1",
  // 自定义 fetch 来拦截并修改 URL
  fetch: (url, init) => {
    // 将 /responses 替换为 /chat/completions
    const urlString = typeof url === 'string' ? url : url.toString();
    const modifiedUrl = urlString.replace('/responses', '/chat/completions');
    return fetch(modifiedUrl, init);
  },
});

export const myProvider = isTestEnvironment
  ? (() => {
      const {
        artifactModel,
        chatModel,
        reasoningModel,
        titleModel,
      } = require("./models.mock");
      return customProvider({
        languageModels: {
          "chat-model": chatModel,
          "chat-model-reasoning": reasoningModel,
          "title-model": titleModel,
          "artifact-model": artifactModel,
        },
      });
    })()
  : customProvider({
      languageModels: {
        // 阿里云千问模型（使用 .chat() 方法强制使用 /chat/completions 端点）
        "qwen-max": qwen.chat("qwen-max"),
        "qwen-plus": qwen.chat("qwen-plus"),
        "qwen-turbo": qwen.chat("qwen-turbo"),

        // Google Gemini 模型
        "gemini-flash": google("gemini-2.0-flash-exp"),
        "gemini-pro": google("gemini-1.5-pro"),

        // 默认模型（用于向后兼容）- 全部使用 qwen-max
        "chat-model": qwen.chat("qwen-max"),
        "chat-model-reasoning": qwen.chat("qwen-max"),
        "title-model": qwen.chat("qwen-max"),
        "artifact-model": qwen.chat("qwen-max"),
      },
    });
