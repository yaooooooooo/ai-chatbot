"use server";

import { generateText, type UIMessage } from "ai";
import { cookies } from "next/headers";
import type { VisibilityType } from "@/components/visibility-selector";
import { titlePrompt } from "@/lib/ai/prompts";
import { myProvider } from "@/lib/ai/providers";
import {
  deleteMessagesByChatIdAfterTimestamp,
  getMessageById,
  updateChatVisibilityById,
} from "@/lib/db/queries";
import { getTextFromMessage } from "@/lib/utils";

export async function saveChatModelAsCookie(model: string) {
  const cookieStore = await cookies();
  cookieStore.set("chat-model", model);
}

export async function generateTitleFromUserMessage({
  message,
  model,
}: {
  message: UIMessage;
  model?: string;
}) {
  // 根据用户选择的模型来生成标题
  // 如果是 gemini 模型，使用 gemini-flash（更快更便宜）
  // 如果是 qwen 模型，使用对应的 qwen 模型
  // 默认使用 qwen-turbo（最快）
  let titleModel = "qwen-turbo";

  if (model) {
    if (model.startsWith("gemini")) {
      titleModel = "gemini-flash";
    } else if (model.startsWith("qwen")) {
      titleModel = model;
    }
  }

  const userMessage = getTextFromMessage(message);

  // 对于 Qwen 模型，将 system prompt 合并到用户消息中
  // 因为阿里云千问不支持 system 角色
  const isQwenModel = titleModel.startsWith("qwen");

  try {
    const { text: title } = await generateText({
      model: myProvider.languageModel(titleModel),
      ...(isQwenModel
        ? { prompt: `${titlePrompt}\n\nUser message: ${userMessage}\n\nGenerate a short title:` }
        : { system: titlePrompt, prompt: userMessage }
      ),
    });

    return title;
  } catch (error) {
    // 如果 Gemini 遇到速率限制或其他错误，回退到 Qwen
    if ((error as any).statusCode === 429 || titleModel.startsWith("gemini")) {
      console.warn(`Title generation failed with ${titleModel}, falling back to qwen-turbo`, error);

      const { text: title } = await generateText({
        model: myProvider.languageModel("qwen-turbo"),
        prompt: `${titlePrompt}\n\nUser message: ${userMessage}\n\nGenerate a short title:`,
      });

      return title;
    }

    // 如果不是速率限制错误，重新抛出
    throw error;
  }
}

export async function deleteTrailingMessages({ id }: { id: string }) {
  const [message] = await getMessageById({ id });

  await deleteMessagesByChatIdAfterTimestamp({
    chatId: message.chatId,
    timestamp: message.createdAt,
  });
}

export async function updateChatVisibility({
  chatId,
  visibility,
}: {
  chatId: string;
  visibility: VisibilityType;
}) {
  await updateChatVisibilityById({ chatId, visibility });
}
