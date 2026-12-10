"use client";

import { useState, useEffect, Fragment } from "react";
import { useQuery } from "@tanstack/react-query";
import { getTrialBalance } from "@/lib/ledger.functions";
import { AppShell } from "@/components/AppShell";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableFooter } from "@/components/ui/table";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { formatMoney } from "@/lib/accounting";
import { Scale, Printer, CheckCircle2, AlertTriangle, Search, ChevronDown, ChevronRight, Eye, ListTree } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export default function TrialBalancePage() {
  const [mounted, setMounted] = useState(false);
  const [search, setSearch] = useState("");
  const [viewMode, setViewMode] = useState<"net" | "gross">("net");
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});
  const [selectedAccount, setSelectedAccount] = useState<any>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  const { data, isLoading } = useQuery({
    queryKey: ["trial-balance"],
    queryFn: async () => {
      const res = await getTrialBalance();
      return res;
    },
  });

  const balances = data?.balances || [];
  const filtered = balances.filter((b: any) => {
    const q = search.toLowerCase();
    return (
      (b.name || "").toLowerCase().includes(q) ||
      (b.type || "").toLowerCase().includes(q) ||
      (b.sub_type || "").toLowerCase().includes(q) ||
      (b.code || "").toLowerCase().includes(q)
    );
  });

  const totalDebit = viewMode === "net"
    ? (data?.totalDebit || 0)
    : filtered.reduce((s: number, b: any) => s + (b.grossDebit || b.debit || 0), 0);

  const totalCredit = viewMode === "net"
    ? (data?.totalCredit || 0)
    : filtered.reduce((s: number, b: any) => s + (b.grossCredit || b.credit || 0), 0);

  const difference = Math.abs(totalDebit - totalCredit);
  const isBalanced = difference < 0.01;

  const allExpanded = filtered.length > 0 && filtered.every((b: any, i: number) => expandedIds[b.id || b.name || String(i)]);

  const toggleExpand = (key: string) => {
    setExpandedIds((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const toggleExpandAll = () => {
    if (allExpanded) {
      setExpandedIds({});
    } else {
      const next: Record<string, boolean> = {};
      filtered.forEach((b: any, i: number) => {
        next[b.id || b.name || String(i)] = true;
      });
      setExpandedIds(next);
    }
  };

  const getTypeBadgeClass = (type: string) => {
    switch (type) {
      case "ASSET":
        return "bg-emerald-100 text-emerald-800 border-emerald-200";
      case "LIABILITY":
        return "bg-amber-100 text-amber-800 border-amber-200";
      case "EQUITY":
        return "bg-purple-100 text-purple-800 border-purple-200";
      case "REVENUE":
        return "bg-blue-100 text-blue-800 border-blue-200";
      case "EXPENSE":
        return "bg-rose-100 text-rose-800 border-rose-200";
      default:
        return "bg-muted text-muted-foreground";
    }
  };

  return (
    <AppShell
      title="Trial Balance"
      subtitle="Detailed debit and credit breakdown for every account — click any account to inspect its underlying transactions."
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex rounded-md border border-input bg-background p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setViewMode("net")}
              className={`rounded px-2.5 py-1 font-medium transition-colors ${
                viewMode === "net" ? "bg-[#0B3D2B] text-white" : "text-muted-foreground hover:text-foreground"
              }`}
            >
              Net Balances
            </button>
            <button
              type="button"
              onClick={() => setViewMode("gross")}
              className={`rounded px-2.5 py-1 font-medium transition-colors ${
                viewMode === "gross" ? "bg-[#0B3D2B] text-white" : "text-muted-foreground hover:text-foreground"
              }`}
            >
              Gross Totals
            </button>
          </div>
          {filtered.length > 0 && (
            <Button variant="outline" size="sm" onClick={toggleExpandAll} className="gap-1.5 text-xs print:hidden">
              <ListTree className="h-3.5 w-3.5" />
              {allExpanded ? "Collapse Details" : "Expand All Details"}
            </Button>
          )}
          <Button variant="outline" size="sm" onClick={() => window.print()} className="gap-1.5">
            <Printer className="h-4 w-4" />
            Print
          </Button>
        </div>
      }
    >
      {/* Verification Status Banner */}
      {!isLoading && balances.length > 0 && (
        <div
          className={`mt-4 rounded-lg border p-4 flex items-center justify-between ${
            isBalanced
              ? "bg-emerald-50 border-emerald-200 text-emerald-900"
              : "bg-amber-50 border-amber-200 text-amber-900"
          }`}
        >
          <div className="flex items-center gap-3">
            {isBalanced ? (
              <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0" />
            ) : (
              <AlertTriangle className="h-5 w-5 text-amber-600 shrink-0" />
            )}
            <div>
              <p className="font-semibold text-sm">
                {isBalanced
                  ? "Trial Balance is Perfectly in Balance"
                  : `Trial Balance Out of Balance by ${formatMoney(difference, "NGN")}`}
              </p>
              <p className="text-xs text-muted-foreground mt-0.5">
                {balances.length} Active Accounts &nbsp;|&nbsp; Total Debits:{" "}
                <strong className="text-foreground">{formatMoney(totalDebit, "NGN")}</strong> &nbsp;|&nbsp; Total Credits:{" "}
                <strong className="text-foreground">{formatMoney(totalCredit, "NGN")}</strong>
              </p>
            </div>
          </div>
          <div className="hidden sm:flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1 rounded-full bg-white/80 border">
            <Scale className="h-3.5 w-3.5" />
            <span>{isBalanced ? "Balanced (0.00 Diff)" : `Diff: ${formatMoney(difference, "NGN")}`}</span>
          </div>
        </div>
      )}

      {/* Main Report Card */}
      <Card className="shadow-sm border-border w-full mt-4">
        <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b pb-4">
          <div>
            <CardTitle className="text-xl font-display">Detailed Trial Balance Report</CardTitle>
            <p className="text-xs text-muted-foreground mt-1">
              Click any account row to expand its posted entries or view its full account ledger breakdown.
            </p>
          </div>
          <div className="flex items-center gap-3">
            <div className="relative w-48 sm:w-64 print:hidden">
              <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Search account, code, or type..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="h-9 pl-8 text-sm"
              />
            </div>
            <div
              className="text-xs font-medium text-muted-foreground bg-muted px-2.5 py-1.5 rounded shrink-0"
              suppressHydrationWarning
            >
              {mounted ? `As of ${new Date().toLocaleDateString()}` : "As of today"}
            </div>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          {isLoading ? (
            <div className="flex h-32 items-center justify-center">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
            </div>
          ) : !balances || balances.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 text-center">
              <div className="relative mb-6">
                <div className="absolute inset-0 -m-4 bg-muted/50 rounded-full animate-pulse-slow"></div>
                <div className="relative z-10 flex h-24 w-24 items-center justify-center rounded-full bg-background border shadow-sm">
                  <Scale className="h-10 w-10 text-muted-foreground/50" />
                </div>
              </div>
              <h3 className="text-xl font-bold font-display">No balances found</h3>
              <p className="mt-2 text-muted-foreground max-w-[300px]">
                There are no transactions recorded to display a trial balance. Record sales, purchases, or journal entries to get started.
              </p>
            </div>
          ) : filtered.length === 0 ? (
            <div className="py-12 text-center text-sm text-muted-foreground">
              No accounts match &ldquo;{search}&rdquo;.
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-[38%]">Account &amp; Details</TableHead>
                  <TableHead className="w-[14%]">Category</TableHead>
                  <TableHead className="w-[10%] text-center">Entries</TableHead>
                  <TableHead className="w-[16%] text-right">Debit</TableHead>
                  <TableHead className="w-[16%] text-right">Credit</TableHead>
                  <TableHead className="w-[6%] text-right print:hidden">View</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map((b: any, i: number) => {
                  const rowKey = b.id || b.name || String(i);
                  const debit = viewMode === "net" ? b.debit : (b.grossDebit || b.debit || 0);
                  const credit = viewMode === "net" ? b.credit : (b.grossCredit || b.credit || 0);
                  const entries = b.entries || [];
                  const isExpanded = !!expandedIds[rowKey];

                  return (
                    <Fragment key={rowKey}>
                      <TableRow
                        className="cursor-pointer hover:bg-muted/40 transition-colors"
                        onClick={() => toggleExpand(rowKey)}
                      >
                        <TableCell>
                          <div className="flex items-start gap-2">
                            <span className="mt-0.5 text-muted-foreground print:hidden">
                              {isExpanded ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                            </span>
                            <div>
                              <div className="font-semibold text-foreground flex items-center gap-2">
                                {b.code && (
                                  <span className="font-mono text-xs px-1.5 py-0.5 rounded bg-muted text-muted-foreground">
                                    {b.code}
                                  </span>
                                )}
                                <span>{b.name}</span>
                              </div>
                              <div className="text-[11px] text-muted-foreground mt-0.5">
                                {b.sub_type || b.type} &nbsp;·&nbsp; Gross Dr: {formatMoney(b.grossDebit || 0, "NGN")} / Cr: {formatMoney(b.grossCredit || 0, "NGN")}
                              </div>
                            </div>
                          </div>
                        </TableCell>
                        <TableCell>
                          <span
                            className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-semibold ${getTypeBadgeClass(
                              b.type
                            )}`}
                          >
                            {b.type || "GENERAL"}
                          </span>
                        </TableCell>
                        <TableCell className="text-center">
                          <span className="inline-flex items-center rounded-full bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground">
                            {entries.length}
                          </span>
                        </TableCell>
                        <TableCell className="text-right font-mono font-medium">
                          {debit > 0 ? formatMoney(debit, "NGN") : "-"}
                        </TableCell>
                        <TableCell className="text-right font-mono font-medium">
                          {credit > 0 ? formatMoney(credit, "NGN") : "-"}
                        </TableCell>
                        <TableCell className="text-right print:hidden" onClick={(e) => e.stopPropagation()}>
                          <Button
                            size="icon"
                            variant="ghost"
                            className="h-8 w-8"
                            title="View full account ledger"
                            onClick={() => setSelectedAccount(b)}
                          >
                            <Eye className="h-4 w-4" />
                          </Button>
                        </TableCell>
                      </TableRow>

                      {/* Inline Expanded Transaction Breakdown */}
                      {isExpanded && (
                        <TableRow className="bg-muted/20 hover:bg-muted/20">
                          <TableCell colSpan={6} className="p-0">
                            <div className="px-6 py-3 border-y border-dashed border-border/80 bg-muted/15">
                              {entries.length === 0 ? (
                                <p className="text-xs text-muted-foreground italic py-1">
                                  No itemized ledger entries available for this account.
                                </p>
                              ) : (
                                <Table>
                                  <TableHeader>
                                    <TableRow className="text-[11px] uppercase tracking-wider bg-background/70">
                                      <TableHead className="h-8">Date</TableHead>
                                      <TableHead className="h-8">Source</TableHead>
                                      <TableHead className="h-8">Ref #</TableHead>
                                      <TableHead className="h-8">Description</TableHead>
                                      <TableHead className="h-8 text-right">Debit</TableHead>
                                      <TableHead className="h-8 text-right">Credit</TableHead>
                                    </TableRow>
                                  </TableHeader>
                                  <TableBody>
                                    {entries.map((en: any, idx: number) => (
                                      <TableRow key={idx} className="text-xs">
                                        <TableCell className="py-1.5 whitespace-nowrap">{en.date || "-"}</TableCell>
                                        <TableCell className="py-1.5 font-medium">{en.source}</TableCell>
                                        <TableCell className="py-1.5 font-mono text-muted-foreground">{en.reference || "-"}</TableCell>
                                        <TableCell className="py-1.5">{en.description || "-"}</TableCell>
                                        <TableCell className="py-1.5 text-right font-mono">
                                          {en.debit > 0 ? formatMoney(en.debit, "NGN") : "-"}
                                        </TableCell>
                                        <TableCell className="py-1.5 text-right font-mono">
                                          {en.credit > 0 ? formatMoney(en.credit, "NGN") : "-"}
                                        </TableCell>
                                      </TableRow>
                                    ))}
                                  </TableBody>
                                </Table>
                              )}
                            </div>
                          </TableCell>
                        </TableRow>
                      )}
                    </Fragment>
                  );
                })}
              </TableBody>
              <TableFooter>
                <TableRow className="bg-muted/60 font-bold border-t-2 border-border">
                  <TableCell colSpan={3} className="text-foreground font-bold text-base">
                    Total
                  </TableCell>
                  <TableCell className="text-right font-bold text-foreground font-mono text-base">
                    {formatMoney(totalDebit, "NGN")}
                  </TableCell>
                  <TableCell className="text-right font-bold text-foreground font-mono text-base">
                    {formatMoney(totalCredit, "NGN")}
                  </TableCell>
                  <TableCell className="print:hidden" />
                </TableRow>
              </TableFooter>
            </Table>
          )}
        </CardContent>
      </Card>

      {/* Account Ledger Details Modal */}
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
                  className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-semibold ${getTypeBadgeClass(
                    selectedAccount.type
                  )}`}
                >
                  {selectedAccount.type}
                </span>
                {selectedAccount.sub_type && (
                  <span className="text-xs text-muted-foreground">{selectedAccount.sub_type}</span>
                )}
              </div>
              <DialogTitle className="text-xl font-bold">{selectedAccount.name} — Account Details</DialogTitle>
            </DialogHeader>

            <div className="space-y-4 pt-2">
              <div className="grid grid-cols-3 gap-3">
                <div className="rounded-lg border bg-muted/30 p-3">
                  <div className="text-[11px] uppercase tracking-wider text-muted-foreground font-semibold">Gross Debits</div>
                  <div className="text-lg font-bold font-mono mt-0.5">{formatMoney(selectedAccount.grossDebit || 0, "NGN")}</div>
                </div>
                <div className="rounded-lg border bg-muted/30 p-3">
                  <div className="text-[11px] uppercase tracking-wider text-muted-foreground font-semibold">Gross Credits</div>
                  <div className="text-lg font-bold font-mono mt-0.5">{formatMoney(selectedAccount.grossCredit || 0, "NGN")}</div>
                </div>
                <div className="rounded-lg border bg-emerald-50/60 border-emerald-200 p-3">
                  <div className="text-[11px] uppercase tracking-wider text-emerald-800 font-semibold">Net Balance</div>
                  <div className="text-lg font-bold font-mono text-emerald-700 mt-0.5">
                    {selectedAccount.debit > 0
                      ? `${formatMoney(selectedAccount.debit, "NGN")} Dr`
                      : `${formatMoney(selectedAccount.credit, "NGN")} Cr`}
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
