<?php
// coa.php - KoboDash Default Chart of Accounts v1 (COA-v1) & Role Registry
// Aligned with KoboDash review pack r1 (COA-v1 & RULE-CASH_SALE-v1).

function getDefaultChartOfAccountsV1(): array {
    return [
        // ── Current Assets (1000–1499) ───────────────────────────────────────
        ['code' => '1000', 'name' => 'Cash', 'type' => 'ASSET', 'sub_type' => 'Current assets', 'role' => 'CASH_OR_BANK', 'normal' => 'Dr'],
        ['code' => '1010', 'name' => 'Bank', 'type' => 'ASSET', 'sub_type' => 'Current assets', 'role' => 'CASH_OR_BANK', 'normal' => 'Dr'],
        ['code' => '1100', 'name' => 'Debtors', 'type' => 'ASSET', 'sub_type' => 'Current assets', 'role' => 'DEBTORS', 'normal' => 'Dr'],
        ['code' => '1200', 'name' => 'VAT Input Recoverable', 'type' => 'ASSET', 'sub_type' => 'Current assets', 'role' => 'VAT_INPUT', 'normal' => 'Dr'],
        ['code' => '1210', 'name' => 'WHT Receivable', 'type' => 'ASSET', 'sub_type' => 'Current assets', 'role' => 'WHT_RECEIVABLE', 'normal' => 'Dr'],
        ['code' => '1300', 'name' => 'Stock', 'type' => 'ASSET', 'sub_type' => 'Current assets', 'role' => 'STOCK', 'normal' => 'Dr'],
        ['code' => '1400', 'name' => 'Prepayments', 'type' => 'ASSET', 'sub_type' => 'Current assets', 'role' => 'none', 'normal' => 'Dr'],

        // ── Fixed Assets & Contra-Asset Accumulated Depreciation (1500–1599) ─
        ['code' => '1500', 'name' => 'Building', 'type' => 'ASSET', 'sub_type' => 'Fixed assets', 'role' => 'none', 'normal' => 'Dr'],
        ['code' => '1505', 'name' => 'Accumulated Depreciation – Building', 'type' => 'ASSET', 'sub_type' => 'Fixed assets', 'role' => 'none', 'normal' => 'Cr'],
        ['code' => '1510', 'name' => 'Motor Vehicle', 'type' => 'ASSET', 'sub_type' => 'Fixed assets', 'role' => 'none', 'normal' => 'Dr'],
        ['code' => '1515', 'name' => 'Accumulated Depreciation – Motor Vehicle', 'type' => 'ASSET', 'sub_type' => 'Fixed assets', 'role' => 'none', 'normal' => 'Cr'],
        ['code' => '1520', 'name' => 'Power Generating Set', 'type' => 'ASSET', 'sub_type' => 'Fixed assets', 'role' => 'none', 'normal' => 'Dr'],
        ['code' => '1525', 'name' => 'Accumulated Depreciation – Power Generating Set', 'type' => 'ASSET', 'sub_type' => 'Fixed assets', 'role' => 'none', 'normal' => 'Cr'],
        ['code' => '1530', 'name' => 'Machines / Equipment', 'type' => 'ASSET', 'sub_type' => 'Fixed assets', 'role' => 'none', 'normal' => 'Dr'],
        ['code' => '1535', 'name' => 'Accumulated Depreciation – Machines / Equipment', 'type' => 'ASSET', 'sub_type' => 'Fixed assets', 'role' => 'none', 'normal' => 'Cr'],

        // ── Current & Long-Term Liabilities (2000–2599) ──────────────────────
        ['code' => '2000', 'name' => 'Creditors', 'type' => 'LIABILITY', 'sub_type' => 'Current liabilities', 'role' => 'CREDITORS', 'normal' => 'Cr'],
        ['code' => '2010', 'name' => 'Other Payables', 'type' => 'LIABILITY', 'sub_type' => 'Current liabilities', 'role' => 'none', 'normal' => 'Cr'],
        ['code' => '2020', 'name' => 'Accruals', 'type' => 'LIABILITY', 'sub_type' => 'Current liabilities', 'role' => 'none', 'normal' => 'Cr'],
        ['code' => '2100', 'name' => 'VAT Output Payable', 'type' => 'LIABILITY', 'sub_type' => 'Current liabilities', 'role' => 'VAT_OUTPUT', 'normal' => 'Cr'],
        ['code' => '2110', 'name' => 'WHT Payable', 'type' => 'LIABILITY', 'sub_type' => 'Current liabilities', 'role' => 'none', 'normal' => 'Cr'],
        ['code' => '2200', 'name' => 'Customer Deposits', 'type' => 'LIABILITY', 'sub_type' => 'Current liabilities', 'role' => 'none', 'normal' => 'Cr'],
        ['code' => '2500', 'name' => 'Long-Term Loan', 'type' => 'LIABILITY', 'sub_type' => 'Long-term liabilities', 'role' => 'none', 'normal' => 'Cr'],

        // ── Owner's Funds (3000–3999) ────────────────────────────────────────
        ['code' => '3000', 'name' => 'Opening Balance Equity', 'type' => 'EQUITY', 'sub_type' => "Owner's funds", 'role' => 'none', 'normal' => 'Cr'],
        ['code' => '3010', 'name' => 'Additional Capital', 'type' => 'EQUITY', 'sub_type' => "Owner's funds", 'role' => 'none', 'normal' => 'Cr'],
        ['code' => '3020', 'name' => 'Retained Profit', 'type' => 'EQUITY', 'sub_type' => "Owner's funds", 'role' => 'none', 'normal' => 'Cr'],
        ['code' => '3100', 'name' => "Owner's Drawings", 'type' => 'EQUITY', 'sub_type' => "Owner's funds", 'role' => 'OWNER_DRAWINGS', 'normal' => 'Dr'],

        // ── Revenue and Other Income (4000–4299) ─────────────────────────────
        ['code' => '4000', 'name' => 'Sales', 'type' => 'REVENUE', 'sub_type' => 'Revenue and other income', 'role' => 'SALES_REVENUE', 'normal' => 'Cr'],
        ['code' => '4100', 'name' => 'Sales Returns', 'type' => 'REVENUE', 'sub_type' => 'Revenue and other income', 'role' => 'SALES_RETURNS', 'normal' => 'Dr'],
        ['code' => '4200', 'name' => 'Other Income', 'type' => 'REVENUE', 'sub_type' => 'Revenue and other income', 'role' => 'none', 'normal' => 'Cr'],
        ['code' => '4210', 'name' => 'Realised FX Gain', 'type' => 'REVENUE', 'sub_type' => 'Revenue and other income', 'role' => 'FX_GAIN', 'normal' => 'Cr'],

        // ── Cost of Goods Sold (5000–5099) ───────────────────────────────────
        ['code' => '5000', 'name' => 'Direct Cost of Goods or Services', 'type' => 'EXPENSE', 'sub_type' => 'Cost of goods sold', 'role' => 'COST_OF_SALES', 'normal' => 'Dr'],

        // ── Operating Expenses (6000–6999) & FX Loss (7000) ──────────────────
        ['code' => '6000', 'name' => 'Salaries & Wages', 'type' => 'EXPENSE', 'sub_type' => 'Expenses', 'role' => 'EXPENSE', 'normal' => 'Dr'],
        ['code' => '6010', 'name' => 'Selling & Distribution Expenses', 'type' => 'EXPENSE', 'sub_type' => 'Expenses', 'role' => 'EXPENSE', 'normal' => 'Dr'],
        ['code' => '6020', 'name' => 'Transport & Travelling', 'type' => 'EXPENSE', 'sub_type' => 'Expenses', 'role' => 'EXPENSE', 'normal' => 'Dr'],
        ['code' => '6030', 'name' => 'Motor Running Expenses', 'type' => 'EXPENSE', 'sub_type' => 'Expenses', 'role' => 'EXPENSE', 'normal' => 'Dr'],
        ['code' => '6040', 'name' => 'Delivery Expenses', 'type' => 'EXPENSE', 'sub_type' => 'Expenses', 'role' => 'EXPENSE', 'normal' => 'Dr'],
        ['code' => '6050', 'name' => 'Printing & Stationery', 'type' => 'EXPENSE', 'sub_type' => 'Expenses', 'role' => 'EXPENSE', 'normal' => 'Dr'],
        ['code' => '6060', 'name' => 'Telephone Expenses', 'type' => 'EXPENSE', 'sub_type' => 'Expenses', 'role' => 'EXPENSE', 'normal' => 'Dr'],
        ['code' => '6070', 'name' => 'Electricity', 'type' => 'EXPENSE', 'sub_type' => 'Expenses', 'role' => 'EXPENSE', 'normal' => 'Dr'],
        ['code' => '6080', 'name' => 'Medical Expenses', 'type' => 'EXPENSE', 'sub_type' => 'Expenses', 'role' => 'EXPENSE', 'normal' => 'Dr'],
        ['code' => '6090', 'name' => 'Meals and Entertainment', 'type' => 'EXPENSE', 'sub_type' => 'Expenses', 'role' => 'EXPENSE', 'normal' => 'Dr'],
        ['code' => '6100', 'name' => 'Rent', 'type' => 'EXPENSE', 'sub_type' => 'Expenses', 'role' => 'EXPENSE', 'normal' => 'Dr'],
        ['code' => '6110', 'name' => 'Insurance', 'type' => 'EXPENSE', 'sub_type' => 'Expenses', 'role' => 'EXPENSE', 'normal' => 'Dr'],
        ['code' => '6120', 'name' => 'Repairs & Maintenance', 'type' => 'EXPENSE', 'sub_type' => 'Expenses', 'role' => 'EXPENSE', 'normal' => 'Dr'],
        ['code' => '6130', 'name' => 'Computer & Internet Expenses', 'type' => 'EXPENSE', 'sub_type' => 'Expenses', 'role' => 'EXPENSE', 'normal' => 'Dr'],
        ['code' => '6140', 'name' => 'Legal / Audit Fees', 'type' => 'EXPENSE', 'sub_type' => 'Expenses', 'role' => 'EXPENSE', 'normal' => 'Dr'],
        ['code' => '6150', 'name' => 'General Office Expenses', 'type' => 'EXPENSE', 'sub_type' => 'Expenses', 'role' => 'EXPENSE', 'normal' => 'Dr'],
        ['code' => '6200', 'name' => 'Bank Charges', 'type' => 'EXPENSE', 'sub_type' => 'Expenses', 'role' => 'EXPENSE', 'normal' => 'Dr'],
        ['code' => '6300', 'name' => 'Depreciation', 'type' => 'EXPENSE', 'sub_type' => 'Expenses', 'role' => 'none', 'normal' => 'Dr'],
        ['code' => '7000', 'name' => 'Realised FX Loss', 'type' => 'EXPENSE', 'sub_type' => 'Expenses', 'role' => 'FX_LOSS', 'normal' => 'Dr'],
    ];
}

