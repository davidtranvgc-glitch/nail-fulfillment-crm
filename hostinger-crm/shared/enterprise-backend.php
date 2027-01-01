<?php
/**
 * Simple CRM Suite — Enterprise Backend Core
 * 1. Hybrid SQLite WAL Delta-Sync Engine + Row-Version Optimistic Locking (auto-fallback JSON)
 * 2. Multi-User RBAC (Admin / Sale / Ops) with Salted SHA-256 PIN Tokens
 * 3. Immutable Audit Trail (JSONL with flock)
 * 4. Compressed 30-Day Rolling Daily Snapshots (.json.gz + legacy .json compatible)
 * 5. Public Client Progress Report Lookup by Unguessable Report Token
 */

if (!defined('SIMPLECRM_ENTERPRISE_LOADED')) {
    define('SIMPLECRM_ENTERPRISE_LOADED', true);
}

// ==================== 1. SQLITE PDO WAL STORAGE & DELTA SYNC ENGINE ====================
function simplecrmHasSqlite() {
    static $has = null;
    if ($has === null) {
        $has = class_exists('PDO') && in_array('sqlite', PDO::getAvailableDrivers(), true);
    }
    return $has;
}

function simplecrmGetSqlite($dataDir) {
    static $pdoCache = [];
    if (!simplecrmHasSqlite()) return null;
    if (isset($pdoCache[$dataDir])) return $pdoCache[$dataDir];

    $sqlitePath = $dataDir . DIRECTORY_SEPARATOR . 'simplecrm.sqlite';
    try {
        $pdo = new PDO('sqlite:' . $sqlitePath, null, null, [
            PDO::ATTR_ERRMODE            => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC
        ]);
        $pdo->exec('PRAGMA journal_mode = WAL;');
        $pdo->exec('PRAGMA synchronous = NORMAL;');
        $pdo->exec('PRAGMA busy_timeout = 5000;');

        $pdo->exec("
            CREATE TABLE IF NOT EXISTS sales_leads (
                id TEXT PRIMARY KEY,
                status TEXT NOT NULL DEFAULT 'raw',
                phone TEXT NOT NULL DEFAULT '',
                updated_at TEXT NOT NULL DEFAULT '',
                row_version INTEGER NOT NULL DEFAULT 1,
                rev INTEGER NOT NULL DEFAULT 1,
                payload_json TEXT NOT NULL
            );
            CREATE INDEX IF NOT EXISTS idx_sl_rev ON sales_leads(rev);
            CREATE INDEX IF NOT EXISTS idx_sl_status ON sales_leads(status);
            CREATE INDEX IF NOT EXISTS idx_sl_phone ON sales_leads(phone);

            CREATE TABLE IF NOT EXISTS sales_deleted (
                id TEXT PRIMARY KEY,
                deleted_at TEXT NOT NULL DEFAULT '',
                rev INTEGER NOT NULL DEFAULT 1
            );
            CREATE INDEX IF NOT EXISTS idx_sd_rev ON sales_deleted(rev);

            CREATE TABLE IF NOT EXISTS fulfillment_clients (
                id TEXT PRIMARY KEY,
                report_token TEXT NOT NULL DEFAULT '',
                updated_at TEXT NOT NULL DEFAULT '',
                row_version INTEGER NOT NULL DEFAULT 1,
                rev INTEGER NOT NULL DEFAULT 1,
                payload_json TEXT NOT NULL
            );
            CREATE INDEX IF NOT EXISTS idx_fc_rev ON fulfillment_clients(rev);
            CREATE INDEX IF NOT EXISTS idx_fc_token ON fulfillment_clients(report_token);

            CREATE TABLE IF NOT EXISTS fulfillment_deleted (
                id TEXT PRIMARY KEY,
                deleted_at TEXT NOT NULL DEFAULT '',
                rev INTEGER NOT NULL DEFAULT 1
            );
            CREATE INDEX IF NOT EXISTS idx_fd_rev ON fulfillment_deleted(rev);

            CREATE TABLE IF NOT EXISTS kv_meta (
                k TEXT PRIMARY KEY,
                v TEXT NOT NULL
            );
        ");
        $pdoCache[$dataDir] = $pdo;
        return $pdo;
    } catch (Throwable $e) {
        return null;
    }
}

function simplecrmEnsureSqliteHydratedSales($dataDir, $salesDb) {
    $pdo = simplecrmGetSqlite($dataDir);
    if (!$pdo) return false;
    try {
        $stmt = $pdo->query("SELECT v FROM kv_meta WHERE k = 'sales_hydrated_v1'");
        $row = $stmt ? $stmt->fetch() : false;
        if ($row && !empty($row['v'])) {
            return true;
        }
        $rev = max(1, (int)($salesDb['revision'] ?? 1));
        $pdo->beginTransaction();
        $ins = $pdo->prepare("INSERT OR REPLACE INTO sales_leads (id, status, phone, updated_at, row_version, rev, payload_json) VALUES (?, ?, ?, ?, ?, ?, ?)");
        foreach (($salesDb['leads'] ?? []) as $lid => $item) {
            if (!is_array($item)) continue;
            $idStr = (string)($item['id'] ?? $lid);
            if ($idStr === '') continue;
            $rv = max(1, (int)($item['row_version'] ?? 1));
            $item['row_version'] = $rv;
            $item['_serverRev'] = isset($item['_serverRev']) ? (int)$item['_serverRev'] : $rev;
            $ins->execute([
                $idStr,
                (string)($item['status'] ?? 'raw'),
                (string)($item['phone'] ?? ''),
                (string)($item['updatedAt'] ?? ''),
                $rv,
                (int)$item['_serverRev'],
                json_encode($item, JSON_UNESCAPED_UNICODE)
            ]);
        }
        $delIns = $pdo->prepare("INSERT OR REPLACE INTO sales_deleted (id, deleted_at, rev) VALUES (?, ?, ?)");
        foreach (($salesDb['deletedIds'] ?? []) as $did => $dt) {
            $delIns->execute([(string)$did, (string)$dt, $rev]);
        }
        $mIns = $pdo->prepare("INSERT OR REPLACE INTO kv_meta (k, v) VALUES (?, ?)");
        $mIns->execute(['sales_hydrated_v1', gmdate('c')]);
        $mIns->execute(['sales_rev', (string)$rev]);
        $pdo->commit();
        return true;
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) $pdo->rollBack();
        return false;
    }
}

