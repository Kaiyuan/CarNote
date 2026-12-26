/**
 * CarNote 后端服务器
 * 主入口文件
 */

const express = require('express');
const cors = require('cors');
const path = require('path');
const fs = require('fs');
require('dotenv').config();

const { initDatabase } = require('./config/database');
const { notFoundHandler, errorHandler } = require('./middleware/errorHandler');

// 日志配置 - 将日志存放在数据库相同目录
try {
    const dbPath = process.env.SQLITE_PATH || './data/carnote.db';
    const dbDir = path.isAbsolute(dbPath) ? path.dirname(dbPath) : path.join(__dirname, path.dirname(dbPath));
    const logPath = path.join(dbDir, 'app.log');

    if (!fs.existsSync(dbDir)) {
        fs.mkdirSync(dbDir, { recursive: true });
    }

    const logStream = fs.createWriteStream(logPath, { flags: 'a' });
    const originalLog = console.log;
    const originalError = console.error;

    const formatLog = (level, args) => {
        const timestamp = new Date().toISOString();
        const message = args.map(arg => {
            if (arg instanceof Error) {
                return arg.stack || arg.message;
            }
            return typeof arg === 'object' ? JSON.stringify(arg) : (arg === undefined ? 'undefined' : arg);
        }).join(' ');
        return `[${timestamp}] [${level}] ${message}\n`;
    };

    console.log = (...args) => {
        try { logStream.write(formatLog('INFO', args)); } catch (e) { }
        originalLog.apply(console, args);
    };

    console.error = (...args) => {
        try { logStream.write(formatLog('ERROR', args)); } catch (e) { }
        originalError.apply(console, args);
    };

    console.log('日志系统已启动，日志文件:', logPath);
} catch (logErr) {
    console.warn('日志文件初始化失败 (可能是权限问题)，将仅输出到控制台:', logErr.message);
}

// 创建 Express 应用
const app = express();
const PORT = process.env.PORT || 53300;
const FRONTEND_PATH = path.join(__dirname, '../frontend/dist');

// 中间件配置
const configuredOrigins = new Set(
    String(process.env.CORS_ORIGIN || '')
        .split(',')
        .map(origin => origin.trim())
        .filter(origin => origin && origin !== '*')
);

if (process.env.NODE_ENV !== 'production') {
    configuredOrigins.add('http://localhost:53301');
    configuredOrigins.add('http://127.0.0.1:53301');
}

if (String(process.env.CORS_ORIGIN || '').includes('*')) {
    console.warn('CORS_ORIGIN=* 与 Cookie 认证不兼容，已忽略通配符；请配置明确的前端来源');
}

app.use((req, res, next) => {
    const requestHost = String(req.headers['x-forwarded-host'] || req.headers.host || '').toLowerCase();

    cors({
        origin(origin, callback) {
            // 无 Origin 的请求来自同源页面、curl 或服务端调用
            if (!origin) {
                return callback(null, true);
            }

            try {
                const originHost = new URL(origin).host.toLowerCase();
                if (requestHost && originHost === requestHost) {
                    return callback(null, true);
                }
            } catch (e) {
                // 非法 Origin，继续检查显式白名单
            }

            if (configuredOrigins.has(origin)) {
                return callback(null, true);
            }

            return callback(new Error('不允许的跨域来源'));
        },
        credentials: true
    })(req, res, next);
});

// 默认信任本机、链路本地和内网反向代理（Nginx/Docker）。
// 如果后端直接暴露在公网且前面没有代理，请设置 TRUST_PROXY=false。
function resolveTrustProxy(value) {
    const raw = String(value || '').trim();

    if (!raw) return 'loopback, linklocal, uniquelocal';
    if (raw.toLowerCase() === 'true') return 1;
    if (raw.toLowerCase() === 'false') return false;
    if (/^\d+$/.test(raw)) return Number(raw);

    return raw;
}

