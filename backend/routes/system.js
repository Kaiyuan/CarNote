/**
 * 系统配置路由
 */
const express = require('express');
const router = express.Router();
const { query, get } = require('../config/database');
const { authenticateUser } = require('../middleware/auth');
const { finalizeUploadedFile, removeFileQuietly } = require('../utils/uploadSecurity');
const { asyncHandler } = require('../middleware/errorHandler');
const { isSmtpConfigured } = require('../utils/mailer');

const multer = require('multer');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const sharp = require('sharp');

const ALLOWED_ICON_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

// 配置 Multer 用于图标上传
const storage = multer.diskStorage({
    destination: (req, file, cb) => {
        const uploadPath = process.env.UPLOAD_PATH || './uploads';
        const absPath = path.isAbsolute(uploadPath) ? uploadPath : path.resolve(__dirname, '..', uploadPath);
        if (!fs.existsSync(absPath)) fs.mkdirSync(absPath, { recursive: true });
        cb(null, absPath);
    },
    filename: (req, file, cb) => {
        // 校验真实文件内容后再确定安全扩展名，不信任客户端文件名
        cb(null, `site_icon_original-${crypto.randomBytes(16).toString('hex')}.upload`);
    }
});
const upload = multer({
    storage,
    limits: { fileSize: 5 * 1024 * 1024 }, // 5MB for PWA source
    fileFilter: (req, file, cb) => {
        if (ALLOWED_ICON_TYPES.includes(file.mimetype)) cb(null, true);
        else cb(new Error('只允许上传 JPG、PNG 或 WebP 图片文件'));
    }
});

const requireAdmin = asyncHandler(async (req, res, next) => {
    const user = await get("SELECT role FROM users WHERE id = ?", [req.userId]);
    if (!user || user.role !== 'admin') {
        return res.status(403).json({ success: false, message: '无权操作' });
    }
    next();
});

/**
 * 上传站点图标并生成 PWA 图标
 * POST /api/system/upload-icon
 */