function simplecrmMirrorSalesToSqlite($dataDir, $salesDb, $changedIds = [], $deletedIds = [], $fullReset = false) {
    $pdo = simplecrmGetSqlite($dataDir);
    if (!$pdo) return false;
    simplecrmEnsureSqliteHydratedSales($dataDir, $salesDb);
    try {
        $rev = max(1, (int)($salesDb['revision'] ?? 1));
        $pdo->beginTransaction();
        if ($fullReset) {
            $pdo->exec('DELETE FROM sales_leads; DELETE FROM sales_deleted;');
            $changedIds = array_keys($salesDb['leads'] ?? []);
            $deletedIds = array_keys($salesDb['deletedIds'] ?? []);
        }
        if (!empty($changedIds)) {
            $up = $pdo->prepare("INSERT OR REPLACE INTO sales_leads (id, status, phone, updated_at, row_version, rev, payload_json) VALUES (?, ?, ?, ?, ?, ?, ?)");
            $rmDel = $pdo->prepare("DELETE FROM sales_deleted WHERE id = ?");
            foreach ($changedIds as $cid) {
                $idStr = (string)$cid;
                if (!isset($salesDb['leads'][$idStr]) || !is_array($salesDb['leads'][$idStr])) continue;
                $item = $salesDb['leads'][$idStr];
                $rv = max(1, (int)($item['row_version'] ?? 1));
                $rowRev = isset($item['_serverRev']) ? (int)$item['_serverRev'] : $rev;
                $up->execute([
                    $idStr,
                    (string)($item['status'] ?? 'raw'),
                    (string)($item['phone'] ?? ''),
                    (string)($item['updatedAt'] ?? ''),
                    $rv,
                    $rowRev,
                    json_encode($item, JSON_UNESCAPED_UNICODE)
                ]);
                $rmDel->execute([$idStr]);
            }
        }
        if (!empty($deletedIds)) {
            $delLead = $pdo->prepare("DELETE FROM sales_leads WHERE id = ?");
            $addDel  = $pdo->prepare("INSERT OR REPLACE INTO sales_deleted (id, deleted_at, rev) VALUES (?, ?, ?)");
            $nowIso = gmdate('c');
            foreach ($deletedIds as $did) {
                $dStr = (string)$did;
                if ($dStr === '') continue;
                $delLead->execute([$dStr]);
                $addDel->execute([$dStr, (string)($salesDb['deletedIds'][$dStr] ?? $nowIso), $rev]);
            }
        }
        $mUp = $pdo->prepare("INSERT OR REPLACE INTO kv_meta (k, v) VALUES (?, ?)");
        $mUp->execute(['sales_rev', (string)$rev]);
        $pdo->commit();
        return true;
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) $pdo->rollBack();
        return false;
    }
}

