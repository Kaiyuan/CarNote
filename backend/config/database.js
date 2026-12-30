/**
 * 数据库连接管理模块
 * 支持 SQLite 和 PostgreSQL 两种数据库
 */

const sqlite3 = require('sqlite3').verbose();
const { Pool } = require('pg');
const fs = require('fs');
const path = require('path');
require('dotenv').config();

const DB_TYPE = process.env.DB_TYPE || 'sqlite';
let db = null;

/**
 * 初始化 SQLite 数据库连接
 */
function initSQLite() {
    let dbPath = process.env.SQLITE_PATH || './data/carnote.db';
    // 转换为绝对路径以避免 CWD 差异
    dbPath = path.isAbsolute(dbPath) ? dbPath : path.resolve(process.cwd(), dbPath);
    const dbDir = path.dirname(dbPath);

    console.log(`准备连接 SQLite 数据库: ${dbPath}`);

    // 检查并创建目录
    try {
        if (!fs.existsSync(dbDir)) {
            fs.mkdirSync(dbDir, { recursive: true });
            console.log(`已创建数据目录: ${dbDir}`);
        }

        // 测试目录是否真的可写
        const testFile = path.join(dbDir, '.write_test');
        fs.writeFileSync(testFile, 'test');
        fs.unlinkSync(testFile);
    } catch (err) {
        console.error(`数据目录权限检查失败: ${dbDir}`, err.message);
    }

    // 创建或打开数据库
    db = new sqlite3.Database(dbPath, sqlite3.OPEN_READWRITE | sqlite3.OPEN_CREATE, (err) => {
        if (err) {
            console.error(`SQLite 无法打开数据库文件 (${dbPath}):`, err);
            // 这里可以添加更详细的指引
            if (err.code === 'SQLITE_CANTOPEN') {
                console.error('提示: 请确保目录存在且运行用户(UID 1000)拥有该目录及其父目录的读写权限。');
            }
        } else {
            console.log(`已成功连接到 SQLite 数据库`);
        }
    });

    // 启用外键约束
    db.run('PRAGMA foreign_keys = ON');

    return db;
}

/**
 * 初始化 PostgreSQL 数据库连接池
 * 配置重连友好参数，防止 PG 容器重启后连接池僵死
 */
function initPostgreSQL() {
    const pool = new Pool({
        host: process.env.PG_HOST || 'localhost',
        port: process.env.PG_PORT || 5432,
        database: process.env.PG_DATABASE || 'carnote',
        user: process.env.PG_USER || 'postgres',
        password: process.env.PG_PASSWORD,
        // 连接池大小
        max: 10,
        // 连接获取超时 (10s)
        connectionTimeoutMillis: 10000,
        // 空闲连接超时，让池自动丢弃陈旧连接 (30s)
        idleTimeoutMillis: 30000,
        // 查询执行超时 (30s)
        query_timeout: 30000,
        // 允许池在 PG 不可用时继续等待，不立即抛出
        allowExitOnIdle: false
    });

    pool.on('connect', () => {
        console.log('已连接到 PostgreSQL 数据库');
    });

    pool.on('error', (err, client) => {
        // 记录错误但不退出进程，连接池会自动移除有问题的连接
        console.error('PostgreSQL 连接池错误 (已自动移除该连接):', err.message);
    });

    pool.on('remove', () => {
        console.log('PostgreSQL 连接已从池中移除');
    });

    return pool;
}

/**
 * 初始化数据库表结构
 */
async function initSchema() {
    const schemaPath = path.join(__dirname, 'schema.sql');
    const schema = fs.readFileSync(schemaPath, 'utf-8');

    if (DB_TYPE === 'sqlite') {
        return new Promise((resolve, reject) => {
            db.exec(schema, (err) => {
                if (err) {
                    console.error('创建 SQLite 表结构失败:', err);
                    reject(err);
                } else {
                    console.log('SQLite 表结构创建成功');
                    resolve();
                }
            });
        });
    } else {
        // PostgreSQL 需要调整 schema (AUTOINCREMENT -> SERIAL)
        const pgSchema = schema
            .replace(/INTEGER PRIMARY KEY AUTOINCREMENT/g, 'SERIAL PRIMARY KEY')
            .replace(/BOOLEAN/g, 'BOOLEAN')
            .replace(/TIMESTAMP DEFAULT CURRENT_TIMESTAMP/g, 'TIMESTAMP DEFAULT NOW()')
            .replace(/BOOLEAN\s+DEFAULT\s+1/gi, "BOOLEAN DEFAULT TRUE") // Fix boolean default 1
            .replace(/BOOLEAN\s+DEFAULT\s+0/gi, "BOOLEAN DEFAULT FALSE") // Fix boolean default 0
            .replace(/IF NOT EXISTS/g, 'IF NOT EXISTS');

        try {
            await db.query(pgSchema);
            // console.log('PostgreSQL 表结构创建成功');
        } catch (err) {
            console.error('创建 PostgreSQL 表结构失败:', err);
            throw err;
        }
    }
}

