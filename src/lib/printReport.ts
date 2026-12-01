import { money } from "@/lib/modules.functions";

export type PrintableEntry = {
  id: string;
  entryType:
    | "Opening Balance"
    | "Stock Purchase"
    | "Purchase Order"
    | "Sales Invoice"
    | "Customer Receipt"
    | "Vendor Payment"
    | "Business Expense"
    | "Cash / Bank Transaction"
    | "Journal Entry"
    | "Inventory Item"
    | "Payroll";
  reference: string;
  date: string;
  party: string;
  description?: string;
  status?: string;
  amount: number;
  taxAmount?: number;
  paymentMethod?: string;
  lines?: Array<{
    description: string;
    quantity?: number;
    unit_price?: number;
    debit?: number;
    credit?: number;
    amount?: number;
  }>;
  balanceSheetImpact?: Array<{
    account: string;
    effect: "Debit" | "Credit";
    amount: number;
    statement: "Balance Sheet" | "Income Statement";
  }>;
};

function esc(val: any): string {
  return String(val ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

const PRINT_STYLES = `
  * { box-sizing: border-box; }
  body {
    font-family: 'Segoe UI', -apple-system, BlinkMacSystemFont, Roboto, Helvetica, Arial, sans-serif;
    color: #111827;
    margin: 0;
    padding: 28px;
    background: #fff;
    font-size: 13px;
    line-height: 1.45;
  }
  .header {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    border-bottom: 2px solid #0B3D2B;
    padding-bottom: 14px;
    margin-bottom: 20px;
  }
  .brand {
    display: flex;
    align-items: center;
    gap: 10px;
  }
  .brand img {
    width: 38px;
    height: 38px;
    border-radius: 6px;
    object-fit: contain;
  }
  .brand-name {
    font-size: 20px;
    font-weight: 800;
    color: #0B3D2B;
    letter-spacing: -0.02em;
  }
  .brand-sub {
    font-size: 11px;
    color: #6b7280;
    margin-top: 2px;
  }
  .doc-meta {
    text-align: right;
  }
  .badge {
    display: inline-block;
    background: #0B3D2B;
    color: #fff;
    padding: 3px 10px;
    border-radius: 999px;
    font-size: 11px;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.04em;
  }
  .status-badge {
    display: inline-block;
    background: #ecfdf5;
    color: #065f46;
    border: 1px solid #a7f3d0;
    padding: 2px 8px;
    border-radius: 999px;
    font-size: 11px;
    font-weight: 600;
  }
  .meta-grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 12px 24px;
    background: #f9fafb;
    border: 1px solid #e5e7eb;
    border-radius: 8px;
    padding: 14px 16px;
    margin-bottom: 20px;
  }
  .meta-label {
    font-size: 10px;
    text-transform: uppercase;
    letter-spacing: 0.05em;
    color: #6b7280;
    font-weight: 600;
  }
  .meta-value {
    font-size: 13px;
    font-weight: 600;
    color: #111827;
    margin-top: 2px;
  }
  table {
    width: 100%;
    border-collapse: collapse;
    margin-bottom: 18px;
  }
  th {
    background: #f3f4f6;
    color: #374151;
    font-size: 11px;
    text-transform: uppercase;
    letter-spacing: 0.04em;
    text-align: left;
    padding: 8px 10px;
    border-bottom: 1px solid #d1d5db;
  }
  td {
    padding: 8px 10px;
    border-bottom: 1px solid #e5e7eb;
    vertical-align: top;
  }
  .right { text-align: right; }
  .mono { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; }
  .bold { font-weight: 700; }
  .total-box {
    display: flex;
    justify-content: flex-end;
    margin-bottom: 20px;
  }
  .total-inner {
    min-width: 240px;
    border: 1px solid #0B3D2B;
    border-radius: 8px;
    padding: 10px 14px;
    background: #f0fdf4;
  }
  .total-row {
    display: flex;
    justify-content: space-between;
    font-size: 15px;
    font-weight: 800;
    color: #0B3D2B;
  }
  .impact-box {
    border: 1px solid #d1fae5;
    background: #f9fefb;
    border-radius: 8px;
    padding: 12px 14px;
    margin-bottom: 24px;
  }
  .impact-title {
    font-size: 11px;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.05em;
    color: #065f46;
    margin-bottom: 8px;
  }
  .sigs {
    display: grid;
    grid-template-columns: repeat(2, 1fr);
    gap: 40px;
    margin-top: 36px;
  }
  .sig-line {
    border-top: 1px solid #9ca3af;
    padding-top: 6px;
    font-size: 11px;
    color: #6b7280;
  }
  .footer {
    margin-top: 28px;
    padding-top: 10px;
    border-top: 1px solid #e5e7eb;
    font-size: 10px;
    color: #9ca3af;
    display: flex;
    justify-content: space-between;
  }
  @media print {
    body { padding: 12px; }
    .no-print { display: none !important; }
  }
`;

function openPrintWindow(title: string, bodyHtml: string) {
  const win = window.open("", "_blank", "width=900,height=720");
  if (!win) {
    window.print();
    return;
  }
  win.document.open();
  win.document.write(`<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>${esc(title)}</title>
  <style>${PRINT_STYLES}</style>
</head>
<body>
  ${bodyHtml}
  <script>
    window.onload = function() {
      setTimeout(function() { window.print(); }, 250);
    };
  </script>
</body>
</html>`);
  win.document.close();
}

export function printEntryVoucher(
  entry: PrintableEntry,
  company?: { name?: string; email?: string; phone?: string; address?: string }
) {
  const companyName = company?.name || "KoboBooks";
  const companySub = [company?.address, company?.email, company?.phone].filter(Boolean).join(" · ");

  const linesHtml =
    entry.lines && entry.lines.length > 0
      ? `
      <table>
        <thead>
          <tr>
            <th>Description / Account</th>
            ${entry.lines.some((l) => l.debit !== undefined || l.credit !== undefined)
              ? `<th class="right">Debit</th><th class="right">Credit</th>`
              : `<th class="right">Qty</th><th class="right">Unit Price</th><th class="right">Amount</th>`}
          </tr>
        </thead>
        <tbody>
          ${entry.lines
            .map((l) =>
              l.debit !== undefined || l.credit !== undefined
                ? `<tr>
                    <td>${esc(l.description)}</td>
                    <td class="right mono">${Number(l.debit || 0) > 0 ? esc(money(l.debit)) : "-"}</td>
                    <td class="right mono">${Number(l.credit || 0) > 0 ? esc(money(l.credit)) : "-"}</td>
                  </tr>`
                : `<tr>
                    <td>${esc(l.description)}</td>
                    <td class="right mono">${esc(l.quantity ?? 1)}</td>
                    <td class="right mono">${esc(money(l.unit_price ?? 0))}</td>
                    <td class="right mono bold">${esc(money(l.amount ?? Number(l.quantity || 1) * Number(l.unit_price || 0)))}</td>
                  </tr>`
            )
            .join("")}
        </tbody>
      </table>`
      : "";

  const impactHtml =
    entry.balanceSheetImpact && entry.balanceSheetImpact.length > 0
      ? `
      <div class="impact-box">
        <div class="impact-title">Double-Entry Accounting &amp; Balance Sheet Impact</div>
        <table style="margin-bottom:0;">
          <thead>
            <tr>
              <th>Account</th>
              <th>Statement</th>
              <th>Posting</th>
              <th class="right">Amount</th>
            </tr>
          </thead>
          <tbody>
            ${entry.balanceSheetImpact
              .map(
                (imp) => `<tr>
                  <td class="bold">${esc(imp.account)}</td>
                  <td>${esc(imp.statement)}</td>
                  <td>${esc(imp.effect)}</td>
                  <td class="right mono bold">${esc(money(imp.amount))}</td>
                </tr>`
              )
              .join("")}
          </tbody>
        </table>
      </div>`
      : "";

  const html = `
    <div class="header">
      <div class="brand">
        <img src="${window.location.origin}/logo.png" alt="Logo" onerror="this.style.display='none'" />
        <div>
          <div class="brand-name">${esc(companyName)}</div>
          <div class="brand-sub">${esc(companySub || "Accounting Entry Report & Voucher")}</div>
        </div>
      </div>
      <div class="doc-meta">
        <div class="badge">${esc(entry.entryType)}</div>
        <div style="margin-top:6px; font-weight:700;" class="mono">${esc(entry.reference)}</div>
        <div style="font-size:11px; color:#6b7280;">Date: ${esc(entry.date || "-")}</div>
      </div>
    </div>

    <div class="meta-grid">
      <div>
        <div class="meta-label">Account / Counterparty</div>
        <div class="meta-value">${esc(entry.party || "-")}</div>
      </div>
      <div>
        <div class="meta-label">Status</div>
        <div class="meta-value"><span class="status-badge">${esc(entry.status || "RECORDED")}</span></div>
      </div>
      ${entry.paymentMethod ? `<div><div class="meta-label">Payment Method</div><div class="meta-value">${esc(entry.paymentMethod)}</div></div>` : ""}
      ${entry.description ? `<div style="grid-column: span 2;"><div class="meta-label">Description / Notes</div><div class="meta-value" style="font-weight:400;">${esc(entry.description)}</div></div>` : ""}
    </div>

    ${linesHtml}

    <div class="total-box">
      <div class="total-inner">
        ${entry.taxAmount ? `<div style="display:flex; justify-content:space-between; font-size:12px; color:#374151; margin-bottom:4px;"><span>Tax</span><span class="mono">${esc(money(entry.taxAmount))}</span></div>` : ""}
        <div class="total-row">
          <span>Total Amount</span>
          <span class="mono">${esc(money(entry.amount))}</span>
        </div>
      </div>
    </div>

    ${impactHtml}

    <div class="sigs">
      <div class="sig-line">Prepared By / Signature</div>
      <div class="sig-line">Approved By / Date</div>
    </div>

    <div class="footer">
      <span>Generated by KoboBooks Accounting</span>
      <span>Printed on ${esc(new Date().toLocaleString())}</span>
    </div>
  `;

  openPrintWindow(`${entry.entryType} - ${entry.reference}`, html);
}

export function printReportContainer(
  title: string,
  subtitle: string,
  containerEl: HTMLElement | null,
  company?: { name?: string; email?: string; phone?: string; address?: string }
) {
  if (!containerEl) {
    window.print();
    return;
  }
  const clone = containerEl.cloneNode(true) as HTMLElement;
  clone.querySelectorAll(".no-print").forEach((el) => el.remove());

  const companyName = company?.name || "KoboBooks";
  const html = `
    <div class="header">
      <div class="brand">
        <img src="${window.location.origin}/logo.png" alt="Logo" onerror="this.style.display='none'" />
        <div>
          <div class="brand-name">${esc(companyName)}</div>
          <div class="brand-sub">${esc(title)}</div>
        </div>
      </div>
      <div class="doc-meta">
        <div class="badge">Report</div>
        <div style="margin-top:6px; font-size:11px; color:#6b7280;">Generated: ${esc(new Date().toLocaleDateString())}</div>
      </div>
    </div>
    <p style="color:#4b5563; margin-top:0; margin-bottom:16px;">${esc(subtitle)}</p>
    ${clone.innerHTML}
    <div class="footer">
      <span>Generated by KoboBooks Accounting</span>
      <span>Printed on ${esc(new Date().toLocaleString())}</span>
    </div>
  `;
  openPrintWindow(title, html);
}