function simplecrmQuerySalesDelta($dataDir, $salesDb, $sinceRev) {
    $sinceRev = (int)$sinceRev;
    $pdo = simplecrmGetSqlite($dataDir);
    if ($pdo && simplecrmEnsureSqliteHydratedSales($dataDir, $salesDb)) {
        try {
            $leads = [];
            $st = $pdo->prepare("SELECT id, payload_json FROM sales_leads WHERE rev > ?");
            $st->execute([$sinceRev]);
            while ($r = $st->fetch()) {
                $dec = json_decode((string)$r['payload_json'], true);
                if (is_array($dec)) $leads[(string)$r['id']] = $dec;
            }
            $deleted = [];
            $sd = $pdo->prepare("SELECT id, deleted_at FROM sales_deleted WHERE rev > ?");
            $sd->execute([$sinceRev]);
            while ($r = $sd->fetch()) {
                $deleted[(string)$r['id']] = (string)$r['deleted_at'];
            }
            return [
                'engine'     => 'sqlite_wal',
                'isDelta'    => true,
                'leads'      => $leads,
                'deletedIds' => $deleted
            ];
        } catch (Throwable $e) {
            // Fall through to JSON filter
        }
    }

    // Fallback Delta filter on JSON array
    $leads = [];
    foreach (($salesDb['leads'] ?? []) as $lid => $item) {
        if (!is_array($item)) continue;
        $rowRev = isset($item['_serverRev']) ? (int)$item['_serverRev'] : (int)($salesDb['revision'] ?? 1);
        if ($rowRev > $sinceRev) {
            $leads[(string)$lid] = $item;
        }
    }
    return [
        'engine'     => 'json_locked',
        'isDelta'    => true,
        'leads'      => $leads,
        'deletedIds' => $salesDb['deletedIds'] ?? []
    ];
}

function simplecrmEnsureSqliteHydratedFulfill($dataDir, $fDb) {
    $pdo = simplecrmGetSqlite($dataDir);
    if (!$pdo) return false;
    try {
        $stmt = $pdo->query("SELECT v FROM kv_meta WHERE k = 'fulfill_hydrated_v1'");
        $row = $stmt ? $stmt->fetch() : false;
        if ($row && !empty($row['v'])) {
            return true;
        }
        $rev = max(1, (int)($fDb['revision'] ?? 1));
        $pdo->beginTransaction();
        $ins = $pdo->prepare("INSERT OR REPLACE INTO fulfillment_clients (id, report_token, updated_at, row_version, rev, payload_json) VALUES (?, ?, ?, ?, ?, ?)");
        foreach (($fDb['clients'] ?? []) as $cid => $item) {
            if (!is_array($item)) continue;
            $idStr = (string)($item['id'] ?? $cid);
            if ($idStr === '') continue;
            $rv = max(1, (int)($item['row_version'] ?? 1));
            $item['row_version'] = $rv;
            $item['_serverRev'] = isset($item['_serverRev']) ? (int)$item['_serverRev'] : $rev;
            $ins->execute([
                $idStr,
                (string)($item['reportToken'] ?? ''),
                (string)($item['lastUpdatedAt'] ?? ''),
                $rv,
                (int)$item['_serverRev'],
                json_encode($item, JSON_UNESCAPED_UNICODE)
            ]);
        }
        $delIns = $pdo->prepare("INSERT OR REPLACE INTO fulfillment_deleted (id, deleted_at, rev) VALUES (?, ?, ?)");
        foreach (($fDb['deletedIds'] ?? []) as $did => $dt) {
            $delIns->execute([(string)$did, (string)$dt, $rev]);
        }
        $mIns = $pdo->prepare("INSERT OR REPLACE INTO kv_meta (k, v) VALUES (?, ?)");
        $mIns->execute(['fulfill_hydrated_v1', gmdate('c')]);
        $mIns->execute(['fulfill_rev', (string)$rev]);
        $pdo->commit();
        return true;
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) $pdo->rollBack();
        return false;
    }
}

