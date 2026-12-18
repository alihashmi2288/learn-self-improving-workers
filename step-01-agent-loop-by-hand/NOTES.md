# Step 01 notes: The Agent Loop by Hand

Resources: local Node.js CLI worker (`step-01-agent-loop-by-hand/worker`)
Model: gemini-2.5-flash (Google AI Studio free tier — Quratulain Zero-Cost AI Workflow)
Route: On my own
Hours: in class ___ · at home ___ · total ___

## What I built and how to run it

<fill in after building the loop: what the worker does and the commands to run it>

## Decisions

| Decision | Options I considered | Who decided | Why | What would change it |
| --- | --- | --- | --- | --- |
| What counts as a match (design call) | 1. Strict exact matching, where every price difference becomes a mismatch. 2. Allow a price tolerance of up to 0.5%, while sending unclear cases for human review. I also considered treating short shipments and duplicate invoices as mismatches and missing GRs or custom credit slips as requiring human review. | Me | I chose a 0.5% price tolerance to avoid unnecessary alerts caused by minor rounding differences while protecting Stockroom from significant overcharging. Short shipments and duplicate invoices are mismatches, while missing or unclear documentation requires human review. | I would change this policy if real invoice data showed that the 0.5% tolerance was causing financial losses or that minor differences were creating too many unnecessary alerts. |
| Model provider (Zero-Cost Route) | Claude Messages API (paid credits) vs Google AI Studio Gemini 2.5 Flash (free tier) | Me | Following the Quratulain Zero-Cost AI Workflow using free Gemini API while keeping the exact agent loop, tool schemas, stop-reason handling, and test contract | Switching to Claude Messages API if API credits are added before CCDV-F exam prep |

## The three decisions my loop owns

1. **Which tools run:** <fill in after building `loop.ts`>
2. **What is kept:** <fill in after building `loop.ts`>
3. **When to stop:** <fill in after building `loop.ts`>

## Practice

Practice: ___ of 13 (...)
Missed: <question numbers, domains, and book sections re-read>

## Reflection

- What I learned:
- What was hard, and how I got past it:
- What I will learn next on my own:
