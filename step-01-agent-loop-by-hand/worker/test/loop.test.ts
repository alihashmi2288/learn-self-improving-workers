import { describe, expect, it } from "vitest";
import { loadCompanyData } from "../src/data.js";
import {
  runAgentLoop,
  type ModelClient,
  type ModelRequest,
  type ModelResponse,
  type ToolResultBlock,
} from "../src/loop.js";
import { createReadOnlyApTools } from "../src/tools.js";
import { buildSystemPrompt } from "../src/triage.js";

function createFakeClient(responses: ModelResponse[]): {
  client: ModelClient;
  requests: ModelRequest[];
} {
  const requests: ModelRequest[] = [];
  let idx = 0;
  const client: ModelClient = {
    async createMessage(request: ModelRequest): Promise<ModelResponse> {
      // Snapshot messages at call time so tests can inspect exact turn-by-turn history
      requests.push({
        system: request.system,
        tools: request.tools,
        messages: structuredClone(request.messages),
      });
      const next = responses[idx++];
      if (!next) {
        throw new Error(`Fake client ran out of scripted responses at call ${idx}`);
      }
      return next;
    },
  };
  return { client, requests };
}

describe("Step 01 — Agent Loop by Hand", () => {
  it("sends one tool_result per tool_use matched by id, keeps assistant content unchanged, and stops on end_turn", async () => {
    const { data } = await loadCompanyData("karachi-foods");
    const tools = createReadOnlyApTools(data);

    const { client, requests } = createFakeClient([
      {
        requestId: "req_turn_1",
        model: "fake-model",
        stopReason: "tool_use",
        content: [
          { type: "text", text: "Checking PO and GR for PO-KF-1001." },
          {
            type: "tool_use",
            id: "call_po_1",
            name: "get_purchase_order",
            input: { po_id: "PO-KF-1001" },
          },
          {
            type: "tool_use",
            id: "call_gr_1",
            name: "get_goods_receipt",
            input: { po_id: "PO-KF-1001" },
          },
        ],
      },
      {
        requestId: "req_turn_2",
        model: "fake-model",
        stopReason: "end_turn",
        content: [{ type: "text", text: "INV-KF-3001: match" }],
      },
    ]);

    const result = await runAgentLoop({
      client,
      tools,
      system: buildSystemPrompt(data.company.name, data.company.currency),
      userPrompt: "Check PO-KF-1001",
    });

    expect(result.status).toBe("completed");
    expect(result.stopReason).toBe("end_turn");
    expect(result.finalText).toContain("INV-KF-3001: match");
    expect(result.turns).toHaveLength(2);

    // Inspect second request sent to the model:
    // messages[0] = initial user prompt
    // messages[1] = assistant content UNCHANGED (text + 2 tool_use blocks)
    // messages[2] = ONE user message with 2 tool_result blocks matched by id
    const secondCallMessages = requests[1]?.messages;
    expect(secondCallMessages).toHaveLength(3);
    expect(secondCallMessages?.[1]?.role).toBe("assistant");
    expect(secondCallMessages?.[1]?.content).toHaveLength(3);
    expect(secondCallMessages?.[2]?.role).toBe("user");

    const toolResults = secondCallMessages?.[2]?.content as ToolResultBlock[];
    expect(toolResults).toHaveLength(2);
    expect(toolResults[0]?.type).toBe("tool_result");
    expect(toolResults[0]?.tool_use_id).toBe("call_po_1");
    expect(toolResults[0]?.is_error).toBe(false);
    expect(toolResults[1]?.type).toBe("tool_result");
    expect(toolResults[1]?.tool_use_id).toBe("call_gr_1");
    expect(toolResults[1]?.is_error).toBe(false);
  });

  it("returns failing tool calls as is_error: true instead of crashing the loop", async () => {
    const { data } = await loadCompanyData("karachi-foods");
    const tools = createReadOnlyApTools(data);

    const { client, requests } = createFakeClient([
      {
        requestId: "req_err_1",
        model: "fake-model",
        stopReason: "tool_use",
        content: [
          {
            type: "tool_use",
            id: "call_missing_gr",
            name: "get_goods_receipt",
            input: { po_id: "PO-KF-1014" }, // Planted missing GR
          },
          {
            type: "tool_use",
            id: "call_bad_tool",
            name: "delete_all_invoices", // Unknown tool
            input: {},
          },
        ],
      },
      {
        requestId: "req_err_2",
        model: "fake-model",
        stopReason: "end_turn",
        content: [{ type: "text", text: "INV-KF-3015: needs a person (no goods receipt)" }],
      },
    ]);

    const result = await runAgentLoop({
      client,
      tools,
      system: "test",
      userPrompt: "Check PO-KF-1014",
    });

    expect(result.status).toBe("completed");
    expect(result.turns[0]?.toolCalls[0]?.isError).toBe(true);
    expect(result.turns[0]?.toolCalls[1]?.isError).toBe(true);

    const toolResults = requests[1]?.messages[2]?.content as ToolResultBlock[];
    expect(toolResults).toHaveLength(2);
    expect(toolResults[0]?.tool_use_id).toBe("call_missing_gr");
    expect(toolResults[0]?.is_error).toBe(true);
    expect(toolResults[0]?.content).toContain("No goods receipt found");
    expect(toolResults[1]?.tool_use_id).toBe("call_bad_tool");
    expect(toolResults[1]?.is_error).toBe(true);
  });

  it("handles refusal without retrying and continues on max_tokens instead of accepting cut-off text", async () => {
    const { data } = await loadCompanyData("karachi-foods");
    const tools = createReadOnlyApTools(data);

    const refusalRun = createFakeClient([
      {
        requestId: "req_refuse",
        model: "fake-model",
        stopReason: "refusal",
        content: [{ type: "text", text: "Cannot process this request." }],
      },
    ]);
    const refused = await runAgentLoop({
      client: refusalRun.client,
      tools,
      system: "test",
      userPrompt: "Do something unsafe",
    });
    expect(refused.status).toBe("refusal");
    expect(refused.turns).toHaveLength(1);

    const maxTokensRun = createFakeClient([
      {
        requestId: "req_cut_1",
        model: "fake-model",
        stopReason: "max_tokens",
        content: [{ type: "text", text: "Partial triage..." }],
      },
      {
        requestId: "req_cut_2",
        model: "fake-model",
        stopReason: "end_turn",
        content: [{ type: "text", text: "Finished triage." }],
      },
    ]);
    const continued = await runAgentLoop({
      client: maxTokensRun.client,
      tools,
      system: "test",
      userPrompt: "Triage all invoices",
    });
    expect(continued.status).toBe("completed");
    expect(continued.turns).toHaveLength(2);
    expect(continued.finalText).toBe("Finished triage.");
  });

  it("enforces tenant isolation: Karachi Foods triage never loads or exposes Lahore Traders data", async () => {
    const { data, filePath } = await loadCompanyData("karachi-foods");
    expect(filePath.replace(/\\/g, "/")).toMatch(/\/karachi-foods\.json$/);
    expect(filePath).not.toContain("lahore-traders");

    const tools = createReadOnlyApTools(data);

    // None of the tool definitions accept a company/org id parameter
    for (const def of tools.definitions) {
      expect(Object.keys(def.inputSchema.properties)).not.toContain("company");
      expect(Object.keys(def.inputSchema.properties)).not.toContain("org_id");
    }

    // Listing open invoices returns only Karachi Foods invoices
    const listRes = await tools.execute("list_open_invoices", {});
    expect(listRes.isError).toBe(false);
    expect(listRes.content).toContain("INV-KF-3001");
    expect(listRes.content).not.toContain("INV-LT-");
    expect(listRes.content).not.toContain("Lahore Traders");

    // Trying to look up a Lahore Traders PO from Karachi Foods' tools returns isError: true
    const crossTenantPo = await tools.execute("get_purchase_order", { po_id: "PO-LT-2001" });
    expect(crossTenantPo.isError).toBe(true);
    expect(crossTenantPo.content).toContain("not found");
  });
});
