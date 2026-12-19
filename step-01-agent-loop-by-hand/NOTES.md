# Step 01 notes: The Agent Loop by Hand

Resources: local Node.js CLI worker (`step-01-agent-loop-by-hand/worker`)
Model: gemini-3.5-flash-lite (Google AI Studio free tier — Quratulain Zero-Cost AI Workflow)
Route: On my own
Hours: in class 0 · at home 2.5 · total 2.5

## What I built and how to run it

Built Stockroom's Step 01 Accounts Payable (AP) triage worker by hand in `step-01-agent-loop-by-hand/worker/` using strict TypeScript, Zod 4, and Google's `@google/genai` SDK (`gemini-3.5-flash-lite` on the Quratulain Zero-Cost AI Workflow). The worker loads only the single requested company's seed data (`karachi-foods` or `lahore-traders`), exposes three strict read-only tools (`list_open_invoices`, `get_purchase_order`, `get_goods_receipt`) with no company parameter, runs a five-part agent loop (`src/loop.ts`), and classifies every open invoice using my dual-cap directional match policy.

Commands (from `step-01-agent-loop-by-hand/worker/`):
- `npm run typecheck` — strict TypeScript check (`tsc --noEmit`)
- `npm test` — Vitest unit suite with a fake model client (4 tests, zero API calls)
- `npm run triage -- --company karachi-foods` — live three-way match triage (in PowerShell: `npm run triage '--' --company karachi-foods`)

## Decisions

| Decision | Options I considered | Who decided | Why | What would change it |
| --- | --- | --- | --- | --- |
| What counts as a match (design call) | 1. Strict exact matching, where every price difference becomes a mismatch. 2. Allow a price tolerance of up to 0.5%, while sending unclear cases for human review. I also considered treating short shipments and duplicate invoices as mismatches and missing GRs or custom credit slips as requiring human review. | Me | I chose a 0.5% price tolerance to avoid unnecessary alerts caused by minor rounding differences while protecting Stockroom from significant overcharging. Short shipments and duplicate invoices are mismatches, while missing or unclear documentation requires human review. | I would change this policy if real invoice data showed that the 0.5% tolerance was causing financial losses or that minor differences were creating too many unnecessary alerts. |
| What counts as a match — refined (2026-12-18) | Kept pure 0.5% symmetric tolerance vs dual-cap directional tolerance (<= 0.5% AND <= PKR 1,000 for lower prices only; any higher price -> needs a person) | Me | Prevents silent overpayments on large orders while keeping genuine low-risk invoices automated. Short shipments and duplicates are `mismatch`; any higher price, lower price outside both caps, missing GRs, custom credit slips, and unclear docs are `needs a person`; only invoices passing all PO and GR checks are `match`. | Real invoice volume showing whether routing tiny upward rounding (+0.1%–0.34%) to humans creates excessive manual review load. |
| Model provider (Zero-Cost Route) | Claude Messages API (paid credits) vs Google AI Studio Gemini 2.5 Flash (free tier) | Me | Following the Quratulain Zero-Cost AI Workflow using free Gemini API while keeping the exact agent loop, tool schemas, stop-reason handling, and test contract | Switching to Claude Messages API if API credits are added before CCDV-F exam prep |

## The three decisions my loop owns

1. **Which tools run:** In `worker/src/loop.ts` (`runAgentLoop`) and `worker/src/tools.ts` (`createReadOnlyApTools`), the model can only request tools by name; my code validates each input with Zod `.strict()` schemas, restricts execution to the three read-only AP tools bound to one company, and turns any unknown tool, invalid input, missing record, or thrown exception into a `tool_result` with `is_error: true` rather than crashing or letting the model touch another company's file.
2. **What is kept:** In `worker/src/loop.ts`, my code owns the `messages` array because the model API is stateless. On every turn it appends the assistant's `content` unchanged (both text and `tool_use` blocks, preserving Gemini part metadata) and then appends a single `user` message containing exactly one `tool_result` per `tool_use`, matched by `tool_use_id`.
3. **When to stop:** In `worker/src/loop.ts`, my code checks `response.stopReason` (never just whether text appeared): it loops on `tool_use`, returns `completed` on `end_turn` / `stop_sequence`, returns `refusal` without retrying unchanged, requests continuation up to `maxContinuations` on `max_tokens` instead of accepting cut-off text, and enforces a hard `maxTurns` safety cap.

## Practice

Practice: 13 of 13 (1 C, 2 B, 3 A D, 4 D, 5 A, 6 B, 7 C, 8 D, 9 C, 10 A, 11 B, 12 D, 13 A)
Missed: none

## Reflection

- What I learned: I learned how an AI agent works using a loop, tools, messages, and stop reasons.
- What was hard, and how I got past it: Understanding tool calls and handling different stop reasons was challenging, but breaking the process into steps helped me.
- What I will learn next on my own: I want to learn how to handle agent failures, traces, and tool execution more reliably.
