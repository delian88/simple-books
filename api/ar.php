<?php
// ar.php - Accounts Receivable
require_once 'db.php';
require_once 'coa.php';
define('AUTH_AS_LIB', true);
require_once 'auth.php';

$userId    = requireAuth();
$companyId = getActiveCompanyId($pdo, $userId);
$action    = $_GET['action'] ?? '';

switch ($action) {

    // â”€â”€ CUSTOMERS â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
    case 'listCustomers':
        $stmt = $pdo->prepare("SELECT * FROM customers WHERE company_id = ? AND is_archived = 0 ORDER BY name");
        $stmt->execute([$companyId]);
        jsonResponse($stmt->fetchAll());
        break;

    case 'createCustomer':
        $data = json_decode(file_get_contents('php://input'), true) ?? [];
        $id   = bin2hex(random_bytes(9));
        $now  = date('Y-m-d H:i:s');
        $pdo->prepare("INSERT INTO customers (id, company_id, name, email, phone, address, currency, created_at, updated_at)
                       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)")
            ->execute([$id, $companyId, $data['name'], $data['email'] ?? null, $data['phone'] ?? null,
                       $data['address'] ?? null, $data['currency'] ?? 'NGN', $now, $now]);
        jsonResponse(['id' => $id]);
        break;

    case 'updateCustomer':
        $data = json_decode(file_get_contents('php://input'), true) ?? [];
        $now  = date('Y-m-d H:i:s');
        $pdo->prepare("UPDATE customers SET name=?, email=?, phone=?, address=?, currency=?, updated_at=? WHERE id=? AND company_id=?")
            ->execute([$data['name'], $data['email'] ?? null, $data['phone'] ?? null,
                       $data['address'] ?? null, $data['currency'] ?? 'NGN', $now, $data['id'], $companyId]);
        jsonResponse(['ok' => true]);
        break;

    case 'deleteCustomer':
        $data = json_decode(file_get_contents('php://input'), true) ?? [];
        $pdo->prepare("UPDATE customers SET is_archived = 1 WHERE id = ? AND company_id = ?")
            ->execute([$data['id'], $companyId]);
        jsonResponse(['ok' => true]);
        break;

    // ── INVOICES ─────────────────────────────────────────────────────────────
    case 'deleteInvoice':
        $data = json_decode(file_get_contents('php://input'), true) ?? [];
        $pdo->prepare("DELETE FROM sales_invoice_lines WHERE invoice_id = ?")
            ->execute([$data['id']]);
        $pdo->prepare("DELETE FROM sales_invoices WHERE id = ? AND company_id = ?")
            ->execute([$data['id'], $companyId]);
        jsonResponse(['ok' => true]);
        break;

    case 'listInvoices':
        $stmt = $pdo->prepare(
            "SELECT i.*, c.name as customer_name
             FROM sales_invoices i
             LEFT JOIN customers c ON c.id = i.customer_id
             WHERE i.company_id = ?
             ORDER BY i.issue_date DESC LIMIT 200"
        );
        $stmt->execute([$companyId]);
        $invoices = $stmt->fetchAll();
        // Batch-fetch all lines in 1 query instead of N+1 queries
        if ($invoices) {
            $ids = array_column($invoices, 'id');
            $placeholders = implode(',', array_fill(0, count($ids), '?'));
            $ls = $pdo->prepare("SELECT * FROM sales_invoice_lines WHERE invoice_id IN ($placeholders)");
            $ls->execute($ids);
            $linesByInv = [];
            foreach ($ls->fetchAll() as $line) {
                $linesByInv[$line['invoice_id']][] = $line;
            }
            foreach ($invoices as &$inv) {
                $inv['lines'] = $linesByInv[$inv['id']] ?? [];
            }
            unset($inv);
        }
        jsonResponse($invoices);
        break;

    case 'createSalesInvoice':
        $data  = json_decode(file_get_contents('php://input'), true) ?? [];
        $id    = bin2hex(random_bytes(9));
        $now   = date('Y-m-d H:i:s');
        $lines = $data['lines'] ?? [];

        // Half-up VAT rounding per item line to whole kobo (Rule R6, RULE-CASH_SALE-v1)
        $subtotal = 0.0;
        $tax      = 0.0;
        foreach ($lines as &$l) {
            $qty = (float)($l['quantity'] ?? 1);
            $price = (float)($l['unit_price'] ?? 0);
            $lineNet = koboRound(isset($l['amount']) && (float)$l['amount'] > 0 ? (float)$l['amount'] : ($qty * $price));
            $lineVat = koboRound($lineNet * ((float)($l['tax_rate'] ?? 0) / 100));
            $l['amount'] = $lineNet;
            $subtotal = koboRound($subtotal + $lineNet);
            $tax      = koboRound($tax + $lineVat);
        }
        unset($l);
        $total = koboRound($subtotal + $tax);

        // Preload product cost prices for perpetual COGS tracking (PID §4.10.5)
        $productCostMap = [];
        try {
            $pStmt = $pdo->prepare("SELECT id, data FROM pb_records WHERE company_id = ? AND type = 'product'");
            $pStmt->execute([$companyId]);
            foreach ($pStmt->fetchAll(PDO::FETCH_ASSOC) as $pr) {
                $pd = json_decode($pr['data'] ?? '{}', true) ?: [];
                $productCostMap[$pr['id']] = (float)($pd['cost_price'] ?? $pd['purchase_price'] ?? 0);
            }
        } catch (Exception $e) {}

        $defaultWh = null;
        try {
            $ws = $pdo->prepare("SELECT id FROM pb_records WHERE company_id = ? AND type = 'warehouse' ORDER BY created_at LIMIT 1");
            $ws->execute([$companyId]);
            $defaultWh = $ws->fetchColumn() ?: 'default';
        } catch (Exception $e) {}

        $invNumber = $data['invoice_number'] ?? ('INV-' . strtoupper(bin2hex(random_bytes(3))));
        $pdo->prepare("INSERT INTO sales_invoices (id, company_id, customer_id, invoice_number, issue_date, due_date, status, subtotal, tax_amount, total_amount, notes, terms, created_at, updated_at)
                       VALUES (?, ?, ?, ?, ?, ?, 'DRAFT', ?, ?, ?, ?, ?, ?, ?)")
            ->execute([$id, $companyId, $data['customer_id'], $invNumber,
                       $data['issue_date'] ?? $now, $data['due_date'] ?? $now,
                       $subtotal, $tax, $total, $data['notes'] ?? null, $data['terms'] ?? null, $now, $now]);

        foreach ($lines as $line) {
            $lid = bin2hex(random_bytes(9));
            $qty = (float)($line['quantity'] ?? 1);
            $pdo->prepare("INSERT INTO sales_invoice_lines (id, invoice_id, description, quantity, unit_price, amount, tax_rate, created_at)
                           VALUES (?, ?, ?, ?, ?, ?, ?, ?)")
                ->execute([$lid, $id, $line['description'], $qty, $line['unit_price'] ?? 0, $line['amount'] ?? 0, $line['tax_rate'] ?? 0, $now]);
            if (!empty($line['product_id'])) {
                try {
                    $wid = $line['warehouse_id'] ?? $defaultWh;
                    $unitCost = isset($line['cost_price']) ? (float)$line['cost_price'] : ($productCostMap[$line['product_id']] ?? 0);
                    $cogsAmt = koboRound(abs($qty) * $unitCost);
                    $move = json_encode([
                        'product_id'   => $line['product_id'],
                        'warehouse_id' => $wid,
                        'invoice_id'   => $id,
                        'qty'          => -abs($qty),
                        'unit_cost'    => $unitCost,
                        'cogs'         => $cogsAmt,
                        'kind'         => 'sale',
                        'note'         => "Sales invoice $invNumber",
                        'date'         => substr($data['issue_date'] ?? date('Y-m-d'), 0, 10),
                    ]);
                    $pdo->prepare("INSERT INTO pb_records (id, company_id, type, data, created_by, created_at, updated_at) VALUES (?, ?, 'stock_move', ?, ?, ?, ?)")
                        ->execute([bin2hex(random_bytes(9)), $companyId, $move, $userId, $now, $now]);
                } catch (Exception $e) {}
            }
        }
        jsonResponse(['id' => $id]);
        break;

    case 'updateSalesInvoice':
        $data  = json_decode(file_get_contents('php://input'), true) ?? [];
        $id    = $data['id'] ?? '';
        $now   = date('Y-m-d H:i:s');
        $lines = $data['lines'] ?? [];
        $subtotal = array_sum(array_column($lines, 'amount'));
        $tax      = array_sum(array_map(fn($l) => ($l['amount'] ?? 0) * (($l['tax_rate'] ?? 0) / 100), $lines));
        $total    = $subtotal + $tax;

        $pdo->prepare("UPDATE sales_invoices SET customer_id=?, invoice_number=?, issue_date=?, due_date=?, subtotal=?, tax_amount=?, total_amount=?, notes=?, updated_at=? WHERE id=? AND company_id=?")
            ->execute([$data['customer_id'], $data['invoice_number'], $data['issue_date'], $data['due_date'], $subtotal, $tax, $total, $data['notes'] ?? null, $now, $id, $companyId]);

        $pdo->prepare("DELETE FROM sales_invoice_lines WHERE invoice_id = ?")->execute([$id]);
        foreach ($lines as $line) {
            $lid = bin2hex(random_bytes(9));
            $pdo->prepare("INSERT INTO sales_invoice_lines (id, invoice_id, description, quantity, unit_price, amount, tax_rate, created_at)
                           VALUES (?, ?, ?, ?, ?, ?, ?, ?)")
                ->execute([$lid, $id, $line['description'], $line['quantity'] ?? 1, $line['unit_price'] ?? 0, $line['amount'] ?? 0, $line['tax_rate'] ?? 0, $now]);
            if (!empty($line['product_id'])) {
                try {
                    $ws = $pdo->prepare("SELECT id FROM pb_records WHERE company_id = ? AND type = 'warehouse' ORDER BY created_at LIMIT 1");
                    $ws->execute([$companyId]);
                    $wid = $line['warehouse_id'] ?? $ws->fetchColumn();
                    if ($wid) {
                        $move = json_encode(['product_id' => $line['product_id'], 'warehouse_id' => $wid, 'qty' => -abs((float)($line['quantity'] ?? 1)), 'kind' => 'sale', 'note' => 'Sales invoice', 'date' => date('Y-m-d')]);
                        $pdo->prepare("INSERT INTO pb_records (id, company_id, type, data, created_by, created_at, updated_at) VALUES (?, ?, 'stock_move', ?, ?, ?, ?)")
                            ->execute([bin2hex(random_bytes(9)), $companyId, $move, $userId, $now, $now]);
                    }
                } catch (Exception $e) {}
            }
        }
        jsonResponse(['ok' => true]);
        break;

    case 'updateInvoiceStatus':
        $data = json_decode(file_get_contents('php://input'), true) ?? [];
        $now  = date('Y-m-d H:i:s');
        $pdo->prepare("UPDATE sales_invoices SET status=?, updated_at=? WHERE id=? AND company_id=?")
            ->execute([$data['status'], $now, $data['id'], $companyId]);
        jsonResponse(['ok' => true]);
        break;

    // â”€â”€ PAYMENTS â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
    case 'recordCustomerPayment':
        $data = json_decode(file_get_contents('php://input'), true) ?? [];
        $id   = bin2hex(random_bytes(9));
        $now  = date('Y-m-d H:i:s');
        $pdo->prepare("INSERT INTO customer_payments (id, company_id, customer_id, date, amount, reference, payment_method, status, notes, created_at, updated_at)
                       VALUES (?, ?, ?, ?, ?, ?, ?, 'COMPLETED', ?, ?, ?)")
            ->execute([$id, $companyId, $data['customer_id'], $data['date'] ?? $now,
                       $data['amount'], $data['reference'] ?? null, $data['payment_method'] ?? 'BANK_TRANSFER',
                       $data['notes'] ?? null, $now, $now]);
        jsonResponse(['id' => $id]);
        break;

    // â”€â”€ REPORTS â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
    case 'getCustomerStatement':
        $data   = json_decode(file_get_contents('php://input'), true) ?? [];
        $custId = $data['customerId'] ?? '';
        $invoices = $pdo->prepare("SELECT * FROM sales_invoices WHERE company_id=? AND customer_id=? ORDER BY issue_date");
        $invoices->execute([$companyId, $custId]);
        $payments = $pdo->prepare("SELECT * FROM customer_payments WHERE company_id=? AND customer_id=? ORDER BY date");
        $payments->execute([$companyId, $custId]);
        jsonResponse(['invoices' => $invoices->fetchAll(), 'payments' => $payments->fetchAll()]);
        break;

    case 'getAgingReport':
        $stmt = $pdo->prepare(
            "SELECT c.name as customer_name, i.invoice_number, i.issue_date, i.due_date,
                    i.total_amount, i.status,
                    DATEDIFF(NOW(), i.due_date) as days_overdue
             FROM sales_invoices i
             JOIN customers c ON c.id = i.customer_id
             WHERE i.company_id = ? AND i.status NOT IN ('PAID','CANCELLED')
             ORDER BY days_overdue DESC"
        );
        $stmt->execute([$companyId]);
        jsonResponse($stmt->fetchAll());
        break;

    default:
        jsonResponse(['error' => 'Unknown action'], 400);
}
?>
