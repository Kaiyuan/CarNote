const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const { query, get } = require('../config/database');
const { authenticateUser, isAdmin, createAuditLog } = require('../middleware/auth');
const { asyncHandler } = require('../middleware/errorHandler');
const { invalidateUserSessions } = require('../utils/session');
const { recalculateVehicleLogs } = require('./energy');
const { normalizeServiceType } = require('../utils/carCare');
const { normalizeVehicleExtras } = require('../utils/vehicle');

// All routes here require admin
router.use(authenticateUser, isAdmin);

function buildAdminDataFilters({ userId, vehicleId, keyword, startDate, endDate, dateColumn, searchColumns = [] }) {
    let sql = '';
    const params = [];

    if (userId) {
        sql += ' AND u.id = ?';
        params.push(userId);
    }
    if (vehicleId) {
        sql += ' AND v.id = ?';
        params.push(vehicleId);
    }
    if (keyword && String(keyword).trim()) {
        const term = `%${String(keyword).trim()}%`;
        sql += ` AND (${searchColumns.map(column => `${column} LIKE ?`).join(' OR ')})`;
        searchColumns.forEach(() => params.push(term));
    }
    if (startDate) {
        sql += ` AND ${dateColumn} >= ?`;
        params.push(startDate);
    }
    if (endDate) {
        const endValue = String(endDate).includes(' ') ? endDate : `${endDate} 23:59:59`;
        sql += ` AND ${dateColumn} <= ?`;
        params.push(endValue);
    }

    return { sql, params };
}

/**
 * 获取所有用户列表 (整合会员状态)
 */
router.get('/users', asyncHandler(async (req, res) => {
    const users = await query(`
        SELECT u.id, u.username, u.email, u.nickname, u.role, u.is_disabled, u.is_verified, u.failed_login_attempts, u.created_at,
               m.tier as vip_tier, m.expiry_date as vip_expiry
        FROM users u
        LEFT JOIN memberships m ON u.id = m.user_id
    `);
    res.json({ success: true, data: users });
}));

/**
 * 管理员创建用户
 */