app.set('trust proxy', resolveTrustProxy(process.env.TRUST_PROXY));

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// 静态文件服务 - 上传的图片等
const uploadDir = path.isAbsolute(process.env.UPLOAD_PATH || './uploads')
    ? (process.env.UPLOAD_PATH || './uploads')
    : path.resolve(__dirname, process.env.UPLOAD_PATH || './uploads');

if (!fs.existsSync(uploadDir)) {
    fs.mkdirSync(uploadDir, { recursive: true });
}

// 上传目录只提供被动内容，禁止浏览器嗅探或执行其中的 HTML/SVG 脚本
const uploadStaticOptions = {
    index: false,
    dotfiles: 'deny',
    setHeaders: (res, filePath) => {
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');

        // PDF 交给浏览器内置查看器；其他上传内容强制沙箱，避免历史遗留的 HTML/SVG 被执行
        if (path.extname(filePath).toLowerCase() !== '.pdf') {
            res.setHeader('Content-Security-Policy', "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox");
        }
    }
};

app.use('/uploads', express.static(uploadDir, uploadStaticOptions));

const dataUploadDir = path.resolve(process.cwd(), 'data', 'upload');
if (!fs.existsSync(dataUploadDir)) {
    fs.mkdirSync(dataUploadDir, { recursive: true });
}
app.use('/data/upload', express.static(dataUploadDir, uploadStaticOptions));

// 健康检查接口
app.get('/health', (req, res) => {
    res.json({
        status: 'ok',
        message: 'CarNote API 服务运行中',
        timestamp: new Date().toISOString()
    });
});

// API 路由
app.use('/api/users', require('./routes/users'));
app.use('/api/vehicles', require('./routes/vehicles'));
app.use('/api/energy', require('./routes/energy'));
app.use('/api/maintenance', require('./routes/maintenance'));
app.use('/api/car-care', require('./routes/carCare'));
app.use('/api/parts', require('./routes/parts'));
app.use('/api/insurance', require('./routes/insurance'));
app.use('/api/analytics', require('./routes/analytics'));
app.use('/api/system', require('./routes/system'));
app.use('/api/admin', require('./routes/admin'));
app.use('/api/locations', require('./routes/locations').router);
app.use('/api/messages', require('./routes/messages'));
app.use('/api/export', require('./routes/export'));
app.use('/api/import', require('./routes/import'));

// PWA 动态支持
const { get, query } = require('./config/database');

app.get('/manifest.json', async (req, res) => {
    const settings = await query("SELECT key, value FROM system_settings WHERE key IN ('site_name', 'site_description')");
    const config = {};
    settings.forEach(s => config[s.key] = s.value);

    const siteName = config['site_name'] || 'CarNote';
    const siteDescription = config['site_description'] || '车辆管理系统';

    res.json({
        "name": siteName,
        "short_name": siteName,
        "description": siteDescription,
        "start_url": "/",
        "display": "standalone",
        "background_color": "#ffffff",
        "theme_color": "#3B82F6",
        "icons": [
            { "src": "/icon-192.png", "sizes": "192x192", "type": "image/png" },
            { "src": "/icon-512.png", "sizes": "512x512", "type": "image/png" }
        ]
    });
});

// 默认静态资源路径 (Fallback)
const DEFAULT_ASSETS_PATH = path.join(__dirname, '../frontend/src/assets');

app.get(['/favicon.ico', '/favicon.png'], (req, res) => {
    const favPath = path.join(uploadDir, 'favicon.png');
    if (fs.existsSync(favPath)) return res.sendFile(favPath);

    // Fallback to default asset
    const defaultPath = path.join(DEFAULT_ASSETS_PATH, 'favicon.png');
    if (fs.existsSync(defaultPath)) return res.sendFile(defaultPath);

    res.status(404).end();
});

