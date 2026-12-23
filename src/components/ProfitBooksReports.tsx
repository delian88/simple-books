"use client";

import { useState, useRef, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { getReportsData, money } from "@/lib/modules.functions";
import { printEntryVoucher, printReportContainer, type PrintableEntry } from "@/lib/printReport";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Building2,
  FileText,
  Scale,
  ScrollText,
  Search,
  Printer,
  ArrowUpRight,
  Boxes,
  Users,
  Landmark,
  CreditCard,
  PieChart,
  BarChart3,
  DollarSign,
  Receipt,
  Eye,
} from "lucide-react";
import Link from "next/link";

export type ReportDef = {
  id: string;
  title: string;
  description: string;
  category: "entries" | "financial" | "sales" | "expenses" | "transactions" | "inventory" | "payroll";
  icon: any;
  directHref?: string;
};

export const ALL_REPORTS: ReportDef[] = [
  // ── Financial Reports ────────────────────────────────────────────────
  {
    id: "opening-balances",
    title: "Opening Balances Report",
    description: "All opening account and bank balances carried onto your Balance Sheet with per-entry print.",
    category: "financial",
    icon: Landmark,
  },
  {
    id: "balance-sheet-h",
    title: "Balance Sheet (Horizontal)",
    description: "Assets, liabilities & equity side-by-side in classic T-format.",
    category: "financial",
    icon: Building2,
    directHref: "/balance-sheet",
  },
  {
    id: "balance-sheet-v",
    title: "Balance Sheet (Vertical)",
    description: "Assets, liabilities & equity presented in vertical presentation format.",
    category: "financial",
    icon: Building2,
    directHref: "/balance-sheet",
  },
  {
    id: "pnl-h",
    title: "Profit and Loss (Horizontal)",
    description: "Expenses on the left, revenues on the right.",
    category: "financial",
    icon: Scale,
    directHref: "/income-statement",
  },
  {
    id: "pnl-v",
    title: "Profit and Loss (Vertical)",
    description: "Revenue minus cost of goods sold and operating expenses.",
    category: "financial",
    icon: Scale,
    directHref: "/income-statement",
  },
  {
    id: "trial-balance",
    title: "Trial Balance",
    description: "Verify that total debit balances equal total credit balances.",
    category: "financial",
    icon: Scale,
    directHref: "/trial-balance",
  },
  {
    id: "tax-summary",
    title: "Taxation & VAT Summary",
    description: "Output tax collected on sales, input tax credit on purchases, and net tax payable.",
    category: "financial",
    icon: FileText,
    directHref: "/reports/tax",
  },
  {
    id: "cash-flow",
    title: "Cash Flow Statement",
    description: "Operating cash inflows, cash outflows, and net closing cash balance by month.",
    category: "financial",
    icon: DollarSign,
    directHref: "/reports/cash-flow",
  },

  // ── Sales Reports ────────────────────────────────────────────────────
  {
    id: "sales-register",
    title: "Sales Register",
    description: "Detailed chronological record of all sales invoices issued with per-entry print.",
    category: "sales",
    icon: FileText,
  },
  {
    id: "invoice-settlement",
    title: "Invoice Settlement",
    description: "All payments and receipts collected against customer invoices.",
    category: "sales",
    icon: CreditCard,
  },
  {
    id: "receivable-aging",
    title: "Receivable Aging",
    description: "Breakdown of overdue invoices categorized into 30, 60, and 90+ days aging buckets.",
    category: "sales",
    icon: ScrollText,
  },
  {
    id: "customer-summary",
    title: "Customer Summary",
    description: "Total sales, total collections, and outstanding receivable balance by customer.",
    category: "sales",
    icon: Users,
  },
  {
    id: "customer-statement",
    title: "Customer Statement",
    description: "Generate and view transaction account statements for clients.",
    category: "sales",
    icon: ScrollText,
    directHref: "/account-statement",
  },

  // ── Expense Reports ──────────────────────────────────────────────────
  {
    id: "expenses-summary",
    title: "Expenses Summary",
    description: "Overview of all operating expenses grouped by category with per-entry vouchers.",
    category: "expenses",
    icon: PieChart,
  },
  {
    id: "purchase-summary",
    title: "Purchase Summary",
    description: "All vendor purchase orders and stock purchase bills with per-entry print.",
    category: "expenses",
    icon: ArrowUpRight,
  },
  {
    id: "outstanding-bills",
    title: "Outstanding Purchase Bills",
    description: "Unpaid vendor bills and accounts payable awaiting disbursement.",
    category: "expenses",
    icon: FileText,
  },
  {
    id: "vendor-summary",
    title: "Vendor Summary",
    description: "Total purchases, payments made, and current payable balances by vendor.",
    category: "expenses",
    icon: Users,
  },

  // ── Transaction Reports ──────────────────────────────────────────────
  {
    id: "general-journal",
    title: "General Journal (Journal Vouchers)",
    description: "Complete journal voucher entries with debit and credit lines.",
    category: "transactions",
    icon: FileText,
    directHref: "/ledger",
  },
  {
    id: "day-book",
    title: "Day Book",
    description: "Every accounting transaction in chronological order with debit and credit amounts.",
    category: "transactions",
    icon: ScrollText,
    directHref: "/reports/day-book",
  },
  {
    id: "cash-book",
    title: "Cash & Bank Book",
    description: "Bank and cash account inflows, outflows, and running balances.",
    category: "transactions",
    icon: Landmark,
  },
  {
    id: "bank-reconciliation-report",
    title: "Bank Reconciliation Report",
    description: "Bank statement lines, auto-matched items, and reconciliation history.",
    category: "transactions",
    icon: Landmark,
    directHref: "/bank-reconciliation",
  },
  {
    id: "audit-trail",
    title: "Audit Trail",
    description: "Comprehensive immutable log of user activity, created, edited, and deleted records.",
    category: "transactions",
    icon: ScrollText,
    directHref: "/audit-trail",
  },

  // ── Inventory Reports ────────────────────────────────────────────────
  {
    id: "product-stock",
    title: "Product Wise Stock",
    description: "Current stock quantity on hand, unit cost, and stock valuation per product.",
    category: "inventory",
    icon: Boxes,
  },
  {
    id: "warehouse-stock",
    title: "Warehouse Wise Stock",
    description: "Stock distribution and quantities across all storage locations.",
    category: "inventory",
    icon: Building2,
  },
  {
    id: "low-stock",
    title: "Low Stock Alert Report",
    description: "Products with current stock level below the recommended reorder threshold.",
    category: "inventory",
    icon: Boxes,
  },
  {
    id: "inventory-valuation",
    title: "Inventory Valuation",
    description: "Comprehensive valuation report of total inventory assets on balance sheet.",
    category: "inventory",
    icon: BarChart3,
  },

  // ── Payroll Reports ──────────────────────────────────────────────────
  {
    id: "payment-advice",
    title: "Payment Advice (Bank Disbursement)",
    description: "Schedule of employee bank accounts, account numbers, and net salary disbursements.",
    category: "payroll",
    icon: Landmark,
  },
  {
    id: "payroll-breakup",
    title: "Breakup by Employee",
    description: "Detailed salary components: basic salary, allowances, tax/pension deductions, and net pay.",
    category: "payroll",
    icon: Users,
  },
];

