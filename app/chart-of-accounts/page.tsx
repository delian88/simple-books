"use client";

import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { AppShell } from "@/components/AppShell";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Layers, RefreshCw, Search } from "lucide-react";
import { listAccounts } from "@/lib/accounting.functions";
import { seedDefaultAccounts } from "@/lib/accounts.functions";
import { AccountFormDialog } from "@/components/AccountFormDialog";
import { formatMoney } from "@/lib/accounting";
import { toast } from "sonner";

export default function ChartOfAccountsPage() {
  const qc = useQueryClient();
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState("ALL");

  const { data: accounts = [], isLoading } = useQuery({
    queryKey: ["accounts"],
    queryFn: async () => {
      const res = await listAccounts();
      return Array.isArray(res) ? res : [];
    },
  });

  const seedMutation = useMutation({
    mutationFn: () => seedDefaultAccounts(),
    onSuccess: (res) => {
      qc.invalidateQueries({ queryKey: ["accounts"] });
      qc.invalidateQueries({ queryKey: ["trial-balance"] });
      qc.invalidateQueries({ queryKey: ["financial-statements"] });
      toast.success(
        res.inserted > 0
          ? `Synced ${res.inserted} KoboDash COA v1 account${res.inserted === 1 ? "" : "s"}!`
          : "All 50 KoboDash COA v1 default accounts are already present."
      );
    },
    onError: (err: any) => toast.error(err.message || "Failed to sync default chart of accounts"),
  });

  const filtered = accounts.filter((acc: any) => {
    if (typeFilter !== "ALL" && (acc.type || "").toUpperCase() !== typeFilter) return false;
    if (!search) return true;
    const q = search.toLowerCase();
    return (
      (acc.code || "").toLowerCase().includes(q) ||
      (acc.name || "").toLowerCase().includes(q) ||
      (acc.sub_type || "").toLowerCase().includes(q) ||
      (acc.account_role || "").toLowerCase().includes(q)
    );
  });

  const getTypeBadge = (type: string) => {
    switch ((type || "").toUpperCase()) {
      case "ASSET":
        return "bg-emerald-100 text-emerald-800";
      case "LIABILITY":
        return "bg-amber-100 text-amber-800";
      case "EQUITY":
        return "bg-purple-100 text-purple-800";
      case "REVENUE":
        return "bg-blue-100 text-blue-800";
      case "EXPENSE":
        return "bg-rose-100 text-rose-800";
      default:
        return "bg-muted text-muted-foreground";
    }
  };

  return (
    <AppShell
      title="Chart of Accounts"
      subtitle="Aligned with KoboDash Default Chart of Accounts v1 (COA-v1) — codes, posting roles, normal balances, and reporting groups."
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => seedMutation.mutate()}
            disabled={seedMutation.isPending}
            className="gap-1.5"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${seedMutation.isPending ? "animate-spin" : ""}`} />
            Sync COA v1 (50 Accounts)
          </Button>
          <AccountFormDialog />
        </div>
      }
    >
      <div className="mt-4 flex flex-col sm:flex-row gap-3 items-center justify-between">
        <div className="relative w-full sm:w-80">
          <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Search by code, name, group, or role..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-8 h-9 text-sm"
          />
        </div>
        <div className="flex flex-wrap gap-1.5">
          {["ALL", "ASSET", "LIABILITY", "EQUITY", "REVENUE", "EXPENSE"].map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTypeFilter(t)}
              className={`px-2.5 py-1 rounded-full text-xs font-medium border transition-colors ${
                typeFilter === t
                  ? "bg-[#0B3D2B] text-white border-[#0B3D2B]"
                  : "bg-background text-muted-foreground border-border hover:text-foreground"
              }`}
            >
              {t === "ALL" ? `All (${accounts.length})` : t}
            </button>
          ))}
        </div>
      </div>

      <Card className="shadow-sm border-border w-full mt-4">
        <CardContent className="p-0">
          {isLoading ? (
            <div className="flex h-32 items-center justify-center">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
            </div>
          ) : filtered.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-center">
              <div className="relative mb-6">
                <div className="absolute inset-0 -m-4 bg-muted/50 rounded-full animate-pulse-slow"></div>
                <div className="relative z-10 flex h-24 w-24 items-center justify-center rounded-full bg-background border shadow-sm">
                  <Layers className="h-10 w-10 text-muted-foreground/50" />
                </div>
              </div>
              <h3 className="text-lg font-bold font-display">No accounts found</h3>
              <p className="mt-2 text-sm text-muted-foreground max-w-[280px]">
                Click &ldquo;Sync COA v1 (50 Accounts)&rdquo; above to load the full KoboDash standard chart.
              </p>
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-[90px]">Code</TableHead>
                  <TableHead>Account Name</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead>Posting Role</TableHead>
                  <TableHead className="text-center">Normal</TableHead>
                  <TableHead>Reporting Group</TableHead>
                  <TableHead className="text-right">Opening Balance</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map((acc: any) => (
                  <TableRow key={acc.id}>
                    <TableCell className="font-mono font-semibold text-xs">{acc.code || "-"}</TableCell>
                    <TableCell className="font-medium">
                      {acc.name}
                      {acc.is_contra && (
                        <span className="ml-2 text-[10px] font-semibold uppercase tracking-wide px-1.5 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200">
                          Contra
                        </span>
                      )}
                    </TableCell>
                    <TableCell>
                      <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold ${getTypeBadge(acc.type)}`}>
                        {acc.type}
                      </span>
                    </TableCell>
                    <TableCell>
                      {acc.account_role && acc.account_role !== "none" ? (
                        <span className="font-mono text-[11px] px-2 py-0.5 rounded bg-muted text-foreground font-medium">
                          {acc.account_role}
                        </span>
                      ) : (
                        <span className="text-xs text-muted-foreground">none</span>
                      )}
                    </TableCell>
                    <TableCell className="text-center">
                      <span className={`text-xs font-mono ${acc.is_contra ? "font-extrabold text-amber-700" : "font-medium text-muted-foreground"}`}>
                        {acc.normal_balance || (["ASSET", "EXPENSE"].includes((acc.type || "").toUpperCase()) ? "Dr" : "Cr")}
                      </span>
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">{acc.sub_type || "-"}</TableCell>
                    <TableCell className="text-right font-mono text-xs">
                      {Number(acc.opening_balance || 0) !== 0 ? formatMoney(acc.opening_balance, "NGN") : "-"}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </AppShell>
  );
}
