<?php
// ledger.php
require_once 'db.php';
define('AUTH_AS_LIB', true);
require_once 'auth.php';

$userId = requireAuth();
$companyId = getActiveCompanyId($pdo, $userId);

$action = $_GET['action'] ?? '';

/**
 * Shared double-entry consolidation engine for Trial Balance, Balance Sheet, and Income Statement.
 * Ensures Opening Balances, Journal Entries, Sales Invoices (unpaid & paid), Customer Receipts,
 * Stock Purchases & Purchase Orders (unpaid & paid), Vendor Payments, Expenses, and Transactions
 * all flow accurately with zero double-counting.
 */
function computeConsolidatedAccountMap($pdo, $companyId, $start = null, $end = null) {
    $accountMap = [];
    $addBal = function($id, $name, $type, $subType, $debit, $credit) use (&$accountMap) {
        $name = trim((string)$name);
        if ($name === '') return;
        $k = strtolower($name);
        if (!isset($accountMap[$k])) {
            $accountMap[$k] = [
                'id'       => $id,
                'name'     => $name,
                'type'     => strtoupper($type ?: 'ASSET'),
                'sub_type' => $subType ?: '',
                'debit'    => 0.0,
                'credit'   => 0.0,
            ];
        }
        $accountMap[$k]['debit']  += (float)$debit;
        $accountMap[$k]['credit'] += (float)$credit;
    };

    $hasDateFilter = ($start !== null && $start !== '' && $start !== '1970-01-01') || ($end !== null && $end !== '' && $end !== '2099-12-31');
    $sDate = $start ?: '1970-01-01';
    $eDate = $end   ?: '2099-12-31';

    // 0. Opening Balances from Chart of Accounts (always included as cumulative starting position)
    $openingNetDiff = 0.0; // debit - credit
    $knownBankNames = [];
    try {
        $accStmt = $pdo->prepare("SELECT id, name, type, sub_type, opening_balance FROM accounts WHERE company_id = ? AND (is_archived = 0 OR is_archived IS NULL)");
        $accStmt->execute([$companyId]);
        foreach ($accStmt->fetchAll(PDO::FETCH_ASSOC) as $acc) {
            $knownBankNames[strtolower(trim($acc['name']))] = true;
            $ob = (float)($acc['opening_balance'] ?? 0);
            if (abs($ob) < 0.001) continue;
            $t = strtoupper($acc['type'] ?? 'ASSET');
            $isDebitNormal = in_array($t, ['ASSET', 'EXPENSE'], true);
            if (($isDebitNormal && $ob > 0) || (!$isDebitNormal && $ob < 0)) {
                $amt = abs($ob);
                $addBal($acc['id'], $acc['name'], $t, $acc['sub_type'], $amt, 0);
                $openingNetDiff += $amt;
            } else {
                $amt = abs($ob);
                $addBal($acc['id'], $acc['name'], $t, $acc['sub_type'], 0, $amt);
                $openingNetDiff -= $amt;
            }
        }
    } catch (Exception $e) {}

    // Also include bank_account opening balances from pb_records if not already in accounts
    try {
        $baStmt = $pdo->prepare("SELECT id, data FROM pb_records WHERE company_id = ? AND type = 'bank_account'");
        $baStmt->execute([$companyId]);
        foreach ($baStmt->fetchAll(PDO::FETCH_ASSOC) as $bar) {
            $d = json_decode($bar['data'] ?? '{}', true) ?: [];
            $ob = (float)($d['opening_balance'] ?? 0);
            $bName = trim($d['bank_name'] ?? $d['name'] ?? '');
            if ($ob > 0 && $bName !== '' && !isset($knownBankNames[strtolower($bName)])) {
                $addBal('v-ba-' . $bar['id'], $bName, 'ASSET', 'Cash', $ob, 0);
                $openingNetDiff += $ob;
                $knownBankNames[strtolower($bName)] = true;
            }
        }
    } catch (Exception $e) {}

    // Auto-balance opening balances with Opening Balance Equity
    if (abs($openingNetDiff) >= 0.01) {
        if ($openingNetDiff > 0) {
            $addBal('v-obe', 'Opening Balance Equity', 'EQUITY', 'Opening Equity', 0, $openingNetDiff);
        } else {
            $addBal('v-obe', 'Opening Balance Equity', 'EQUITY', 'Opening Equity', abs($openingNetDiff), 0);
        }
    }

    // 1. Posted Journal Entries & Lines (includes General Journal, Simple Accounting Entries, and AI Expense JEs)
    $journalRefs = [];
    try {
        $jeSql = "SELECT l.account_id as id, SUM(l.debit) as debit, SUM(l.credit) as credit, a.name, a.type, a.sub_type
                  FROM journal_lines l
                  JOIN journal_entries e ON l.journal_entry_id = e.id
                  JOIN accounts a ON l.account_id = a.id
                  WHERE e.company_id = ?";
        $jeParams = [$companyId];
        if ($hasDateFilter) {
            $jeSql .= " AND e.date >= ? AND e.date <= ?";
            $jeParams[] = $sDate . ' 00:00:00';
            $jeParams[] = $eDate . ' 23:59:59';
        }
        $jeSql .= " GROUP BY l.account_id, a.name, a.type, a.sub_type";
        $bals = $pdo->prepare($jeSql);
        $bals->execute($jeParams);
        foreach ($bals->fetchAll(PDO::FETCH_ASSOC) as $r) {
            $addBal($r['id'], $r['name'], $r['type'], $r['sub_type'], $r['debit'], $r['credit']);
        }

        // Collect journal entry references to prevent double-counting expenses that already posted a JE
        $refStmt = $pdo->prepare("SELECT reference FROM journal_entries WHERE company_id = ? AND reference IS NOT NULL AND reference != ''");
        $refStmt->execute([$companyId]);
        foreach ($refStmt->fetchAll(PDO::FETCH_COLUMN) as $ref) {
            $journalRefs[(string)$ref] = true;
        }
    } catch (Exception $e) {}

    // 2. Sales Invoices + Customer Payments / Receipts
    // First collect all receipt/payment settlements so we know which invoices have explicit payment records
    $paidInvoiceIds = [];
    $seenPaymentRefs = [];
    try {
        $rcStmt = $pdo->prepare("SELECT id, data, created_at FROM pb_records WHERE company_id = ? AND type = 'receipt'");
        $rcStmt->execute([$companyId]);
        foreach ($rcStmt->fetchAll(PDO::FETCH_ASSOC) as $rcr) {
            $d = json_decode($rcr['data'] ?? '{}', true) ?: [];
            $dt = substr($d['date'] ?? $rcr['created_at'] ?? '', 0, 10);
            if ($hasDateFilter && $dt && ($dt < $sDate || $dt > $eDate)) continue;
            $amt = (float)($d['amount'] ?? 0);
            if ($amt <= 0) continue;
            $method = !empty($d['payment_method']) ? ucwords(str_replace('_', ' ', strtolower($d['payment_method']))) : 'Cash / Bank';
            $cashName = (stripos($method, 'cash') !== false) ? 'Cash on Hand' : 'Bank Account (' . $method . ')';
            $addBal('v-cash-' . md5($cashName), $cashName, 'ASSET', 'Cash', $amt, 0);
            $addBal('v-ar', 'Accounts Receivable', 'ASSET', 'Current Asset', 0, $amt);
            if (!empty($d['invoice_id'])) $paidInvoiceIds[$d['invoice_id']] = true;
            if (!empty($d['number'])) $seenPaymentRefs[$d['number']] = true;
        }
    } catch (Exception $e) {}

    try {
        $cpSql = "SELECT id, amount, date, reference, payment_method FROM customer_payments WHERE company_id = ?";
        $cpParams = [$companyId];
        if ($hasDateFilter) {
            $cpSql .= " AND date >= ? AND date <= ?";
            $cpParams[] = $sDate;
            $cpParams[] = $eDate;
        }
        $cpStmt = $pdo->prepare($cpSql);
        $cpStmt->execute($cpParams);
        foreach ($cpStmt->fetchAll(PDO::FETCH_ASSOC) as $cp) {
            if (!empty($cp['reference']) && isset($seenPaymentRefs[$cp['reference']])) continue;
            $amt = (float)($cp['amount'] ?? 0);
            if ($amt <= 0) continue;
            $method = !empty($cp['payment_method']) ? ucwords(str_replace('_', ' ', strtolower($cp['payment_method']))) : 'Cash / Bank';
            $cashName = (stripos($method, 'cash') !== false) ? 'Cash on Hand' : 'Bank Account (' . $method . ')';
            $addBal('v-cash-' . md5($cashName), $cashName, 'ASSET', 'Cash', $amt, 0);
            $addBal('v-ar', 'Accounts Receivable', 'ASSET', 'Current Asset', 0, $amt);
        }
    } catch (Exception $e) {}

    // Now process ALL non-cancelled Sales Invoices so every recorded sale appears in Trial Balance & P&L
    try {
        $siSql = "SELECT id, total_amount, status, issue_date FROM sales_invoices WHERE company_id = ? AND (status IS NULL OR UPPER(status) != 'CANCELLED')";
        $siParams = [$companyId];
        if ($hasDateFilter) {
            $siSql .= " AND issue_date >= ? AND issue_date <= ?";
            $siParams[] = $sDate;
            $siParams[] = $eDate;
        }
        $siStmt = $pdo->prepare($siSql);
        $siStmt->execute($siParams);
        foreach ($siStmt->fetchAll(PDO::FETCH_ASSOC) as $inv) {
            $amt = (float)($inv['total_amount'] ?? 0);
            if ($amt <= 0) continue;
            // Record sale: Debit Accounts Receivable, Credit Sales Revenue
            $addBal('v-ar', 'Accounts Receivable', 'ASSET', 'Current Asset', $amt, 0);
            $addBal('v-sales', 'Sales Revenue', 'REVENUE', 'Operating Revenue', 0, $amt);

            // If marked PAID directly without a separate receipt row, settle AR -> Cash / Bank on Balance Sheet
            if (strtoupper($inv['status'] ?? '') === 'PAID' && !isset($paidInvoiceIds[$inv['id']])) {
                $addBal('v-cash-sales', 'Cash / Bank', 'ASSET', 'Cash', $amt, 0);
                $addBal('v-ar', 'Accounts Receivable', 'ASSET', 'Current Asset', 0, $amt);
            }
        }
    } catch (Exception $e) {}

    // 3. Business / AI / Manual Expenses (skip those already posted to journal_entries)
    try {
        $expSql = "SELECT e.id, e.category, e.bank_account_id, a.name as bank_name, ea.name as exp_acc_name, ea.type as exp_acc_type, e.amount, e.date
                   FROM expenses e
                   LEFT JOIN accounts a ON e.bank_account_id = a.id
                   LEFT JOIN accounts ea ON e.category = ea.id
                   WHERE e.company_id = ?";
        $expParams = [$companyId];
        if ($hasDateFilter) {
            $expSql .= " AND e.date >= ? AND e.date <= ?";
            $expParams[] = $sDate;
            $expParams[] = $eDate;
        }
        $expStmt = $pdo->prepare($expSql);
        $expStmt->execute($expParams);
        foreach ($expStmt->fetchAll(PDO::FETCH_ASSOC) as $exp) {
            if (isset($journalRefs[(string)$exp['id']])) continue; // Already in journal_lines
            $amt = (float)($exp['amount'] ?? 0);
            if ($amt <= 0) continue;
            $cat = ucfirst(trim($exp['exp_acc_name'] ?: ($exp['category'] ?: 'General Expense')));
            $accType = strtoupper($exp['exp_acc_type'] ?: 'EXPENSE');
            $bankName = $exp['bank_name'] ?: 'Cash / Bank';
            $bankId = $exp['bank_account_id'] ?: ('v-cash-' . md5($bankName));
            $addBal('v-exp-' . md5($cat), $cat, $accType, $accType === 'ASSET' ? 'Fixed Asset' : 'Operating Expense', $amt, 0);
            $addBal($bankId, $bankName, 'ASSET', 'Cash', 0, $amt);
        }
    } catch (Exception $e) {}

    // 4. Manual Transactions (Money In / Money Out; exclude receipts & vendor_payments already handled above)
    try {
        $txSql = "SELECT t.direction, t.category, t.category_id as bank_account_id, a.name as bank_name, SUM(t.amount) as sum
                  FROM transactions t
                  LEFT JOIN accounts a ON t.category_id = a.id
                  WHERE t.company_id = ? AND (t.source IS NULL OR t.source NOT IN ('receipt', 'vendor_payment'))";
        $txParams = [$companyId];
        if ($hasDateFilter) {
            $txSql .= " AND t.occurred_on >= ? AND t.occurred_on <= ?";
            $txParams[] = $sDate;
            $txParams[] = $eDate;
        }
        $txSql .= " GROUP BY t.direction, t.category, t.category_id, a.name";
        $txStmt = $pdo->prepare($txSql);
        $txStmt->execute($txParams);
        foreach ($txStmt->fetchAll(PDO::FETCH_ASSOC) as $tx) {
            $amt = (float)$tx['sum'];
            if ($amt <= 0) continue;
            $cat = ucfirst(trim($tx['category'] ?: 'General'));
            $bankName = $tx['bank_name'] ?: 'Cash / Bank';
            $bankId = $tx['bank_account_id'] ?: ('v-cash-' . md5($bankName));
            if ($tx['direction'] === 'inflow') {
                $addBal($bankId, $bankName, 'ASSET', 'Cash', $amt, 0);
                // Classify as Equity/Liability only for explicit capital/owner/loan categories; all other business inflows go to Revenue (P&L)
                $isEquity = (bool)preg_match('/\b(capital|equity|owner|investment|opening|funding)\b/i', $cat);
                $isLoan   = (bool)preg_match('/\b(loan|borrowing|debt)\b/i', $cat);
                $type = $isEquity ? 'EQUITY' : ($isLoan ? 'LIABILITY' : 'REVENUE');
                $addBal('v-cat-' . md5($cat), $cat, $type, $type === 'REVENUE' ? 'Operating Revenue' : '', 0, $amt);
            } else {
                $addBal('v-cat-' . md5($cat), $cat, 'EXPENSE', 'Operating Expense', $amt, 0);
                $addBal($bankId, $bankName, 'ASSET', 'Cash', 0, $amt);
            }
        }
    } catch (Exception $e) {}

    // 5. ProfitBooks Modules (Stock Purchases, Purchase Orders, Vendor Payments, Simple Entries, Payroll, Reimbursements, Credit Notes)
    try {
        $pbStmt = $pdo->prepare("SELECT id, type, data, created_at FROM pb_records WHERE company_id = ? AND type IN ('stock_purchase', 'purchase_order', 'vendor_payment', 'simple_entry', 'payroll_run', 'reimbursement', 'credit_note')");
        $pbStmt->execute([$companyId]);
        $pbRows = $pbStmt->fetchAll(PDO::FETCH_ASSOC);

        // Index paid vendor payments and converted POs first to avoid double counting
        $paidPurchaseIds = [];
        $convertedPoIds  = [];
        foreach ($pbRows as $r) {
            $d = json_decode($r['data'] ?? '{}', true) ?: [];
            if ($r['type'] === 'vendor_payment' && !empty($d['purchase_order_id'])) {
                $paidPurchaseIds[$d['purchase_order_id']] = true;
            }
            if ($r['type'] === 'stock_purchase' && !empty($d['po_id'])) {
                $convertedPoIds[$d['po_id']] = true;
            }
        }

        foreach ($pbRows as $pbr) {
            $d = json_decode($pbr['data'] ?? '{}', true) ?: [];
            $t = $pbr['type'];
            $dt = substr($d['bill_date'] ?? $d['order_date'] ?? $d['payment_date'] ?? $d['date'] ?? $pbr['created_at'] ?? '', 0, 10);
            if ($hasDateFilter && $dt && ($dt < $sDate || $dt > $eDate)) continue;

            if ($t === 'stock_purchase') {
                $amt = (float)($d['total_amount'] ?? 0);
                if ($amt <= 0) continue;
                // Debit Inventory Asset, Credit Accounts Payable
                $addBal('v-inv', 'Inventory / Stock Purchases', 'ASSET', 'Current Asset', $amt, 0);
                $addBal('v-ap', 'Accounts Payable', 'LIABILITY', 'Current Liability', 0, $amt);
                // If marked PAID directly without a separate vendor_payment row, settle AP -> Cash / Bank
                if (strtoupper($d['status'] ?? '') === 'PAID' && !isset($paidPurchaseIds[$pbr['id']])) {
                    $addBal('v-ap', 'Accounts Payable', 'LIABILITY', 'Current Liability', $amt, 0);
                    $addBal('v-cash-sp', 'Cash / Bank', 'ASSET', 'Cash', 0, $amt);
                }
            } elseif ($t === 'purchase_order') {
                // Only include POs that are RECEIVED / BILLED / PAID and NOT already converted to a stock_purchase
                $st = strtoupper($d['status'] ?? '');
                if (!in_array($st, ['RECEIVED', 'BILLED', 'PAID'], true)) continue;
                if (isset($convertedPoIds[$pbr['id']])) continue;
                $amt = (float)($d['total_amount'] ?? 0);
                if ($amt <= 0) continue;
                $addBal('v-inv', 'Inventory / Stock Purchases', 'ASSET', 'Current Asset', $amt, 0);
                $addBal('v-ap', 'Accounts Payable', 'LIABILITY', 'Current Liability', 0, $amt);
                if ($st === 'PAID' && !isset($paidPurchaseIds[$pbr['id']])) {
                    $addBal('v-ap', 'Accounts Payable', 'LIABILITY', 'Current Liability', $amt, 0);
                    $addBal('v-cash-po', 'Cash / Bank', 'ASSET', 'Cash', 0, $amt);
                }
            } elseif ($t === 'vendor_payment') {
                $amt = (float)($d['amount'] ?? 0);
                if ($amt <= 0) continue;
                $method = !empty($d['payment_method']) ? ucwords(str_replace('_', ' ', strtolower($d['payment_method']))) : 'Cash / Bank';
                $cashName = (stripos($method, 'cash') !== false) ? 'Cash on Hand' : 'Bank Account (' . $method . ')';
                $addBal('v-ap', 'Accounts Payable', 'LIABILITY', 'Current Liability', $amt, 0);
                $addBal('v-cash-' . md5($cashName), $cashName, 'ASSET', 'Cash', 0, $amt);
            } elseif ($t === 'simple_entry') {
                // Skip if already posted into journal_entries/journal_lines
                if (!empty($d['journal_entry_id'])) continue;
                $amt = (float)($d['amount'] ?? 0);
                if ($amt <= 0) continue;
                $debitName = $d['debit_account_name'] ?? 'General Account';
                $creditName = $d['credit_account_name'] ?? 'General Account';
                $addBal($d['debit_account_id'] ?? 'v-se-dr', $debitName, 'ASSET', '', $amt, 0);
                $addBal($d['credit_account_id'] ?? 'v-se-cr', $creditName, 'LIABILITY', '', 0, $amt);
            } elseif ($t === 'payroll_run') {
                $amt = (float)($d['total_net'] ?? $d['total_gross'] ?? 0);
                if ($amt <= 0) continue;
                $addBal('v-payroll-exp', 'Payroll & Salaries Expense', 'EXPENSE', 'Operating Expense', $amt, 0);
                $addBal('v-cash-pay', 'Cash / Bank', 'ASSET', 'Cash', 0, $amt);
            } elseif ($t === 'reimbursement') {
                $amt = (float)($d['amount'] ?? 0);
                if ($amt <= 0) continue;
                $addBal('v-reimb-exp', 'Employee Reimbursements', 'EXPENSE', 'Operating Expense', $amt, 0);
                $st = strtoupper($d['status'] ?? '');
                if ($st === 'PAID') {
                    $addBal('v-cash-reimb', 'Cash / Bank', 'ASSET', 'Cash', 0, $amt);
                } else {
                    $addBal('v-ap', 'Accounts Payable', 'LIABILITY', 'Current Liability', 0, $amt);
                }
            } elseif ($t === 'credit_note') {
                $amt = (float)($d['amount'] ?? $d['total_amount'] ?? 0);
                if ($amt <= 0) continue;
                $addBal('v-sales-ret', 'Sales Returns & Credit Notes', 'REVENUE', 'Contra Revenue', $amt, 0);
                $addBal('v-ar', 'Accounts Receivable', 'ASSET', 'Current Asset', 0, $amt);
            }
        }
    } catch (Exception $e) {}

    return $accountMap;
}

