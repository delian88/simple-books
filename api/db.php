<?php
// db.php
// Enable GZIP compression for faster JSON transfer (75-85% smaller payloads)
if (
    php_sapi_name() !== 'cli' &&
    !headers_sent() &&
    extension_loaded('zlib') &&
    !ini_get('zlib.output_compression') &&
    isset($_SERVER['HTTP_ACCEPT_ENCODING']) &&
    strpos($_SERVER['HTTP_ACCEPT_ENCODING'], 'gzip') !== false
) {
    ob_start('ob_gzhandler');
}

header("Access-Control-Allow-Origin: *");
header("Access-Control-Allow-Methods: GET, POST, OPTIONS, PUT, DELETE");
header("Access-Control-Allow-Headers: Content-Type, Authorization");
header("Access-Control-Max-Age: 86400");
header("Content-Type: application/json; charset=UTF-8");

if (isset($_SERVER['REQUEST_METHOD']) && $_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    exit(0);
}

// Database configuration
// Checks for DATABASE_URL environment variable (e.g. from local .env / filess.io)
// Defaults to Namecheap hosting credentials in production.
$dbUrl = getenv('DATABASE_URL');
if (!$dbUrl) {
    $envFileLocal = __DIR__ . '/../.env.local';
    if (is_file($envFileLocal)) {
        $parsed = @parse_ini_file($envFileLocal);
        $dbUrl = $parsed['DATABASE_URL'] ?? null;
    }
    if (!$dbUrl) {
        $envFile = __DIR__ . '/../.env';
        if (is_file($envFile)) {
            $parsed = @parse_ini_file($envFile);
            $dbUrl = $parsed['DATABASE_URL'] ?? null;
        }
    }
}

if ($dbUrl) {
    $dbParts  = parse_url($dbUrl);
    $host     = $dbParts['host'] ?? 'localhost';
    $port     = $dbParts['port'] ?? 3306;
    $db_name  = ltrim($dbParts['path'] ?? '', '/');
    $username = $dbParts['user'] ?? '';
    $password = $dbParts['pass'] ?? '';
    $dsn      = "mysql:host={$host};port={$port};dbname={$db_name};charset=utf8mb4";
} else {
    $host     = "localhost";
    $db_name  = "mykornwi_bookz";
    $username = "mykornwi_bookzuser";
    $password = "bookzuser$1";
    $dsn      = "mysql:host={$host};dbname={$db_name};charset=utf8mb4";
}

try {
    $pdo = new PDO($dsn, $username, $password, [
        PDO::ATTR_ERRMODE            => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        PDO::ATTR_PERSISTENT         => true,
        PDO::ATTR_EMULATE_PREPARES   => false,
    ]);
} catch(PDOException $exception) {
    http_response_code(500);
    echo json_encode(array("error" => "Connection error: " . $exception->getMessage()));
    exit();
}

// Helper function to return JSON response
function jsonResponse($data, $statusCode = 200) {
    http_response_code($statusCode);
    echo json_encode($data, JSON_UNESCAPED_UNICODE);
    exit();
}
// NOTE: Intentionally do NOT call session_start() here.
// Authentication uses stateless JWT Bearer tokens; PHP file-based sessions acquire an
// exclusive file lock that serializes concurrent API requests and causes artificial delays.
?>
