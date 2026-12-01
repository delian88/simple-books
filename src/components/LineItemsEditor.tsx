"use client";

import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { listRecords, money } from "@/lib/modules.functions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Trash2, Package, AlertTriangle } from "lucide-react";

export type CatalogItem = {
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

export function useCatalogItems() {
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
        cost_price: costPrice > 0 ? costPrice : salePrice,
        stock: baseStock + movedStock,
        source: "product",
      });
    });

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

  return { catalogItems, catalogByKey };
}

const blankLine = () => ({
  product_id: "",
  catalog_key: "",
  description: "",
  quantity: 1,
  unit_price: 0,
  tax_rate: 0,
});

export function LineItemsEditor({
  items,
  setItems,
  priceMode = "sale",
}: {
  items: any[];
  setItems: React.Dispatch<React.SetStateAction<any[]>>;
  priceMode?: "sale" | "cost";
}) {
  const { catalogItems, catalogByKey } = useCatalogItems();

  const total = items.reduce(
    (s, l) =>
      s +
      (Number(l.quantity) || 0) *
        (Number(l.unit_price) || 0) *
        (1 + (Number(l.tax_rate) || 0) / 100),
    0
  );

  const handlePickItem = (index: number, key: string) => {
    if (!key) {
      setItems((p) =>
        p.map((x, j) => (j === index ? { ...x, catalog_key: "", product_id: "" } : x))
      );
      return;
    }
    const item = catalogByKey[key];
    if (!item) return;
    const price = priceMode === "cost" ? item.cost_price : item.sale_price;
    setItems((p) =>
      p.map((x, j) =>
        j === index
          ? {
              ...x,
              catalog_key: key,
              product_id: item.product_id || "",
              description: item.sku ? `${item.name} (${item.sku})` : item.name,
              unit_price: price,
            }
          : x
      )
    );
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <Label className="flex items-center gap-1.5">
          <Package className="h-3.5 w-3.5 text-emerald-700" />
          Line items (Select from Products / Stock or enter manually)
        </Label>
      </div>

      {items.map((l, i) => {
        const resolvedKey =
          l.catalog_key ||
          (l.product_id ? `prod:${l.product_id}` : "");
        const selectedItem = resolvedKey ? catalogByKey[resolvedKey] : null;
        const exceedsStock =
          priceMode === "sale" &&
          selectedItem &&
          selectedItem.stock > 0 &&
          Number(l.quantity || 0) > selectedItem.stock;
        const lineAmt = (Number(l.quantity) || 0) * (Number(l.unit_price) || 0);

        return (
          <div key={i} className="rounded-md border border-border p-3 space-y-2.5 bg-muted/10">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <select
                className="h-9 w-full rounded-md border border-input bg-background px-2.5 text-xs focus:outline-none focus:ring-1 focus:ring-ring"
                value={resolvedKey}
                onChange={(e) => handlePickItem(i, e.target.value)}
              >
                <option value="">— Custom / Manual Item —</option>
                {catalogItems.map((item) => {
                  const pVal = priceMode === "cost" ? item.cost_price : item.sale_price;
                  return (
                    <option key={item.key} value={item.key}>
                      {item.name}
                      {item.sku ? ` (${item.sku})` : ""} · {item.stock} {item.unit} · {money(pVal)}
                    </option>
                  );
                })}
              </select>

              <Input
                className="h-9 text-sm"
                placeholder="Description"
                value={l.description ?? ""}
                onChange={(e) =>
                  setItems((p) => p.map((x, j) => (j === i ? { ...x, description: e.target.value } : x)))
                }
              />
            </div>

            {selectedItem && (
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded bg-emerald-50/70 border border-emerald-200/70 px-2.5 py-1.5 text-[11px]">
                <span className="font-semibold text-emerald-900">
                  {selectedItem.source === "product" ? "Product" : "Stock Purchase"}
                </span>
                {selectedItem.sku && (
                  <span className="text-muted-foreground">
                    SKU: <strong className="text-foreground font-mono">{selectedItem.sku}</strong>
                  </span>
                )}
                <span className="text-muted-foreground">
                  Stock:{" "}
                  <strong className={selectedItem.stock <= 0 ? "text-red-600" : "text-emerald-700"}>
                    {selectedItem.stock} {selectedItem.unit}
                  </strong>
                </span>
                <span className="text-muted-foreground">
                  Cost: <strong className="text-foreground font-mono">{money(selectedItem.cost_price)}</strong>
                </span>
                <span className="text-muted-foreground">
                  Sale: <strong className="text-foreground font-mono">{money(selectedItem.sale_price)}</strong>
                </span>
                {exceedsStock && (
                  <span className="inline-flex items-center gap-1 text-amber-700 font-semibold">
                    <AlertTriangle className="h-3 w-3" /> Exceeds stock
                  </span>
                )}
              </div>
            )}

            <div className="grid grid-cols-12 gap-2 items-center">
              <div className="col-span-3">
                <Input
                  className="h-8 text-xs"
                  type="number"
                  step="any"
                  placeholder="Qty"
                  title="Quantity"
                  value={l.quantity}
                  onChange={(e) =>
                    setItems((p) => p.map((x, j) => (j === i ? { ...x, quantity: e.target.value } : x)))
                  }
                />
              </div>
              <div className="col-span-3">
                <Input
                  className="h-8 text-xs"
                  type="number"
                  step="any"
                  placeholder="Price (₦)"
                  title="Unit Price"
                  value={l.unit_price}
                  onChange={(e) =>
                    setItems((p) => p.map((x, j) => (j === i ? { ...x, unit_price: e.target.value } : x)))
                  }
                />
              </div>
              <div className="col-span-2">
                <Input
                  className="h-8 text-xs"
                  type="number"
                  step="any"
                  placeholder="Tax %"
                  title="Tax Rate (%)"
                  value={l.tax_rate}
                  onChange={(e) =>
                    setItems((p) => p.map((x, j) => (j === i ? { ...x, tax_rate: e.target.value } : x)))
                  }
                />
              </div>
              <div className="col-span-3 text-right font-mono text-xs font-semibold text-foreground">
                {money(lineAmt)}
              </div>
              <div className="col-span-1 text-right">
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8 text-red-500"
                  onClick={() => setItems((p) => (p.length > 1 ? p.filter((_, j) => j !== i) : p))}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>
          </div>
        );
      })}

      <div className="flex items-center justify-between pt-1">
        <Button type="button" variant="outline" size="sm" onClick={() => setItems((p) => [...p, blankLine()])}>
          + Add line
        </Button>
        <span className="text-sm font-semibold">Total (incl. tax): {money(total)}</span>
      </div>
    </div>
  );
}