/**
 * Return role and normal balance metadata for any account row based on code/name/type.
 */
function enrichAccountWithCoaMeta(array $row): array {
    static $byCode = null;
    static $byName = null;
    if ($byCode === null) {
        $byCode = [];
        $byName = [];
        foreach (getDefaultChartOfAccountsV1() as $def) {
            $byCode[$def['code']] = $def;
            $byName[strtolower($def['name'])] = $def;
        }
    }
    $code = trim((string)($row['code'] ?? ''));
    $nameKey = strtolower(trim((string)($row['name'] ?? '')));
    $match = $byCode[$code] ?? ($byName[$nameKey] ?? null);

    $type = strtoupper((string)($row['type'] ?? 'ASSET'));
    $defaultNormal = in_array($type, ['ASSET', 'EXPENSE'], true) ? 'Dr' : 'Cr';

    // Handle user-added Cash/Bank/POS/Wallet accounts in 1000–1099 range
    $role = $match['role'] ?? 'none';
    if ($role === 'none' && $code !== '' && is_numeric($code)) {
        $cNum = (int)$code;
        if ($cNum >= 1000 && $cNum <= 1099) {
            $role = 'CASH_OR_BANK';
        } elseif ($cNum >= 6000 && $cNum <= 6299) {
            $role = 'EXPENSE';
        }
    }

    $normal = $match['normal'] ?? $defaultNormal;
    $isContra = ($type === 'ASSET' && $normal === 'Cr')
             || ($type === 'EQUITY' && $normal === 'Dr')
             || ($type === 'REVENUE' && $normal === 'Dr');

    $row['account_role']   = $row['account_role'] ?? $role;
    $row['normal_balance'] = $row['normal_balance'] ?? $normal;
    $row['is_contra']      = $isContra;
    return $row;
}

