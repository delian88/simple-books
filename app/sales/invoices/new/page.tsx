"use client";

import { useState, useMemo } from "react";
import { useRouter } from "next/navigation";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { AppShell } from "@/components/AppShell";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Plus, Trash2, ArrowLeft, Package, AlertTriangle } from "lucide-react";
import { listCustomers, createSalesInvoice } from "@/lib/ar.functions";
import { listRecords, money } from "@/lib/modules.functions";
import { toast } from "sonner";
import Link from "next/link";

type CatalogItem = {
  key: string;
  product_id?: string;
  name: string;
  sku?: string;
  unit: string;
  sale_price: number;
  cost_price: number;
  stock: number;
  source: "product" | "stock_purchase";
};

type InvoiceLine = {
  product_id?: string;
  catalog_key: string;
  description: string;
  quantity: number;
  unit_price: number;
  amount: number;
  tax_rate: number;
};

const blankLine = (): InvoiceLine => ({
  product_id: undefined,
  catalog_key: "__custom__",
  description: "",
  quantity: 1,
  unit_price: 0,
  amount: 0,
  tax_rate: 0,
});

export default function CreateInvoicePage() {
  const router = useRouter();
  const queryClient = useQueryClient();

  const [customerId, setCustomerId] = useState("");
  const [issueDate, setIssueDate] = useState(new Date().toISOString().split("T")[0]);
  const [dueDate, setDueDate] = useState(new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString().split("T")[0]);
  const [lines, setLines] = useState<InvoiceLine[]>([blankLine()]);

  const { data: customers = [] } = useQuery({
    queryKey: ["customers"],
    queryFn: async () => {
      const res = await listCustomers();
      return Array.isArray(res) ? res : [];
    },
  });

  const { data: products = [] } = useQuery({
    queryKey: ["records", "product"],
    queryFn: async () => {
      const res = await listRecords("product");
      return Array.isArray(res) ? res : [];
    },
  });

  const { data: stockMoves = [] } = useQuery({
    queryKey: ["records", "stock_move"],
    queryFn: async () => {
      const res = await listRecords("stock_move");
      return Array.isArray(res) ? res : [];
    },
  });

  const { data: stockPurchases = [] } = useQuery({
    queryKey: ["records", "stock_purchase"],
    queryFn: async () => {
      const res = await listRecords("stock_purchase");
      return Array.isArray(res) ? res : [];
    },
  });

  // Build unified catalog from Products + live Stock Moves + Stock Purchase line items
  const catalogItems = useMemo<CatalogItem[]>(() => {
    const moveQtyByProduct: Record<string, number> = {};
    stockMoves.forEach((m: any) => {
      if (!m.product_id) return;
      moveQtyByProduct[m.product_id] = (moveQtyByProduct[m.product_id] || 0) + Number(m.qty || 0);
    });

    const items: CatalogItem[] = [];
    const seenNames = new Set<string>();

    products.forEach((p: any) => {
      const name = (p.name || "").trim();
      if (!name) return;
      seenNames.add(name.toLowerCase());
      const baseStock = Number(p.stock ?? p.quantity ?? 0);
      const movedStock = moveQtyByProduct[p.id] || 0;
      const salePrice = Number(p.sale_price ?? p.sales_price ?? p.price ?? 0);
      const costPrice = Number(p.cost_price ?? p.purchase_price ?? 0);

      items.push({
        key: `prod:${p.id}`,
        product_id: p.id,
        name,
        sku: p.sku || p.code || "",
        unit: p.unit || "pcs",
        sale_price: salePrice > 0 ? salePrice : costPrice,
        cost_price: costPrice,
        stock: baseStock + movedStock,
        source: "product",
      });
    });

    // Also include stock items recorded directly in Stock Purchases if not already in Products
    const purchasedMap: Record<string, CatalogItem> = {};
    stockPurchases.forEach((sp: any) => {
      (sp.lines || []).forEach((l: any, idx: number) => {
        const desc = (l.description || "").trim();
        if (!desc) return;
        const k = desc.toLowerCase();
        if (seenNames.has(k)) return;
        const qty = Number(l.quantity || 0);
        const unitCost = Number(l.unit_price || 0);
        if (!purchasedMap[k]) {
          purchasedMap[k] = {
            key: `sp:${sp.id}:${idx}`,
            product_id: l.product_id || undefined,
            name: desc,
            sku: sp.number || "",
            unit: "pcs",
            sale_price: unitCost,
            cost_price: unitCost,
            stock: qty,
            source: "stock_purchase",
          };
        } else {
          purchasedMap[k].stock += qty;
          if (unitCost > 0) {
            purchasedMap[k].cost_price = unitCost;
            purchasedMap[k].sale_price = unitCost;
          }
        }
      });
    });

    Object.values(purchasedMap).forEach((item) => items.push(item));
    return items.sort((a, b) => a.name.localeCompare(b.name));
  }, [products, stockMoves, stockPurchases]);

  const catalogByKey = useMemo(() => {
    const map: Record<string, CatalogItem> = {};
    catalogItems.forEach((it) => {
      map[it.key] = it;
    });
    return map;
  }, [catalogItems]);

  const createMutation = useMutation({
    mutationFn: createSalesInvoice,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["invoices"] });
      queryClient.invalidateQueries({ queryKey: ["records", "stock_move"] });
      queryClient.invalidateQueries({ queryKey: ["reports_data"] });
      toast.success("Invoice created successfully");
      router.push("/sales/invoices");
    },
    onError: () => {
      toast.error("Failed to create invoice");
    },
  });

  const handleSelectCatalogItem = (index: number, key: string) => {
    const newLines = [...lines];
    if (key === "__custom__") {
      newLines[index] = {
        ...newLines[index],
        catalog_key: "__custom__",
        product_id: undefined,
      };
      setLines(newLines);
      return;
    }

    const item = catalogByKey[key];
    if (!item) return;

    const qty = newLines[index].quantity || 1;
    const price = item.sale_price || item.cost_price || 0;
    newLines[index] = {
      ...newLines[index],
      catalog_key: key,
      product_id: item.product_id,
      description: item.sku ? `${item.name} (${item.sku})` : item.name,
      unit_price: price,
      amount: qty * price,
    };
    setLines(newLines);
  };

  const updateLine = (index: number, field: keyof InvoiceLine, value: any) => {
    const newLines = [...lines];
    newLines[index] = { ...newLines[index], [field]: value };

    if (field === "quantity" || field === "unit_price") {
      newLines[index].amount = (Number(newLines[index].quantity) || 0) * (Number(newLines[index].unit_price) || 0);
    }

    setLines(newLines);
  };

  const addLine = () => setLines([...lines, blankLine()]);

  const removeLine = (index: number) => {
    if (lines.length > 1) {
      setLines(lines.filter((_, i) => i !== index));
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customerId) {
      toast.error("Please select a customer");
      return;
    }
    if (lines.some((l) => !l.description.trim())) {
      toast.error("Please select a product/stock item or enter a description for all line items");
      return;
    }

    createMutation.mutate({
      data: {
        customer_id: customerId,
        issue_date: issueDate,
        due_date: dueDate,
        lines: lines.map(({ catalog_key, ...rest }) => rest),
      },
    });
  };

  const total = lines.reduce(
    (sum, line) => sum + (line.amount || 0) * (1 + (line.tax_rate || 0) / 100),
    0
  );

  return (
    <AppShell
      title="Create Invoice"
      subtitle="Select products or stock items from your catalog to automatically populate details and update inventory."
      actions={
        <Link href="/sales/invoices">
          <Button variant="outline" className="gap-2">
            <ArrowLeft className="h-4 w-4" /> Back to Invoices
          </Button>
        </Link>
      }
    >
      <form onSubmit={handleSubmit} className="mt-6 max-w-4xl">
        <Card className="shadow-sm border-border">
          <CardHeader>
            <CardTitle>Invoice Details</CardTitle>
          </CardHeader>
          <CardContent className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="space-y-2">
                <Label htmlFor="customer">Customer</Label>
                <Select value={customerId} onValueChange={setCustomerId}>
                  <SelectTrigger id="customer">
                    <SelectValue placeholder="Select a customer" />
                  </SelectTrigger>
                  <SelectContent>
                    {customers.map((c: any) => (
                      <SelectItem key={c.id} value={c.id}>
                        {c.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="issue_date">Issue Date</Label>
                  <Input
                    id="issue_date"
                    type="date"
                    value={issueDate}
                    onChange={(e) => setIssueDate(e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="due_date">Due Date</Label>
                  <Input
                    id="due_date"
                    type="date"
                    value={dueDate}
                    onChange={(e) => setDueDate(e.target.value)}
                    required
                  />
                </div>
              </div>
            </div>

            <div className="pt-6">
              <div className="flex justify-between items-center mb-4">
                <div>
                  <h3 className="text-lg font-medium">Line Items</h3>
                  <p className="text-xs text-muted-foreground">
                    Pick a product or stock item from the dropdown to auto-fill description, price, and available stock.
                  </p>
                </div>
                <Button type="button" variant="outline" size="sm" onClick={addLine} className="gap-2">
                  <Plus className="h-4 w-4" /> Add Item
                </Button>
              </div>

              <div className="space-y-4">
                {lines.map((line, index) => {
                  const selectedItem = line.catalog_key !== "__custom__" ? catalogByKey[line.catalog_key] : null;
                  const exceedsStock = selectedItem && selectedItem.stock > 0 && line.quantity > selectedItem.stock;

                  return (
                    <div key={index} className="flex gap-4 items-start border p-4 rounded-md bg-card">
                      <div className="flex-1 space-y-4">
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                          {/* Product / Stock Dropdown */}
                          <div className="space-y-2">
                            <Label className="flex items-center gap-1.5">
                              <Package className="h-3.5 w-3.5 text-emerald-700" />
                              Select Product / Stock Item
                            </Label>
                            <Select
                              value={line.catalog_key}
                              onValueChange={(val) => handleSelectCatalogItem(index, val)}
                            >
                              <SelectTrigger>
                                <SelectValue placeholder="Choose from stock / products..." />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="__custom__">
                                  Custom / Manual Entry
                                </SelectItem>
                                {catalogItems.map((item) => (
                                  <SelectItem key={item.key} value={item.key}>
                                    <div className="flex items-center justify-between gap-3 w-full">
                                      <span className="font-medium">
                                        {item.name}
                                        {item.sku ? ` (${item.sku})` : ""}
                                      </span>
                                      <span className="text-xs text-muted-foreground">
                                        {item.stock} {item.unit} · {money(item.sale_price)}
                                      </span>
                                    </div>
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </div>

                          {/* Description (auto-filled, editable) */}
                          <div className="space-y-2">
                            <Label>Description</Label>
                            <Input
                              placeholder="Item description"
                              value={line.description}
                              onChange={(e) => updateLine(index, "description", e.target.value)}
                              required
                            />
                          </div>
                        </div>

                        {/* Selected Product / Stock Details Strip */}
                        {selectedItem && (
                          <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 rounded-md bg-emerald-50/70 border border-emerald-200/80 px-3 py-2 text-xs">
                            <span className="font-semibold text-emerald-900">
                              {selectedItem.source === "product" ? "Catalog Product" : "Stock Purchase Item"}
                            </span>
                            {selectedItem.sku && (
                              <span className="text-muted-foreground">
                                SKU/Ref: <strong className="text-foreground font-mono">{selectedItem.sku}</strong>
                              </span>
                            )}
                            <span className="text-muted-foreground">
                              Available Stock:{" "}
                              <strong className={selectedItem.stock <= 0 ? "text-red-600" : "text-emerald-700"}>
                                {selectedItem.stock} {selectedItem.unit}
                              </strong>
                            </span>
                            {selectedItem.cost_price > 0 && (
                              <span className="text-muted-foreground">
                                Cost: <strong className="text-foreground font-mono">{money(selectedItem.cost_price)}</strong>
                              </span>
                            )}
                            <span className="text-muted-foreground">
                              Selling Price: <strong className="text-foreground font-mono">{money(selectedItem.sale_price)}</strong>
                            </span>
                            {exceedsStock && (
                              <span className="inline-flex items-center gap-1 text-amber-700 font-semibold">
                                <AlertTriangle className="h-3.5 w-3.5" />
                                Qty exceeds stock on hand
                              </span>
                            )}
                          </div>
                        )}

                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                          <div className="space-y-2">
                            <Label>Quantity{selectedItem ? ` (${selectedItem.unit})` : ""}</Label>
                            <Input
                              type="number"
                              min="0.01"
                              step="any"
                              value={line.quantity}
                              onChange={(e) => updateLine(index, "quantity", parseFloat(e.target.value) || 0)}
                              required
                            />
                          </div>
                          <div className="space-y-2">
                            <Label>Unit Price (₦)</Label>
                            <Input
                              type="number"
                              min="0"
                              step="any"
                              value={line.unit_price}
                              onChange={(e) => updateLine(index, "unit_price", parseFloat(e.target.value) || 0)}
                              required
                            />
                          </div>
                          <div className="space-y-2">
                            <Label>Tax Rate (%)</Label>
                            <Input
                              type="number"
                              min="0"
                              max="100"
                              step="any"
                              value={line.tax_rate}
                              onChange={(e) => updateLine(index, "tax_rate", parseFloat(e.target.value) || 0)}
                            />
                          </div>
                          <div className="space-y-2">
                            <Label>Amount</Label>
                            <Input
                              type="text"
                              value={money(line.amount)}
                              disabled
                              className="bg-muted font-mono font-semibold"
                            />
                          </div>
                        </div>
                      </div>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="mt-8 text-red-500 hover:text-red-700 hover:bg-red-50"
                        onClick={() => removeLine(index)}
                        disabled={lines.length === 1}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="flex justify-between items-center pt-6 border-t">
              <div className="text-xl font-bold">Total: {money(total)}</div>
              <Button
                type="submit"
                disabled={createMutation.isPending}
                className="bg-[#0B3D2B] hover:bg-[#0B3D2B]/90 text-white min-w-32"
              >
                {createMutation.isPending ? "Creating..." : "Create Invoice"}
              </Button>
            </div>
          </CardContent>
        </Card>
      </form>
    </AppShell>
  );
}
