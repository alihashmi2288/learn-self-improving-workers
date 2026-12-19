import "dotenv/config";
import { ALLOWED_COMPANIES, MODEL_CONFIG, type CompanySlug } from "./config.js";
import { loadCompanyData } from "./data.js";
import { GeminiModelClient } from "./gemini-client.js";
import { runAgentLoop } from "./loop.js";
import { createReadOnlyApTools } from "./tools.js";

export function buildSystemPrompt(companyName: string, currency: string): string {
  return [
    `You are Stockroom's Accounts Payable (AP) desk triage worker for ${companyName} (currency: ${currency}).`,
    "Your job is to inspect every open supplier invoice using ONLY the read-only tools provided, perform a three-way match against its Purchase Order (PO) and Warehouse Goods Receipt (GR), and classify each invoice.",
    "",
    "STRICT MATCH POLICY (from the architect's design call):",
    "1. `match`: ONLY when ALL PO and GR checks pass — exact quantity match (invoice qty == PO qty == GR qtyReceived), Goods Receipt exists, no duplicate invoice, no custom credit slip or unclear documentation, AND either:",
    "   - exact unit price match (invoice unitPrice == PO unitPrice), OR",
    "   - LOWER invoice price where the total downward difference is within BOTH <= 0.5% AND <= PKR 1,000.",
    "2. `mismatch`: Short shipments (GR qtyReceived < invoice qty or quantity disagrees with PO/GR) OR duplicate invoices (same supplier, PO, date, SKU, qty, and total billed again under a new invoice number — mark the duplicate invoice as `mismatch`).",
    "3. `needs a person`: ANY higher invoice price (even +0.1% or +0.34% above PO), any lower invoice price outside the dual cap (> 0.5% OR > PKR 1,000), missing Goods Receipt (no GR found), custom supplier credit slips (e.g., supplierForm deductions), or any unclear/ambiguous documentation.",
    "",
    "RAILS:",
    "- Never guess a PO or GR. Call `list_open_invoices` first, then call `get_purchase_order` and `get_goods_receipt` for every unique PO referenced.",
    "- If a tool returns an error (such as missing Goods Receipt), treat that as evidence and classify accordingly — never invent data.",
    "- In your final answer, present a concise Markdown table listing EVERY open invoice ID, Supplier, PO, Classification (`match` | `mismatch` | `needs a person`), and a clear 1-line Reason, followed by a short count summary.",
  ].join("\n");
}

function parseCompanyArg(argv: string[]): CompanySlug {
  const idx = argv.indexOf("--company");
  const value = idx !== -1 ? argv[idx + 1] : argv[0];
  if (!value || !ALLOWED_COMPANIES.includes(value as CompanySlug)) {
    throw new Error(
      `Usage: npm run triage -- --company <${ALLOWED_COMPANIES.join("|")}>`,
    );
  }
  return value as CompanySlug;
}

async function main(): Promise<void> {
  const company = parseCompanyArg(process.argv.slice(2));
  const apiKey = process.env["GEMINI_API_KEY"];
  if (!apiKey) {
    throw new Error(
      "GEMINI_API_KEY is not set. Copy .env.example to .env and add your Google AI Studio / Vertex AI Express key.",
    );
  }

  const { data } = await loadCompanyData(company);
  const tools = createReadOnlyApTools(data);
  const client = new GeminiModelClient(apiKey, MODEL_CONFIG.model);

  console.log(`=== Stockroom AP Triage Worker (Step 01) ===`);
  console.log(`Company: ${data.company.name} (${data.company.slug})`);
  console.log(`Model:   ${MODEL_CONFIG.model} (${MODEL_CONFIG.provider})\n`);

  const result = await runAgentLoop({
    client,
    tools,
    system: buildSystemPrompt(data.company.name, data.company.currency),
    userPrompt: `Triage all open supplier invoices for ${data.company.name} using three-way matching (invoice, PO, goods receipt).`,
    onTurn: (turn) => {
      const calls =
        turn.toolCalls.length > 0
          ? turn.toolCalls
              .map((c) => `${c.name}(${JSON.stringify(c.input)})${c.isError ? " [is_error]" : ""}`)
              .join(", ")
          : "none";
      console.log(
        `[Turn ${turn.turn}] requestId=${turn.requestId} stopReason=${turn.stopReason} tools=[${calls}] tokens=${turn.inputTokens ?? "?"}/${turn.outputTokens ?? "?"}`,
      );
    },
  });

  console.log(`\n=== Final Status: ${result.status} (stopReason=${result.stopReason}, turns=${result.turns.length}) ===\n`);
  console.log(result.finalText);
}

const isEntrypoint =
  process.argv[1] &&
  import.meta.url.endsWith(process.argv[1].replace(/\\/g, "/").split("/").pop() ?? "");

if (isEntrypoint) {
  main().catch((err) => {
    console.error("Triage failed:", err instanceof Error ? err.message : err);
    process.exit(1);
  });
}