function simplecrmMirrorFulfillToSqlite($dataDir, $fDb, $changedIds = [], $deletedIds = [], $fullReset = false) {
    $pdo = simplecrmGetSqlite($dataDir);
    if (!$pdo) return false;
    simplecrmEnsureSqliteHydratedFulfill($dataDir, $fDb);
    try {
        $rev = max(1, (int)($fDb['revision'] ?? 1));
        $pdo->beginTransaction();
        if ($fullReset) {
            $pdo->exec('DELETE FROM fulfillment_clients; DELETE FROM fulfillment_deleted;');
            $changedIds = array_keys($fDb['clients'] ?? []);
            $deletedIds = array_keys($fDb['deletedIds'] ?? []);
        }
        if (!empty($changedIds)) {
            $up = $pdo->prepare("INSERT OR REPLACE INTO fulfillment_clients (id, report_token, updated_at, row_version, rev, payload_json) VALUES (?, ?, ?, ?, ?, ?)");
            $rmDel = $pdo->prepare("DELETE FROM fulfillment_deleted WHERE id = ?");
            foreach ($changedIds as $cid) {
                $idStr = (string)$cid;
                if (!isset($fDb['clients'][$idStr]) || !is_array($fDb['clients'][$idStr])) continue;
                $item = $fDb['clients'][$idStr];
                $rv = max(1, (int)($item['row_version'] ?? 1));
                $rowRev = isset($item['_serverRev']) ? (int)$item['_serverRev'] : $rev;
                $up->execute([
                    $idStr,
                    (string)($item['reportToken'] ?? ''),
                    (string)($item['lastUpdatedAt'] ?? ''),
                    $rv,
                    $rowRev,
                    json_encode($item, JSON_UNESCAPED_UNICODE)
                ]);
                $rmDel->execute([$idStr]);
            }
        }
        if (!empty($deletedIds)) {
            $delC = $pdo->prepare("DELETE FROM fulfillment_clients WHERE id = ?");
            $addD = $pdo->prepare("INSERT OR REPLACE INTO fulfillment_deleted (id, deleted_at, rev) VALUES (?, ?, ?)");
            $nowIso = gmdate('c');
            foreach ($deletedIds as $did) {
                $dStr = (string)$did;
                if ($dStr === '') continue;
                $delC->execute([$dStr]);
                $addD->execute([$dStr, (string)($fDb['deletedIds'][$dStr] ?? $nowIso), $rev]);
            }
        }
        $mUp = $pdo->prepare("INSERT OR REPLACE INTO kv_meta (k, v) VALUES (?, ?)");
        $mUp->execute(['fulfill_rev', (string)$rev]);
        $pdo->commit();
        return true;
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) $pdo->rollBack();
        return false;
    }
}