router.post('/upload-icon', authenticateUser, requireAdmin, upload.single('icon'), asyncHandler(async (req, res) => {
    if (!req.file) {
        return res.status(400).json({ success: false, message: '未选择文件' });
    }

    const finalized = finalizeUploadedFile(req.file, ALLOWED_ICON_TYPES);
    if (!finalized) {
        removeFileQuietly(req.file.path);
        return res.status(400).json({
            success: false,
            message: '文件内容与类型不匹配，只允许上传 JPG、PNG 或 WebP 图片文件'
        });
    }

    const uploadPath = process.env.UPLOAD_PATH || './uploads';
    const uploadDir = path.isAbsolute(uploadPath) ? uploadPath : path.resolve(__dirname, '..', uploadPath);
    const originalPath = req.file.path;

    // 生成 PWA 所需的各种尺寸
    try {
        const timestamp = Date.now();
        const icon192Name = `icon-192.png`;
        const icon512Name = `icon-512.png`;
        const faviconName = `favicon.png`;
        const mainIconName = `site_icon_${timestamp}.png`; // 最终显示用的主体图标

        // 生成 192x192
        await sharp(originalPath)
            .resize(192, 192, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
            .toFile(path.join(uploadDir, icon192Name));

        // 生成 512x512
        await sharp(originalPath)
            .resize(512, 512, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
            .toFile(path.join(uploadDir, icon512Name));

        // 生成 favicon (32x32)
        await sharp(originalPath)
            .resize(32, 32, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
            .toFile(path.join(uploadDir, faviconName));

        // 生成主显示图标 (比如 256x256)
        await sharp(originalPath)
            .resize(256, 256, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
            .toFile(path.join(uploadDir, mainIconName));

        const iconUrl = `/uploads/${mainIconName}`;

        // 记录附件 (用于后台附件管理): 原始上传文件 + 最终显示图标
        try {
            const { recordAttachment } = require('../services/attachmentService');
            await recordAttachment({
                userId: req.userId,
                originalName: req.file.originalname,
                storedName: path.basename(req.file.path),
                mimetype: req.file.mimetype,
                size: req.file.size,
                url: '/uploads/' + path.basename(req.file.path),
                projectType: 'system'
            });
            await recordAttachment({
                userId: req.userId,
                originalName: req.file.originalname,
                storedName: mainIconName,
                mimetype: 'image/png',
                size: fs.existsSync(path.join(uploadDir, mainIconName)) ? fs.statSync(path.join(uploadDir, mainIconName)).size : 0,
                url: iconUrl,
                projectType: 'system'
            });
        } catch (e) {
            console.error('[System] 记录附件失败:', e.message);
        }

        // 更新数据库设置
        const key = 'site_icon';
        const exists = await get("SELECT key FROM system_settings WHERE key = ?", [key]);
        if (exists) {
            await query("UPDATE system_settings SET value = ? WHERE key = ?", [iconUrl, key]);
        } else {
            await query("INSERT INTO system_settings (key, value) VALUES (?, ?)", [key, iconUrl]);
        }

        res.json({
            success: true,
            message: '图标上传及 PWA 适配成功',
            data: {
                url: iconUrl,
                pwaIcons: [
                    { size: '192x192', url: `/uploads/${icon192Name}` },
                    { size: '512x512', url: `/uploads/${icon512Name}` },
                    { size: 'favicon', url: `/uploads/${faviconName}` }
                ]
            }
        });

    } catch (error) {
        console.error('Sharp processing error:', error);
        removeFileQuietly(req.file.path);
        res.status(500).json({ success: false, message: '图片处理失败: ' + error.message });
    }
}));

/**
 * 获取系统公开配置 (前端使用)
 * GET /api/system/config
 */
router.get('/config', asyncHandler(async (req, res) => {
    // 获取配置项
    const settingsKeys = [
        'allow_registration', 'site_name', 'site_icon', 'site_description',
        'debug_mode',
        'afdian_home_url', 'afdian_advanced_url', 'afdian_premium_url',
        'email_verification_enabled', 'smtp_from', 'website_analytics', 'footer_copyright'
    ];
    // 使用 map 构造参数化查询的字符串
    const placeholders = settingsKeys.map(() => '?').join(',');

    // 注意：SQLite 和 MySQL 的 IN 语法在 node-sqlite3/pg 中通常需要小心处理数组。
    // 这里为了简单和安全，我们手动构建查询。
    // 但是由于 keys 是硬编码的，我们可以直接列出。
    const settings = await query(`SELECT key, value FROM system_settings WHERE key IN (${placeholders})`, settingsKeys);

    const config = {};
    settings.forEach(s => config[s.key] = s.value);

    // 默认值
    const allowRegistration = config['allow_registration'] !== undefined ? config['allow_registration'] === 'true' : true;
    const siteName = config['site_name'] || 'CarNote';
    const siteIcon = config['site_icon'] || null;
    const siteDescription = config['site_description'] || '';
    const emailVerificationEnabled = config['email_verification_enabled'] === 'true'; // 默认 false (undefined 为 false)

    // 检查是否已初始化（是否有用户）
    const userCount = await get("SELECT COUNT(*) as count FROM users");
    const isFirstUser = Number(userCount.count) === 0;

    res.json({
        success: true,
        data: {
            allowRegistration: allowRegistration || isFirstUser,
            isFirstUser,
            siteName,
            siteIcon,
            siteDescription,
            debugMode: config['debug_mode'] === 'true',
            afdianHomeUrl: config['afdian_home_url'] || '',
            afdianAdvancedUrl: config['afdian_advanced_url'] || '',
            afdianPremiumUrl: config['afdian_premium_url'] || '',
            emailVerificationEnabled,
            smtpFrom: config['smtp_from'] || 'noreply@carnote.com',
            websiteAnalytics: config['website_analytics'] || '',
            footerCopyright: config['footer_copyright'] || '',
            hasVip: req.app.get('hasVip') || false,
            frontendMods: req.app.get('frontendMods') || [],
            smtpReady: await isSmtpConfigured()
        }
    });
}));

/**
 * 获取系统私密配置 (仅管理员)
 * GET /api/system/config/private
 */
router.get('/config/private', authenticateUser, asyncHandler(async (req, res) => {
    const user = await get("SELECT role FROM users WHERE id = ?", [req.userId]);
    if (!user || user.role !== 'admin') {
        return res.status(403).json({ success: false, message: '无权操作' });
    }

    const settings = await query(
        "SELECT key, value FROM system_settings WHERE key IN ('afdian_webhook_token', 'afdian_webhook_key')"
    );
    const config = {};
    settings.forEach(setting => config[setting.key] = setting.value);

    res.json({
        success: true,
        data: {
            afdianWebhookToken: config['afdian_webhook_token'] || '',
            afdianWebhookKey: config['afdian_webhook_key'] || ''
        }
    });
}));

/**
 * 更新系统配置 (仅管理员)
 * PUT /api/system/config
 */
router.put('/config', authenticateUser, asyncHandler(async (req, res) => {
    // 检查是否是管理员
    const user = await get("SELECT role FROM users WHERE id = ?", [req.userId]);
    if (!user || user.role !== 'admin') {
        return res.status(403).json({ success: false, message: '无权操作' });
    }

    const updates = req.body;
    const allowedKeys = [
        'allow_registration', 'site_name', 'site_icon', 'site_description',
        'afdian_webhook_token', 'afdian_webhook_key', 'debug_mode',
        'afdian_home_url', 'afdian_advanced_url', 'afdian_premium_url',
        'email_verification_enabled', 'smtp_from', 'website_analytics', 'footer_copyright'
    ];

    for (const key of allowedKeys) {
        if (updates[key] !== undefined) {
            const val = String(updates[key]);
            const exists = await get("SELECT key FROM system_settings WHERE key = ?", [key]);
            if (exists) {
                await query("UPDATE system_settings SET value = ? WHERE key = ?", [val, key]);
            } else {
                await query("INSERT INTO system_settings (key, value) VALUES (?, ?)", [key, val]);
            }
        }
    }

    res.json({ success: true, message: '系统设置已更新' });
}));

module.exports = router;