const { normalizeRowTimestamps } = require('../utils/date');

/**
 * 判断是否为可重试的 PG 连接断开错误
 */
function isPgConnectionError(err) {
    if (!err) return false;
    const code = err.code || '';
    const msg = (err.message || '').toLowerCase();
    return (
        code === 'ECONNREFUSED' ||
        code === 'ECONNRESET' ||
        code === 'EPIPE' ||
        code === 'ETIMEDOUT' ||
        code === '57P01' || // admin_shutdown
        code === '57P02' || // crash_shutdown
        code === '57P03' || // cannot_connect_now
        msg.includes('connection terminated') ||
        msg.includes('connection reset') ||
        msg.includes('connection refused') ||
        msg.includes('client has encountered a connection error') ||
        msg.includes('server closed the connection unexpectedly')
    );
}

/**
 * 统一处理查询参数：Date 转 ISO 字符串，SQLite 布尔值转 1/0
 */
function processParams(params = []) {
    return (params || []).map(p => {
        if (p instanceof Date) return p.toISOString();
        if (DB_TYPE === 'sqlite' && typeof p === 'boolean') return p ? 1 : 0;
        return p;
    });
}

/**
 * 在指定 SQLite 连接上执行查询
 */
function runSqliteQuery(conn, sql, params = []) {
    const processedParams = processParams(params);
    return new Promise((resolve, reject) => {
        const upperSql = sql.trim().toUpperCase();
        if (upperSql.startsWith('SELECT') || upperSql.startsWith('PRAGMA') || upperSql.startsWith('WITH')) {
            conn.all(sql, processedParams, (err, rows) => {
                if (err) reject(err);
                else resolve(rows ? rows.map(r => normalizeRowTimestamps(r)) : []);
            });
        } else {
            conn.run(sql, processedParams, function (err) {
                if (err) reject(err);
                else resolve({
                    lastID: this.lastID,
                    changes: this.changes
                });
            });
        }
    });
}

/**
 * 在指定 SQLite 连接上获取单行数据
 */
function runSqliteGet(conn, sql, params = []) {
    const processedParams = processParams(params);
    return new Promise((resolve, reject) => {
        conn.get(sql, processedParams, (err, row) => {
            if (err) reject(err);
            else resolve(row ? normalizeRowTimestamps(row) : null);
        });
    });
}

/**
 * 将 SQLite 风格 SQL 转换为 PostgreSQL 可执行语句
 */
function buildPgStatement(sql, params = []) {
    if (sql.trim().toUpperCase().startsWith('PRAGMA')) {
        return { pragma: true };
    }

    let pgSql = sql;
    // PostgreSQL 使用 $1, $2 占位符而不是 ?
    let placeholderIndex = 0;
    pgSql = pgSql.replace(/\?/g, () => `$${++placeholderIndex}`);

    // 兼容性修正：PostgreSQL LIKE 是区分大小写的，这里统一转为 ILIKE 以匹配 SQLite 行为
    pgSql = pgSql.replace(/\s+LIKE\s+/gi, ' ILIKE ');

    // 兼容性修正：PostgreSQL 布尔字段不支持直接与整数 0/1 进行 = 比较
    pgSql = pgSql.replace(/\b(is_lent|is_reset_step|is_full|is_verified|is_disabled|is_default|is_active|is_pinned|success)\s*=\s*1\b/gi, '$1 = TRUE');
    pgSql = pgSql.replace(/\b(is_lent|is_reset_step|is_full|is_verified|is_disabled|is_default|is_active|is_pinned|success)\s*=\s*0\b/gi, '$1 = FALSE');

    const trimmedUpper = pgSql.trim().toUpperCase();
    const isSelect = trimmedUpper.startsWith('SELECT') || trimmedUpper.startsWith('WITH');
    const isInsert = trimmedUpper.startsWith('INSERT');

    if (isInsert && !trimmedUpper.includes('RETURNING')) {
        // 排除没有 id 列的表 (memberships 使用 user_id 作为主键，system_settings 使用 key 作为主键)
        if (!pgSql.includes('system_settings') && !pgSql.includes('memberships')) {
            pgSql += ' RETURNING id';
        }
    }

    return {
        pragma: false,
        pgSql,
        params: processParams(params),
        isSelect,
        isInsert
    };
}

/**
 * 统一转换 PostgreSQL 查询结果：聚合数字转为 Number，时间统一为 ISO
 */