router.post('/users', asyncHandler(async (req, res) => {
    const { username, password, email, nickname, role } = req.body;

    if (!username || !password) {
        return res.status(400).json({ success: false, message: '用户名和密码不能为空' });
    }

    if (typeof password !== 'string' || password.length < 8) {
        return res.status(400).json({ success: false, message: '密码长度至少为 8 位' });
    }

    const existingUser = await get('SELECT id FROM users WHERE username = ?', [username]);
    if (existingUser) {
        return res.status(400).json({ success: false, message: '用户名已存在' });
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const result = await query(
        'INSERT INTO users (username, password_hash, email, nickname, role) VALUES (?, ?, ?, ?, ?)',
        [username, passwordHash, email, nickname || username, role || 'user']
    );

    const newUserId = result.lastID;

    // 创建默认设置
    await query('INSERT INTO user_settings (user_id) VALUES (?)', [newUserId]);

    // 会员权限初始化 (如果传入)
    const { vip_tier, vip_expiry } = req.body;
    if (vip_tier && vip_tier !== 'ordinary') {
        await query(`
            INSERT INTO memberships (user_id, tier, expiry_date, updated_at)
            VALUES (?, ?, ?, CURRENT_TIMESTAMP)
        `, [newUserId, vip_tier, vip_expiry]);
    }

    await createAuditLog(req.userId, 'admin_create_user', { username, role: role || 'user' });

    res.status(201).json({
        success: true,
        message: '用户创建成功',
        data: { id: result.lastID, username }
    });
}));

/**
 * 更新用户状态/权限
 */
router.put('/users/:id', asyncHandler(async (req, res) => {
    const { role, is_disabled, is_verified, nickname, email, vip_tier, vip_expiry } = req.body;
    const targetId = req.params.id;

    if (targetId == req.userId && is_disabled) {
        return res.status(400).json({ success: false, message: '不能禁用自己' });
    }

    await query(
        `UPDATE users 
         SET role = COALESCE(?, role), 
             is_disabled = COALESCE(?, is_disabled),
             is_verified = COALESCE(?, is_verified),
             nickname = COALESCE(?, nickname),
             email = COALESCE(?, email),
             updated_at = CURRENT_TIMESTAMP 
         WHERE id = ?`,
        [role, is_disabled, is_verified, nickname, email, targetId]
    );

    // 会员权限更新 (如果传入)
    if (vip_tier) {
        await query(`
            INSERT INTO memberships (user_id, tier, expiry_date, updated_at)
            VALUES (?, ?, ?, CURRENT_TIMESTAMP)
            ON CONFLICT(user_id) DO UPDATE SET
                tier = excluded.tier,
                expiry_date = excluded.expiry_date,
                updated_at = excluded.updated_at
        `, [targetId, vip_tier, vip_expiry]);
    }

    const shouldInvalidate = is_disabled === true || is_disabled === 1 || is_disabled === '1' || is_disabled === 'true';
    if (shouldInvalidate) {
        await invalidateUserSessions(Number(targetId));
    }

    await createAuditLog(req.userId, 'update_user', { targetId, role, is_disabled });
    res.json({ success: true, message: '用户信息已更新' });
}));

/**
 * 管理员重置用户密码
 */
router.post('/users/:id/reset-password', asyncHandler(async (req, res) => {
    const targetId = req.params.id;
    const user = await get('SELECT username FROM users WHERE id = ?', [targetId]);
    if (!user) return res.status(404).json({ success: false, message: '用户不存在' });

    const newPassword = crypto.randomBytes(9).toString('base64url');
    const passwordHash = await bcrypt.hash(newPassword, 10);

    await query('UPDATE users SET password_hash = ?, failed_login_attempts = 0 WHERE id = ?', [passwordHash, targetId]);
    await invalidateUserSessions(Number(targetId));

    await createAuditLog(req.userId, 'admin_reset_password', { targetId, targetUsername: user.username });

    res.json({
        success: true,
        message: '密码已重置',
        data: { password: newPassword }
    });
}));

/**
 * 获取系统设置 (SMTP)
 */
router.get('/settings/smtp', asyncHandler(async (req, res) => {
    const settings = await query("SELECT key, value FROM system_settings WHERE key LIKE 'smtp_%'");
    const config = {};
    settings.forEach(s => config[s.key] = s.value);
    res.json({ success: true, data: config });
}));

/**
 * 更新系统设置 (SMTP)
 */
router.put('/settings/smtp', asyncHandler(async (req, res) => {
    const config = req.body;
    for (const key in config) {
        if (key.startsWith('smtp_')) {
            await query(`
                INSERT INTO system_settings (key, value) 
                VALUES (?, ?) 
                ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value
            `, [key, String(config[key])]);
        }
    }
    await createAuditLog(req.userId, 'update_smtp_settings', 'SMTP config updated');
    res.json({ success: true, message: 'SMTP 设置已更新' });
}));

/**
 * 获取登录日志
 */
router.get('/logs/login', asyncHandler(async (req, res) => {
    const logs = await query('SELECT * FROM login_logs ORDER BY attempt_time DESC LIMIT 500');
    res.json({ success: true, data: logs });
}));

/**
 * 全局数据管理 - 车辆
 * 支持筛选: user_id
 */
router.get('/vehicles', asyncHandler(async (req, res) => {
    const { user_id, vehicle_id, q, start_date, end_date } = req.query;
    const filters = buildAdminDataFilters({
        userId: user_id,
        vehicleId: vehicle_id,
        keyword: q,
        startDate: start_date,
        endDate: end_date,
        dateColumn: 'v.purchase_date',
        searchColumns: ['v.plate_number', 'v.brand', 'v.model', 'v.vin', 'v.engine_number', 'v.color', 'u.username', 'u.nickname']
    });
    const sql = `SELECT v.*, u.username as owner_name
                 FROM vehicles v
                 JOIN users u ON v.user_id = u.id
                 WHERE 1=1 ${filters.sql}
                 ORDER BY v.created_at DESC`;
    const vehicles = await query(sql, filters.params);
    res.json({ success: true, data: vehicles });
}));

router.put('/vehicles/:id', asyncHandler(async (req, res) => {
    const existing = await get('SELECT * FROM vehicles WHERE id = ?', [req.params.id]);
    if (!existing) {
        return res.status(404).json({ success: false, message: '车辆不存在' });
    }

    const {
        plate_number,
        brand,
        model,
        year,
        power_type,
        current_mileage,
        purchase_date,
        description
    } = req.body;
    const extras = normalizeVehicleExtras(req.body, existing);
    await query(
        `UPDATE vehicles
         SET plate_number=?, brand=?, model=?, year=?, power_type=?, current_mileage=?, purchase_date=?, description=?,
             vin=?, engine_number=?, color=?, registration_date=?, usage_nature=?, seats=?, displacement=?,
             purchase_price=?, has_car_loan=?, loan_periods=?, loan_monthly_payment=?, updated_at=CURRENT_TIMESTAMP
         WHERE id=?`,
        [
            plate_number, brand, model, year, power_type, current_mileage, purchase_date, description,
            extras.vin, extras.engine_number, extras.color, extras.registration_date, extras.usage_nature,
            extras.seats, extras.displacement, extras.purchase_price, extras.has_car_loan,
            extras.loan_periods, extras.loan_monthly_payment, req.params.id
        ]
    );
    res.json({ success: true, message: '车辆信息已更新' });
}));

router.delete('/vehicles/:id', asyncHandler(async (req, res) => {
    await query('DELETE FROM vehicles WHERE id = ?', [req.params.id]);
    res.json({ success: true, message: '车辆已删除' });
}));

/**
 * 全局数据管理 - 能耗记录
 * 支持筛选: user_id, vehicle_id
 */
router.get('/energy', asyncHandler(async (req, res) => {
    const { user_id, vehicle_id, q, start_date, end_date } = req.query;
    const filters = buildAdminDataFilters({
        userId: user_id,
        vehicleId: vehicle_id,
        keyword: q,
        startDate: start_date,
        endDate: end_date,
        dateColumn: 'e.log_date',
        searchColumns: ['v.plate_number', 'u.username', 'u.nickname', 'e.location_name', 'e.notes', 'e.lent_to', 'e.fuel_type']
    });
    let sql = `
        SELECT e.*, v.plate_number, u.username as owner_name 
        FROM energy_logs e 
        JOIN vehicles v ON e.vehicle_id = v.id
        JOIN users u ON v.user_id = u.id
        WHERE 1=1 ${filters.sql}
        ORDER BY e.log_date DESC`;
    const params = [...filters.params];
    if (req.query.limit && req.query.limit !== 'all' && parseInt(req.query.limit) > 0) {
        sql += ' LIMIT ? OFFSET ?';
        params.push(parseInt(req.query.limit), parseInt(req.query.offset || 0));
    }
    const logs = await query(sql, params);
    res.json({ success: true, data: logs });
}));

router.put('/energy/:id', asyncHandler(async (req, res) => {
    const { log_date, mileage, amount, cost, energy_type, fuel_type, location_name, unit_price, is_full, is_reset_step, is_lent, lent_to, notes } = req.body;
    const current = await get('SELECT vehicle_id FROM energy_logs WHERE id = ?', [req.params.id]);
    const normalizedFuelType = energy_type === 'fuel' && fuel_type ? String(fuel_type).trim().slice(0, 50) : null;
    await query(
        `UPDATE energy_logs SET log_date=?, mileage=?, amount=?, cost=?, energy_type=?, fuel_type=?, location_name=?, unit_price=?, is_full=?, is_reset_step=?, is_lent=?, lent_to=?, notes=?, updated_at=CURRENT_TIMESTAMP WHERE id=?`,
        [log_date, mileage, amount, cost, energy_type, normalizedFuelType, location_name, unit_price, is_full ? 1 : 0, is_reset_step ? 1 : 0, is_lent ? 1 : 0, lent_to || null, notes, req.params.id]
    );
    if (current?.vehicle_id) {
        await recalculateVehicleLogs(current.vehicle_id);
    }
    res.json({ success: true, message: '能耗记录已更新' });
}));

router.delete('/energy/:id', asyncHandler(async (req, res) => {
    const current = await get('SELECT vehicle_id FROM energy_logs WHERE id = ?', [req.params.id]);
    await query('DELETE FROM energy_logs WHERE id = ?', [req.params.id]);
    if (current?.vehicle_id) {
        await recalculateVehicleLogs(current.vehicle_id);
    }
    res.json({ success: true, message: '能耗记录已删除' });
}));

/**
 * 全局数据管理 - 保养记录
 * 支持筛选: user_id, vehicle_id
 */
router.get('/maintenance', asyncHandler(async (req, res) => {
    const { user_id, vehicle_id, q, start_date, end_date } = req.query;
    const filters = buildAdminDataFilters({
        userId: user_id,
        vehicleId: vehicle_id,
        keyword: q,
        startDate: start_date,
        endDate: end_date,
        dateColumn: 'm.maintenance_date',
        searchColumns: ['v.plate_number', 'u.username', 'u.nickname', 'm.type', 'm.description', 'm.service_provider']
    });
    const sql = `
        SELECT m.*, v.plate_number, u.username as owner_name 
        FROM maintenance_records m 
        JOIN vehicles v ON m.vehicle_id = v.id
        JOIN users u ON v.user_id = u.id
        WHERE 1=1 ${filters.sql}
        ORDER BY m.maintenance_date DESC
        LIMIT 1000`;
    const logs = await query(sql, filters.params);
    res.json({ success: true, data: logs });
}));

router.put('/maintenance/:id', asyncHandler(async (req, res) => {
    const { maintenance_date, mileage, type, service_provider, cost, description } = req.body;
    await query(
        `UPDATE maintenance_records SET maintenance_date=?, mileage=?, type=?, service_provider=?, cost=?, description=?, updated_at=CURRENT_TIMESTAMP WHERE id=?`,
        [maintenance_date, mileage, type, service_provider, cost, description, req.params.id]
    );
    res.json({ success: true, message: '保养记录已更新' });
}));

router.delete('/maintenance/:id', asyncHandler(async (req, res) => {
    await query('DELETE FROM maintenance_records WHERE id = ?', [req.params.id]);
    res.json({ success: true, message: '保养记录已删除' });
}));

/**
 * 全局数据管理 - 汽车美容/洗车记录
 * 支持筛选: user_id, vehicle_id
 */
router.get('/car-care', asyncHandler(async (req, res) => {
    const { user_id, vehicle_id, q, start_date, end_date } = req.query;
    const filters = buildAdminDataFilters({
        userId: user_id,
        vehicleId: vehicle_id,
        keyword: q,
        startDate: start_date,
        endDate: end_date,
        dateColumn: 'c.care_date',
        searchColumns: ['v.plate_number', 'u.username', 'u.nickname', 'c.service_type', 'c.service_provider', 'c.description', 'c.location_name']
    });
    const sql = `
        SELECT c.*, v.plate_number, u.username as owner_name
        FROM car_care_records c
        JOIN vehicles v ON c.vehicle_id = v.id
        JOIN users u ON v.user_id = u.id
        WHERE 1=1 ${filters.sql}
        ORDER BY c.care_date DESC
        LIMIT 1000`;
    const records = await query(sql, filters.params);
    res.json({ success: true, data: records });
}));

router.put('/car-care/:id', asyncHandler(async (req, res) => {
    const { care_date, mileage, service_type, service_provider, cost, description, location_name, notes } = req.body;
    const normalizedType = normalizeServiceType(service_type) || 'other';
    await query(
        `UPDATE car_care_records
         SET care_date=?, mileage=?, service_type=?, service_provider=?, cost=?, description=?, location_name=?, notes=?, updated_at=CURRENT_TIMESTAMP
         WHERE id=?`,
        [care_date, mileage, normalizedType, service_provider || null, cost || null, description || null, location_name || null, notes || null, req.params.id]
    );
    res.json({ success: true, message: '汽车美容/洗车记录已更新' });
}));

router.delete('/car-care/:id', asyncHandler(async (req, res) => {
    await query('DELETE FROM car_care_records WHERE id = ?', [req.params.id]);
    res.json({ success: true, message: '汽车美容/洗车记录已删除' });
}));

/**
 * 全局数据管理 - 配件管理
 */
router.get('/parts', asyncHandler(async (req, res) => {
    const { user_id, vehicle_id, q, start_date, end_date } = req.query;
    const filters = buildAdminDataFilters({
        userId: user_id,
        vehicleId: vehicle_id,
        keyword: q,
        startDate: start_date,
        endDate: end_date,
        dateColumn: 'p.installed_date',
        searchColumns: ['v.plate_number', 'u.username', 'u.nickname', 'p.name', 'p.part_number', 'p.status']
    });
    const sql = `
        SELECT p.*, v.plate_number, u.username as owner_name 
        FROM parts p 
        JOIN vehicles v ON p.vehicle_id = v.id
        JOIN users u ON v.user_id = u.id
        WHERE 1=1 ${filters.sql}
        ORDER BY p.created_at DESC`;
    const parts = await query(sql, filters.params);
    res.json({ success: true, data: parts });
}));

router.put('/parts/:id', asyncHandler(async (req, res) => {
    const { name, part_number, installed_date, installed_mileage, status } = req.body;
    await query(
        `UPDATE parts SET name=?, part_number=?, installed_date=?, installed_mileage=?, status=?, updated_at=CURRENT_TIMESTAMP WHERE id=?`,
        [name, part_number, installed_date, installed_mileage, status, req.params.id]
    );
    res.json({ success: true, message: '配件信息已更新' });
}));

router.delete('/parts/:id', asyncHandler(async (req, res) => {
    await query('DELETE FROM parts WHERE id = ?', [req.params.id]);
    res.json({ success: true, message: '配件已删除' });
}));

/**
 * 获取共享站点列表
 */
router.get('/locations', asyncHandler(async (req, res) => {
    const locations = await query('SELECT * FROM shared_locations ORDER BY usage_count DESC');
    res.json({ success: true, data: locations });
}));

/**
 * 更新站点信息
 */
router.put('/locations/:id', asyncHandler(async (req, res) => {
    const { name, type, address, latitude, longitude } = req.body;
    await query(
        `UPDATE shared_locations 
         SET name = ?, type = ?, address = ?, latitude = ?, longitude = ?, updated_at = CURRENT_TIMESTAMP 
         WHERE id = ?`,
        [name, type, address, latitude, longitude, req.params.id]
    );
    res.json({ success: true, message: '站点信息已更新' });
}));

/**
 * 删除站点
 */
router.delete('/locations/:id', asyncHandler(async (req, res) => {
    await query('DELETE FROM shared_locations WHERE id = ?', [req.params.id]);
    res.json({ success: true, message: '站点已删除' });
}));

/**
 * 附件管理 - 列表
 * 显示上传用户 / 使用状态 / 关联项目，未使用的文件会被标注
 */
router.get('/attachments', asyncHandler(async (req, res) => {
    const { listAttachments } = require('../services/attachmentService');
    const data = await listAttachments();
    res.json({ success: true, data });
}));

/**
 * 附件管理 - 删除
 * 被业务记录引用的文件不允许删除 (返回 409)
 */
router.post('/attachments/delete', asyncHandler(async (req, res) => {
    const { id, url } = req.body || {};
    const { deleteAttachment } = require('../services/attachmentService');
    const result = await deleteAttachment({ id, url });
    if (result.ok) {
        await createAuditLog(req.userId, 'delete_attachment', { id, url });
        return res.json({ success: true, message: result.message });
    }
    return res.status(result.status || 400).json({ success: false, message: result.message });
}));

module.exports = router;