/**
 * Seeds any missing accounts from KoboDash Default Chart of Accounts v1 (50 accounts)
 * for the given company without duplicating existing codes or names.
 */
function seedDefaultChartOfAccounts($pdo, string $companyId): int {
    $existingStmt = $pdo->prepare("SELECT code, name FROM accounts WHERE company_id = ?");
    $existingStmt->execute([$companyId]);
    $existingCodes = [];
    $existingNames = [];
    foreach ($existingStmt->fetchAll(PDO::FETCH_ASSOC) as $r) {
        if (!empty($r['code'])) $existingCodes[trim($r['code'])] = true;
        if (!empty($r['name'])) $existingNames[strtolower(trim($r['name']))] = true;
    }

    $now = date('Y-m-d H:i:s');
    $ins = $pdo->prepare("INSERT INTO accounts (id, company_id, name, type, sub_type, code, opening_balance, created_at, updated_at)
                          VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?)");
    $inserted = 0;
    foreach (getDefaultChartOfAccountsV1() as $acc) {
        if (isset($existingCodes[$acc['code']]) || isset($existingNames[strtolower($acc['name'])])) {
            continue;
        }
        $id = bin2hex(random_bytes(9));
        $ins->execute([
            $id,
            $companyId,
            $acc['name'],
            $acc['type'],
            $acc['sub_type'],
            $acc['code'],
            $now,
            $now,
        ]);
        $existingCodes[$acc['code']] = true;
        $existingNames[strtolower($acc['name'])] = true;
        $inserted++;
    }
    return $inserted;
}

/**
 * Rounds currency to whole kobo (2 decimal places) using half-up (Rule R6 assumption).
 */
function koboRound(float $amount): float {
    return round($amount, 2, PHP_ROUND_HALF_UP);
}
?>