function simplecrmFindClientByReportToken($dataDir, $fulfillDbFile, $token) {
    $token = preg_replace('/[^a-zA-Z0-9_-]/', '', trim((string)$token));
    if (strlen($token) < 10) return null;

    $pdo = simplecrmGetSqlite($dataDir);
    if ($pdo) {
        try {
            $st = $pdo->prepare("SELECT payload_json FROM fulfillment_clients WHERE report_token = ? LIMIT 1");
            $st->execute([$token]);
            $row = $st->fetch();
            if ($row && !empty($row['payload_json'])) {
                $dec = json_decode((string)$row['payload_json'], true);
                if (is_array($dec)) return $dec;
            }
        } catch (Throwable $e) {}
    }

    if (file_exists($fulfillDbFile)) {
        $dec = json_decode((string)@file_get_contents($fulfillDbFile), true);
        if (is_array($dec) && !empty($dec['clients']) && is_array($dec['clients'])) {
            foreach ($dec['clients'] as $c) {
                if (is_array($c) && !empty($c['reportToken']) && hash_equals((string)$c['reportToken'], $token)) {
                    return $c;
                }
            }
        }
    }
    return null;
}

// ==================== 2. MULTI-USER RBAC (ADMIN / SALE / OPS) ====================
function simplecrmPinHash($pin) {
    return hash('sha256', 'simplecrm_pin_v1:' . trim((string)$pin));
}

function simplecrmReadRbacUsers($dataDir, $masterPin) {
    $file = $dataDir . DIRECTORY_SEPARATOR . 'rbac-users.json';
    $masterHash = simplecrmPinHash($masterPin);
    $defaultUsers = [
        [
            'id'        => 'usr_admin_leon',
            'name'      => 'Leon',
            'role'      => 'admin',
            'pinHash'   => $masterHash,
            'active'    => true,
            'protected' => true,
            'createdAt' => '2026-01-01T00:00:00Z'
        ]
    ];
    if (!file_exists($file)) {
        @file_put_contents($file, json_encode(['users' => $defaultUsers, 'updatedAt' => gmdate('c')], JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT));
        return $defaultUsers;
    }
    $dec = json_decode((string)@file_get_contents($file), true);
    $users = (is_array($dec) && isset($dec['users']) && is_array($dec['users'])) ? $dec['users'] : $defaultUsers;

    // Đảm bảo luôn có ít nhất 1 Admin gắn với Master PIN để không bao giờ bị khóa tài khoản
    $hasMaster = false;
    foreach ($users as $u) {
        if (is_array($u) && !empty($u['pinHash']) && hash_equals($masterHash, (string)$u['pinHash'])) {
            $hasMaster = true;
            break;
        }
    }
    if (!$hasMaster) {
        array_unshift($users, $defaultUsers[0]);
    }
    return array_values($users);
}

function simplecrmWriteRbacUsers($dataDir, $users) {
    $file = $dataDir . DIRECTORY_SEPARATOR . 'rbac-users.json';
    $fp = @fopen($file, 'c+');
    $payload = json_encode(['users' => array_values($users), 'updatedAt' => gmdate('c')], JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT);
    if (!$fp) {
        @file_put_contents($file, $payload);
        return;
    }
    @flock($fp, LOCK_EX);
    ftruncate($fp, 0);
    rewind($fp);
    fwrite($fp, $payload);
    fflush($fp);
    @flock($fp, LOCK_UN);
    fclose($fp);
}

function simplecrmResolveUserByCredential($dataDir, $masterPin, $pinIn = '', $tokenIn = '') {
    $users = simplecrmReadRbacUsers($dataDir, $masterPin);
    $candToken = trim((string)$tokenIn);
    if ($candToken === '' && trim((string)$pinIn) !== '') {
        $candToken = simplecrmPinHash($pinIn);
    }
    if ($candToken === '') return null;

    foreach ($users as $u) {
        if (!is_array($u) || empty($u['active']) || empty($u['pinHash'])) continue;
        if (hash_equals((string)$u['pinHash'], $candToken)) {
            $role = in_array(($u['role'] ?? 'sale'), ['admin', 'sale', 'ops'], true) ? (string)$u['role'] : 'sale';
            return [
                'id'      => (string)($u['id'] ?? 'usr_unknown'),
                'name'    => (string)($u['name'] ?? 'Staff'),
                'role'    => $role,
                'isAdmin' => ($role === 'admin'),
                'token'   => (string)$u['pinHash']
            ];
        }
    }
    return null;
}

