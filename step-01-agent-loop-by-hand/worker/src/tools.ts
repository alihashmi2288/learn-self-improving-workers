import { z } from "zod";
import type { CompanyData } from "./data.js";

/**
 * Strict JSON Schema tool definitions for the model.
 * None of these tools accept a company/org ID — the company is bound in code when creating the registry.
 */
export interface ToolDefinition {
  name: string;
  description: string;
  inputSchema: {
    type: "object";
    properties: Record<string, { type: string; description: string }>;
    required: string[];
    additionalProperties: false;
  };
}

export interface ToolExecutionResult {
  content: string;
  isError: boolean;
}

export interface ToolRegistry {
  definitions: ToolDefinition[];
  execute(name: string, rawInput: unknown): Promise<ToolExecutionResult>;
}

const EmptyInputSchema = z.object({}).strict();
const GetPurchaseOrderInputSchema = z
  .object({
    po_id: z.string().min(1, "po_id must be a non-empty string"),
  })
  .strict();
const GetGoodsReceiptInputSchema = z
  .object({
    po_id: z.string().min(1, "po_id must be a non-empty string"),
  })
  .strict();

export function createReadOnlyApTools(data: CompanyData): ToolRegistry {
  const supplierById = new Map(data.suppliers.map((s) => [s.id, s]));
  const poById = new Map(data.purchaseOrders.map((po) => [po.id, po]));
  const grByPoId = new Map(data.goodsReceipts.map((gr) => [gr.poId, gr]));

  const definitions: ToolDefinition[] = [
    {
      name: "list_open_invoices",
      description:
        "Return all open supplier invoices for the current company, including supplier name, PO id, invoice date, line items, total, notes, and any attached supplierForm. Use this first to see every invoice that needs three-way matching.",
      inputSchema: {
        type: "object",
        properties: {},
        required: [],
        additionalProperties: false,
      },
    },
    {
      name: "get_purchase_order",
      description:
        "Look up one purchase order by its exact po_id (for example 'PO-KF-1001') to check ordered SKUs, quantities, and agreed unit prices. Use this instead of guessing PO details.",
      inputSchema: {
        type: "object",
        properties: {
          po_id: {
            type: "string",
            description: "Exact purchase order identifier from an invoice (e.g. 'PO-KF-1001').",
          },
        },
        required: ["po_id"],
        additionalProperties: false,
      },
    },
    {
      name: "get_goods_receipt",
      description:
        "Look up the warehouse goods receipt for a purchase order by its exact po_id to check what quantity was actually received and any delivery/damage notes. If no goods receipt exists yet, returns an error explaining that goods have not been received.",
      inputSchema: {
        type: "object",
        properties: {
          po_id: {
            type: "string",
            description: "Exact purchase order identifier to look up its warehouse goods receipt (e.g. 'PO-KF-1001').",
          },
        },
        required: ["po_id"],
        additionalProperties: false,
      },
    },
  ];

  async function execute(name: string, rawInput: unknown): Promise<ToolExecutionResult> {
    try {
      if (name === "list_open_invoices") {
        EmptyInputSchema.parse(rawInput ?? {});
        const openInvoices = data.invoices
          .filter((inv) => inv.status === "open")
          .map((inv) => ({
            ...inv,
            supplierName: supplierById.get(inv.supplierId)?.name ?? "Unknown Supplier",
            supplierNotes: supplierById.get(inv.supplierId)?.notes,
          }));
        return {
          isError: false,
          content: JSON.stringify({
            company: data.company.name,
            currency: data.company.currency,
            openInvoiceCount: openInvoices.length,
            invoices: openInvoices,
          }),
        };
      }

      if (name === "get_purchase_order") {
        const parsed = GetPurchaseOrderInputSchema.parse(rawInput);
        const po = poById.get(parsed.po_id);
        if (!po) {
          return {
            isError: true,
            content: JSON.stringify({
              error: `Purchase order '${parsed.po_id}' was not found for ${data.company.name}. Verify the po_id from list_open_invoices or mark the invoice as needs a person.`,
            }),
          };
        }
        return {
          isError: false,
          content: JSON.stringify({
            ...po,
            supplierName: supplierById.get(po.supplierId)?.name ?? "Unknown Supplier",
          }),
        };
      }

      if (name === "get_goods_receipt") {
        const parsed = GetGoodsReceiptInputSchema.parse(rawInput);
        const gr = grByPoId.get(parsed.po_id);
        if (!gr) {
          return {
            isError: true,
            content: JSON.stringify({
              error: `No goods receipt found for purchase order '${parsed.po_id}'. Goods may not have been delivered or logged yet; classify this invoice as needs a person.`,
            }),
          };
        }
        return {
          isError: false,
          content: JSON.stringify(gr),
        };
      }

      return {
        isError: true,
        content: JSON.stringify({
          error: `Unknown tool '${name}'. Available tools: list_open_invoices, get_purchase_order, get_goods_receipt.`,
        }),
      };
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      return {
        isError: true,
        content: JSON.stringify({
          error: `Invalid input for tool '${name}': ${message}`,
        }),
      };
    }
  }

  return { definitions, execute };
}