switch ($action) {
    case 'createJournalEntry':
        $raw  = json_decode(file_get_contents('php://input'), true) ?? [];
        $data = $raw['data'] ?? $raw;
        $id   = bin2hex(random_bytes(9));
        $now  = date('Y-m-d H:i:s');
        $date = !empty($data['date']) ? $data['date'] : $now;
        
        $pdo->beginTransaction();
        try {
            $stmt = $pdo->prepare("INSERT INTO journal_entries (id, company_id, date, description, reference, status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, 'POSTED', ?, ?)");
            $stmt->execute([$id, $companyId, $date, $data['description'] ?? '', $data['reference'] ?? null, $now, $now]);
            
            $lineStmt = $pdo->prepare("INSERT INTO journal_lines (id, journal_entry_id, account_id, debit, credit, created_at) VALUES (?, ?, ?, ?, ?, ?)");
            foreach ($data['lines'] as $line) {
                $lid = bin2hex(random_bytes(9));
                $lineStmt->execute([$lid, $id, $line['accountId'], $line['debit'] ?? 0, $line['credit'] ?? 0, $now]);
            }
            $pdo->commit();
            jsonResponse(["id" => $id]);
        } catch(Exception $e) {
            $pdo->rollBack();
            jsonResponse(["error" => $e->getMessage()], 500);
        }
        break;

    case 'listJournalEntries':
        $stmt = $pdo->prepare("SELECT * FROM journal_entries WHERE company_id = ? ORDER BY date DESC, created_at DESC");
        $stmt->execute([$companyId]);
        $entries = $stmt->fetchAll();
        
        $linesStmt = $pdo->prepare("SELECT l.*, a.name as account_name FROM journal_lines l LEFT JOIN accounts a ON l.account_id = a.id WHERE journal_entry_id IN (SELECT id FROM journal_entries WHERE company_id = ?)");
        $linesStmt->execute([$companyId]);
        $lines = $linesStmt->fetchAll();
        
        $linesByEntry = [];
        foreach ($lines as $line) {
            $linesByEntry[$line['journal_entry_id']][] = [
                'id' => $line['id'],
                'accountId' => $line['account_id'],
                'debit' => (float)$line['debit'],
                'credit' => (float)$line['credit'],
                'account' => ['name' => $line['account_name']]
            ];
        }
        
        foreach ($entries as &$entry) {
            $entry['date'] = substr($entry['date'], 0, 10);
            $entry['lines'] = $linesByEntry[$entry['id']] ?? [];
        }
        jsonResponse($entries);
        break;

    case 'getAccountStatement':
        $raw    = json_decode(file_get_contents('php://input'), true) ?? [];
        $data   = $raw['data'] ?? $raw;
        $accId  = $data['accountId'] ?? '';
        $start  = $data['startDate'] ?? '1970-01-01';
        $end    = $data['endDate'] ?? '2099-12-31';

        // Fetch account details
        $accStmt = $pdo->prepare("SELECT * FROM accounts WHERE id = ? AND company_id = ?");
        $accStmt->execute([$accId, $companyId]);
        $account = $accStmt->fetch();

        if (!$account) {
            jsonResponse(["error" => "Account not found"], 404);
        }

        // Fetch journal lines for this account within date range
        $stmt = $pdo->prepare(
            "SELECT l.id, l.debit, l.credit, e.id as entry_id, e.date, e.description, e.reference
             FROM journal_lines l
             JOIN journal_entries e ON e.id = l.journal_entry_id
             WHERE l.account_id = ? AND e.company_id = ? AND e.date >= ? AND e.date <= ?
             ORDER BY e.date ASC, e.created_at ASC"
        );
        $stmt->execute([$accId, $companyId, $start . ' 00:00:00', $end . ' 23:59:59']);
        $lines = $stmt->fetchAll();

        $transactions = [];
        $runningBalance = (float)($account['opening_balance'] ?? 0);
        foreach ($lines as $line) {
            $debit = (float)$line['debit'];
            $credit = (float)$line['credit'];
            // Adjust running balance based on account type
            if (in_array(strtoupper($account['type'] ?? ''), ['ASSET', 'EXPENSE'])) {
                $runningBalance += ($debit - $credit);
            } else {
                $runningBalance += ($credit - $debit);
            }
            $transactions[] = [
                'id' => $line['id'],
                'date' => substr($line['date'], 0, 10),
                'description' => $line['description'],
                'reference' => $line['reference'],
                'debit' => $debit,
                'credit' => $credit,
                'runningBalance' => $runningBalance,
            ];
        }

        jsonResponse([
            'account' => [
                'id' => $account['id'],
                'name' => $account['name'],
                'code' => $account['code'],
                'type' => $account['type'],
                'openingBalance' => (float)$account['opening_balance'],
            ],
            'startDate' => $start,
            'endDate' => $end,
            'transactions' => $transactions,
            'closingBalance' => $runningBalance,
        ]);
        break;

    case 'createJournalTemplate':
        $raw  = json_decode(file_get_contents('php://input'), true) ?? [];
        $data = $raw['data'] ?? $raw;
        $id   = bin2hex(random_bytes(9));
        $now  = date('Y-m-d H:i:s');

        $pdo->beginTransaction();
        try {
            $stmt = $pdo->prepare("INSERT INTO journal_templates (id, company_id, name, description, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)");
            $stmt->execute([$id, $companyId, $data['name'] ?? 'Template', $data['description'] ?? null, $now, $now]);

            $lineStmt = $pdo->prepare("INSERT INTO template_lines (id, template_id, account_id, debitRatio, creditRatio, is_fixed_amount, created_at) VALUES (?, ?, ?, ?, ?, 0, ?)");
            foreach ($data['lines'] ?? [] as $line) {
                $lid = bin2hex(random_bytes(9));
                $lineStmt->execute([$lid, $id, $line['accountId'], $line['debitRatio'] ?? 0, $line['creditRatio'] ?? 0, $now]);
            }
            $pdo->commit();
            jsonResponse(["id" => $id]);
        } catch (Exception $e) {
            $pdo->rollBack();
            jsonResponse(["error" => $e->getMessage()], 500);
        }
        break;

    case 'listJournalTemplates':
        $stmt = $pdo->prepare("SELECT * FROM journal_templates WHERE company_id = ? ORDER BY created_at DESC");
        $stmt->execute([$companyId]);
        $templates = $stmt->fetchAll();

        $linesStmt = $pdo->prepare("SELECT l.*, a.name as account_name FROM template_lines l LEFT JOIN accounts a ON l.account_id = a.id WHERE template_id IN (SELECT id FROM journal_templates WHERE company_id = ?)");
        $linesStmt->execute([$companyId]);
        $lines = $linesStmt->fetchAll();

        $linesByTemplate = [];
        foreach ($lines as $line) {
            $linesByTemplate[$line['template_id']][] = [
                'id' => $line['id'],
                'accountId' => $line['account_id'],
                'debitRatio' => (float)$line['debitRatio'],
                'creditRatio' => (float)$line['creditRatio'],
                'account' => ['name' => $line['account_name']]
            ];
        }

        foreach ($templates as &$t) {
            $t['templateLines'] = $linesByTemplate[$t['id']] ?? [];
        }
        jsonResponse($templates);
        break;

    case 'getTrialBalance':
        $accountMap = computeConsolidatedAccountMap($pdo, $companyId);

        // Net Balances consolidation
        $finalBalances = [];
        $totDebit = 0.0;
        $totCredit = 0.0;
        foreach ($accountMap as $acc) {
            $dr = (float)$acc['debit'];
            $cr = (float)$acc['credit'];
            $netDr = 0.0;
            $netCr = 0.0;
            if ($dr > $cr) {
                $netDr = $dr - $cr;
            } elseif ($cr > $dr) {
                $netCr = $cr - $dr;
            }
            if ($netDr > 0.005 || $netCr > 0.005) {
                $finalBalances[] = [
                    'id' => $acc['id'],
                    'name' => $acc['name'],
                    'type' => $acc['type'] ?: 'GENERAL',
                    'sub_type' => $acc['sub_type'] ?: '',
                    'debit' => round($netDr, 2),
                    'credit' => round($netCr, 2),
                    'grossDebit' => round($dr, 2),
                    'grossCredit' => round($cr, 2),
                ];
                $totDebit += $netDr;
                $totCredit += $netCr;
            }
        }

        // Sort by standard accounting order: ASSET, LIABILITY, EQUITY, REVENUE, EXPENSE
        usort($finalBalances, function($a, $b) {
            $order = ['ASSET' => 1, 'LIABILITY' => 2, 'EQUITY' => 3, 'REVENUE' => 4, 'EXPENSE' => 5];
            $oa = $order[$a['type']] ?? 9;
            $ob = $order[$b['type']] ?? 9;
            if ($oa !== $ob) return $oa - $ob;
            return strcasecmp($a['name'], $b['name']);
        });

        jsonResponse([
            'balances' => $finalBalances,
            'totalDebit' => round($totDebit, 2),
            'totalCredit' => round($totCredit, 2),
            'isBalanced' => abs($totDebit - $totCredit) < 0.01,
            'difference' => round(abs($totDebit - $totCredit), 2)
        ]);
        break;

    case 'getFinancialStatements':
        $raw    = json_decode(file_get_contents('php://input'), true) ?? [];
        $data   = $raw['data'] ?? $raw;
        $start  = $data['startDate'] ?? null;
        $end    = $data['endDate'] ?? null;

        $accountMap = computeConsolidatedAccountMap($pdo, $companyId, $start, $end);

        $incStmt = ['revenue' => 0.0, 'cogs' => 0.0, 'grossProfit' => 0.0, 'expenses' => 0.0, 'netProfit' => 0.0, 'details' => []];
        $balSheet = ['assets' => 0.0, 'liabilities' => 0.0, 'equity' => 0.0, 'details' => []];

        foreach ($accountMap as $b) {
            $type = strtoupper($b['type'] ?? '');
            $item = ['id' => $b['id'], 'name' => $b['name'], 'type' => $type, 'subType' => $b['sub_type']];

            if ($type === 'REVENUE') {
                $val = round((float)$b['credit'] - (float)$b['debit'], 2);
                if (abs($val) < 0.01) continue;
                $incStmt['revenue'] += $val;
                $item['balance'] = $val;
                $incStmt['details'][] = $item;
            } elseif ($type === 'EXPENSE') {
                $val = round((float)$b['debit'] - (float)$b['credit'], 2);
                if (abs($val) < 0.01) continue;
                if (stripos($b['sub_type'] ?? '', 'Cost of Goods') !== false) {
                    $incStmt['cogs'] += $val;
                } else {
                    $incStmt['expenses'] += $val;
                }
                $item['balance'] = $val;
                $incStmt['details'][] = $item;
            } elseif ($type === 'ASSET') {
                $val = round((float)$b['debit'] - (float)$b['credit'], 2);
                if (abs($val) < 0.01) continue;
                $balSheet['assets'] += $val;
                $item['balance'] = $val;
                $balSheet['details'][] = $item;
            } elseif ($type === 'LIABILITY') {
                $val = round((float)$b['credit'] - (float)$b['debit'], 2);
                if (abs($val) < 0.01) continue;
                $balSheet['liabilities'] += $val;
                $item['balance'] = $val;
                $balSheet['details'][] = $item;
            } elseif ($type === 'EQUITY') {
                $val = round((float)$b['credit'] - (float)$b['debit'], 2);
                if (abs($val) < 0.01) continue;
                $balSheet['equity'] += $val;
                $item['balance'] = $val;
                $balSheet['details'][] = $item;
            }
        }

        $incStmt['revenue']     = round($incStmt['revenue'], 2);
        $incStmt['cogs']        = round($incStmt['cogs'], 2);
        $incStmt['expenses']    = round($incStmt['expenses'], 2);
        $incStmt['grossProfit'] = round($incStmt['revenue'] - $incStmt['cogs'], 2);
        $incStmt['netProfit']   = round($incStmt['grossProfit'] - $incStmt['expenses'], 2);

        $balSheet['assets']      = round($balSheet['assets'], 2);
        $balSheet['liabilities'] = round($balSheet['liabilities'], 2);
        $balSheet['equity']      = round($balSheet['equity'] + $incStmt['netProfit'], 2); // Current Year Earnings

        jsonResponse(["incomeStatement" => $incStmt, "balanceSheet" => $balSheet]);
        break;

    default:
        jsonResponse(["error" => "Unknown action"], 400);
}
?>
