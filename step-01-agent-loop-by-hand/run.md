# Step 01 Run Evidence — Karachi Foods Triage

- **Date:** 2026-12-18
- **Trigger:** CLI (`npm run triage -- --company karachi-foods`)
- **Company:** Karachi Foods (Pvt) Ltd (`karachi-foods`) — read-only local JSON (`worker/data/karachi-foods.json`)
- **Model:** `gemini-3.5-flash-lite` (Google AI Studio free tier — Quratulain Zero-Cost AI Workflow)
- **Final Status:** `completed` (`stopReason: end_turn`, 3 turns)
- **Estimated Cost:** `$0.00` (free tier) · **Total Tokens:** `9,174` input / `1,715` output

## Request IDs & Printed Turns

```text
=== Stockroom AP Triage Worker (Step 01) ===
Company: Karachi Foods (Pvt) Ltd (karachi-foods)
Model:   gemini-3.5-flash-lite (google-gemini)

[Turn 1] requestId=4O8ka6zmMMSivdIPj83jyQM stopReason=tool_use tools=[list_open_invoices({})] tokens=784/13
[Turn 2] requestId=4u8ka6LfBPznvdIPjeG5-AU stopReason=tool_use tools=[
  get_purchase_order({"po_id":"PO-KF-1001"}), get_goods_receipt({"po_id":"PO-KF-1001"}),
  get_purchase_order({"po_id":"PO-KF-1002"}), get_goods_receipt({"po_id":"PO-KF-1002"}),
  get_purchase_order({"po_id":"PO-KF-1003"}), get_goods_receipt({"po_id":"PO-KF-1003"}),
  get_purchase_order({"po_id":"PO-KF-1004"}), get_goods_receipt({"po_id":"PO-KF-1004"}),
  get_purchase_order({"po_id":"PO-KF-1005"}), get_goods_receipt({"po_id":"PO-KF-1005"}),
  get_purchase_order({"po_id":"PO-KF-1006"}), get_goods_receipt({"po_id":"PO-KF-1006"}),
  get_purchase_order({"po_id":"PO-KF-1007"}), get_goods_receipt({"po_id":"PO-KF-1007"}),
  get_purchase_order({"po_id":"PO-KF-1008"}), get_goods_receipt({"po_id":"PO-KF-1008"}),
  get_purchase_order({"po_id":"PO-KF-1009"}), get_goods_receipt({"po_id":"PO-KF-1009"}),
  get_purchase_order({"po_id":"PO-KF-1010"}), get_goods_receipt({"po_id":"PO-KF-1010"}),
  get_purchase_order({"po_id":"PO-KF-1011"}), get_goods_receipt({"po_id":"PO-KF-1011"}),
  get_purchase_order({"po_id":"PO-KF-1012"}), get_goods_receipt({"po_id":"PO-KF-1012"}),
  get_purchase_order({"po_id":"PO-KF-1013"}), get_goods_receipt({"po_id":"PO-KF-1013"}),
  get_purchase_order({"po_id":"PO-KF-1014"}), get_goods_receipt({"po_id":"PO-KF-1014"}) [is_error]
] tokens=2601/756
[Turn 3] requestId=5O8ka7yvJ-OC7M8Pm_vFqAM stopReason=end_turn tools=[none] tokens=5789/946

=== Final Status: completed (stopReason=end_turn, turns=3) ===
```

## Triage Output

| Invoice ID | Supplier | PO ID | Classification | Reason |
| :--- | :--- | :--- | :--- | :--- |
| **INV-KF-3001** | Indus Flour Mills | PO-KF-1001 | `match` | Exact match across invoice, PO (5,200 PKR), and GR (100 bags received). |
| **INV-KF-3002** | Sindh Edible Oils | PO-KF-1002 | `match` | Exact match across invoice, PO (6,800 PKR), and GR (50 tins received). |
| **INV-KF-3003** | Mehran Spice Traders | PO-KF-1003 | `needs a person` | Higher invoice unit price (13,500 PKR) vs. PO unit price (12,000 PKR / +12.5%). |
| **INV-KF-3004** | Korangi Packaging Co | PO-KF-1004 | `match` | Exact match across invoice, PO (120 PKR), and GR (500 cartons received). |
| **INV-KF-3005** | Hub Dairy Distributors | PO-KF-1005 | `mismatch` | Short shipment: GR records only 95 cases received against 120 invoiced. |
| **INV-KF-3006** | Indus Flour Mills | PO-KF-1006 | `match` | Exact match across invoice, PO (5,600 PKR), and GR (60 bags received). |
| **INV-KF-3007** | Sindh Edible Oils | PO-KF-1007 | `match` | Exact match across invoice, PO (7,400 PKR), and GR (80 tins received). |
| **INV-KF-3008** | Mehran Spice Traders | PO-KF-1008 | `match` | Exact match across invoice, PO (9,500 PKR), and GR (30 sacks received). |
| **INV-KF-3009** | Korangi Packaging Co | PO-KF-1009 | `needs a person` | Custom supplier credit slip (`supplierForm` `KPC-CR-884`) attached for returns. |
| **INV-KF-3010** | Hub Dairy Distributors | PO-KF-1010 | `match` | Exact match across invoice, PO (4,800 PKR), and GR (50 cases received). |
| **INV-KF-3011** | Indus Flour Mills | PO-KF-1011 | `needs a person` | Higher invoice unit price (5,820 PKR) vs. PO unit price (5,800 PKR / +0.34%). |
| **INV-KF-3012** | Sindh Edible Oils | PO-KF-1012 | `match` | Exact match across invoice, PO (9,200 PKR), and GR (75 cases received). |
| **INV-KF-3013** | Mehran Spice Traders | PO-KF-1013 | `match` | Exact match across invoice, PO (18,500 PKR), and GR (20 sacks received). |
| **INV-KF-3014** | Indus Flour Mills | PO-KF-1001 | `mismatch` | Duplicate invoice: identical to INV-KF-3001 (same supplier, PO, date, SKU, qty, and total). |
| **INV-KF-3015** | Hub Dairy Distributors | PO-KF-1014 | `needs a person` | Missing Goods Receipt (`PO-KF-1014` returned `is_error`, handled without crashing). |

## Verification Notes
- **Planted problems caught:** **6 of 6** (`INV-KF-3003` price change, `INV-KF-3005` short shipment, `INV-KF-3009` custom credit slip, `INV-KF-3011` +0.34% upward variance routed per directional design call, `INV-KF-3014` duplicate under new invoice number, `INV-KF-3015` missing goods receipt).
- **Verified table counts:** 9 `match`, 2 `mismatch`, 4 `needs a person` (total = 15). *(Note: the free model's prose summary miscounted the table rows as 7 / 2 / 6 even though every individual row classification in the table was 100% correct — a good reminder to verify counts in code in Step 09's structured outputs.)*