function buildAllEntries(data: any): PrintableEntry[] {
  if (!data) return [];
  const entries: PrintableEntry[] = [];

  // 1. Opening Balances (Accounts + Bank Accounts)
  const seenAccNames = new Set<string>();
  (data.accounts || []).forEach((acc: any) => {
    const ob = Number(acc.opening_balance || 0);
    if (Math.abs(ob) < 0.01) return;
    seenAccNames.add((acc.name || "").toLowerCase().trim());
    const isDebit = ["ASSET", "EXPENSE"].includes((acc.type || "").toUpperCase());
    entries.push({
      id: `ob-${acc.id}`,
      entryType: "Opening Balance",
      reference: acc.code ? `OB-${acc.code}` : `OB-${String(acc.id).slice(0, 6).toUpperCase()}`,
      date: (acc.created_at || "").slice(0, 10) || new Date().toISOString().slice(0, 10),
      party: `${acc.name} (${acc.type})`,
      description: `Opening balance for ${acc.name} (${acc.sub_type || acc.type})`,
      status: "POSTED",
      amount: Math.abs(ob),
      balanceSheetImpact: [
        { account: acc.name, effect: isDebit ? "Debit" : "Credit", amount: Math.abs(ob), statement: "Balance Sheet" },
        { account: "Opening Balance Equity", effect: isDebit ? "Credit" : "Debit", amount: Math.abs(ob), statement: "Balance Sheet" },
      ],
    });
  });

  (data.bankAccounts || []).forEach((ba: any) => {
    const ob = Number(ba.opening_balance || 0);
    const bankTitle = (ba.bank_name || ba.name || "Bank Account").trim();
    const accTitle = (ba.account_name || "").trim();
    const fullName = accTitle && accTitle.toLowerCase() !== bankTitle.toLowerCase()
      ? `${bankTitle} — ${accTitle}`
      : bankTitle;
    if (ob <= 0 || seenAccNames.has(fullName.toLowerCase()) || seenAccNames.has(bankTitle.toLowerCase())) return;
    entries.push({
      id: `ob-ba-${ba.id}`,
      entryType: "Opening Balance",
      reference: ba.account_number ? `BNK-${ba.account_number}` : `OB-BNK-${String(ba.id).slice(0, 5).toUpperCase()}`,
      date: (ba.created_at || "").slice(0, 10) || new Date().toISOString().slice(0, 10),
      party: `${fullName}${ba.account_number ? ` (${ba.account_number})` : ""}`,
      description: `${ba.account_type || "Bank Account"} opening balance (${ba.currency || "NGN"})`,
      status: "POSTED",
      amount: ob,
      balanceSheetImpact: [
        { account: fullName, effect: "Debit", amount: ob, statement: "Balance Sheet" },
        { account: "Opening Balance Equity (3000)", effect: "Credit", amount: ob, statement: "Balance Sheet" },
      ],
    });
  });

  // 2. Stock Purchases
  (data.bills || []).forEach((b: any) => {
    const amt = Number(b.total_amount || 0);
    const isPaid = (b.status || "").toUpperCase() === "PAID";
    entries.push({
      id: `sp-${b.id}`,
      entryType: "Stock Purchase",
      reference: b.number || b.reference || `BILL-${String(b.id).slice(0, 6)}`,
      date: (b.bill_date || b.date || b.created_at || "").slice(0, 10),
      party: b.vendor_name || b.vendor_id_name || "Vendor",
      description: b.notes || b.reference || "Inventory stock purchase",
      status: b.status || "RECEIVED",
      amount: amt,
      taxAmount: Number(b.tax_amount || 0) || undefined,
      lines: b.lines,
      balanceSheetImpact: isPaid
        ? [
            { account: "Inventory / Stock Purchases", effect: "Debit", amount: amt, statement: "Balance Sheet" },
            { account: "Cash / Bank", effect: "Credit", amount: amt, statement: "Balance Sheet" },
          ]
        : [
            { account: "Inventory / Stock Purchases", effect: "Debit", amount: amt, statement: "Balance Sheet" },
            { account: "Accounts Payable", effect: "Credit", amount: amt, statement: "Balance Sheet" },
          ],
    });
  });

  // 3. Purchase Orders
  (data.purchaseOrders || []).forEach((po: any) => {
    const amt = Number(po.total_amount || 0);
    const st = (po.status || "DRAFT").toUpperCase();
    const isPaid = st === "PAID";
    entries.push({
      id: `po-${po.id}`,
      entryType: "Purchase Order",
      reference: po.number || `PO-${String(po.id).slice(0, 6)}`,
      date: (po.order_date || po.created_at || "").slice(0, 10),
      party: po.vendor_name || po.vendor_id_name || "Vendor",
      description: po.notes || "Vendor purchase order",
      status: st,
      amount: amt,
      taxAmount: Number(po.tax_amount || 0) || undefined,
      lines: po.lines,
      balanceSheetImpact: ["RECEIVED", "BILLED", "PAID"].includes(st)
        ? isPaid
          ? [
              { account: "Inventory / Stock Purchases", effect: "Debit", amount: amt, statement: "Balance Sheet" },
              { account: "Cash / Bank", effect: "Credit", amount: amt, statement: "Balance Sheet" },
            ]
          : [
              { account: "Inventory / Stock Purchases", effect: "Debit", amount: amt, statement: "Balance Sheet" },
              { account: "Accounts Payable", effect: "Credit", amount: amt, statement: "Balance Sheet" },
            ]
        : undefined,
    });
  });

  // 4. Sales Invoices
  (data.invoices || []).forEach((inv: any) => {
    const amt = Number(inv.total_amount || 0);
    const st = (inv.status || "DRAFT").toUpperCase();
    const isPaid = st === "PAID";
    entries.push({
      id: `inv-${inv.id}`,
      entryType: "Sales Invoice",
      reference: inv.invoice_number || `INV-${String(inv.id).slice(0, 6)}`,
      date: (inv.issue_date || inv.created_at || "").slice(0, 10),
      party: inv.customer_name || "Customer",
      description: inv.notes || "Sales invoice",
      status: st,
      amount: amt,
      taxAmount: Number(inv.tax_amount || 0) || undefined,
      balanceSheetImpact:
        st !== "DRAFT" && st !== "CANCELLED"
          ? isPaid
            ? [
                { account: "Cash / Bank", effect: "Debit", amount: amt, statement: "Balance Sheet" },
                { account: "Sales Revenue (→ Retained Earnings)", effect: "Credit", amount: amt, statement: "Income Statement" },
              ]
            : [
                { account: "Accounts Receivable", effect: "Debit", amount: amt, statement: "Balance Sheet" },
                { account: "Sales Revenue (→ Retained Earnings)", effect: "Credit", amount: amt, statement: "Income Statement" },
              ]
          : undefined,
    });
  });

  // 5. Customer Receipts / Payments
  const seenRefs = new Set<string>();
  (data.receipts || []).forEach((r: any) => {
    const amt = Number(r.amount || 0);
    if (r.number) seenRefs.add(r.number);
    entries.push({
      id: `rcp-${r.id}`,
      entryType: "Customer Receipt",
      reference: r.number || `RCP-${String(r.id).slice(0, 6)}`,
      date: (r.date || r.created_at || "").slice(0, 10),
      party: r.customer_name || "Customer",
      description: r.notes || "Customer payment received",
      status: r.status || "COMPLETED",
      paymentMethod: r.payment_method,
      amount: amt,
      balanceSheetImpact: [
        { account: "Cash / Bank", effect: "Debit", amount: amt, statement: "Balance Sheet" },
        { account: "Accounts Receivable", effect: "Credit", amount: amt, statement: "Balance Sheet" },
      ],
    });
  });
  (data.payments || []).forEach((p: any) => {
    if (p.reference && seenRefs.has(p.reference)) return;
    const amt = Number(p.amount || 0);
    entries.push({
      id: `cp-${p.id}`,
      entryType: "Customer Receipt",
      reference: p.reference || `RCP-${String(p.id).slice(0, 6)}`,
      date: (p.date || p.created_at || "").slice(0, 10),
      party: p.customer_name || "Customer",
      description: p.notes || "Customer payment received",
      status: p.status || "COMPLETED",
      paymentMethod: p.payment_method,
      amount: amt,
      balanceSheetImpact: [
        { account: "Cash / Bank", effect: "Debit", amount: amt, statement: "Balance Sheet" },
        { account: "Accounts Receivable", effect: "Credit", amount: amt, statement: "Balance Sheet" },
      ],
    });
  });

  // 6. Vendor Payments
  (data.vendorPayments || []).forEach((vp: any) => {
    const amt = Number(vp.amount || 0);
    entries.push({
      id: `vp-${vp.id}`,
      entryType: "Vendor Payment",
      reference: vp.number || `VPAY-${String(vp.id).slice(0, 6)}`,
      date: (vp.date || vp.created_at || "").slice(0, 10),
      party: vp.vendor_name || "Vendor",
      description: vp.notes || "Vendor bill settlement",
      status: vp.status || "COMPLETED",
      paymentMethod: vp.payment_method,
      amount: amt,
      balanceSheetImpact: [
        { account: "Accounts Payable", effect: "Debit", amount: amt, statement: "Balance Sheet" },
        { account: "Cash / Bank", effect: "Credit", amount: amt, statement: "Balance Sheet" },
      ],
    });
  });

  // 7. Business Expenses
  (data.expenses || []).forEach((e: any) => {
    const amt = Number(e.amount || 0);
    entries.push({
      id: `exp-${e.id}`,
      entryType: "Business Expense",
      reference: `EXP-${String(e.id).slice(0, 6).toUpperCase()}`,
      date: (e.date || e.created_at || "").slice(0, 10),
      party: e.vendor || e.category || "Expense",
      description: e.description || e.category || "Business expense",
      status: "PAID",
      amount: amt,
      balanceSheetImpact: [
        { account: e.category || "Operating Expense", effect: "Debit", amount: amt, statement: "Income Statement" },
        { account: "Cash / Bank", effect: "Credit", amount: amt, statement: "Balance Sheet" },
      ],
    });
  });

  // 8. Cash / Bank Transactions (excluding receipts/vendor_payments already listed)
  (data.transactions || []).forEach((t: any) => {
    if (t.source === "receipt" || t.source === "vendor_payment") return;
    const amt = Number(t.amount || 0);
    const isIn = t.direction === "inflow";
    entries.push({
      id: `tx-${t.id}`,
      entryType: "Cash / Bank Transaction",
      reference: `TX-${String(t.id).slice(0, 6).toUpperCase()}`,
      date: (t.occurred_on || t.created_at || "").slice(0, 10),
      party: t.counterparty || t.category || (isIn ? "Money In" : "Money Out"),
      description: t.note || t.category || "",
      status: isIn ? "INFLOW" : "OUTFLOW",
      amount: amt,
      balanceSheetImpact: isIn
        ? [
            { account: "Cash / Bank", effect: "Debit", amount: amt, statement: "Balance Sheet" },
            { account: t.category || "Revenue / Equity", effect: "Credit", amount: amt, statement: "Balance Sheet" },
          ]
        : [
            { account: t.category || "Expense", effect: "Debit", amount: amt, statement: "Income Statement" },
            { account: "Cash / Bank", effect: "Credit", amount: amt, statement: "Balance Sheet" },
          ],
    });
  });

  // 9. Journal Entries
  (data.journalEntries || []).forEach((je: any) => {
    const amt = Number(je.total_amount || 0);
    entries.push({
      id: `je-${je.id}`,
      entryType: "Journal Entry",
      reference: je.reference || `JV-${String(je.id).slice(0, 6).toUpperCase()}`,
      date: (je.date || je.created_at || "").slice(0, 10),
      party: je.description || "Journal Voucher",
      description: je.description,
      status: je.status || "POSTED",
      amount: amt,
      lines: (je.lines || []).map((l: any) => ({
        description: l.account_name || l.account_id,
        debit: Number(l.debit || 0),
        credit: Number(l.credit || 0),
      })),
      balanceSheetImpact: (je.lines || []).map((l: any) => ({
        account: l.account_name || l.account_id,
        effect: Number(l.debit || 0) > 0 ? ("Debit" as const) : ("Credit" as const),
        amount: Math.max(Number(l.debit || 0), Number(l.credit || 0)),
        statement: ["REVENUE", "EXPENSE"].includes((l.account_type || "").toUpperCase())
          ? ("Income Statement" as const)
          : ("Balance Sheet" as const),
      })),
    });
  });

  return entries.sort((a, b) => (b.date || "").localeCompare(a.date || ""));
}