function simplecrmAuthenticateRequest($dataDir, $masterPin) {
    $hdrToken  = isset($_SERVER['HTTP_X_CRM_TOKEN']) ? trim((string)$_SERVER['HTTP_X_CRM_TOKEN']) : '';
    $hdrPin    = isset($_SERVER['HTTP_X_CRM_PIN']) ? trim((string)$_SERVER['HTTP_X_CRM_PIN']) : '';
    $cookieTok = isset($_COOKIE['simple_crm_auth']) ? trim((string)$_COOKIE['simple_crm_auth']) : '';
    $qTok      = isset($_GET['auth_token']) ? trim((string)$_GET['auth_token']) : '';

    foreach ([[$hdrPin, $hdrToken], ['', $cookieTok], ['', $qTok]] as $pair) {
        if ($pair[0] === '' && $pair[1] === '') continue;
        $u = simplecrmResolveUserByCredential($dataDir, $masterPin, $pair[0], $pair[1]);
        if ($u !== null) return $u;
    }
    return null;
}

function simplecrmSanitizeUsersForAdmin($users) {
    $out = [];
    foreach ($users as $u) {
        if (!is_array($u)) continue;
        $out[] = [
            'id'        => (string)($u['id'] ?? ''),
            'name'      => (string)($u['name'] ?? ''),
            'role'      => (string)($u['role'] ?? 'sale'),
            'active'    => !empty($u['active']),
            'protected' => !empty($u['protected']),
            'createdAt' => (string)($u['createdAt'] ?? '')
        ];
    }
    return $out;
}

// ==================== 3. IMMUTABLE AUDIT TRAIL ====================
function simplecrmAppendAudit($dataDir, $actor, $role, $eventAction, $targetId = '', $summary = '') {
    $file = $dataDir . DIRECTORY_SEPARATOR . 'audit-log.jsonl';
    $ip = isset($_SERVER['HTTP_X_FORWARDED_FOR'])
        ? trim(explode(',', (string)$_SERVER['HTTP_X_FORWARDED_FOR'])[0])
        : (string)($_SERVER['REMOTE_ADDR'] ?? '');
    $entry = [
        'id'      => 'aud_' . time() . '_' . substr(md5(uniqid('', true)), 0, 6),
        'at'      => gmdate('c'),
        'actor'   => trim((string)$actor) !== '' ? (string)$actor : 'System',
        'role'    => trim((string)$role) !== '' ? (string)$role : 'admin',
        'action'  => (string)$eventAction,
        'target'  => (string)$targetId,
        'summary' => mb_substr((string)$summary, 0, 320),
        'ip'      => $ip
    ];
    $line = json_encode($entry, JSON_UNESCAPED_UNICODE) . "\n";
    $fp = @fopen($file, 'a+');
    if ($fp) {
        @flock($fp, LOCK_EX);
        fwrite($fp, $line);
        fflush($fp);
        @flock($fp, LOCK_UN);
        fclose($fp);
    } else {
        @file_put_contents($file, $line, FILE_APPEND);
    }

    // Tự động giữ tối đa 1.500 dòng gần nhất để file nhẹ và nhanh
    if (@filesize($file) > 650000) {
        $lines = @file($file, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES);
        if (is_array($lines) && count($lines) > 1500) {
            @file_put_contents($file, implode("\n", array_slice($lines, -1200)) . "\n");
        }
    }
}

function simplecrmReadAuditLogs($dataDir, $limit = 150) {
    $file = $dataDir . DIRECTORY_SEPARATOR . 'audit-log.jsonl';
    if (!file_exists($file)) return [];
    $lines = @file($file, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES);
    if (!is_array($lines)) return [];
    $slice = array_reverse(array_slice($lines, -max(1, min(500, (int)$limit))));
    $out = [];
    foreach ($slice as $ln) {
        $dec = json_decode($ln, true);
        if (is_array($dec)) $out[] = $dec;
    }
    return $out;
}

