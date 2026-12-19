import crypto from "node:crypto";
import { GoogleGenAI, Type, type Content, type FunctionDeclaration, type Part } from "@google/genai";
import { MODEL_CONFIG } from "./config.js";
import type {
  AssistantContentBlock,
  ConversationMessage,
  ModelClient,
  ModelRequest,
  ModelResponse,
  StopReason,
} from "./loop.js";
import type { ToolDefinition } from "./tools.js";

function toGeminiFunctionDeclarations(tools: ToolDefinition[]): FunctionDeclaration[] {
  return tools.map((tool) => {
    const properties: Record<string, { type: Type; description: string }> = {};
    for (const [key, spec] of Object.entries(tool.inputSchema.properties)) {
      properties[key] = {
        type: spec.type === "number" ? Type.NUMBER : spec.type === "boolean" ? Type.BOOLEAN : Type.STRING,
        description: spec.description,
      };
    }
    return {
      name: tool.name,
      description: tool.description,
      parameters: {
        type: Type.OBJECT,
        properties,
        required: tool.inputSchema.required,
      },
    };
  });
}

function toGeminiContents(messages: ConversationMessage[]): Content[] {
  return messages.map((msg) => {
    if (msg.role === "assistant") {
      const parts: Part[] = msg.content.map((block) => {
        if (block.type === "text") {
          return { text: block.text };
        }
        // Preserve raw Gemini part if available (keeps thoughtSignature for Gemini 2.5 models)
        if (block.rawPart && typeof block.rawPart === "object") {
          return block.rawPart as Part;
        }
        return {
          functionCall: {
            id: block.id,
            name: block.name,
            args: block.input,
          },
        };
      });
      return { role: "model", parts };
    }

    const parts: Part[] = msg.content.map((block) => {
      if (block.type === "text") {
        return { text: block.text };
      }
      let parsedResponse: Record<string, unknown>;
      try {
        const json = JSON.parse(block.content);
        parsedResponse =
          json && typeof json === "object" && !Array.isArray(json)
            ? (json as Record<string, unknown>)
            : { result: json };
      } catch {
        parsedResponse = { result: block.content };
      }
      return {
        functionResponse: {
          id: block.tool_use_id,
          name: block.tool_name,
          response: block.is_error ? { is_error: true, ...parsedResponse } : parsedResponse,
        },
      };
    });
    return { role: "user", parts };
  });
}

function mapFinishReason(reason: string | undefined, hasToolUse: boolean): StopReason {
  if (hasToolUse) return "tool_use";
  switch (reason) {
    case "STOP":
      return "end_turn";
    case "MAX_TOKENS":
      return "max_tokens";
    case "SAFETY":
    case "RECITATION":
    case "PROHIBITED_CONTENT":
    case "SPII":
    case "BLOCKLIST":
      return "refusal";
    default:
      return "unknown";
  }
}

export class GeminiModelClient implements ModelClient {
  private readonly ai: GoogleGenAI;
  private readonly model: string;

  constructor(apiKey: string, model: string = MODEL_CONFIG.model) {
    if (!apiKey) {
      throw new Error("Missing GEMINI_API_KEY in .env");
    }
    // Ensure @google/genai uses our explicit .env key rather than a stale system GOOGLE_API_KEY
    delete process.env["GOOGLE_API_KEY"];
    this.ai = new GoogleGenAI({ apiKey });
    this.model = model;
  }

  async createMessage(request: ModelRequest): Promise<ModelResponse> {
    const response = await this.ai.models.generateContent({
      model: this.model,
      contents: toGeminiContents(request.messages),
      config: {
        systemInstruction: request.system,
        maxOutputTokens: MODEL_CONFIG.maxOutputTokens,
        temperature: MODEL_CONFIG.temperature,
        tools: [{ functionDeclarations: toGeminiFunctionDeclarations(request.tools) }],
      },
    });

    const candidate = response.candidates?.[0];
    const parts = candidate?.content?.parts ?? [];
    const content: AssistantContentBlock[] = [];

    for (const part of parts) {
      if (part.text && !part.thought) {
        content.push({ type: "text", text: part.text });
      }
      if (part.functionCall && part.functionCall.name) {
        content.push({
          type: "tool_use",
          id: part.functionCall.id ?? `call_${crypto.randomUUID().slice(0, 8)}`,
          name: part.functionCall.name,
          input: (part.functionCall.args ?? {}) as Record<string, unknown>,
          rawPart: part,
        });
      }
    }

    const hasToolUse = content.some((b) => b.type === "tool_use");
    const stopReason = mapFinishReason(candidate?.finishReason, hasToolUse);
    const requestId = response.responseId ?? `gemini_${crypto.randomUUID()}`;

    return {
      requestId,
      model: this.model,
      stopReason,
      content,
      ...(response.usageMetadata
        ? {
            usage: {
              ...(response.usageMetadata.promptTokenCount !== undefined
                ? { inputTokens: response.usageMetadata.promptTokenCount }
                : {}),
              ...(response.usageMetadata.candidatesTokenCount !== undefined
                ? { outputTokens: response.usageMetadata.candidatesTokenCount }
                : {}),
            },
          }
        : {}),
    };
  }
}