app.get(['/icon-192.png', '/pwa-192x192.png'], (req, res) => {
    const iconPath = path.join(uploadDir, 'icon-192.png');
    if (fs.existsSync(iconPath)) return res.sendFile(iconPath);

    // Fallback to default asset
    const defaultPath = path.join(DEFAULT_ASSETS_PATH, 'icon-192.png');
    if (fs.existsSync(defaultPath)) return res.sendFile(defaultPath);

    res.status(404).end();
});

app.get('/icon-512.png', (req, res) => {
    const iconPath = path.join(uploadDir, 'icon-512.png');
    if (fs.existsSync(iconPath)) return res.sendFile(iconPath);

    // Fallback to default asset
    const defaultPath = path.join(DEFAULT_ASSETS_PATH, 'icon-512.png');
    if (fs.existsSync(defaultPath)) return res.sendFile(defaultPath);

    res.status(404).end();
});

// 静态文件服务 - 前端构建产物
if (fs.existsSync(FRONTEND_PATH)) {
    console.log('Serving frontend from:', FRONTEND_PATH);
    app.use(express.static(FRONTEND_PATH));

    // SPA 回退处理 (放在 API 路由之后)
    app.get('*', (req, res, next) => {
        // 如果请求的是 API、上传文件、静态资源或包含文件扩展名，不要返回 index.html
        if (req.path.startsWith('/api') ||
            req.path.startsWith('/uploads') ||
            req.path.startsWith('/data/upload') ||
            req.path.startsWith('/mod-assets') ||
            req.path.startsWith('/assets') ||
            req.path.match(/\.\w+$/)) {  // 匹配包含文件扩展名的路径
            return next();
        }
        res.sendFile(path.join(FRONTEND_PATH, 'index.html'));
    });
} else {
    console.warn('Frontend build not found at:', FRONTEND_PATH);
}