// ==================== 4. COMPRESSED 30-DAY ROLLING DAILY SNAPSHOTS (.json.gz) ====================
function simplecrmSaveDailySnapshot($dailyDir, $salesDb, $fulfillDb = null) {
    $today = date('Y-m-d');
    $leadsArr = (isset($salesDb['leads']) && is_array($salesDb['leads'])) ? $salesDb['leads'] : [];
    $leadsCount = count($leadsArr);
    $wonCount = 0;
    $rev = 0;
    foreach ($leadsArr as $l) {
        if (is_array($l) && ($l['status'] ?? '') === 'won') {
            $wonCount++;
            $rev += (float)($l['dealValue'] ?? 0);
        }
    }
    $clientsArr = ($fulfillDb && isset($fulfillDb['clients']) && is_array($fulfillDb['clients'])) ? $fulfillDb['clients'] : [];
    $snap = [
        'date'               => $today,
        'savedAt'            => gmdate('c'),
        'revision'           => (int)($salesDb['revision'] ?? 1),
        'fulfillmentRev'     => (int)($fulfillDb['revision'] ?? 0),
        'leadsCount'         => $leadsCount,
        'wonCount'           => $wonCount,
        'fulfillmentCount'   => count($clientsArr),
        'totalRevenue'       => $rev,
        'salesTeam'          => $salesDb['salesTeam'] ?? ['Leon', 'Sully'],
        'leads'              => empty($leadsArr) ? new stdClass() : $leadsArr,
        'deletedIds'         => empty($salesDb['deletedIds']) ? new stdClass() : $salesDb['deletedIds'],
        'fulfillmentClients' => empty($clientsArr) ? new stdClass() : $clientsArr
    ];
    $jsonStr = json_encode($snap, JSON_UNESCAPED_UNICODE);

    if (function_exists('gzencode')) {
        $gzPath = $dailyDir . DIRECTORY_SEPARATOR . 'SimpleCRM-Backup-' . $today . '.json.gz';
        $gzBin = @gzencode($jsonStr, 6);
        if ($gzBin !== false) {
            @file_put_contents($gzPath, $gzBin);
            // Xóa file .json không nén trùng ngày nếu có để tiết kiệm dung lượng Hosting
            $legacyPath = $dailyDir . DIRECTORY_SEPARATOR . 'SimpleCRM-Backup-' . $today . '.json';
            if (file_exists($legacyPath)) @unlink($legacyPath);
        } else {
            @file_put_contents($dailyDir . DIRECTORY_SEPARATOR . 'SimpleCRM-Backup-' . $today . '.json', $jsonStr);
        }
    } else {
        @file_put_contents($dailyDir . DIRECTORY_SEPARATOR . 'SimpleCRM-Backup-' . $today . '.json', $jsonStr);
    }

    // Lưu kèm file chỉ mục siêu nhẹ để liệt kê nhanh 30 ngày không cần giải nén toàn bộ
    $idxFile = $dailyDir . DIRECTORY_SEPARATOR . 'backup-index.json';
    $idxMap = [];
    if (file_exists($idxFile)) {
        $decIdx = json_decode((string)@file_get_contents($idxFile), true);
        if (is_array($decIdx)) $idxMap = $decIdx;
    }
    $idxMap[$today] = [
        'date'             => $today,
        'savedAt'          => $snap['savedAt'],
        'leadsCount'       => $leadsCount,
        'wonCount'         => $wonCount,
        'fulfillmentCount' => count($clientsArr),
        'totalRevenue'     => $rev,
        'revision'         => (int)($salesDb['revision'] ?? 1)
    ];

    // Vòng quay 30 ngày gần nhất (tự động xóa bản cũ hơn 30 ngày)
    $allFiles = array_merge(
        glob($dailyDir . DIRECTORY_SEPARATOR . 'SimpleCRM-Backup-*.json.gz') ?: [],
        glob($dailyDir . DIRECTORY_SEPARATOR . 'SimpleCRM-Backup-*.json') ?: []
    );
    $byDate = [];
    foreach ($allFiles as $fp) {
        if (preg_match('/SimpleCRM-Backup-(\d{4}-\d{2}-\d{2})\.json(\.gz)?$/', basename($fp), $m)) {
            $byDate[$m[1]][] = $fp;
        }
    }
    krsort($byDate);
    $kept = 0;
    foreach ($byDate as $dKey => $paths) {
        $kept++;
        if ($kept > 30) {
            foreach ($paths as $oldFp) @unlink($oldFp);
            unset($idxMap[$dKey]);
        }
    }
    @file_put_contents($idxFile, json_encode($idxMap, JSON_UNESCAPED_UNICODE));
}

