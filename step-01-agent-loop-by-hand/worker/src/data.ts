import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { z } from "zod";
import { ALLOWED_COMPANIES, type CompanySlug } from "./config.js";

const LineItemSchema = z.object({
  sku: z.string().min(1),
  description: z.string().optional(),
  qty: z.number().int().positive(),
  unitPrice: z.number().nonnegative(),
});

const SupplierSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  paymentTermsDays: z.number().int().positive(),
  notes: z.string().optional(),
});

const PurchaseOrderSchema = z.object({
  id: z.string().min(1),
  supplierId: z.string().min(1),
  orderDate: z.string().min(1),
  lines: z.array(LineItemSchema).min(1),
});

const GoodsReceiptSchema = z.object({
  id: z.string().min(1),
  poId: z.string().min(1),
  receivedDate: z.string().min(1),
  lines: z.array(
    z.object({
      sku: z.string().min(1),
      qtyReceived: z.number().int().nonnegative(),
    }),
  ),
  notes: z.string().optional(),
});

const InvoiceSchema = z.object({
  id: z.string().min(1),
  supplierId: z.string().min(1),
  poId: z.string().min(1),
  invoiceDate: z.string().min(1),
  status: z.enum(["open", "closed"]),
  lines: z.array(LineItemSchema).min(1),
  total: z.number().nonnegative(),
  notes: z.string().optional(),
  supplierForm: z.string().optional(),
});

export const CompanyDataSchema = z.object({
  company: z.object({
    slug: z.enum(ALLOWED_COMPANIES),
    name: z.string().min(1),
    currency: z.string().min(1),
  }),
  suppliers: z.array(SupplierSchema),
  purchaseOrders: z.array(PurchaseOrderSchema),
  goodsReceipts: z.array(GoodsReceiptSchema),
  invoices: z.array(InvoiceSchema),
});

export type CompanyData = z.infer<typeof CompanyDataSchema>;
export type PurchaseOrder = z.infer<typeof PurchaseOrderSchema>;
export type GoodsReceipt = z.infer<typeof GoodsReceiptSchema>;
export type Invoice = z.infer<typeof InvoiceSchema>;

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_DATA_DIR = path.resolve(__dirname, "..", "data");

/**
 * Loads ONLY the single requested company's JSON file.
 * Tenant isolation rail: no tool ever receives a company parameter or touches another company's file.
 */
export async function loadCompanyData(
  company: CompanySlug,
  dataDir: string = DEFAULT_DATA_DIR,
): Promise<{ data: CompanyData; filePath: string }> {
  if (!ALLOWED_COMPANIES.includes(company)) {
    throw new Error(`Unknown company "${company}". Allowed: ${ALLOWED_COMPANIES.join(", ")}`);
  }
  const filePath = path.join(dataDir, `${company}.json`);
  const raw = await readFile(filePath, "utf-8");
  const parsed = CompanyDataSchema.parse(JSON.parse(raw));
  if (parsed.company.slug !== company) {
    throw new Error(`Tenant mismatch: file ${filePath} belongs to ${parsed.company.slug}, not ${company}`);
  }
  return { data: parsed, filePath };
}