// 启动服务器
async function startServer() {
    try {
        // 初始化数据库
        console.log('正在初始化数据库...');
        await initDatabase();
        console.log('数据库初始化完成');

        // --- 扩展模块加载钩子 (必须在数据库初始化后) ---
        // 默认扫描 /app/mod (可通过 MOD_PATH 环境变量覆盖)
        // 支持两种目录结构：
        //   1) 多模块目录：<MOD_PATH>/<模块名>/backend/index.js
        //   2) 单模块直挂：<MOD_PATH>/backend/index.js
        const Module = require('module');
        const MOD_PATH = path.resolve(process.env.MOD_PATH || path.join(__dirname, '../../mod'));
        const backendNodeModules = path.join(__dirname, 'node_modules');

        // 让外部模块目录中的代码能正常解析主项目依赖 (express 等) 及相对 backend 路径
        const originalResolveFilename = Module._resolveFilename;
        Module._resolveFilename = function (request, parent, isMain, options) {
            if (parent && parent.filename && path.resolve(parent.filename).startsWith(MOD_PATH)) {
                const backendMatch = request.match(/^(?:\.\.\/)+backend\/(.+)$/);
                if (backendMatch) {
                    return originalResolveFilename.call(this, path.join(__dirname, backendMatch[1]), parent, isMain, options);
                }
            }
            return originalResolveFilename.call(this, request, parent, isMain, options);
        };
        if (!process.env.NODE_PATH || !process.env.NODE_PATH.includes(backendNodeModules)) {
            process.env.NODE_PATH = process.env.NODE_PATH
                ? `${process.env.NODE_PATH}${path.delimiter}${backendNodeModules}`
                : backendNodeModules;
            Module._initPaths();
        }

        const modContext = {
            db: require('./config/database'),
            auth: require('./middleware/auth'),
            uploadDir,
            modPath: MOD_PATH,
            appRoot: path.join(__dirname, '..')
        };

        const loadedMods = [];
        const frontendMods = [];
        let hasVip = false;
        const modCandidates = [];

        if (fs.existsSync(MOD_PATH)) {
            const directEntry = path.join(MOD_PATH, 'backend/index.js');
            if (fs.existsSync(directEntry)) {
                modCandidates.push({ name: 'direct', root: MOD_PATH, entry: directEntry });
            }
            for (const entry of fs.readdirSync(MOD_PATH, { withFileTypes: true })) {
                if (!entry.isDirectory() || entry.name === 'backend' || entry.name === 'frontend') continue;
                const modRoot = path.join(MOD_PATH, entry.name);
                const modEntry = path.join(modRoot, 'backend/index.js');
                if (fs.existsSync(modEntry)) {
                    modCandidates.push({ name: entry.name, root: modRoot, entry: modEntry });
                }
            }
        }

        // 开发/旧版兼容：若外部未挂载 vip，则检查内置 ../vip/backend/index.js
        const legacyVipRoot = path.join(__dirname, '../vip');
        const legacyVipEntry = path.join(legacyVipRoot, 'backend/index.js');
        if (!modCandidates.some(m => m.name === 'vip') && fs.existsSync(legacyVipEntry)) {
            modCandidates.push({ name: 'vip', root: legacyVipRoot, entry: legacyVipEntry });
        }

        for (const candidate of modCandidates) {
            try {
                console.log(`[MOD] 正在加载模块 (${candidate.name}): ${candidate.entry}`);
                const mod = require(candidate.entry);
                if (typeof mod.init === 'function') {
                    await mod.init(app, express, modContext);
                    const modName = mod.name || candidate.name;
                    loadedMods.push({
                        name: modName,
                        version: mod.version || '1.0.0'
                    });
                    const isVipMod = candidate.name === 'vip' || mod.name === 'vip' || fs.existsSync(path.join(path.dirname(candidate.entry), 'routes/membership.js'));
                    if (isVipMod) {
                        hasVip = true;
                    }

                    // 若模块包含前端代码 (frontend/index.js)，将其静态托管供前端运行时动态加载
                    const modFrontendDir = path.join(candidate.root, 'frontend');
                    if (fs.existsSync(path.join(modFrontendDir, 'index.js'))) {
                        const mountName = isVipMod ? 'vip' : candidate.name;
                        const baseUrl = `/mod-assets/${mountName}`;
                        app.use(baseUrl, express.static(modFrontendDir, {
                            dotfiles: 'deny',
                            index: false
                        }));
                        frontendMods.push({
                            name: mountName,
                            baseUrl,
                            entry: `${baseUrl}/index.js`
                        });
                        console.log(`[MOD] 已挂载模块前端资源: ${baseUrl}`);
                    }

                    console.log(`[MOD] 模块加载成功: ${modName}`);
                } else {
                    console.warn(`[MOD] 模块 ${candidate.name} 未导出 init(app, express, context) 函数，已跳过`);
                }
            } catch (err) {
                console.error(`[MOD] 加载模块 ${candidate.name} 失败:`, err);
            }
        }

        app.set('hasVip', hasVip);
        app.set('loadedMods', loadedMods);
        app.set('frontendMods', frontendMods);
        if (loadedMods.length === 0) {
            console.log('[MOD] 未检测到外部扩展模块，以基础模式运行');
        }
        // ----------------------------------------------

        // 404 和错误处理 (必须在所有路由之后)
        app.use(notFoundHandler);
        app.use(errorHandler);

        // 启动服务器
        app.listen(PORT, '0.0.0.0', () => {
            console.log(`\n========================================`);
            console.log(`  CarNote API 服务已启动`);
            console.log(`  端口: ${PORT}`);
            console.log(`  环境: ${process.env.NODE_ENV || 'development'}`);
            console.log(`  数据库: ${process.env.DB_TYPE || 'sqlite'}`);
            console.log(`========================================\n`);
        });
    } catch (error) {
        console.error('服务器启动失败:', error);
        process.exit(1);
    }
}

// 优雅关闭
process.on('SIGINT', () => {
    console.log('\n正在关闭服务器...');
    process.exit(0);
});

// 启动
startServer();

module.exports = app;