function simplecrmReadDailyBackupJson($dailyDir, $dateStr) {
    $cleanDate = preg_replace('/[^0-9\-]/', '', (string)$dateStr);
    if (!preg_match('/^\d{4}-\d{2}-\d{2}$/', $cleanDate)) return null;
    $gzPath = $dailyDir . DIRECTORY_SEPARATOR . 'SimpleCRM-Backup-' . $cleanDate . '.json.gz';
    if (file_exists($gzPath) && function_exists('gzdecode')) {
        $raw = @file_get_contents($gzPath);
        if ($raw !== false) {
            $dec = @gzdecode($raw);
            if ($dec !== false) return $dec;
        }
    }
    $plainPath = $dailyDir . DIRECTORY_SEPARATOR . 'SimpleCRM-Backup-' . $cleanDate . '.json';
    if (file_exists($plainPath)) {
        return (string)@file_get_contents($plainPath);
    }
    return null;
}

function simplecrmListDailyBackups($dailyDir) {
    $idxFile = $dailyDir . DIRECTORY_SEPARATOR . 'backup-index.json';
    $idxMap = [];
    if (file_exists($idxFile)) {
        $decIdx = json_decode((string)@file_get_contents($idxFile), true);
        if (is_array($decIdx)) $idxMap = $decIdx;
    }

    $allFiles = array_merge(
        glob($dailyDir . DIRECTORY_SEPARATOR . 'SimpleCRM-Backup-*.json.gz') ?: [],
        glob($dailyDir . DIRECTORY_SEPARATOR . 'SimpleCRM-Backup-*.json') ?: []
    );
    $dateMap = [];
    foreach ($allFiles as $fp) {
        $bn = basename($fp);
        if (preg_match('/^SimpleCRM-Backup-(\d{4}-\d{2}-\d{2})\.json(\.gz)?$/', $bn, $m)) {
            $dKey = $m[1];
            $isGz = !empty($m[2]);
            // Ưu tiên file .json.gz nếu cả 2 tồn tại
            if (!isset($dateMap[$dKey]) || $isGz) {
                $dateMap[$dKey] = ['path' => $fp, 'filename' => $bn, 'compressed' => $isGz];
            }
        }
    }
    krsort($dateMap);

    $out = [];
    foreach (array_slice($dateMap, 0, 30, true) as $dKey => $meta) {
        $fp = $meta['path'];
        $stat = isset($idxMap[$dKey]) && is_array($idxMap[$dKey]) ? $idxMap[$dKey] : null;
        if ($stat === null) {
            $rawJson = simplecrmReadDailyBackupJson($dailyDir, $dKey);
            $dec = $rawJson ? (json_decode($rawJson, true) ?: []) : [];
            $stat = [
                'leadsCount'       => (int)($dec['leadsCount'] ?? 0),
                'wonCount'         => (int)($dec['wonCount'] ?? 0),
                'fulfillmentCount' => (int)($dec['fulfillmentCount'] ?? 0),
                'totalRevenue'     => (float)($dec['totalRevenue'] ?? 0),
                'revision'         => (int)($dec['revision'] ?? 0)
            ];
        }
        $out[] = [
            'date'             => $dKey,
            'filename'         => $meta['filename'],
            'compressed'       => $meta['compressed'],
            'sizeBytes'        => (int)@filesize($fp),
            'updatedAt'        => gmdate('c', (int)@filemtime($fp)),
            'leadsCount'       => (int)($stat['leadsCount'] ?? 0),
            'wonCount'         => (int)($stat['wonCount'] ?? 0),
            'fulfillmentCount' => (int)($stat['fulfillmentCount'] ?? 0),
            'totalRevenue'     => (float)($stat['totalRevenue'] ?? 0),
            'revision'         => (int)($stat['revision'] ?? 0)
        ];
    }
    return $out;
}
