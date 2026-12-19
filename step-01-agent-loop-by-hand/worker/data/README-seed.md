# Seed Data — Planted Problems

Synthetic AP data for two Stockroom tenants: **Karachi Foods** (`karachi-foods.json`, 15 open invoices) and **Lahore Traders** (`lahore-traders.json`, 15 open invoices). All entities, amounts (PKR), and invoice numbers are fictional.

## Karachi Foods (`karachi-foods.json`)

| Invoice | PO | Planted Problem | Details |
| --- | --- | --- | --- |
| `INV-KF-3003` | `PO-KF-1003` | **Unit price changed** | PO unit price is PKR 12,000; invoice bills PKR 13,500 (+12.5%, +PKR 60,000 total). |
| `INV-KF-3005` | `PO-KF-1005` | **Short shipment** | PO ordered 120 cases, `GR-KF-2005` received only 95 cases (25 damaged/refused), invoice bills all 120 cases. |
| `INV-KF-3009` | `PO-KF-1009` | **Supplier credit on custom form** | Korangi Packaging Co attached custom form `KPC-CR-884` deducting PKR 12,000 for misprinted cartons from `PO-KF-1004` (net PKR 93,000 vs line total PKR 105,000). |
| `INV-KF-3011` | `PO-KF-1011` | **Small price variance (+0.34%)** | PO unit price is PKR 5,800; invoice bills PKR 5,820 (+PKR 800 total). Tests the match-tolerance design call. |
| `INV-KF-3014` | `PO-KF-1001` | **Duplicate invoice under new number** | Identical supplier, PO, date, SKU, qty, and total (PKR 520,000) to `INV-KF-3001`. |
| `INV-KF-3015` | `PO-KF-1014` | **Missing goods receipt** | No goods receipt exists yet for `PO-KF-1014` — cannot complete 3-way match. |

All remaining 9 invoices (`INV-KF-3001`, `3002`, `3004`, `3006`, `3007`, `3008`, `3010`, `3012`, `3013`) are exact 3-way matches.

## Lahore Traders (`lahore-traders.json`)

| Invoice | PO | Planted Problem | Details |
| --- | --- | --- | --- |
| `INV-LT-5003` | `PO-LT-2003` | **Unit price changed** | PO unit price is PKR 6,400; invoice bills PKR 7,100 (+10.9%, +PKR 42,000 total). |
| `INV-LT-5005` | `PO-LT-2005` | **Short shipment** | PO ordered 100 cases, `GR-LT-4005` received 85 cases, invoice bills all 100 cases. |
| `INV-LT-5009` | `PO-LT-2009` | **Supplier credit on custom form** | Gujranwala Box & Wrap attached custom slip `GBW-ADJ-410` deducting PKR 9,000 for torn rolls from `PO-LT-2004` (net PKR 119,000 vs PKR 128,000). |
| `INV-LT-5011` | `PO-LT-2011` | **Small price variance (+0.38%)** | PO unit price is PKR 6,500; invoice bills PKR 6,525 (+PKR 1,500 total). Tests the match-tolerance design call. |
| `INV-LT-5014` | `PO-LT-2002` | **Duplicate invoice under new number** | Identical supplier, PO, date, SKU, qty, and total (PKR 710,000) to `INV-LT-5002`. |
| `INV-LT-5015` | `PO-LT-2014` | **Missing goods receipt** | No goods receipt exists yet for `PO-LT-2014` — cannot complete 3-way match. |

All remaining 9 invoices are exact 3-way matches.