function normalizePgRows(rows) {
    return rows.map(row => {
        const newRow = normalizeRowTimestamps({ ...row });
        for (const key in newRow) {
            if (/count|sum|avg|total|mileage|cost|amount|price|premium|claim_amount|displacement|loan_monthly_payment/i.test(key) && typeof newRow[key] === 'string') {
                const val = Number(newRow[key]);
                if (!isNaN(val)) newRow[key] = val;
            }
        }
        return newRow;
    });
}

/**
 * 在指定 PostgreSQL 连接/连接池上执行 SQL
 */
async function runPgQuery(executor, sql, params = []) {
    const stmt = buildPgStatement(sql, params);
    if (stmt.pragma) {
        return { changes: 0, lastID: null };
    }

    const result = await executor.query(stmt.pgSql, stmt.params);

    if (stmt.isSelect) {
        return normalizePgRows(result.rows);
    }

    // 兼容 SQLite 的非查询返回值
    const resObj = {
        changes: result.rowCount,
        lastID: null
    };

    if (stmt.isInsert && result.rows && result.rows.length > 0) {
        resObj.lastID = result.rows[0].id;
    }

    return resObj;
}

/**
 * 执行查询 - 统一接口
 * @param {string} sql - SQL 语句
 * @param {Array} params - 参数
 * @returns {Promise} 查询结果
 */
function query(sql, params = []) {
    if (DB_TYPE === 'sqlite') {
        return runSqliteQuery(db, sql, params);
    }
    return executePgWithRetry(sql, params, 0);
}

/**
 * 执行 PostgreSQL 查询，连接断开时最多重试两次（等待后重建连接）
 */
async function executePgWithRetry(sql, params = [], retryCount = 0) {
    try {
        return await runPgQuery(db, sql, params);
    } catch (err) {
        if (isPgConnectionError(err) && retryCount < 2) {
            const delay = (retryCount + 1) * 2000; // 2s, 4s
            console.warn(`PostgreSQL 连接中断，${delay / 1000}s 后重试 (第 ${retryCount + 1} 次)...`);
            await new Promise(resolve => setTimeout(resolve, delay));
            return executePgWithRetry(sql, params, retryCount + 1);
        }
        throw err;
    }
}

/**
 * 获取单行数据
 */
function get(sql, params = []) {
    if (DB_TYPE === 'sqlite') {
        return runSqliteGet(db, sql, params);
    }
    return query(sql, params).then(rows => (Array.isArray(rows) ? (rows[0] || null) : null));
}

/**
 * 初始化数据库连接
 */
async function initDatabase() {
    try {
        if (DB_TYPE === 'sqlite') {
            db = initSQLite();
        } else if (DB_TYPE === 'postgresql') {
            db = initPostgreSQL();
        } else {
            throw new Error(`不支持的数据库类型: ${DB_TYPE}`);
        }

        // 初始化表结构
        await initSchema();

        // 执行自动迁移
        const { autoMigrate } = require('./migrate');
        await autoMigrate();

        return db;
    } catch (error) {
        console.error('数据库初始化失败:', error);
        throw error;
    }
}

/**
 * 关闭数据库连接
 */
function closeDatabase() {
    if (db) {
        if (DB_TYPE === 'sqlite') {
            db.close((err) => {
                if (err) console.error('关闭 SQLite 连接失败:', err);
                else console.log('SQLite 连接已关闭');
            });
        } else {
            db.end();
            console.log('PostgreSQL 连接已关闭');
        }
    }
}

/**
 * 数据库事务处理
 * 回调参数为事务内查询接口 { query, get }，保证操作在同一个连接/事务中执行
 */
async function transaction(callback) {
    if (DB_TYPE === 'sqlite') {
        return new Promise((resolve, reject) => {
            db.serialize(async () => {
                const tx = {
                    query: (sql, params = []) => runSqliteQuery(db, sql, params),
                    get: (sql, params = []) => runSqliteGet(db, sql, params)
                };
                db.run('BEGIN TRANSACTION');
                try {
                    await callback(tx);
                    db.run('COMMIT', (err) => {
                        if (err) reject(err);
                        else resolve();
                    });
                } catch (error) {
                    db.run('ROLLBACK', () => reject(error));
                }
            });
        });
    } else {
        const client = await db.connect();
        try {
            await client.query('BEGIN');
            const tx = {
                query: (sql, params = []) => runPgQuery(client, sql, params),
                get: async (sql, params = []) => {
                    const result = await runPgQuery(client, sql, params);
                    return Array.isArray(result) ? (result[0] || null) : null;
                }
            };
            await callback(tx);
            await client.query('COMMIT');
        } catch (error) {
            await client.query('ROLLBACK');
            throw error;
        } finally {
            client.release();
        }
    }
}

module.exports = {
    initDatabase,
    closeDatabase,
    query,
    get,
    transaction,
    getDb: () => db
};
