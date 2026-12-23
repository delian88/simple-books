"use client";

import { useState, Fragment } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { getFinancialStatements } from "@/lib/ledger.functions";
import { AppShell } from "@/components/AppShell";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { formatMoney } from "@/lib/accounting";
import { Building2, Printer, Columns, Rows, ChevronDown, ChevronRight, Eye, ListTree, ExternalLink } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";

export default function BalanceSheetPage() {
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

  const balSheet = data?.balanceSheet;
  const assets = balSheet?.details?.filter((d: any) => d.type === "ASSET") || [];
  const liabilities = balSheet?.details?.filter((d: any) => d.type === "LIABILITY") || [];
  const equity = balSheet?.details?.filter((d: any) => d.type === "EQUITY") || [];

  const allItems = [...assets, ...liabilities, ...equity];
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

  const getTypeBadge = (type: string) => {
    switch ((type || "").toUpperCase()) {
      case "ASSET":
        return "bg-emerald-100 text-emerald-800 border-emerald-200";
      case "LIABILITY":
        return "bg-amber-100 text-amber-800 border-amber-200";
      case "EQUITY":
        return "bg-purple-100 text-purple-800 border-purple-200";
      default:
        return "bg-muted text-muted-foreground";
    }
  };

  const renderAccountRow = (item: any, keyId: string, indentClass = "") => {
    const entries = item.entries || [];
    const isExpanded = !!expandedIds[keyId];

    return (
      <Fragment key={keyId}>
        <TableRow
          className="cursor-pointer hover:bg-muted/40 transition-colors"
          onClick={() => toggleExpand(keyId)}
        >
          <TableCell className={indentClass}>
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
                </div>
                <div className="text-[11px] text-muted-foreground mt-0.5">
                  {item.subType || item.type} &nbsp;·&nbsp; {entries.length}{" "}
                  {entries.length === 1 ? "entry" : "entries"}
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
              title={`View ${item.name} details`}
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
                  <p className="text-xs text-muted-foreground italic py-1">
                    No itemized entries available for this account.
                  </p>
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow className="text-[10px] uppercase tracking-wider bg-background/70">
                        <TableHead className="h-7 px-2">Date</TableHead>
                        <TableHead className="h-7 px-2">Source / Ref</TableHead>
                        <TableHead className="h-7 px-2">Details</TableHead>
                        <TableHead className="h-7 px-2 text-right">Debit</TableHead>
                        <TableHead className="h-7 px-2 text-right">Credit</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {entries.map((en: any, idx: number) => (
                        <TableRow key={idx} className="text-xs">
                          <TableCell className="py-1.5 px-2 whitespace-nowrap">{en.date || "-"}</TableCell>
                          <TableCell className="py-1.5 px-2">
                            <div className="font-medium">{en.source}</div>
                            {en.reference && (
                              <div className="font-mono text-[10px] text-muted-foreground">{en.reference}</div>
                            )}
                          </TableCell>
                          <TableCell className="py-1.5 px-2 text-muted-foreground">{en.description || "-"}</TableCell>
                          <TableCell className="py-1.5 px-2 text-right font-mono whitespace-nowrap">
                            {en.debit > 0 ? formatMoney(en.debit, "NGN") : "-"}
                          </TableCell>
                          <TableCell className="py-1.5 px-2 text-right font-mono whitespace-nowrap">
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
  };

  return (
    <AppShell
      title="Balance Sheet"
      subtitle="View your company's assets, liabilities, and equity — click any account (e.g. Stock, OPAY, Creditors) to inspect its transactions."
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

      <Card className="shadow-sm border-border w-full mt-6">
        <CardHeader className="flex flex-row items-center justify-between border-b pb-4">
          <div>
            <CardTitle className="text-xl font-display">
              Balance Sheet ({layout === "horizontal" ? "Horizontal T-Format" : "Vertical Format"})
            </CardTitle>
            <p className="text-xs text-muted-foreground mt-1">
              Assets = Liabilities + Owner&apos;s Equity &nbsp;·&nbsp; Click any account row to view itemized transactions.
            </p>
          </div>
          <div className="text-sm text-muted-foreground font-medium" suppressHydrationWarning>
            {startDate || endDate
              ? `${startDate || "Beginning"} - ${endDate || "Present"}`
              : `As of ${new Date().toLocaleDateString()}`}
          </div>
        </CardHeader>
        <CardContent className="p-0">
          {isLoading ? (
            <div className="flex h-32 items-center justify-center">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
            </div>
          ) : !balSheet ? (
            <div className="flex flex-col items-center justify-center py-16 text-center">
              <div className="relative mb-6">
                <div className="absolute inset-0 -m-4 bg-muted/50 rounded-full animate-pulse-slow"></div>
                <div className="relative z-10 flex h-24 w-24 items-center justify-center rounded-full bg-background border shadow-sm">
                  <Building2 className="h-10 w-10 text-muted-foreground/50" />
                </div>
              </div>
              <h3 className="text-xl font-bold font-display">No statement data</h3>
              <p className="mt-2 text-muted-foreground max-w-[300px]">There are no financial records to display.</p>
            </div>
          ) : layout === "horizontal" ? (
            /* Horizontal (T-Shape) Layout */
            <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x border-b">
              {/* Left Column: Assets */}
              <div className="p-4 space-y-4">
                <div className="bg-primary/5 p-2 rounded font-bold text-lg text-primary flex justify-between items-center">
                  <span>Assets</span>
                  <span className="text-sm font-normal text-muted-foreground">Debit balances</span>
                </div>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Asset Account &amp; Details</TableHead>
                      <TableHead className="text-right">Amount (₦)</TableHead>
                      <TableHead className="w-8 print:hidden" />
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {assets.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={3} className="text-muted-foreground text-center py-4">
                          No assets recorded
                        </TableCell>
                      </TableRow>
                    ) : (
                      assets.map((item: any, i: number) =>
                        renderAccountRow(item, item.id || `ASSET-${item.name}-${i}`)
                      )
                    )}
                    <TableRow className="bg-muted/40 font-bold border-t-2">
                      <TableCell>Total Assets</TableCell>
                      <TableCell className="text-right font-mono text-emerald-700">
                        {formatMoney(balSheet.assets, "NGN")}
                      </TableCell>
                      <TableCell className="print:hidden" />
                    </TableRow>
                  </TableBody>
                </Table>
              </div>

              {/* Right Column: Liabilities & Equity */}
              <div className="p-4 space-y-4">
                <div className="bg-primary/5 p-2 rounded font-bold text-lg text-primary flex justify-between items-center">
                  <span>Liabilities &amp; Equity</span>
                  <span className="text-sm font-normal text-muted-foreground">Credit balances</span>
                </div>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Liabilities &amp; Equity Account</TableHead>
                      <TableHead className="text-right">Amount (₦)</TableHead>
                      <TableHead className="w-8 print:hidden" />
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    <TableRow className="bg-muted/20">
                      <TableCell colSpan={3} className="font-semibold text-xs uppercase tracking-wider text-muted-foreground">
                        Liabilities
                      </TableCell>
                    </TableRow>
                    {liabilities.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={3} className="text-muted-foreground text-center py-2 text-xs">
                          No liabilities recorded
                        </TableCell>
                      </TableRow>
                    ) : (
                      liabilities.map((item: any, i: number) =>
                        renderAccountRow(item, item.id || `LIABILITY-${item.name}-${i}`, "pl-3")
                      )
                    )}
                    <TableRow className="bg-muted/20">
                      <TableCell colSpan={3} className="font-semibold text-xs uppercase tracking-wider text-muted-foreground">
                        Equity
                      </TableCell>
                    </TableRow>
                    {equity.map((item: any, i: number) =>
                      renderAccountRow(item, item.id || `EQUITY-${item.name}-${i}`, "pl-3")
                    )}
                    {data?.incomeStatement?.netProfit !== 0 && (
                      <TableRow className="hover:bg-muted/30">
                        <TableCell className="pl-4 text-muted-foreground italic">
                          <Link href="/income-statement" className="inline-flex items-center gap-1.5 hover:text-primary hover:underline">
                            <span>Current Period Earnings (from Profit &amp; Loss)</span>
                            <ExternalLink className="h-3 w-3 print:hidden" />
                          </Link>
                        </TableCell>
                        <TableCell className="text-right font-mono">
                          {formatMoney(data?.incomeStatement?.netProfit || 0, "NGN")}
                        </TableCell>
                        <TableCell className="print:hidden" />
                      </TableRow>
                    )}
                    <TableRow className="bg-muted/40 font-bold border-t-2">
                      <TableCell>Total Liabilities &amp; Equity</TableCell>
                      <TableCell className="text-right font-mono text-blue-700">
                        {formatMoney((balSheet.liabilities || 0) + (balSheet.equity || 0), "NGN")}
                      </TableCell>
                      <TableCell className="print:hidden" />
                    </TableRow>
                  </TableBody>
                </Table>
              </div>
            </div>
          ) : (
            /* Vertical Layout */
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-[65%]">Account &amp; Details</TableHead>
                  <TableHead className="text-right">Balance</TableHead>
                  <TableHead className="w-10 print:hidden" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {/* Assets Section */}
                <TableRow className="bg-primary/5">
                  <TableCell colSpan={3} className="font-bold text-lg text-primary">
                    Assets
                  </TableCell>
                </TableRow>
                {assets.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={3} className="text-muted-foreground text-center text-sm py-4">
                      No assets recorded
                    </TableCell>
                  </TableRow>
                )}
                {assets.map((item: any, i: number) =>
                  renderAccountRow(item, item.id || `ASSET-${item.name}-${i}`, "pl-4")
                )}
                <TableRow className="bg-muted/30">
                  <TableCell className="font-bold text-right pr-6">Total Assets</TableCell>
                  <TableCell className="text-right font-bold font-mono">{formatMoney(balSheet.assets, "NGN")}</TableCell>
                  <TableCell className="print:hidden" />
                </TableRow>

                {/* Liabilities Section */}
                <TableRow className="bg-primary/5 mt-4">
                  <TableCell colSpan={3} className="font-bold text-lg text-primary">
                    Liabilities
                  </TableCell>
                </TableRow>
                {liabilities.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={3} className="text-muted-foreground text-center text-sm py-4">
                      No liabilities recorded
                    </TableCell>
                  </TableRow>
                )}
                {liabilities.map((item: any, i: number) =>
                  renderAccountRow(item, item.id || `LIABILITY-${item.name}-${i}`, "pl-4")
                )}
                <TableRow className="bg-muted/30">
                  <TableCell className="font-bold text-right pr-6">Total Liabilities</TableCell>
                  <TableCell className="text-right font-bold font-mono">
                    {formatMoney(balSheet.liabilities, "NGN")}
                  </TableCell>
                  <TableCell className="print:hidden" />
                </TableRow>

                {/* Equity Section */}
                <TableRow className="bg-primary/5 mt-4">
                  <TableCell colSpan={3} className="font-bold text-lg text-primary">
                    Equity
                  </TableCell>
                </TableRow>
                {equity.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={3} className="text-muted-foreground text-center text-sm py-4">
                      No equity recorded
                    </TableCell>
                  </TableRow>
                )}
                {equity.map((item: any, i: number) =>
                  renderAccountRow(item, item.id || `EQUITY-${item.name}-${i}`, "pl-4")
                )}

                {data?.incomeStatement?.netProfit !== 0 && (
                  <TableRow>
                    <TableCell className="pl-6 text-muted-foreground italic">
                      <Link href="/income-statement" className="inline-flex items-center gap-1.5 hover:text-primary hover:underline">
                        <span>Current Year Earnings (from Profit &amp; Loss)</span>
                        <ExternalLink className="h-3 w-3 print:hidden" />
                      </Link>
                    </TableCell>
                    <TableCell className="text-right font-mono">
                      {formatMoney(data?.incomeStatement?.netProfit || 0, "NGN")}
                    </TableCell>
                    <TableCell className="print:hidden" />
                  </TableRow>
                )}
                <TableRow className="bg-muted/30">
                  <TableCell className="font-bold text-right pr-6">Total Equity</TableCell>
                  <TableCell className="text-right font-bold font-mono">{formatMoney(balSheet.equity, "NGN")}</TableCell>
                  <TableCell className="print:hidden" />
                </TableRow>

                {/* Check: Total Liabilities + Equity */}
                <TableRow className="bg-primary/10 font-bold border-t-2">
                  <TableCell className="text-lg">Total Liabilities &amp; Equity</TableCell>
                  <TableCell className="text-right font-bold text-lg font-mono text-primary">
                    {formatMoney((balSheet.liabilities || 0) + (balSheet.equity || 0), "NGN")}
                  </TableCell>
                  <TableCell className="print:hidden" />
                </TableRow>
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {/* Account Balance Sheet Details Modal */}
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
                  className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-semibold ${getTypeBadge(
                    selectedAccount.type
                  )}`}
                >
                  {selectedAccount.type}
                </span>
                {selectedAccount.subType && (
                  <span className="text-xs text-muted-foreground">{selectedAccount.subType}</span>
                )}
              </div>
              <DialogTitle className="text-xl font-bold">{selectedAccount.name} — Balance Sheet Breakdown</DialogTitle>
            </DialogHeader>

            <div className="space-y-4 pt-2">
              <div className="grid grid-cols-3 gap-3">
                <div className="rounded-lg border bg-muted/30 p-3">
                  <div className="text-[11px] uppercase tracking-wider text-muted-foreground font-semibold">Gross Debits</div>
                  <div className="text-lg font-bold font-mono mt-0.5">
                    {formatMoney(selectedAccount.grossDebit || 0, "NGN")}
                  </div>
                </div>
                <div className="rounded-lg border bg-muted/30 p-3">
                  <div className="text-[11px] uppercase tracking-wider text-muted-foreground font-semibold">Gross Credits</div>
                  <div className="text-lg font-bold font-mono mt-0.5">
                    {formatMoney(selectedAccount.grossCredit || 0, "NGN")}
                  </div>
                </div>
                <div className="rounded-lg border bg-emerald-50/60 border-emerald-200 p-3">
                  <div className="text-[11px] uppercase tracking-wider text-emerald-800 font-semibold">Closing Balance</div>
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
