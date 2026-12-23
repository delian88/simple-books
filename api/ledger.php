<?php
// ledger.php
require_once 'db.php';
require_once 'coa.php';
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
    $accountCodes = [];
    $addBal = function($id, $name, $type, $subType, $debit, $credit, $detail = null, $code = '') use (&$accountMap, &$accountCodes) {
        $name = trim((string)$name);
        if ($name === '') return;
        $k = strtolower($name);
        if (!isset($accountMap[$k])) {
            $accountMap[$k] = [
                'id'       => $id,
                'code'     => $code ?: ($accountCodes[$k] ?? ''),
                'name'     => $name,
                'type'     => strtoupper($type ?: 'ASSET'),
                'sub_type' => $subType ?: '',
                'debit'    => 0.0,
                'credit'   => 0.0,
                'entries'  => [],
            ];
        } elseif ($code && empty($accountMap[$k]['code'])) {
            $accountMap[$k]['code'] = $code;
        }
        $dr = (float)$debit;
        $cr = (float)$credit;
        $accountMap[$k]['debit']  += $dr;
        $accountMap[$k]['credit'] += $cr;
        if ($detail !== null && ($dr > 0.001 || $cr > 0.001)) {
            $accountMap[$k]['entries'][] = [
                'date'        => substr((string)($detail['date'] ?? ''), 0, 10),
                'source'      => (string)($detail['source'] ?? 'Entry'),
                'reference'   => (string)($detail['reference'] ?? ''),
                'description' => (string)($detail['description'] ?? ''),
                'debit'       => round($dr, 2),
                'credit'      => round($cr, 2),
            ];
        }
    };

    $hasDateFilter = ($start !== null && $start !== '' && $start !== '1970-01-01') || ($end !== null && $end !== '' && $end !== '2099-12-31');
    $sDate = $start ?: '1970-01-01';
    $eDate = $end   ?: '2099-12-31';

    // 0. Opening Balances from Chart of Accounts (always included as cumulative starting position)
    $openingNetDiff = 0.0; // debit - credit
    $knownBankNames = [];
    try {
        $accStmt = $pdo->prepare("SELECT id, code, name, type, sub_type, opening_balance, created_at FROM accounts WHERE company_id = ? AND (is_archived = 0 OR is_archived IS NULL)");
        $accStmt->execute([$companyId]);
        foreach ($accStmt->fetchAll(PDO::FETCH_ASSOC) as $acc) {
            $lk = strtolower(trim($acc['name']));
            if (!empty($acc['code'])) $accountCodes[$lk] = $acc['code'];
            $ob = (float)($acc['opening_balance'] ?? 0);
            if (abs($ob) < 0.001) continue;
            $knownBankNames[$lk] = true;
            $t = strtoupper($acc['type'] ?? 'ASSET');
            $isDebitNormal = in_array($t, ['ASSET', 'EXPENSE'], true);
            $obDetail = [
                'date'        => $acc['created_at'] ?? date('Y-m-d'),
                'source'      => 'Opening Balance',
                'reference'   => $acc['code'] ? ('OB-' . $acc['code']) : 'OPENING',
                'description' => 'Opening balance for ' . $acc['name'],
            ];
            $enriched = enrichAccountWithCoaMeta($acc);
            $isDebitNormal = ($enriched['normal_balance'] === 'Dr');
            if (($isDebitNormal && $ob > 0) || (!$isDebitNormal && $ob < 0)) {
                $amt = koboRound(abs($ob));
                $addBal($acc['id'], $acc['name'], $t, $acc['sub_type'], $amt, 0, $obDetail, $acc['code'] ?? '');
                $openingNetDiff += $amt;
            } else {
                $amt = koboRound(abs($ob));
                $addBal($acc['id'], $acc['name'], $t, $acc['sub_type'], 0, $amt, $obDetail, $acc['code'] ?? '');
                $openingNetDiff -= $amt;
            }
        }
    } catch (Exception $e) {}

    // Also include bank_account opening balances from pb_records if not already posted with a non-zero opening balance in accounts
    try {
        $baStmt = $pdo->prepare("SELECT id, data, created_at FROM pb_records WHERE company_id = ? AND type = 'bank_account'");
        $baStmt->execute([$companyId]);
        $nextBankCode = 1011;
        foreach ($baStmt->fetchAll(PDO::FETCH_ASSOC) as $bar) {
            $d = json_decode($bar['data'] ?? '{}', true) ?: [];
            $ob = koboRound((float)($d['opening_balance'] ?? 0));
            $bankTitle = trim((string)($d['bank_name'] ?? $d['name'] ?? ''));
            $accTitle  = trim((string)($d['account_name'] ?? ''));
            $bName = ($bankTitle && $accTitle && strtolower($bankTitle) !== strtolower($accTitle))
                ? "$bankTitle — $accTitle"
                : ($bankTitle ?: $accTitle);
            if ($ob > 0 && $bName !== '' && !isset($knownBankNames[strtolower($bName)]) && !isset($knownBankNames[strtolower($bankTitle)])) {
                $isCash = stripos((string)($d['account_type'] ?? ''), 'cash') !== false;
                $code = $isCash ? '1001' : (string)$nextBankCode++;
                $addBal('v-ba-' . $bar['id'], $bName, 'ASSET', 'Current assets', $ob, 0, [
                    'date'        => $bar['created_at'] ?? date('Y-m-d'),
                    'source'      => 'Bank Opening Balance',
                    'reference'   => $d['account_number'] ?? 'BANK-OB',
                    'description' => trim(($d['account_type'] ?? 'Bank Account') . (!empty($d['account_number']) ? ' · Acct #' . $d['account_number'] : '')),
                ], $code);
                $openingNetDiff += $ob;
                $knownBankNames[strtolower($bName)] = true;
            }
        }
    } catch (Exception $e) {}

    // Auto-balance opening balances with 3000 Opening Balance Equity
    if (abs($openingNetDiff) >= 0.01) {
        $obeDetail = [
            'date'        => date('Y-m-d'),
            'source'      => 'Opening Balance',
            'reference'   => 'OB-EQUITY',
            'description' => 'Auto-balancing offset for account opening balances',
        ];
        if ($openingNetDiff > 0) {
            $addBal('v-obe', 'Opening Balance Equity', 'EQUITY', "Owner's funds", 0, koboRound($openingNetDiff), $obeDetail, '3000');
        } else {
            $addBal('v-obe', 'Opening Balance Equity', 'EQUITY', "Owner's funds", koboRound(abs($openingNetDiff)), 0, $obeDetail, '3000');
        }
    }

    // 1. Posted Journal Entries & Lines (includes General Journal, Simple Accounting Entries, and AI/Manual Expense JEs)
    $journalRefs = [];
    try {
        $jeSql = "SELECT l.account_id as id, l.debit, l.credit, a.code, a.name, a.type, a.sub_type, e.date, e.reference, e.description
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
        $jeSql .= " ORDER BY e.date DESC";
        $bals = $pdo->prepare($jeSql);
        $bals->execute($jeParams);
        foreach ($bals->fetchAll(PDO::FETCH_ASSOC) as $r) {
            $addBal($r['id'], $r['name'], $r['type'], $r['sub_type'], $r['debit'], $r['credit'], [
                'date'        => $r['date'],
                'source'      => 'Journal Entry',
                'reference'   => $r['reference'] ?: 'JV',
                'description' => $r['description'] ?: 'Posted journal entry',
            ], $r['code'] ?? '');
        }

        // Collect journal entry references to prevent double-counting expenses that already posted a JE
        $refStmt = $pdo->prepare("SELECT reference FROM journal_entries WHERE company_id = ? AND reference IS NOT NULL AND reference != ''");
        $refStmt->execute([$companyId]);
        foreach ($refStmt->fetchAll(PDO::FETCH_COLUMN) as $ref) {
            $journalRefs[(string)$ref] = true;
        }
    } catch (Exception $e) {}

    // 2. Sales Invoices + Customer Payments / Receipts (aligned with RULE-CASH_SALE-v1 & COA-v1)
    $paidInvoiceIds = [];
    $seenPaymentRefs = [];
    try {
        $rcStmt = $pdo->prepare("SELECT id, data, created_at FROM pb_records WHERE company_id = ? AND type = 'receipt'");
        $rcStmt->execute([$companyId]);
        foreach ($rcStmt->fetchAll(PDO::FETCH_ASSOC) as $rcr) {
            $d = json_decode($rcr['data'] ?? '{}', true) ?: [];
            $dt = substr($d['date'] ?? $rcr['created_at'] ?? '', 0, 10);
            if ($hasDateFilter && $dt && ($dt < $sDate || $dt > $eDate)) continue;
            $amt = koboRound((float)($d['amount'] ?? 0));
            if ($amt <= 0) continue;
            $method = strtolower((string)($d['payment_method'] ?? 'bank'));
            $isCash = (strpos($method, 'cash') !== false);
            $cashCode = $isCash ? '1000' : '1010';
            $cashName = $isCash ? 'Cash' : 'Bank';
            $rcDetail = [
                'date'        => $dt,
                'source'      => 'Customer Receipt',
                'reference'   => $d['number'] ?? ('RCP-' . substr($rcr['id'], 0, 6)),
                'description' => ($d['customer_name'] ?? 'Customer') . (!empty($d['notes']) ? ' - ' . $d['notes'] : ''),
            ];
            $addBal('v-cash-' . $cashCode, $cashName, 'ASSET', 'Current assets', $amt, 0, $rcDetail, $cashCode);
            $addBal('v-debtors', 'Debtors', 'ASSET', 'Current assets', 0, $amt, $rcDetail, '1100');
            if (!empty($d['invoice_id'])) $paidInvoiceIds[$d['invoice_id']] = true;
            if (!empty($d['number'])) $seenPaymentRefs[$d['number']] = true;
        }
    } catch (Exception $e) {}

    try {
        $cpSql = "SELECT cp.id, cp.amount, cp.date, cp.reference, cp.payment_method, cp.notes, c.name as customer_name
                  FROM customer_payments cp
                  LEFT JOIN customers c ON c.id = cp.customer_id
                  WHERE cp.company_id = ?";
        $cpParams = [$companyId];
        if ($hasDateFilter) {
            $cpSql .= " AND cp.date >= ? AND cp.date <= ?";
            $cpParams[] = $sDate;
            $cpParams[] = $eDate;
        }
        $cpStmt = $pdo->prepare($cpSql);
        $cpStmt->execute($cpParams);
        foreach ($cpStmt->fetchAll(PDO::FETCH_ASSOC) as $cp) {
            if (!empty($cp['reference']) && isset($seenPaymentRefs[$cp['reference']])) continue;
            $amt = koboRound((float)($cp['amount'] ?? 0));
            if ($amt <= 0) continue;
            $method = strtolower((string)($cp['payment_method'] ?? 'bank'));
            $isCash = (strpos($method, 'cash') !== false);
            $cashCode = $isCash ? '1000' : '1010';
            $cashName = $isCash ? 'Cash' : 'Bank';
            $cpDetail = [
                'date'        => $cp['date'],
                'source'      => 'Customer Payment',
                'reference'   => $cp['reference'] ?: 'PAY',
                'description' => ($cp['customer_name'] ?: 'Customer') . ($cp['notes'] ? ' - ' . $cp['notes'] : ''),
            ];
            $addBal('v-cash-' . $cashCode, $cashName, 'ASSET', 'Current assets', $amt, 0, $cpDetail, $cashCode);
            $addBal('v-debtors', 'Debtors', 'ASSET', 'Current assets', 0, $amt, $cpDetail, '1100');
        }
    } catch (Exception $e) {}

    // Preload perpetual COGS per sales invoice from stock_move records (RULE-CASH_SALE-v1 §2 & §3)
    $cogsByInvoice = [];
    try {
        $smStmt = $pdo->prepare("SELECT data FROM pb_records WHERE company_id = ? AND type = 'stock_move'");
        $smStmt->execute([$companyId]);
        $prodCosts = [];
        $pStmt = $pdo->prepare("SELECT id, data FROM pb_records WHERE company_id = ? AND type = 'product'");
        $pStmt->execute([$companyId]);
        foreach ($pStmt->fetchAll(PDO::FETCH_ASSOC) as $pr) {
            $pd = json_decode($pr['data'] ?? '{}', true) ?: [];
            $prodCosts[$pr['id']] = (float)($pd['cost_price'] ?? $pd['purchase_price'] ?? 0);
        }
        foreach ($smStmt->fetchAll(PDO::FETCH_ASSOC) as $smr) {
            $sd = json_decode($smr['data'] ?? '{}', true) ?: [];
            if (($sd['kind'] ?? '') !== 'sale') continue;
            $invIdKey = $sd['invoice_id'] ?? '';
            if (!$invIdKey) continue;
            $qtySold = abs((float)($sd['qty'] ?? 0));
            $unitCost = isset($sd['unit_cost']) ? (float)$sd['unit_cost'] : ($prodCosts[$sd['product_id'] ?? ''] ?? 0);
            $lineCogs = isset($sd['cogs']) && (float)$sd['cogs'] > 0 ? (float)$sd['cogs'] : koboRound($qtySold * $unitCost);
            if ($lineCogs > 0) {
                $cogsByInvoice[$invIdKey] = koboRound(($cogsByInvoice[$invIdKey] ?? 0.0) + $lineCogs);
            }
        }
    } catch (Exception $e) {}

    // Process ALL non-cancelled Sales Invoices using RULE-CASH_SALE-v1 (VAT split + COGS/Stock + zero-line omission)
    try {
        $siSql = "SELECT i.id, i.invoice_number, i.subtotal, i.tax_amount, i.total_amount, i.status, i.issue_date, c.name as customer_name
                  FROM sales_invoices i
                  LEFT JOIN customers c ON c.id = i.customer_id
                  WHERE i.company_id = ? AND (i.status IS NULL OR UPPER(i.status) != 'CANCELLED')";
        $siParams = [$companyId];
        if ($hasDateFilter) {
            $siSql .= " AND i.issue_date >= ? AND i.issue_date <= ?";
            $siParams[] = $sDate;
            $siParams[] = $eDate;
        }
        $siStmt = $pdo->prepare($siSql);
        $siStmt->execute($siParams);
        foreach ($siStmt->fetchAll(PDO::FETCH_ASSOC) as $inv) {
            $gross = koboRound((float)($inv['total_amount'] ?? 0));
            if ($gross <= 0) continue;
            $vat = koboRound((float)($inv['tax_amount'] ?? 0));
            $net = koboRound((float)($inv['subtotal'] ?? 0));
            if ($net <= 0 || abs(($net + $vat) - $gross) > 0.02) {
                $net = koboRound(max(0, $gross - $vat));
            }
            $isDirectCashSale = (strtoupper($inv['status'] ?? '') === 'PAID' && !isset($paidInvoiceIds[$inv['id']]));
            $invRef = $inv['invoice_number'] ?: ('INV-' . substr($inv['id'], 0, 6));
            $invDetail = [
                'date'        => $inv['issue_date'],
                'source'      => $isDirectCashSale ? 'Cash Sale' : 'Sales Invoice',
                'reference'   => $invRef,
                'description' => ($inv['customer_name'] ?: 'Customer') . ' (' . ($inv['status'] ?: 'ISSUED') . ')',
            ];

            // Line 1 (Dr): CASH_OR_BANK (1000 Cash) for cash/paid sale, or DEBTORS (1100 Debtors) for credit sale
            if ($isDirectCashSale) {
                $addBal('v-cash-1000', 'Cash', 'ASSET', 'Current assets', $gross, 0, $invDetail, '1000');
            } else {
                $addBal('v-debtors', 'Debtors', 'ASSET', 'Current assets', $gross, 0, $invDetail, '1100');
            }

            // Line 3 (Cr): SALES_REVENUE (4000 Sales) = net (excluding VAT)
            if ($net > 0) {
                $addBal('v-sales', 'Sales', 'REVENUE', 'Revenue and other income', 0, $net, $invDetail, '4000');
            }

            // Line 4 (Cr): VAT_OUTPUT (2100 VAT Output Payable) = vat (omitted when vat = 0, Rule R3)
            if ($vat > 0) {
                $addBal('v-vat-out', 'VAT Output Payable', 'LIABILITY', 'Current liabilities', 0, $vat, $invDetail, '2100');
            }

            // Lines 2 & 5 (Perpetual Stock / COGS): omitted when cogs = 0 (services, Rule R3)
            $cogs = $cogsByInvoice[$inv['id']] ?? 0.0;
            if ($cogs > 0) {
                $cogsDetail = [
                    'date'        => $inv['issue_date'],
                    'source'      => 'Cost of Goods Sold',
                    'reference'   => $invRef,
                    'description' => 'Batch cost of goods sold — ' . ($inv['customer_name'] ?: 'Customer'),
                ];
                $addBal('v-cogs', 'Direct Cost of Goods or Services', 'EXPENSE', 'Cost of goods sold', $cogs, 0, $cogsDetail, '5000');
                $addBal('v-stock', 'Stock', 'ASSET', 'Current assets', 0, $cogs, $cogsDetail, '1300');
            }
        }
    } catch (Exception $e) {}

    // 3. Business / AI / Manual Expenses (skip those already posted to journal_entries)
    try {
        $expSql = "SELECT e.id, e.vendor, e.description, e.category, e.bank_account_id, a.name as bank_name, ea.name as exp_acc_name, ea.type as exp_acc_type, e.amount, e.date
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
            $expDetail = [
                'date'        => $exp['date'],
                'source'      => 'Business Expense',
                'reference'   => 'EXP-' . strtoupper(substr($exp['id'], 0, 6)),
                'description' => trim(($exp['vendor'] ?: '') . ($exp['description'] ? ' - ' . $exp['description'] : '')) ?: $cat,
            ];
            $addBal('v-exp-' . md5($cat), $cat, $accType, $accType === 'ASSET' ? 'Fixed Asset' : 'Operating Expense', $amt, 0, $expDetail);
            $addBal($bankId, $bankName, 'ASSET', 'Cash', 0, $amt, $expDetail);
        }
    } catch (Exception $e) {}

    // 4. Manual Transactions (Money In / Money Out; exclude receipts & vendor_payments already handled above)
    try {
        $txSql = "SELECT t.id, t.direction, t.category, t.category_id as bank_account_id, a.name as bank_name, t.amount, t.occurred_on, t.counterparty, t.note
                  FROM transactions t
                  LEFT JOIN accounts a ON t.category_id = a.id
                  WHERE t.company_id = ? AND (t.source IS NULL OR t.source NOT IN ('receipt', 'vendor_payment'))";
        $txParams = [$companyId];
        if ($hasDateFilter) {
            $txSql .= " AND t.occurred_on >= ? AND t.occurred_on <= ?";
            $txParams[] = $sDate;
            $txParams[] = $eDate;
        }
        $txSql .= " ORDER BY t.occurred_on DESC";
        $txStmt = $pdo->prepare($txSql);
        $txStmt->execute($txParams);
        foreach ($txStmt->fetchAll(PDO::FETCH_ASSOC) as $tx) {
            $amt = (float)($tx['amount'] ?? 0);
            if ($amt <= 0) continue;
            $cat = ucfirst(trim($tx['category'] ?: 'General'));
            $bankName = $tx['bank_name'] ?: 'Cash / Bank';
            $bankId = $tx['bank_account_id'] ?: ('v-cash-' . md5($bankName));
            $txDetail = [
                'date'        => $tx['occurred_on'],
                'source'      => $tx['direction'] === 'inflow' ? 'Money In' : 'Money Out',
                'reference'   => 'TX-' . strtoupper(substr($tx['id'], 0, 6)),
                'description' => trim(($tx['counterparty'] ?: '') . ($tx['note'] ? ' - ' . $tx['note'] : '')) ?: $cat,
            ];
            if ($tx['direction'] === 'inflow') {
                $addBal($bankId, $bankName, 'ASSET', 'Cash', $amt, 0, $txDetail);
                $isEquity = (bool)preg_match('/\b(capital|equity|owner|investment|opening|funding)\b/i', $cat);
                $isLoan   = (bool)preg_match('/\b(loan|borrowing|debt)\b/i', $cat);
                $type = $isEquity ? 'EQUITY' : ($isLoan ? 'LIABILITY' : 'REVENUE');
                $addBal('v-cat-' . md5($cat), $cat, $type, $type === 'REVENUE' ? 'Operating Revenue' : '', 0, $amt, $txDetail);
            } else {
                $addBal('v-cat-' . md5($cat), $cat, 'EXPENSE', 'Operating Expense', $amt, 0, $txDetail);
                $addBal($bankId, $bankName, 'ASSET', 'Cash', 0, $amt, $txDetail);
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
                $gross = koboRound((float)($d['total_amount'] ?? 0));
                if ($gross <= 0) continue;
                $vat = koboRound((float)($d['tax_amount'] ?? 0));
                $net = koboRound((float)($d['subtotal'] ?? 0));
                if ($net <= 0 || abs(($net + $vat) - $gross) > 0.02) {
                    $net = koboRound(max(0, $gross - $vat));
                }
                $spDetail = [
                    'date'        => $dt,
                    'source'      => 'Stock Purchase',
                    'reference'   => $d['number'] ?? ('BILL-' . substr($pbr['id'], 0, 6)),
                    'description' => ($d['vendor_name'] ?? $d['vendor_id_name'] ?? 'Vendor') . (!empty($d['reference']) ? ' (' . $d['reference'] . ')' : ''),
                ];
                $addBal('v-stock', 'Stock', 'ASSET', 'Current assets', $net, 0, $spDetail, '1300');
                if ($vat > 0) {
                    $addBal('v-vat-in', 'VAT Input Recoverable', 'ASSET', 'Current assets', $vat, 0, $spDetail, '1200');
                }
                $addBal('v-creditors', 'Creditors', 'LIABILITY', 'Current liabilities', 0, $gross, $spDetail, '2000');
                if (strtoupper($d['status'] ?? '') === 'PAID' && !isset($paidPurchaseIds[$pbr['id']])) {
                    $spPayDetail = [
                        'date'        => $dt,
                        'source'      => 'Stock Purchase Payment',
                        'reference'   => $d['number'] ?? ('BILL-' . substr($pbr['id'], 0, 6)),
                        'description' => 'Paid stock purchase — ' . ($d['vendor_name'] ?? $d['vendor_id_name'] ?? 'Vendor'),
                    ];
                    $addBal('v-creditors', 'Creditors', 'LIABILITY', 'Current liabilities', $gross, 0, $spPayDetail, '2000');
                    $addBal('v-cash-1010', 'Bank', 'ASSET', 'Current assets', 0, $gross, $spPayDetail, '1010');
                }
            } elseif ($t === 'purchase_order') {
                $st = strtoupper($d['status'] ?? '');
                if (!in_array($st, ['RECEIVED', 'BILLED', 'PAID'], true)) continue;
                if (isset($convertedPoIds[$pbr['id']])) continue;
                $gross = koboRound((float)($d['total_amount'] ?? 0));
                if ($gross <= 0) continue;
                $vat = koboRound((float)($d['tax_amount'] ?? 0));
                $net = koboRound((float)($d['subtotal'] ?? 0));
                if ($net <= 0 || abs(($net + $vat) - $gross) > 0.02) {
                    $net = koboRound(max(0, $gross - $vat));
                }
                $poDetail = [
                    'date'        => $dt,
                    'source'      => 'Purchase Order',
                    'reference'   => $d['number'] ?? ('PO-' . substr($pbr['id'], 0, 6)),
                    'description' => ($d['vendor_name'] ?? $d['vendor_id_name'] ?? 'Vendor') . ' (' . $st . ')',
                ];
                $addBal('v-stock', 'Stock', 'ASSET', 'Current assets', $net, 0, $poDetail, '1300');
                if ($vat > 0) {
                    $addBal('v-vat-in', 'VAT Input Recoverable', 'ASSET', 'Current assets', $vat, 0, $poDetail, '1200');
                }
                $addBal('v-creditors', 'Creditors', 'LIABILITY', 'Current liabilities', 0, $gross, $poDetail, '2000');
                if ($st === 'PAID' && !isset($paidPurchaseIds[$pbr['id']])) {
                    $addBal('v-creditors', 'Creditors', 'LIABILITY', 'Current liabilities', $gross, 0, $poDetail, '2000');
                    $addBal('v-cash-1010', 'Bank', 'ASSET', 'Current assets', 0, $gross, $poDetail, '1010');
                }
            } elseif ($t === 'vendor_payment') {
                $amt = koboRound((float)($d['amount'] ?? 0));
                if ($amt <= 0) continue;
                $method = strtolower((string)($d['payment_method'] ?? 'bank'));
                $isCash = (strpos($method, 'cash') !== false);
                $cashCode = $isCash ? '1000' : '1010';
                $cashName = $isCash ? 'Cash' : 'Bank';
                $vpDetail = [
                    'date'        => $dt,
                    'source'      => 'Vendor Payment',
                    'reference'   => $d['number'] ?? ('VPAY-' . substr($pbr['id'], 0, 6)),
                    'description' => ($d['vendor_name'] ?? 'Vendor') . (!empty($d['notes']) ? ' - ' . $d['notes'] : ''),
                ];
                $addBal('v-creditors', 'Creditors', 'LIABILITY', 'Current liabilities', $amt, 0, $vpDetail, '2000');
                $addBal('v-cash-' . $cashCode, $cashName, 'ASSET', 'Current assets', 0, $amt, $vpDetail, $cashCode);
            } elseif ($t === 'simple_entry') {
                if (!empty($d['journal_entry_id'])) continue;
                $amt = koboRound((float)($d['amount'] ?? 0));
                if ($amt <= 0) continue;
                $debitName = $d['debit_account_name'] ?? 'General Account';
                $creditName = $d['credit_account_name'] ?? 'General Account';
                $seDetail = [
                    'date'        => $dt,
                    'source'      => 'Simple Entry',
                    'reference'   => $d['reference'] ?? 'JV',
                    'description' => $d['description'] ?? 'Simple accounting entry',
                ];
                $addBal($d['debit_account_id'] ?? 'v-se-dr', $debitName, 'ASSET', '', $amt, 0, $seDetail);
                $addBal($d['credit_account_id'] ?? 'v-se-cr', $creditName, 'LIABILITY', '', 0, $amt, $seDetail);
            } elseif ($t === 'payroll_run') {
                $amt = koboRound((float)($d['total_net'] ?? $d['total_gross'] ?? 0));
                if ($amt <= 0) continue;
                $payDetail = [
                    'date'        => $dt,
                    'source'      => 'Payroll Run',
                    'reference'   => $d['month'] ?? 'PAYROLL',
                    'description' => $d['notes'] ?? ('Monthly payroll — ' . ($d['month'] ?? '')),
                ];
                $addBal('v-salaries', 'Salaries & Wages', 'EXPENSE', 'Expenses', $amt, 0, $payDetail, '6000');
                $addBal('v-cash-1010', 'Bank', 'ASSET', 'Current assets', 0, $amt, $payDetail, '1010');
            } elseif ($t === 'reimbursement') {
                $amt = koboRound((float)($d['amount'] ?? 0));
                if ($amt <= 0) continue;
                $reimbDetail = [
                    'date'        => $dt,
                    'source'      => 'Reimbursement',
                    'reference'   => $d['number'] ?? 'REIMB',
                    'description' => ($d['employee_name'] ?? 'Employee') . (!empty($d['description']) ? ' - ' . $d['description'] : ''),
                ];
                $addBal('v-reimb-exp', 'General Office Expenses', 'EXPENSE', 'Expenses', $amt, 0, $reimbDetail, '6150');
                $st = strtoupper($d['status'] ?? '');
                if ($st === 'PAID') {
                    $addBal('v-cash-1010', 'Bank', 'ASSET', 'Current assets', 0, $amt, $reimbDetail, '1010');
                } else {
                    $addBal('v-creditors', 'Creditors', 'LIABILITY', 'Current liabilities', 0, $amt, $reimbDetail, '2000');
                }
            } elseif ($t === 'credit_note') {
                $gross = koboRound((float)($d['amount'] ?? $d['total_amount'] ?? 0));
                if ($gross <= 0) continue;
                $vat = koboRound((float)($d['tax_amount'] ?? 0));
                $net = koboRound(max(0, $gross - $vat));
                $cnDetail = [
                    'date'        => $dt,
                    'source'      => 'Credit Note',
                    'reference'   => $d['number'] ?? 'CN',
                    'description' => $d['reason'] ?? $d['notes'] ?? 'Sales credit note',
                ];
                $addBal('v-sales-ret', 'Sales Returns', 'REVENUE', 'Revenue and other income', $net, 0, $cnDetail, '4100');
                if ($vat > 0) {
                    $addBal('v-vat-out', 'VAT Output Payable', 'LIABILITY', 'Current liabilities', $vat, 0, $cnDetail, '2100');
                }
                $addBal('v-debtors', 'Debtors', 'ASSET', 'Current assets', 0, $gross, $cnDetail, '1100');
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
                $entries = $acc['entries'] ?? [];
                usort($entries, function($a, $b) {
                    return strcmp($b['date'] ?? '', $a['date'] ?? '');
                });
                $finalBalances[] = [
                    'id' => $acc['id'],
                    'code' => $acc['code'] ?? '',
                    'name' => $acc['name'],
                    'type' => $acc['type'] ?: 'GENERAL',
                    'sub_type' => $acc['sub_type'] ?: '',
                    'debit' => round($netDr, 2),
                    'credit' => round($netCr, 2),
                    'grossDebit' => round($dr, 2),
                    'grossCredit' => round($cr, 2),
                    'entryCount' => count($entries),
                    'entries' => $entries,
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
            $entries = $b['entries'] ?? [];
            usort($entries, function($a, $c) {
                return strcmp($c['date'] ?? '', $a['date'] ?? '');
            });
            $item = [
                'id'          => $b['id'],
                'code'        => $b['code'] ?? '',
                'name'        => $b['name'],
                'type'        => $type,
                'subType'     => $b['sub_type'] ?? '',
                'grossDebit'  => round((float)$b['debit'], 2),
                'grossCredit' => round((float)$b['credit'], 2),
                'entryCount'  => count($entries),
                'entries'     => $entries,
            ];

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
