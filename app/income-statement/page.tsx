"use client";

import { useState, Fragment } from "react";
import { useQuery } from "@tanstack/react-query";
import { getFinancialStatements } from "@/lib/ledger.functions";
import { AppShell } from "@/components/AppShell";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { formatMoney } from "@/lib/accounting";
import { LineChart, Printer, Columns, Rows, ChevronDown, ChevronRight, Eye, ListTree } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";

export default function IncomeStatementPage() {
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [layout, setLayout] = useState<"horizontal" | "vertical">("horizontal");
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});
  const [selectedAccount, setSelectedAccount] = useState<any>(null);

  const { data, isLoading } = useQuery({
    queryKey: ["financial-statements", startDate, endDate],
    queryFn: async () => {
      const res = await getFinancialStatements({
        data: { startDate: startDate || undefined, endDate: endDate || undefined },
      });
      return res;
    },
  });

  const incStmt = data?.incomeStatement;
  const revenues = incStmt?.details?.filter((d: any) => d.type === "REVENUE") || [];
  const expenses =
    incStmt?.details?.filter((d: any) => d.type === "EXPENSE" && !(d.subType || "").includes("Cost of Goods")) || [];
  const cogs =
    incStmt?.details?.filter((d: any) => d.type === "EXPENSE" && (d.subType || "").includes("Cost of Goods")) || [];

  const totalRevenue = Number(incStmt?.revenue || 0);
  const totalExpenses = Number(incStmt?.cogs || 0) + Number(incStmt?.expenses || 0);
  const netProfit = Number(incStmt?.netProfit ?? totalRevenue - totalExpenses);
  const isProfit = netProfit >= 0;
  const netLoss = isProfit ? 0 : Math.abs(netProfit);
  const tAccountTotal = Math.max(totalRevenue, totalExpenses);
  const profitMargin = totalRevenue > 0 ? ((netProfit / totalRevenue) * 100).toFixed(1) : "0.0";

  const allItems = [...cogs, ...expenses, ...revenues];
  const allExpanded =
    allItems.length > 0 &&
    allItems.every((item: any, idx: number) => expandedIds[item.id || `${item.type}-${item.name}-${idx}`]);

  const toggleExpand = (key: string) => {
    setExpandedIds((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const toggleExpandAll = () => {
    if (allExpanded) {
      setExpandedIds({});
    } else {
      const next: Record<string, boolean> = {};
      allItems.forEach((item: any, idx: number) => {
        next[item.id || `${item.type}-${item.name}-${idx}`] = true;
      });
      setExpandedIds(next);
    }
  };

  const renderTAccountRow = (
    item: any,
    keyId: string,
    shareBase: number,
    isExpenseSide: boolean,
    tag?: string
  ) => {
    const entries = item.entries || [];
    const isExpanded = !!expandedIds[keyId];
    const pct = shareBase > 0 ? ((Math.abs(Number(item.balance || 0)) / shareBase) * 100).toFixed(1) : "0.0";

    return (
      <Fragment key={keyId}>
        <TableRow
          className="cursor-pointer hover:bg-muted/40 transition-colors"
          onClick={() => toggleExpand(keyId)}
        >
          <TableCell>
            <div className="flex items-start gap-2">
              <span className="mt-0.5 text-muted-foreground print:hidden">
                {isExpanded ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
              </span>
              <div>
                <div className="font-semibold text-sm text-foreground flex flex-wrap items-center gap-1.5">
                  {item.code && (
                    <span className="font-mono text-[11px] px-1.5 py-0.5 rounded bg-muted text-muted-foreground">
                      {item.code}
                    </span>
                  )}
                  <span>{item.name}</span>
                  {tag && <span className="text-[11px] text-muted-foreground font-normal">({tag})</span>}
                </div>
                <div className="text-[11px] text-muted-foreground mt-0.5">
                  {item.subType || (isExpenseSide ? "Operating Expense" : "Operating Revenue")} &nbsp;·&nbsp;{" "}
                  {entries.length} {entries.length === 1 ? "entry" : "entries"} &nbsp;·&nbsp; {pct}%
                </div>
              </div>
            </div>
          </TableCell>
          <TableCell className="text-right font-mono font-semibold text-sm whitespace-nowrap">
            {formatMoney(item.balance, "NGN")}
          </TableCell>
          <TableCell className="w-8 text-right print:hidden" onClick={(e) => e.stopPropagation()}>
            <Button
              size="icon"
              variant="ghost"
              className="h-7 w-7"
              title="View full account transactions"
              onClick={() => setSelectedAccount(item)}
            >
              <Eye className="h-3.5 w-3.5" />
            </Button>
          </TableCell>
        </TableRow>

        {isExpanded && (
          <TableRow className="bg-muted/20 hover:bg-muted/20">
            <TableCell colSpan={3} className="p-0">
              <div className="px-4 py-2.5 border-y border-dashed border-border/80 bg-muted/15">
                {entries.length === 0 ? (
                  <p className="text-xs text-muted-foreground italic py-1">No itemized entries available.</p>
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow className="text-[10px] uppercase tracking-wider bg-background/70">
                        <TableHead className="h-7 px-2">Date</TableHead>
                        <TableHead className="h-7 px-2">Source / Ref</TableHead>
                        <TableHead className="h-7 px-2">Details</TableHead>
                        <TableHead className="h-7 px-2 text-right">Amount</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {entries.map((en: any, idx: number) => {
                        const amt = isExpenseSide
                          ? Number(en.debit || 0) - Number(en.credit || 0)
                          : Number(en.credit || 0) - Number(en.debit || 0);
                        return (
                          <TableRow key={idx} className="text-xs">
                            <TableCell className="py-1.5 px-2 whitespace-nowrap">{en.date || "-"}</TableCell>
                            <TableCell className="py-1.5 px-2">
                              <div className="font-medium">{en.source}</div>
                              {en.reference && (
                                <div className="font-mono text-[10px] text-muted-foreground">{en.reference}</div>
                              )}
                            </TableCell>
                            <TableCell className="py-1.5 px-2 text-muted-foreground">{en.description || "-"}</TableCell>
                            <TableCell className="py-1.5 px-2 text-right font-mono font-medium whitespace-nowrap">
                              {formatMoney(Math.abs(amt), "NGN")}
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                )}
              </div>
            </TableCell>
          </TableRow>
        )}
      </Fragment>
    );
  };

  return (
    <AppShell
      title="Profit and Loss (Income Statement)"
      subtitle="Detailed revenue, cost of goods sold, operating expenses, and net profit/loss — click any account to view underlying transactions."
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex rounded-md border border-input p-0.5 bg-background">
            <Button
              variant={layout === "horizontal" ? "secondary" : "ghost"}
              size="sm"
              className="h-8 text-xs gap-1.5"
              onClick={() => setLayout("horizontal")}
            >
              <Columns className="h-3.5 w-3.5" />
              Horizontal (T-Format)
            </Button>
            <Button
              variant={layout === "vertical" ? "secondary" : "ghost"}
              size="sm"
              className="h-8 text-xs gap-1.5"
              onClick={() => setLayout("vertical")}
            >
              <Rows className="h-3.5 w-3.5" />
              Vertical
            </Button>
          </div>
          {allItems.length > 0 && (
            <Button variant="outline" size="sm" onClick={toggleExpandAll} className="gap-1.5 text-xs print:hidden">
              <ListTree className="h-3.5 w-3.5" />
              {allExpanded ? "Collapse Details" : "Expand All Details"}
            </Button>
          )}
          <Button variant="outline" size="sm" onClick={() => window.print()}>
            <Printer className="mr-2 h-4 w-4" />
            Print
          </Button>
        </div>
      }
    >
      <Card className="mb-6 print:hidden">
        <CardContent className="pt-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-end max-w-xl">
            <div className="space-y-2">
              <Label>Start Date (Optional)</Label>
              <Input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label>End Date (Optional)</Label>
              <Input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Summary Strip */}
      {!isLoading && incStmt && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mt-4">
          <Card className="border-border shadow-sm">
            <CardContent className="p-4">
              <div className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Total Revenue</div>
              <div className="text-2xl font-bold font-mono text-emerald-700 mt-1">{formatMoney(totalRevenue, "NGN")}</div>
              <div className="text-[11px] text-muted-foreground mt-1">
                {revenues.length} revenue {revenues.length === 1 ? "account" : "accounts"}
              </div>
            </CardContent>
          </Card>
          <Card className="border-border shadow-sm">
            <CardContent className="p-4">
              <div className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Total Expenses &amp; COGS</div>
              <div className="text-2xl font-bold font-mono text-rose-700 mt-1">{formatMoney(totalExpenses, "NGN")}</div>
              <div className="text-[11px] text-muted-foreground mt-1">
                {cogs.length + expenses.length} expense {cogs.length + expenses.length === 1 ? "account" : "accounts"}
              </div>
            </CardContent>
          </Card>
          <Card className={`border shadow-sm ${isProfit ? "bg-emerald-50/50 border-emerald-200" : "bg-rose-50/50 border-rose-200"}`}>
            <CardContent className="p-4">
              <div className={`text-xs font-semibold uppercase tracking-wider ${isProfit ? "text-emerald-800" : "text-rose-800"}`}>
                {isProfit ? "Net Profit" : "Net Loss"}
              </div>
              <div className={`text-2xl font-bold font-mono mt-1 ${isProfit ? "text-emerald-700" : "text-rose-700"}`}>
                {formatMoney(isProfit ? netProfit : netLoss, "NGN")}
              </div>
              <div className="text-[11px] text-muted-foreground mt-1">
                {totalRevenue > 0 ? `Net Margin: ${profitMargin}%` : isProfit ? "Break-even" : "Expenses exceed revenue"}
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      <Card className="shadow-sm border-border w-full mt-6">
        <CardHeader className="flex flex-row items-center justify-between border-b pb-4">
          <div>
            <CardTitle className="text-xl font-display">
              Profit and Loss ({layout === "horizontal" ? "Horizontal T-Format" : "Vertical Format"})
            </CardTitle>
            <p className="text-xs text-muted-foreground mt-1">
              Click any expense or revenue line to expand itemized entries, or click &ldquo;Expand All Details&rdquo; above.
            </p>
          </div>
          <div className="text-sm text-muted-foreground font-medium">
            {startDate || endDate ? `${startDate || "Beginning"} - ${endDate || "Present"}` : "All Time"}
          </div>
        </CardHeader>
        <CardContent className="p-0">
          {isLoading ? (
            <div className="flex h-32 items-center justify-center">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
            </div>
          ) : !incStmt ? (
            <div className="flex flex-col items-center justify-center py-16 text-center">
              <div className="relative mb-6">
                <div className="absolute inset-0 -m-4 bg-muted/50 rounded-full animate-pulse-slow"></div>
                <div className="relative z-10 flex h-24 w-24 items-center justify-center rounded-full bg-background border shadow-sm">
                  <LineChart className="h-10 w-10 text-muted-foreground/50" />
                </div>
              </div>
              <h3 className="text-xl font-bold font-display">No statement data</h3>
              <p className="mt-2 text-muted-foreground max-w-[300px]">There are no financial records to display.</p>
            </div>
          ) : layout === "horizontal" ? (
            /* Horizontal (T-Format) Layout */
            <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x border-b">
              {/* Left Column: Dr. Expenses, COGS & Net Profit */}
              <div className="p-4 flex flex-col justify-between space-y-4">
                <div className="space-y-4">
                  <div className="bg-primary/5 p-2.5 rounded font-bold text-base text-primary flex justify-between items-center">
                    <span>Dr. Expenses &amp; COGS</span>
                    <span className="text-xs font-normal text-muted-foreground">Debit side</span>
                  </div>
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Expense Account &amp; Details</TableHead>
                        <TableHead className="text-right">Amount (₦)</TableHead>
                        <TableHead className="w-8 print:hidden" />
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {cogs.map((item: any, i: number) =>
                        renderTAccountRow(item, item.id || `EXPENSE-${item.name}-${i}`, totalExpenses, true, "COGS")
                      )}
                      {expenses.map((item: any, i: number) =>
                        renderTAccountRow(item, item.id || `EXPENSE-${item.name}-${cogs.length + i}`, totalExpenses, true)
                      )}
                      {cogs.length === 0 && expenses.length === 0 && (
                        <TableRow>
                          <TableCell colSpan={3} className="text-muted-foreground text-center py-6">
                            No expenses recorded
                          </TableCell>
                        </TableRow>
                      )}
                      <TableRow className="bg-muted/30 font-semibold border-t">
                        <TableCell>Subtotal — Total Expenses</TableCell>
                        <TableCell className="text-right font-mono text-rose-700">
                          {formatMoney(totalExpenses, "NGN")}
                        </TableCell>
                        <TableCell className="print:hidden" />
                      </TableRow>
                      {isProfit && netProfit > 0 && (
                        <TableRow className="bg-emerald-50/70 font-bold">
                          <TableCell className="text-emerald-800">Net Profit (Transferred to Balance Sheet)</TableCell>
                          <TableCell className="text-right font-mono text-emerald-700">
                            {formatMoney(netProfit, "NGN")}
                          </TableCell>
                          <TableCell className="print:hidden" />
                        </TableRow>
                      )}
                    </TableBody>
                  </Table>
                </div>
                <div className="flex justify-between items-center rounded bg-muted/60 px-3 py-2.5 font-bold border-t-2 border-b-4 border-double border-foreground/30">
                  <span>Total (Dr.)</span>
                  <span className="font-mono text-base">{formatMoney(tAccountTotal, "NGN")}</span>
                </div>
              </div>

              {/* Right Column: Cr. Revenues, Income & Net Loss */}
              <div className="p-4 flex flex-col justify-between space-y-4">
                <div className="space-y-4">
                  <div className="bg-primary/5 p-2.5 rounded font-bold text-base text-primary flex justify-between items-center">
                    <span>Cr. Revenues &amp; Loss</span>
                    <span className="text-xs font-normal text-muted-foreground">Credit side</span>
                  </div>
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Revenue Account &amp; Details</TableHead>
                        <TableHead className="text-right">Amount (₦)</TableHead>
                        <TableHead className="w-8 print:hidden" />
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {revenues.map((item: any, i: number) =>
                        renderTAccountRow(item, item.id || `REVENUE-${item.name}-${i}`, totalRevenue, false)
                      )}
                      {revenues.length === 0 && (
                        <TableRow>
                          <TableCell colSpan={3} className="text-muted-foreground text-center py-6">
                            No revenues recorded
                          </TableCell>
                        </TableRow>
                      )}
                      <TableRow className="bg-muted/30 font-semibold border-t">
                        <TableCell>Subtotal — Total Revenue</TableCell>
                        <TableCell className="text-right font-mono text-emerald-700">
                          {formatMoney(totalRevenue, "NGN")}
                        </TableCell>
                        <TableCell className="print:hidden" />
                      </TableRow>
                      {!isProfit && netLoss > 0 && (
                        <TableRow className="bg-rose-50/70 font-bold">
                          <TableCell className="text-rose-800">Net Loss (Transferred to Balance Sheet)</TableCell>
                          <TableCell className="text-right font-mono text-rose-700">
                            {formatMoney(netLoss, "NGN")}
                          </TableCell>
                          <TableCell className="print:hidden" />
                        </TableRow>
                      )}
                    </TableBody>
                  </Table>
                </div>
                <div className="flex justify-between items-center rounded bg-muted/60 px-3 py-2.5 font-bold border-t-2 border-b-4 border-double border-foreground/30">
                  <span>Total (Cr.)</span>
                  <span className="font-mono text-base">{formatMoney(tAccountTotal, "NGN")}</span>
                </div>
              </div>
            </div>
          ) : (
            /* Vertical Layout */
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-[65%]">Account &amp; Details</TableHead>
                  <TableHead className="text-right">Amount</TableHead>
                  <TableHead className="w-10 print:hidden" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {/* Revenue Section */}
                <TableRow className="bg-primary/5">
                  <TableCell colSpan={3} className="font-bold text-lg text-primary">Revenue</TableCell>
                </TableRow>
                {revenues.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={3} className="text-muted-foreground text-center text-sm py-4">No revenues recorded</TableCell>
                  </TableRow>
                )}
                {revenues.map((item: any, i: number) =>
                  renderTAccountRow(item, item.id || `REVENUE-${item.name}-${i}`, totalRevenue, false)
                )}
                <TableRow className="bg-muted/30">
                  <TableCell className="font-bold text-right pr-6">Total Revenue</TableCell>
                  <TableCell className="text-right font-bold font-mono">{formatMoney(incStmt.revenue, "NGN")}</TableCell>
                  <TableCell className="print:hidden" />
                </TableRow>

                {/* Cost of Goods Sold */}
                {cogs.length > 0 && (
                  <>
                    <TableRow className="bg-primary/5 mt-4">
                      <TableCell colSpan={3} className="font-bold text-lg text-primary">Cost of Goods Sold</TableCell>
                    </TableRow>
                    {cogs.map((item: any, i: number) =>
                      renderTAccountRow(item, item.id || `EXPENSE-${item.name}-${i}`, totalExpenses, true, "COGS")
                    )}
                    <TableRow className="bg-muted/30">
                      <TableCell className="font-bold text-right pr-6">Total Cost of Goods Sold</TableCell>
                      <TableCell className="text-right font-bold font-mono">{formatMoney(incStmt.cogs, "NGN")}</TableCell>
                      <TableCell className="print:hidden" />
                    </TableRow>

                    <TableRow className="bg-muted/50 font-bold border-y">
                      <TableCell className="text-lg">Gross Profit</TableCell>
                      <TableCell className="text-right text-lg font-mono">{formatMoney(incStmt.grossProfit, "NGN")}</TableCell>
                      <TableCell className="print:hidden" />
                    </TableRow>
                  </>
                )}

                {/* Expenses Section */}
                <TableRow className="bg-primary/5 mt-4">
                  <TableCell colSpan={3} className="font-bold text-lg text-primary">Operating Expenses</TableCell>
                </TableRow>
                {expenses.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={3} className="text-muted-foreground text-center text-sm py-4">No expenses recorded</TableCell>
                  </TableRow>
                )}
                {expenses.map((item: any, i: number) =>
                  renderTAccountRow(item, item.id || `EXPENSE-${item.name}-${cogs.length + i}`, totalExpenses, true)
                )}
                <TableRow className="bg-muted/30">
                  <TableCell className="font-bold text-right pr-6">Total Operating Expenses</TableCell>
                  <TableCell className="text-right font-bold font-mono">{formatMoney(incStmt.expenses, "NGN")}</TableCell>
                  <TableCell className="print:hidden" />
                </TableRow>

                {/* Net Income / Loss */}
                <TableRow className={`font-bold border-t-2 ${isProfit ? "bg-emerald-50/60" : "bg-rose-50/60"}`}>
                  <TableCell className="text-lg">{isProfit ? "Net Profit" : "Net Loss"}</TableCell>
                  <TableCell className={`text-right font-bold text-lg font-mono ${isProfit ? "text-emerald-700" : "text-rose-700"}`}>
                    {formatMoney(isProfit ? netProfit : netLoss, "NGN")}
                  </TableCell>
                  <TableCell className="print:hidden" />
                </TableRow>
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {/* Account Transactions Detail Modal */}
      {selectedAccount && (
        <Dialog open={!!selectedAccount} onOpenChange={(open) => !open && setSelectedAccount(null)}>
          <DialogContent className="max-w-3xl max-h-[85vh] overflow-y-auto">
            <DialogHeader className="border-b pb-3 pr-8">
              <div className="flex items-center gap-2 mb-1">
                {selectedAccount.code && (
                  <span className="font-mono text-xs px-2 py-0.5 rounded bg-muted font-semibold">
                    {selectedAccount.code}
                  </span>
                )}
                <span
                  className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-semibold ${
                    selectedAccount.type === "REVENUE"
                      ? "bg-blue-100 text-blue-800 border-blue-200"
                      : "bg-rose-100 text-rose-800 border-rose-200"
                  }`}
                >
                  {selectedAccount.type}
                </span>
                {selectedAccount.subType && (
                  <span className="text-xs text-muted-foreground">{selectedAccount.subType}</span>
                )}
              </div>
              <DialogTitle className="text-xl font-bold">{selectedAccount.name} — P&amp;L Breakdown</DialogTitle>
            </DialogHeader>

            <div className="space-y-4 pt-2">
              <div className="grid grid-cols-3 gap-3">
                <div className="rounded-lg border bg-muted/30 p-3">
                  <div className="text-[11px] uppercase tracking-wider text-muted-foreground font-semibold">Entries</div>
                  <div className="text-lg font-bold font-mono mt-0.5">{(selectedAccount.entries || []).length}</div>
                </div>
                <div className="rounded-lg border bg-muted/30 p-3">
                  <div className="text-[11px] uppercase tracking-wider text-muted-foreground font-semibold">
                    Gross Dr / Cr
                  </div>
                  <div className="text-xs font-mono mt-1">
                    Dr: {formatMoney(selectedAccount.grossDebit || 0, "NGN")}
                    <br />
                    Cr: {formatMoney(selectedAccount.grossCredit || 0, "NGN")}
                  </div>
                </div>
                <div className="rounded-lg border bg-emerald-50/60 border-emerald-200 p-3">
                  <div className="text-[11px] uppercase tracking-wider text-emerald-800 font-semibold">Net P&amp;L Total</div>
                  <div className="text-lg font-bold font-mono text-emerald-700 mt-0.5">
                    {formatMoney(selectedAccount.balance || 0, "NGN")}
                  </div>
                </div>
              </div>

              <div className="rounded-lg border overflow-hidden">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Date</TableHead>
                      <TableHead>Source</TableHead>
                      <TableHead>Ref #</TableHead>
                      <TableHead>Description</TableHead>
                      <TableHead className="text-right">Debit</TableHead>
                      <TableHead className="text-right">Credit</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {(selectedAccount.entries || []).length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={6} className="text-center py-6 text-muted-foreground">
                          No entries found for this account.
                        </TableCell>
                      </TableRow>
                    ) : (
                      (selectedAccount.entries || []).map((en: any, idx: number) => (
                        <TableRow key={idx}>
                          <TableCell className="text-xs whitespace-nowrap">{en.date || "-"}</TableCell>
                          <TableCell className="text-xs font-medium">{en.source}</TableCell>
                          <TableCell className="font-mono text-xs text-muted-foreground">{en.reference || "-"}</TableCell>
                          <TableCell className="text-xs">{en.description || "-"}</TableCell>
                          <TableCell className="text-right font-mono text-xs">
                            {en.debit > 0 ? formatMoney(en.debit, "NGN") : "-"}
                          </TableCell>
                          <TableCell className="text-right font-mono text-xs">
                            {en.credit > 0 ? formatMoney(en.credit, "NGN") : "-"}
                          </TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t">
                <Button variant="outline" onClick={() => setSelectedAccount(null)}>
                  Close
                </Button>
                <Button variant="outline" onClick={() => window.print()} className="gap-1.5">
                  <Printer className="h-4 w-4" />
                  Print
                </Button>
              </div>
            </div>
          </DialogContent>
        </Dialog>
      )}
    </AppShell>
  );
}