export function ProfitBooksReportsHub() {
  const [selectedReport, setSelectedReport] = useState<ReportDef | null>(null);
  const [selectedEntry, setSelectedEntry] = useState<PrintableEntry | null>(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [activeTab, setActiveTab] = useState<string>("entries");
  const [entryTypeFilter, setEntryTypeFilter] = useState<string>("ALL");
  const reportBodyRef = useRef<HTMLDivElement>(null);
  const allEntriesRef = useRef<HTMLDivElement>(null);

  const { data, isLoading } = useQuery({
    queryKey: ["reports_data"],
    queryFn: () => getReportsData(),
  });

  const allEntries = useMemo(() => buildAllEntries(data), [data]);

  const filteredEntries = useMemo(() => {
    return allEntries.filter((e) => {
      if (entryTypeFilter !== "ALL" && e.entryType !== entryTypeFilter) return false;
      if (!searchTerm) return true;
      const q = searchTerm.toLowerCase();
      return (
        e.reference.toLowerCase().includes(q) ||
        e.party.toLowerCase().includes(q) ||
        e.entryType.toLowerCase().includes(q) ||
        (e.description || "").toLowerCase().includes(q) ||
        (e.status || "").toLowerCase().includes(q)
      );
    });
  }, [allEntries, entryTypeFilter, searchTerm]);

  const filteredReports = ALL_REPORTS.filter((r) => {
    const matchesSearch =
      r.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
      r.description.toLowerCase().includes(searchTerm.toLowerCase());
    return matchesSearch;
  });

  const reportsByTab = filteredReports.filter((r) =>
    searchTerm ? true : r.category === activeTab
  );

  const entryTypes = [
    "ALL",
    "Opening Balance",
    "Stock Purchase",
    "Purchase Order",
    "Sales Invoice",
    "Customer Receipt",
    "Vendor Payment",
    "Business Expense",
    "Cash / Bank Transaction",
    "Journal Entry",
  ];

  return (
    <div className="space-y-6">
      {/* Search Bar */}
      <div className="flex flex-col sm:flex-row gap-3 items-center justify-between">
        <div className="relative w-full sm:w-96">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder={
              activeTab === "entries"
                ? "Search entries by ref #, vendor, customer, or type..."
                : "Search all 25+ financial reports..."
            }
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="pl-9"
          />
        </div>
        <div className="flex items-center gap-2">
          {activeTab === "entries" && (
            <Button
              size="sm"
              variant="outline"
              onClick={() =>
                printReportContainer(
                  "All Accounting Entries Register",
                  `Complete printable log of ${filteredEntries.length} accounting entries`,
                  allEntriesRef.current,
                  data?.company
                )
              }
              className="gap-1.5"
            >
              <Printer className="h-4 w-4" />
              Print Register
            </Button>
          )}
          <div className="text-xs text-muted-foreground">
            {activeTab === "entries"
              ? `${filteredEntries.length} printable entries`
              : `Showing ${reportsByTab.length} reports`}
          </div>
        </div>
      </div>

      {/* Tabs */}
      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList className="grid grid-cols-2 sm:grid-cols-7 h-auto p-1 bg-muted/60">
          <TabsTrigger value="entries" className="text-xs py-2 gap-1">
            <Receipt className="h-3.5 w-3.5" />
            All Entries ({allEntries.length})
          </TabsTrigger>
          <TabsTrigger value="financial" className="text-xs py-2">Financial</TabsTrigger>
          <TabsTrigger value="sales" className="text-xs py-2">Sales</TabsTrigger>
          <TabsTrigger value="expenses" className="text-xs py-2">Expenses</TabsTrigger>
          <TabsTrigger value="transactions" className="text-xs py-2">Transactions</TabsTrigger>
          <TabsTrigger value="inventory" className="text-xs py-2">Inventory</TabsTrigger>
          <TabsTrigger value="payroll" className="text-xs py-2">Payroll</TabsTrigger>
        </TabsList>
      </Tabs>

      {/* ALL ENTRIES PRINTABLE REGISTER TAB */}
      {activeTab === "entries" ? (
        <div className="space-y-4">
          {/* Type Filter Pills */}
          <div className="flex flex-wrap gap-1.5">
            {entryTypes.map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setEntryTypeFilter(t)}
                className={`px-3 py-1 rounded-full text-xs font-medium border transition-colors ${
                  entryTypeFilter === t
                    ? "bg-[#0B3D2B] text-white border-[#0B3D2B]"
                    : "bg-background text-muted-foreground border-border hover:text-foreground"
                }`}
              >
                {t === "ALL" ? "All Entry Types" : t}
              </button>
            ))}
          </div>

          <Card className="border-border shadow-sm">
            <CardContent className="p-0" ref={allEntriesRef}>
              {isLoading ? (
                <div className="py-12 text-center text-muted-foreground">Loading all accounting entries...</div>
              ) : filteredEntries.length === 0 ? (
                <div className="py-12 text-center text-muted-foreground">
                  No accounting entries found for this filter.
                </div>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Date</TableHead>
                      <TableHead>Entry Type</TableHead>
                      <TableHead>Ref #</TableHead>
                      <TableHead>Account / Party</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead className="text-right">Amount</TableHead>
                      <TableHead className="text-right no-print">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredEntries.map((entry) => (
                      <TableRow
                        key={entry.id}
                        className="cursor-pointer hover:bg-muted/50 transition-colors"
                        onClick={() => setSelectedEntry(entry)}
                      >
                        <TableCell className="text-xs whitespace-nowrap">{entry.date || "-"}</TableCell>
                        <TableCell>
                          <span className="inline-flex rounded-full bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[11px] font-semibold text-emerald-900">
                            {entry.entryType}
                          </span>
                        </TableCell>
                        <TableCell className="font-mono text-xs font-semibold text-primary underline-offset-2 hover:underline">
                          {entry.reference}
                        </TableCell>
                        <TableCell>
                          <div className="font-medium text-sm">{entry.party}</div>
                          {entry.description && (
                            <div className="text-xs text-muted-foreground line-clamp-1">{entry.description}</div>
                          )}
                        </TableCell>
                        <TableCell>
                          <span className="text-xs px-2 py-0.5 rounded font-medium bg-muted">
                            {entry.status || "RECORDED"}
                          </span>
                        </TableCell>
                        <TableCell className="text-right font-mono font-semibold">
                          {money(entry.amount)}
                        </TableCell>
                        <TableCell className="text-right no-print" onClick={(e) => e.stopPropagation()}>
                          <div className="flex items-center justify-end gap-1">
                            <Button
                              size="sm"
                              variant="ghost"
                              className="h-8 gap-1 text-xs"
                              onClick={() => setSelectedEntry(entry)}
                            >
                              <Eye className="h-3.5 w-3.5" />
                              Details
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-8 gap-1.5 text-xs"
                              onClick={() => printEntryVoucher(entry, data?.company)}
                            >
                              <Printer className="h-3.5 w-3.5" />
                              Print
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </div>
      ) : (
        /* Reports Grid */
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {reportsByTab.map((report) => {
            const Icon = report.icon;
            const content = (
              <Card
                className="h-full hover:border-primary/50 transition-all hover:shadow-md cursor-pointer border-border group"
                onClick={() => {
                  if (!report.directHref) setSelectedReport(report);
                }}
              >
                <CardHeader className="flex flex-row items-start space-x-3 pb-2">
                  <div className="p-2.5 bg-primary/10 rounded-xl group-hover:bg-primary/20 transition-colors text-primary">
                    <Icon className="h-5 w-5" />
                  </div>
                  <div>
                    <CardTitle className="text-base font-semibold leading-tight group-hover:text-primary transition-colors">
                      {report.title}
                    </CardTitle>
                    <CardDescription className="text-xs mt-1 line-clamp-2">
                      {report.description}
                    </CardDescription>
                  </div>
                </CardHeader>
              </Card>
            );

            if (report.directHref) {
              return (
                <Link key={report.id} href={report.directHref} className="block">
                  {content}
                </Link>
              );
            }

            return <div key={report.id}>{content}</div>;
          })}
        </div>
      )}

      {/* Report Viewer Modal */}
      {selectedReport && (
        <Dialog open={!!selectedReport} onOpenChange={(open) => !open && setSelectedReport(null)}>
          <DialogContent className="max-w-4xl max-h-[85vh] overflow-y-auto">
            <DialogHeader className="flex flex-row items-center justify-between pb-3 border-b pr-8">
              <div>
                <DialogTitle className="text-xl font-bold">{selectedReport.title}</DialogTitle>
                <p className="text-xs text-muted-foreground mt-0.5">{selectedReport.description}</p>
              </div>
              <Button
                size="sm"
                variant="outline"
                onClick={() =>
                  printReportContainer(
                    selectedReport.title,
                    selectedReport.description,
                    reportBodyRef.current,
                    data?.company
                  )
                }
                className="gap-1.5"
              >
                <Printer className="h-4 w-4" />
                Print Full Report
              </Button>
            </DialogHeader>

            <div className="mt-4" ref={reportBodyRef}>
              {isLoading ? (
                <div className="py-12 text-center text-muted-foreground">Loading report data...</div>
              ) : (
                <ReportViewerContent
                  reportId={selectedReport.id}
                  data={data}
                  onSelectEntry={(entry) => setSelectedEntry(entry)}
                />
              )}
            </div>
          </DialogContent>
        </Dialog>
      )}

      {/* Entry Details Modal */}
      {selectedEntry && (
        <Dialog open={!!selectedEntry} onOpenChange={(open) => !open && setSelectedEntry(null)}>
          <DialogContent className="max-w-2xl max-h-[88vh] overflow-y-auto">
            <DialogHeader className="flex flex-row items-start justify-between border-b pb-3 pr-8">
              <div>
                <div className="flex items-center gap-2 mb-1">
                  <span className="inline-flex rounded-full bg-[#0B3D2B] px-2.5 py-0.5 text-[11px] font-semibold text-white uppercase tracking-wide">
                    {selectedEntry.entryType}
                  </span>
                  <span className="inline-flex rounded-full bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[11px] font-semibold text-emerald-800">
                    {selectedEntry.status || "POSTED"}
                  </span>
                </div>
                <DialogTitle className="text-xl font-bold font-mono">{selectedEntry.reference}</DialogTitle>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Recorded Date: {selectedEntry.date || "-"}
                </p>
              </div>
              <Button
                size="sm"
                className="bg-[#0B3D2B] hover:bg-[#0B3D2B]/90 text-white gap-1.5"
                onClick={() => printEntryVoucher(selectedEntry, data?.company)}
              >
                <Printer className="h-4 w-4" />
                Print Voucher
              </Button>
            </DialogHeader>

            <div className="space-y-5 pt-2">
              {/* Metadata Summary */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-lg border bg-muted/30 p-4 text-sm">
                <div>
                  <div className="text-[11px] uppercase tracking-wider text-muted-foreground font-semibold">
                    Account / Counterparty
                  </div>
                  <div className="font-semibold mt-0.5">{selectedEntry.party || "-"}</div>
                </div>
                <div>
                  <div className="text-[11px] uppercase tracking-wider text-muted-foreground font-semibold">
                    Total Amount
                  </div>
                  <div className="font-bold font-mono text-lg text-emerald-700 mt-0.5">
                    {money(selectedEntry.amount)}
                  </div>
                </div>
                {selectedEntry.paymentMethod && (
                  <div>
                    <div className="text-[11px] uppercase tracking-wider text-muted-foreground font-semibold">
                      Payment Method
                    </div>
                    <div className="font-medium mt-0.5">{selectedEntry.paymentMethod}</div>
                  </div>
                )}
                {selectedEntry.taxAmount ? (
                  <div>
                    <div className="text-[11px] uppercase tracking-wider text-muted-foreground font-semibold">
                      Tax Amount
                    </div>
                    <div className="font-mono font-medium mt-0.5">{money(selectedEntry.taxAmount)}</div>
                  </div>
                ) : null}
                {selectedEntry.description && (
                  <div className="sm:col-span-2">
                    <div className="text-[11px] uppercase tracking-wider text-muted-foreground font-semibold">
                      Description / Notes
                    </div>
                    <div className="mt-0.5 text-foreground/90">{selectedEntry.description}</div>
                  </div>
                )}
              </div>

              {/* Line Items Table (if present) */}
              {selectedEntry.lines && selectedEntry.lines.length > 0 && (
                <div className="space-y-2">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                    Line Items / Breakdown
                  </h4>
                  <div className="rounded-lg border overflow-hidden">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Description / Account</TableHead>
                          {selectedEntry.lines.some((l) => l.debit !== undefined || l.credit !== undefined) ? (
                            <>
                              <TableHead className="text-right">Debit</TableHead>
                              <TableHead className="text-right">Credit</TableHead>
                            </>
                          ) : (
                            <>
                              <TableHead className="text-right">Qty</TableHead>
                              <TableHead className="text-right">Unit Price</TableHead>
                              <TableHead className="text-right">Amount</TableHead>
                            </>
                          )}
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {selectedEntry.lines.map((l, idx) => (
                          <TableRow key={idx}>
                            <TableCell className="font-medium">{l.description}</TableCell>
                            {l.debit !== undefined || l.credit !== undefined ? (
                              <>
                                <TableCell className="text-right font-mono">
                                  {Number(l.debit || 0) > 0 ? money(l.debit) : "-"}
                                </TableCell>
                                <TableCell className="text-right font-mono">
                                  {Number(l.credit || 0) > 0 ? money(l.credit) : "-"}
                                </TableCell>
                              </>
                            ) : (
                              <>
                                <TableCell className="text-right font-mono">{l.quantity ?? 1}</TableCell>
                                <TableCell className="text-right font-mono">{money(l.unit_price ?? 0)}</TableCell>
                                <TableCell className="text-right font-mono font-semibold">
                                  {money(l.amount ?? Number(l.quantity || 1) * Number(l.unit_price || 0))}
                                </TableCell>
                              </>
                            )}
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                </div>
              )}

              {/* Double-Entry & Balance Sheet Impact */}
              {selectedEntry.balanceSheetImpact && selectedEntry.balanceSheetImpact.length > 0 && (
                <div className="space-y-2">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-emerald-800">
                    Double-Entry Accounting &amp; Balance Sheet Impact
                  </h4>
                  <div className="rounded-lg border border-emerald-200 bg-emerald-50/40 overflow-hidden">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Account</TableHead>
                          <TableHead>Financial Statement</TableHead>
                          <TableHead>Posting</TableHead>
                          <TableHead className="text-right">Amount</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {selectedEntry.balanceSheetImpact.map((imp, idx) => (
                          <TableRow key={idx}>
                            <TableCell className="font-semibold">{imp.account}</TableCell>
                            <TableCell>
                              <span className="text-xs px-2 py-0.5 rounded bg-background border font-medium">
                                {imp.statement}
                              </span>
                            </TableCell>
                            <TableCell>
                              <span
                                className={`text-xs font-semibold ${
                                  imp.effect === "Debit" ? "text-emerald-700" : "text-blue-700"
                                }`}
                              >
                                {imp.effect}
                              </span>
                            </TableCell>
                            <TableCell className="text-right font-mono font-semibold">
                              {money(imp.amount)}
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2 border-t">
                <Button variant="outline" onClick={() => setSelectedEntry(null)}>
                  Close
                </Button>
                <Button
                  className="bg-[#0B3D2B] hover:bg-[#0B3D2B]/90 text-white gap-1.5"
                  onClick={() => printEntryVoucher(selectedEntry, data?.company)}
                >
                  <Printer className="h-4 w-4" />
                  Print Entry Report
                </Button>
              </div>
            </div>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}

function RowPrintBtn({
  onClick,
  onView,
}: {
  onClick: () => void;
  onView?: () => void;
}) {
  return (
    <div className="flex items-center justify-end gap-1 no-print" onClick={(e) => e.stopPropagation()}>
      {onView && (
        <Button
          size="icon"
          variant="ghost"
          className="h-7 w-7"
          title="View entry details"
          onClick={onView}
        >
          <Eye className="h-3.5 w-3.5" />
        </Button>
      )}
      <Button
        size="icon"
        variant="ghost"
        className="h-7 w-7"
        title="Print this entry"
        onClick={onClick}
      >
        <Printer className="h-3.5 w-3.5" />
      </Button>
    </div>
  );
}

function ReportViewerContent({
  reportId,
  data,
  onSelectEntry,
}: {
  reportId: string;
  data: any;
  onSelectEntry: (entry: PrintableEntry) => void;
}) {
  const company = data?.company;
  const accounts = data?.accounts || [];
  const bankAccounts = data?.bankAccounts || [];
  const invoices = data?.invoices || [];
  const payments = data?.payments || [];
  const receipts = data?.receipts || [];
  const bills = data?.bills || [];
  const purchaseOrders = data?.purchaseOrders || [];
  const expenses = data?.expenses || [];
  const products = data?.products || [];
  const employees = data?.employees || [];
  const transactions = data?.transactions || [];

  // 0. Opening Balances Report
  if (reportId === "opening-balances") {
    const obEntries = buildAllEntries({ accounts, bankAccounts });
    const totalOb = obEntries.reduce((s, e) => s + e.amount, 0);
    return (
      <div className="space-y-4">
        <div className="p-4 bg-muted/30 rounded-lg flex justify-between items-center">
          <span className="font-medium">Total Opening Balances Recorded</span>
          <span className="text-2xl font-bold text-emerald-700">{money(totalOb)}</span>
        </div>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Ref #</TableHead>
              <TableHead>Account</TableHead>
              <TableHead>Date</TableHead>
              <TableHead className="text-right">Opening Balance</TableHead>
              <TableHead className="text-right no-print">Print</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {obEntries.length === 0 ? (
              <TableRow>
                <TableCell colSpan={5} className="text-center py-6 text-muted-foreground">
                  No opening balances recorded yet. Set opening balances in Chart of Accounts or Banking.
                </TableCell>
              </TableRow>
            ) : (
              obEntries.map((entry) => (
                <TableRow
                  key={entry.id}
                  className="cursor-pointer hover:bg-muted/50 transition-colors"
                  onClick={() => onSelectEntry(entry)}
                >
                  <TableCell className="font-mono text-xs">{entry.reference}</TableCell>
                  <TableCell className="font-medium">{entry.party}</TableCell>
                  <TableCell className="text-xs">{entry.date}</TableCell>
                  <TableCell className="text-right font-semibold">{money(entry.amount)}</TableCell>
                  <TableCell className="text-right no-print">
                    <RowPrintBtn
                      onView={() => onSelectEntry(entry)}
                      onClick={() => printEntryVoucher(entry, company)}
                    />
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>
    );
  }

  // 1. Sales Register
  if (reportId === "sales-register") {
    const totalSales = invoices.reduce((s: number, i: any) => s + Number(i.total_amount || 0), 0);
    return (
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-4">
          <div className="p-3 bg-muted/30 rounded-lg">
            <span className="text-xs text-muted-foreground">Total Invoices</span>
            <p className="text-xl font-bold">{invoices.length}</p>
          </div>
          <div className="p-3 bg-muted/30 rounded-lg">
            <span className="text-xs text-muted-foreground">Gross Revenue</span>
            <p className="text-xl font-bold text-emerald-700">{money(totalSales)}</p>
          </div>
        </div>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Invoice #</TableHead>
              <TableHead>Customer</TableHead>
              <TableHead>Date</TableHead>
              <TableHead className="text-right">Tax</TableHead>
              <TableHead className="text-right">Total Amount</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right no-print">Print</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {invoices.length === 0 ? (
              <TableRow><TableCell colSpan={7} className="text-center py-6 text-muted-foreground">No invoices recorded</TableCell></TableRow>
            ) : (
              invoices.map((inv: any) => {
                const amt = Number(inv.total_amount || 0);
                const isPaid = (inv.status || "").toUpperCase() === "PAID";
                return (
                  <TableRow key={inv.id}>
                    <TableCell className="font-mono text-xs font-semibold">{inv.invoice_number}</TableCell>
                    <TableCell>{inv.customer_name || "Customer"}</TableCell>
                    <TableCell className="text-xs">{inv.issue_date?.slice(0, 10)}</TableCell>
                    <TableCell className="text-right">{money(inv.tax_amount)}</TableCell>
                    <TableCell className="text-right font-semibold">{money(amt)}</TableCell>
                    <TableCell><span className="text-xs px-2 py-0.5 rounded font-medium bg-muted">{inv.status}</span></TableCell>
                    <TableCell className="text-right no-print">
                      <RowPrintBtn
                        onClick={() =>
                          printEntryVoucher(
                            {
                              id: inv.id,
                              entryType: "Sales Invoice",
                              reference: inv.invoice_number || inv.id,
                              date: inv.issue_date?.slice(0, 10) || "",
                              party: inv.customer_name || "Customer",
                              description: inv.notes || "Sales Invoice",
                              status: inv.status,
                              amount: amt,
                              taxAmount: Number(inv.tax_amount || 0) || undefined,
                              balanceSheetImpact: isPaid
                                ? [
                                    { account: "Cash / Bank", effect: "Debit", amount: amt, statement: "Balance Sheet" },
                                    { account: "Sales Revenue (→ Retained Earnings)", effect: "Credit", amount: amt, statement: "Income Statement" },
                                  ]
                                : [
                                    { account: "Accounts Receivable", effect: "Debit", amount: amt, statement: "Balance Sheet" },
                                    { account: "Sales Revenue (→ Retained Earnings)", effect: "Credit", amount: amt, statement: "Income Statement" },
                                  ],
                            },
                            company
                          )
                        }
                      />
                    </TableCell>
                  </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>
      </div>
    );
  }

  // 2. Invoice Settlement
  if (reportId === "invoice-settlement") {
    const combined = [...receipts, ...payments];
    return (
      <div className="space-y-4">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Receipt / Ref</TableHead>
              <TableHead>Customer</TableHead>
              <TableHead>Date</TableHead>
              <TableHead>Payment Mode</TableHead>
              <TableHead className="text-right">Amount Received</TableHead>
              <TableHead className="text-right no-print">Print</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {combined.length === 0 ? (
              <TableRow><TableCell colSpan={6} className="text-center py-6 text-muted-foreground">No receipts recorded</TableCell></TableRow>
            ) : (
              combined.map((p: any) => {
                const amt = Number(p.amount || 0);
                return (
                  <TableRow key={p.id}>
                    <TableCell className="font-mono text-xs">{p.number || p.reference || "Receipt"}</TableCell>
                    <TableCell>{p.customer_name || "Customer"}</TableCell>
                    <TableCell className="text-xs">{p.date?.slice(0, 10)}</TableCell>
                    <TableCell className="text-xs">{p.payment_method}</TableCell>
                    <TableCell className="text-right font-bold text-emerald-700">{money(amt)}</TableCell>
                    <TableCell className="text-right no-print">
                      <RowPrintBtn
                        onClick={() =>
                          printEntryVoucher(
                            {
                              id: p.id,
                              entryType: "Customer Receipt",
                              reference: p.number || p.reference || p.id,
                              date: p.date?.slice(0, 10) || "",
                              party: p.customer_name || "Customer",
                              description: p.notes || "Customer payment receipt",
                              status: p.status || "COMPLETED",
                              paymentMethod: p.payment_method,
                              amount: amt,
                              balanceSheetImpact: [
                                { account: "Cash / Bank", effect: "Debit", amount: amt, statement: "Balance Sheet" },
                                { account: "Accounts Receivable", effect: "Credit", amount: amt, statement: "Balance Sheet" },
                              ],
                            },
                            company
                          )
                        }
                      />
                    </TableCell>
                  </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>
      </div>
    );
  }

  // 3. Receivable Aging
  if (reportId === "receivable-aging") {
    const today = new Date().getTime();
    const openInvoices = invoices.filter((i: any) => i.status !== "PAID" && i.status !== "CANCELLED");

    let current = 0;
    let days30 = 0;
    let days60 = 0;
    let days90Plus = 0;

    openInvoices.forEach((inv: any) => {
      const due = new Date(inv.due_date || inv.issue_date).getTime();
      const diffDays = Math.floor((today - due) / (1000 * 3600 * 24));
      const amt = Number(inv.total_amount || 0);
      if (diffDays <= 0) current += amt;
      else if (diffDays <= 30) days30 += amt;
      else if (diffDays <= 60) days60 += amt;
      else days90Plus += amt;
    });

    return (
      <div className="space-y-6">
        <div className="grid grid-cols-4 gap-3 text-center">
          <div className="p-3 bg-muted/30 rounded-lg">
            <span className="text-xs text-muted-foreground">Current / Not Due</span>
            <p className="text-lg font-bold text-emerald-700">{money(current)}</p>
          </div>
          <div className="p-3 bg-muted/30 rounded-lg">
            <span className="text-xs text-muted-foreground">1 - 30 Days</span>
            <p className="text-lg font-bold text-amber-700">{money(days30)}</p>
          </div>
          <div className="p-3 bg-muted/30 rounded-lg">
            <span className="text-xs text-muted-foreground">31 - 60 Days</span>
            <p className="text-lg font-bold text-orange-700">{money(days60)}</p>
          </div>
          <div className="p-3 bg-muted/30 rounded-lg">
            <span className="text-xs text-muted-foreground">90+ Days Overdue</span>
            <p className="text-lg font-bold text-red-700">{money(days90Plus)}</p>
          </div>
        </div>

        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Invoice #</TableHead>
              <TableHead>Customer</TableHead>
              <TableHead>Due Date</TableHead>
              <TableHead className="text-right">Outstanding Amount</TableHead>
              <TableHead>Aging</TableHead>
              <TableHead className="text-right no-print">Print</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {openInvoices.length === 0 ? (
              <TableRow><TableCell colSpan={6} className="text-center py-6 text-muted-foreground">No overdue invoices! All customers are current.</TableCell></TableRow>
            ) : (
              openInvoices.map((inv: any) => {
                const due = new Date(inv.due_date || inv.issue_date).getTime();
                const diffDays = Math.max(0, Math.floor((today - due) / (1000 * 3600 * 24)));
                const amt = Number(inv.total_amount || 0);
                return (
                  <TableRow key={inv.id}>
                    <TableCell className="font-mono text-xs">{inv.invoice_number}</TableCell>
                    <TableCell>{inv.customer_name || "Customer"}</TableCell>
                    <TableCell className="text-xs">{inv.due_date?.slice(0, 10)}</TableCell>
                    <TableCell className="text-right font-semibold">{money(amt)}</TableCell>
                    <TableCell><span className={`text-xs px-2 py-0.5 rounded font-medium ${diffDays > 60 ? "bg-red-100 text-red-700" : "bg-muted"}`}>{diffDays} days</span></TableCell>
                    <TableCell className="text-right no-print">
                      <RowPrintBtn
                        onClick={() =>
                          printEntryVoucher(
                            {
                              id: inv.id,
                              entryType: "Sales Invoice",
                              reference: inv.invoice_number || inv.id,
                              date: inv.issue_date?.slice(0, 10) || "",
                              party: inv.customer_name || "Customer",
                              description: `Outstanding receivable (${diffDays} days overdue)`,
                              status: inv.status,
                              amount: amt,
                              balanceSheetImpact: [
                                { account: "Accounts Receivable", effect: "Debit", amount: amt, statement: "Balance Sheet" },
                              ],
                            },
                            company
                          )
                        }
                      />
                    </TableCell>
                  </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>
      </div>
    );
  }

  // 4. Customer Summary
  if (reportId === "customer-summary") {
    const custMap: Record<string, { name: string; invoiced: number; paid: number }> = {};
    invoices.forEach((i: any) => {
      const c = i.customer_name || "Customer";
      if (!custMap[c]) custMap[c] = { name: c, invoiced: 0, paid: 0 };
      custMap[c].invoiced += Number(i.total_amount || 0);
      if (i.status === "PAID") custMap[c].paid += Number(i.total_amount || 0);
    });
    const summary = Object.values(custMap);
    return (
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Customer Name</TableHead>
            <TableHead className="text-right">Total Invoiced</TableHead>
            <TableHead className="text-right">Total Paid</TableHead>
            <TableHead className="text-right">Net Receivable</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {summary.length === 0 ? (
            <TableRow><TableCell colSpan={4} className="text-center py-6 text-muted-foreground">No customer transactions</TableCell></TableRow>
          ) : (
            summary.map((c: any, i: number) => (
              <TableRow key={i}>
                <TableCell className="font-medium">{c.name}</TableCell>
                <TableCell className="text-right">{money(c.invoiced)}</TableCell>
                <TableCell className="text-right text-emerald-700">{money(c.paid)}</TableCell>
                <TableCell className="text-right font-bold">{money(c.invoiced - c.paid)}</TableCell>
              </TableRow>
            ))
          )}
        </TableBody>
      </Table>
    );
  }

  // 5. Expenses Summary
  if (reportId === "expenses-summary") {
    const totalExp = expenses.reduce((s: number, e: any) => s + Number(e.amount || 0), 0);
    return (
      <div className="space-y-4">
        <div className="p-4 bg-muted/30 rounded-lg flex justify-between items-center">
          <span className="font-medium">Total Business Expenses</span>
          <span className="text-2xl font-bold text-red-600">{money(totalExp)}</span>
        </div>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Date</TableHead>
              <TableHead>Vendor / Description</TableHead>
              <TableHead>Category</TableHead>
              <TableHead className="text-right">Amount</TableHead>
              <TableHead className="text-right no-print">Print</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {expenses.length === 0 ? (
              <TableRow><TableCell colSpan={5} className="text-center py-6 text-muted-foreground">No expenses recorded</TableCell></TableRow>
            ) : (
              expenses.map((e: any) => {
                const amt = Number(e.amount || 0);
                return (
                  <TableRow key={e.id}>
                    <TableCell className="text-xs">{e.date?.slice(0, 10)}</TableCell>
                    <TableCell className="font-medium">{e.vendor || e.description || "Expense"}</TableCell>
                    <TableCell className="text-xs">{e.category || "General"}</TableCell>
                    <TableCell className="text-right font-semibold">{money(amt)}</TableCell>
                    <TableCell className="text-right no-print">
                      <RowPrintBtn
                        onClick={() =>
                          printEntryVoucher(
                            {
                              id: e.id,
                              entryType: "Business Expense",
                              reference: `EXP-${String(e.id).slice(0, 6).toUpperCase()}`,
                              date: e.date?.slice(0, 10) || "",
                              party: e.vendor || "Vendor",
                              description: e.description || e.category,
                              status: "PAID",
                              amount: amt,
                              balanceSheetImpact: [
                                { account: e.category || "Operating Expense", effect: "Debit", amount: amt, statement: "Income Statement" },
                                { account: "Cash / Bank", effect: "Credit", amount: amt, statement: "Balance Sheet" },
                              ],
                            },
                            company
                          )
                        }
                      />
                    </TableCell>
                  </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>
      </div>
    );
  }

  // 6. Purchase Summary & Outstanding Bills
  if (reportId === "purchase-summary" || reportId === "outstanding-bills") {
    const allPurchases = [
      ...bills.map((b: any) => ({ ...b, _type: "Stock Purchase" as const })),
      ...purchaseOrders.map((po: any) => ({ ...po, _type: "Purchase Order" as const })),
    ];
    const displayList =
      reportId === "outstanding-bills"
        ? allPurchases.filter((p: any) => p.status !== "PAID")
        : allPurchases;
    return (
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Order / Bill #</TableHead>
            <TableHead>Vendor</TableHead>
            <TableHead>Date</TableHead>
            <TableHead>Status</TableHead>
            <TableHead className="text-right">Total Amount</TableHead>
            <TableHead className="text-right no-print">Print</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {displayList.length === 0 ? (
            <TableRow><TableCell colSpan={6} className="text-center py-6 text-muted-foreground">No purchases found</TableCell></TableRow>
          ) : (
            displayList.map((p: any) => {
              const amt = Number(p.total_amount || 0);
              const isPaid = (p.status || "").toUpperCase() === "PAID";
              return (
                <TableRow key={`${p._type}-${p.id}`}>
                  <TableCell className="font-mono text-xs">{p.number || p.reference || "PO"}</TableCell>
                  <TableCell>{p.vendor_name || p.vendor_id_name || "Vendor"}</TableCell>
                  <TableCell className="text-xs">{p.bill_date || p.order_date || p.date || p.created_at?.slice(0, 10)}</TableCell>
                  <TableCell><span className="text-xs px-2 py-0.5 rounded font-medium bg-muted">{p.status}</span></TableCell>
                  <TableCell className="text-right font-semibold">{money(amt)}</TableCell>
                  <TableCell className="text-right no-print">
                    <RowPrintBtn
                      onClick={() =>
                        printEntryVoucher(
                          {
                            id: p.id,
                            entryType: p._type,
                            reference: p.number || p.reference || p.id,
                            date: (p.bill_date || p.order_date || p.date || p.created_at || "").slice(0, 10),
                            party: p.vendor_name || p.vendor_id_name || "Vendor",
                            description: p.notes || p.reference,
                            status: p.status,
                            amount: amt,
                            lines: p.lines,
                            balanceSheetImpact: isPaid
                              ? [
                                  { account: "Inventory / Stock Purchases", effect: "Debit", amount: amt, statement: "Balance Sheet" },
                                  { account: "Cash / Bank", effect: "Credit", amount: amt, statement: "Balance Sheet" },
                                ]
                              : [
                                  { account: "Inventory / Stock Purchases", effect: "Debit", amount: amt, statement: "Balance Sheet" },
                                  { account: "Accounts Payable", effect: "Credit", amount: amt, statement: "Balance Sheet" },
                                ],
                          },
                          company
                        )
                      }
                    />
                  </TableCell>
                </TableRow>
              );
            })
          )}
        </TableBody>
      </Table>
    );
  }

  // 7. Vendor Summary
  if (reportId === "vendor-summary") {
    const vMap: Record<string, { name: string; billed: number; paid: number }> = {};
    [...bills, ...purchaseOrders].forEach((p: any) => {
      const v = p.vendor_name || p.vendor_id_name || "Vendor";
      if (!vMap[v]) vMap[v] = { name: v, billed: 0, paid: 0 };
      vMap[v].billed += Number(p.total_amount || 0);
      if (p.status === "PAID") vMap[v].paid += Number(p.total_amount || 0);
    });
    const summary = Object.values(vMap);
    return (
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Vendor Name</TableHead>
            <TableHead className="text-right">Total Purchases</TableHead>
            <TableHead className="text-right">Total Paid</TableHead>
            <TableHead className="text-right">Outstanding Payable</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {summary.length === 0 ? (
            <TableRow><TableCell colSpan={4} className="text-center py-6 text-muted-foreground">No vendor transactions</TableCell></TableRow>
          ) : (
            summary.map((v: any, i: number) => (
              <TableRow key={i}>
                <TableCell className="font-medium">{v.name}</TableCell>
                <TableCell className="text-right">{money(v.billed)}</TableCell>
                <TableCell className="text-right text-emerald-700">{money(v.paid)}</TableCell>
                <TableCell className="text-right font-bold">{money(v.billed - v.paid)}</TableCell>
              </TableRow>
            ))
          )}
        </TableBody>
      </Table>
    );
  }

  // 8. Product Wise Stock, Low Stock & Inventory Valuation
  if (reportId === "product-stock" || reportId === "low-stock" || reportId === "inventory-valuation" || reportId === "warehouse-stock") {
    const list =
      reportId === "low-stock"
        ? products.filter((p: any) => Number(p.stock || p.quantity || 0) <= Number(p.reorder_level || 5))
        : products;
    const totalValuation = products.reduce(
      (s: number, p: any) => s + Number(p.stock || 0) * Number(p.cost_price || p.purchase_price || 0),
      0
    );

    return (
      <div className="space-y-4">
        {reportId === "inventory-valuation" && (
          <div className="p-4 bg-muted/30 rounded-lg flex justify-between items-center">
            <span className="font-medium">Total Stock Asset Valuation</span>
            <span className="text-2xl font-bold text-emerald-700">{money(totalValuation)}</span>
          </div>
        )}
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Product</TableHead>
              <TableHead>SKU / Code</TableHead>
              <TableHead className="text-right">Unit Cost</TableHead>
              <TableHead className="text-right">Stock on Hand</TableHead>
              <TableHead className="text-right">Valuation</TableHead>
              <TableHead className="text-right no-print">Print</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {list.length === 0 ? (
              <TableRow><TableCell colSpan={6} className="text-center py-6 text-muted-foreground">No inventory items found</TableCell></TableRow>
            ) : (
              list.map((p: any) => {
                const stock = Number(p.stock || p.quantity || 0);
                const cost = Number(p.cost_price || p.purchase_price || 0);
                const val = stock * cost;
                return (
                  <TableRow key={p.id}>
                    <TableCell className="font-medium">{p.name}</TableCell>
                    <TableCell className="font-mono text-xs">{p.sku || p.code || "—"}</TableCell>
                    <TableCell className="text-right">{money(cost)}</TableCell>
                    <TableCell className="text-right font-semibold">{stock}</TableCell>
                    <TableCell className="text-right font-bold">{money(val)}</TableCell>
                    <TableCell className="text-right no-print">
                      <RowPrintBtn
                        onClick={() =>
                          printEntryVoucher(
                            {
                              id: p.id,
                              entryType: "Inventory Item",
                              reference: p.sku || p.code || `SKU-${String(p.id).slice(0, 5)}`,
                              date: new Date().toISOString().slice(0, 10),
                              party: p.name,
                              description: `Stock on hand: ${stock} units @ ${money(cost)}`,
                              status: stock > 0 ? "IN STOCK" : "OUT OF STOCK",
                              amount: val,
                              balanceSheetImpact: [
                                { account: "Inventory Asset", effect: "Debit", amount: val, statement: "Balance Sheet" },
                              ],
                            },
                            company
                          )
                        }
                      />
                    </TableCell>
                  </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>
      </div>
    );
  }

  // 9. Payment Advice & Payroll Breakup
  if (reportId === "payment-advice" || reportId === "payroll-breakup") {
    return (
      <div className="space-y-4">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Employee Name</TableHead>
              <TableHead>Department</TableHead>
              <TableHead>Bank / Account #</TableHead>
              <TableHead className="text-right">Basic</TableHead>
              <TableHead className="text-right">Allowances</TableHead>
              <TableHead className="text-right">Deductions</TableHead>
              <TableHead className="text-right">Net Payable</TableHead>
              <TableHead className="text-right no-print">Print</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {employees.length === 0 ? (
              <TableRow><TableCell colSpan={8} className="text-center py-6 text-muted-foreground">No employees found. Add employees in the Employees module.</TableCell></TableRow>
            ) : (
              employees.map((e: any) => {
                const basic = Number(e.basic_salary || 0);
                const allow = Number(e.allowances || 0);
                const ded = Number(e.deductions || 0);
                const net = Math.max(0, basic + allow - ded);
                const empName = `${e.first_name || ""} ${e.last_name || e.name || ""}`.trim();
                return (
                  <TableRow key={e.id}>
                    <TableCell className="font-medium">{empName}</TableCell>
                    <TableCell>{e.department || "General"}</TableCell>
                    <TableCell className="text-xs font-mono">{e.bank_name || "Bank"} · {e.account_number || "—"}</TableCell>
                    <TableCell className="text-right">{money(basic)}</TableCell>
                    <TableCell className="text-right text-emerald-700">+{money(allow)}</TableCell>
                    <TableCell className="text-right text-red-600">-{money(ded)}</TableCell>
                    <TableCell className="text-right font-bold text-emerald-700">{money(net)}</TableCell>
                    <TableCell className="text-right no-print">
                      <RowPrintBtn
                        onClick={() =>
                          printEntryVoucher(
                            {
                              id: e.id,
                              entryType: "Payroll",
                              reference: `PAY-${String(e.id).slice(0, 6).toUpperCase()}`,
                              date: new Date().toISOString().slice(0, 10),
                              party: empName,
                              description: `Department: ${e.department || "General"} | Bank: ${e.bank_name || "-"} (${e.account_number || "-"})`,
                              status: "PAYABLE",
                              amount: net,
                              lines: [
                                { description: "Basic Salary", quantity: 1, unit_price: basic, amount: basic },
                                { description: "Allowances", quantity: 1, unit_price: allow, amount: allow },
                                { description: "Deductions (Tax / Pension)", quantity: 1, unit_price: -ded, amount: -ded },
                              ],
                              balanceSheetImpact: [
                                { account: "Payroll & Salaries Expense", effect: "Debit", amount: net, statement: "Income Statement" },
                                { account: "Cash / Bank", effect: "Credit", amount: net, statement: "Balance Sheet" },
                              ],
                            },
                            company
                          )
                        }
                      />
                    </TableCell>
                  </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>
      </div>
    );
  }

  // 10. Cash & Bank Book (includes Bank Account opening balances + all cash/bank inflows & outflows)
  if (reportId === "cash-book") {
    const bankOpeningRows = (bankAccounts || [])
      .filter((ba: any) => Number(ba.opening_balance || 0) > 0)
      .map((ba: any) => {
        const bankTitle = (ba.bank_name || ba.name || "Bank Account").trim();
        const accTitle = (ba.account_name || "").trim();
        const fullName = accTitle && accTitle.toLowerCase() !== bankTitle.toLowerCase()
          ? `${bankTitle} — ${accTitle}`
          : bankTitle;
        return {
          id: `ba-ob-${ba.id}`,
          occurred_on: (ba.created_at || "").slice(0, 10),
          note: `${fullName} (${ba.account_number || ba.account_type || "Bank"}) — Opening Balance`,
          counterparty: fullName,
          category: "Opening Balance",
          direction: "inflow",
          amount: Number(ba.opening_balance || 0),
          isOpeningBalance: true,
        };
      });

    const cashBookRows = [...bankOpeningRows, ...transactions].sort((a: any, b: any) =>
      String(b.occurred_on || "").localeCompare(String(a.occurred_on || ""))
    );

    const totalIn = cashBookRows.reduce((s: number, t: any) => s + (t.direction === "inflow" ? Number(t.amount || 0) : 0), 0);
    const totalOut = cashBookRows.reduce((s: number, t: any) => s + (t.direction !== "inflow" ? Number(t.amount || 0) : 0), 0);

    return (
      <div className="space-y-4">
        <div className="grid grid-cols-3 gap-3">
          <div className="p-3 bg-muted/30 rounded-lg">
            <span className="text-xs text-muted-foreground">Total Cash / Bank In</span>
            <p className="text-lg font-bold text-emerald-700">{money(totalIn)}</p>
          </div>
          <div className="p-3 bg-muted/30 rounded-lg">
            <span className="text-xs text-muted-foreground">Total Cash / Bank Out</span>
            <p className="text-lg font-bold text-red-600">{money(totalOut)}</p>
          </div>
          <div className="p-3 bg-emerald-50/60 border border-emerald-200 rounded-lg">
            <span className="text-xs text-emerald-800 font-semibold">Net Cash &amp; Bank Balance</span>
            <p className="text-lg font-bold text-emerald-700">{money(totalIn - totalOut)}</p>
          </div>
        </div>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Date</TableHead>
              <TableHead>Description / Ref</TableHead>
              <TableHead>Category</TableHead>
              <TableHead className="text-right">Cash In (₦)</TableHead>
              <TableHead className="text-right">Cash Out (₦)</TableHead>
              <TableHead className="text-right no-print">Print</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {cashBookRows.length === 0 ? (
              <TableRow><TableCell colSpan={6} className="text-center py-6 text-muted-foreground">No cash or bank transactions found</TableCell></TableRow>
            ) : (
              cashBookRows.map((t: any) => {
                const isIn = t.direction === "inflow";
                const amt = Number(t.amount || 0);
                const entryObj: PrintableEntry = {
                  id: t.id,
                  entryType: t.isOpeningBalance ? "Opening Balance" : "Cash / Bank Transaction",
                  reference: t.isOpeningBalance ? `OB-${String(t.id).slice(-6).toUpperCase()}` : `TX-${String(t.id).slice(0, 6).toUpperCase()}`,
                  date: t.occurred_on?.slice(0, 10) || "",
                  party: t.counterparty || t.category || "Transaction",
                  description: t.note || t.category,
                  status: t.isOpeningBalance ? "POSTED" : isIn ? "INFLOW" : "OUTFLOW",
                  amount: amt,
                  balanceSheetImpact: t.isOpeningBalance
                    ? [
                        { account: t.counterparty || "Bank", effect: "Debit", amount: amt, statement: "Balance Sheet" },
                        { account: "Opening Balance Equity (3000)", effect: "Credit", amount: amt, statement: "Balance Sheet" },
                      ]
                    : isIn
                    ? [
                        { account: "Cash / Bank", effect: "Debit", amount: amt, statement: "Balance Sheet" },
                        { account: t.category || "Revenue / Equity", effect: "Credit", amount: amt, statement: "Balance Sheet" },
                      ]
                    : [
                        { account: t.category || "Expense", effect: "Debit", amount: amt, statement: "Income Statement" },
                        { account: "Cash / Bank", effect: "Credit", amount: amt, statement: "Balance Sheet" },
                      ],
                };
                return (
                  <TableRow
                    key={t.id}
                    className="cursor-pointer hover:bg-muted/40"
                    onClick={() => onSelectEntry(entryObj)}
                  >
                    <TableCell className="text-xs">{t.occurred_on?.slice(0, 10)}</TableCell>
                    <TableCell className="text-sm">{t.note || t.counterparty || "Transaction"}</TableCell>
                    <TableCell className="text-xs text-muted-foreground">{t.category}</TableCell>
                    <TableCell className="text-right text-emerald-700 font-semibold">{isIn ? money(amt) : ""}</TableCell>
                    <TableCell className="text-right text-red-600 font-semibold">{!isIn ? money(amt) : ""}</TableCell>
                    <TableCell className="text-right no-print">
                      <RowPrintBtn
                        onView={() => onSelectEntry(entryObj)}
                        onClick={() => printEntryVoucher(entryObj, company)}
                      />
                    </TableCell>
                  </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>
      </div>
    );
  }

  return <div>Report view not configured</div>;
}
