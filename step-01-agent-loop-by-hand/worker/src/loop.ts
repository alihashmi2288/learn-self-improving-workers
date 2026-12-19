import type { ToolDefinition, ToolRegistry } from "./tools.js";

export type StopReason =
  | "end_turn"
  | "tool_use"
  | "max_tokens"
  | "refusal"
  | "stop_sequence"
  | "pause_turn"
  | "unknown";

export type TextBlock = {
  type: "text";
  text: string;
};

export type ToolUseBlock = {
  type: "tool_use";
  id: string;
  name: string;
  input: Record<string, unknown>;
  /** Optional provider metadata preserved verbatim when re-sending assistant turns. */
  rawPart?: unknown;
};

export type ToolResultBlock = {
  type: "tool_result";
  tool_use_id: string;
  tool_name: string;
  content: string;
  is_error: boolean;
};

export type AssistantContentBlock = TextBlock | ToolUseBlock;
export type UserContentBlock = TextBlock | ToolResultBlock;

export type ConversationMessage =
  | { role: "user"; content: UserContentBlock[] }
  | { role: "assistant"; content: AssistantContentBlock[] };

export interface ModelRequest {
  system: string;
  messages: ConversationMessage[];
  tools: ToolDefinition[];
}

export interface ModelResponse {
  requestId: string;
  model: string;
  stopReason: StopReason;
  content: AssistantContentBlock[];
  usage?: {
    inputTokens?: number;
    outputTokens?: number;
  };
}

export interface ModelClient {
  createMessage(request: ModelRequest): Promise<ModelResponse>;
}

export interface TurnRecord {
  turn: number;
  requestId: string;
  model: string;
  stopReason: StopReason;
  toolCalls: Array<{
    id: string;
    name: string;
    input: Record<string, unknown>;
    isError: boolean;
  }>;
  inputTokens?: number;
  outputTokens?: number;
}

export interface LoopResult {
  status: "completed" | "refusal" | "truncated" | "max_turns" | "error";
  finalText: string;
  stopReason: StopReason;
  turns: TurnRecord[];
  messages: ConversationMessage[];
}

export interface RunLoopOptions {
  client: ModelClient;
  tools: ToolRegistry;
  system: string;
  userPrompt: string;
  maxTurns?: number;
  maxContinuations?: number;
  onTurn?: (record: TurnRecord) => void;
}

/**
 * The five-part agent loop by hand (Chapter 21):
 * 1. Call the model with the full conversation array we own.
 * 2. Keep the assistant's content unchanged in the conversation array.
 * 3. Check the stop reason and branch explicitly on every stop reason.
 * 4. Run every requested tool (catching failures into is_error: true).
 * 5. Return exactly one tool_result per tool_use, matched by id, in one user message.
 */
export async function runAgentLoop(options: RunLoopOptions): Promise<LoopResult> {
  const maxTurns = options.maxTurns ?? 25;
  const maxContinuations = options.maxContinuations ?? 2;

  const messages: ConversationMessage[] = [
    {
      role: "user",
      content: [{ type: "text", text: options.userPrompt }],
    },
  ];

  const turns: TurnRecord[] = [];
  let continuations = 0;

  for (let turn = 1; turn <= maxTurns; turn++) {
    // 1. CALL
    const response = await options.client.createMessage({
      system: options.system,
      messages,
      tools: options.tools.definitions,
    });

    // 2. KEEP — append assistant's content unchanged (preserving text + tool_use blocks)
    messages.push({
      role: "assistant",
      content: response.content,
    });

    const toolUses = response.content.filter(
      (block): block is ToolUseBlock => block.type === "tool_use",
    );

    const turnRecord: TurnRecord = {
      turn,
      requestId: response.requestId,
      model: response.model,
      stopReason: response.stopReason,
      toolCalls: [],
      ...(response.usage?.inputTokens !== undefined
        ? { inputTokens: response.usage.inputTokens }
        : {}),
      ...(response.usage?.outputTokens !== undefined
        ? { outputTokens: response.usage.outputTokens }
        : {}),
    };

    // 3. CHECK — branch on every stop reason explicitly
    if (response.stopReason === "tool_use" || toolUses.length > 0) {
      // 4. RUN — execute every tool_use block, never crash the loop on a tool failure
      const toolResults: ToolResultBlock[] = [];
      for (const call of toolUses) {
        let content: string;
        let isError: boolean;
        try {
          const result = await options.tools.execute(call.name, call.input);
          content = result.content;
          isError = result.isError;
        } catch (err) {
          content = JSON.stringify({
            error: `Tool '${call.name}' threw an unexpected error: ${err instanceof Error ? err.message : String(err)}`,
          });
          isError = true;
        }

        turnRecord.toolCalls.push({
          id: call.id,
          name: call.name,
          input: call.input,
          isError,
        });

        toolResults.push({
          type: "tool_result",
          tool_use_id: call.id,
          tool_name: call.name,
          content,
          is_error: isError,
        });
      }

      turns.push(turnRecord);
      options.onTurn?.(turnRecord);

      // 5. RETURN — send back exactly one user message holding all tool_results matched by id
      messages.push({
        role: "user",
        content: toolResults,
      });
      continue;
    }

    turns.push(turnRecord);
    options.onTurn?.(turnRecord);

    const textOutput = response.content
      .filter((block): block is TextBlock => block.type === "text")
      .map((block) => block.text)
      .join("\n")
      .trim();

    if (response.stopReason === "end_turn" || response.stopReason === "stop_sequence") {
      return {
        status: "completed",
        finalText: textOutput,
        stopReason: response.stopReason,
        turns,
        messages,
      };
    }

    if (response.stopReason === "refusal") {
      // Never retry a refusal unchanged — return it explicitly for human/caller handling.
      return {
        status: "refusal",
        finalText: textOutput || "Model refused the request.",
        stopReason: "refusal",
        turns,
        messages,
      };
    }

    if (response.stopReason === "max_tokens") {
      // Never accept a cut-off reply as final; ask the model to continue up to maxContinuations.
      if (continuations < maxContinuations) {
        continuations += 1;
        messages.push({
          role: "user",
          content: [
            {
              type: "text",
              text: "Your previous response was cut off by the output token limit. Continue cleanly from where you stopped without repeating completed invoices.",
            },
          ],
        });
        continue;
      }
      return {
        status: "truncated",
        finalText: textOutput,
        stopReason: "max_tokens",
        turns,
        messages,
      };
    }

    if (response.stopReason === "pause_turn") {
      messages.push({
        role: "user",
        content: [{ type: "text", text: "Continue." }],
      });
      continue;
    }

    return {
      status: "error",
      finalText: textOutput || `Stopped with unexpected stop reason: ${response.stopReason}`,
      stopReason: response.stopReason,
      turns,
      messages,
    };
  }

  return {
    status: "max_turns",
    finalText: `Stopped after reaching the safety turn cap (${maxTurns} turns).`,
    stopReason: "unknown",
    turns,
    messages,
  };
}
