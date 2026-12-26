/**
 * 汽车美容 / 洗车记录路由
 * 记录车辆清洗、精洗美容、打蜡、内饰清洁、镀晶贴膜等养护项目
 */

const express = require('express');
const router = express.Router();
const { query, get } = require('../config/database');
const { authenticateUser } = require('../middleware/auth');
const { asyncHandler } = require('../middleware/errorHandler');
const {
    SERVICE_TYPES,
    MAX_SERVICE_TYPE_LENGTH,
    normalizeServiceType
} = require('../utils/carCare');

function normalizeCost(value) {
    if (value === undefined || value === null || value === '') return null;
    const num = Number(value);
    if (!Number.isFinite(num) || num < 0) return null;
    return Math.round(num * 100) / 100;
}

function normalizeCoordinate(value) {
    if (value === undefined || value === null || value === '') return null;
    const num = Number(value);
    return Number.isFinite(num) ? num : null;
}

async function findOwnedVehicle(vehicleId, userId) {
    return get('SELECT * FROM vehicles WHERE id = ? AND user_id = ?', [vehicleId, userId]);
}

async function findOwnedRecord(recordId, userId) {
    return get(
        `SELECT c.* FROM car_care_records c
         JOIN vehicles v ON c.vehicle_id = v.id
         WHERE c.id = ? AND v.user_id = ?`,
        [recordId, userId]
    );
}

/**
 * 添加汽车美容/洗车记录
 * POST /api/car-care
 */
router.post('/', authenticateUser, asyncHandler(async (req, res) => {
    const {
        vehicle_id,
        care_date,
        mileage,
        service_type,
        service_provider,
        cost,
        description,
        location_name,
        location_lat,
        location_lng,
        notes
    } = req.body;

    const rawServiceType = service_type === undefined || service_type === null ? '' : String(service_type).trim();

    if (!vehicle_id || !care_date || mileage === undefined || mileage === null || mileage === '' || !rawServiceType) {
        return res.status(400).json({
            success: false,
            message: '车辆、日期、里程和服务类型不能为空'
        });
    }

    if (rawServiceType.length > MAX_SERVICE_TYPE_LENGTH) {
        return res.status(400).json({
            success: false,
            message: `服务类型不能超过 ${MAX_SERVICE_TYPE_LENGTH} 个字符`
        });
    }

    const normalizedType = normalizeServiceType(rawServiceType);

    const mileageNumber = Number(mileage);
    if (!Number.isFinite(mileageNumber) || mileageNumber < 0) {
        return res.status(400).json({ success: false, message: '里程格式不正确' });
    }

    const vehicle = await findOwnedVehicle(vehicle_id, req.userId);
    if (!vehicle) {
        return res.status(404).json({ success: false, message: '车辆不存在' });
    }

    const result = await query(
        `INSERT INTO car_care_records
         (vehicle_id, care_date, mileage, service_type, service_provider, cost, description,
          location_name, location_lat, location_lng, notes)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
            vehicle_id,
            care_date,
            Math.round(mileageNumber),
            normalizedType,
            service_provider || null,
            normalizeCost(cost),
            description || null,
            location_name || null,
            normalizeCoordinate(location_lat),
            normalizeCoordinate(location_lng),
            notes || null
        ]
    );

    const { syncToSharedLocation } = require('./locations');
    await syncToSharedLocation(
        location_name || service_provider,
        normalizeCoordinate(location_lat),
        normalizeCoordinate(location_lng),
        'car_care',
        req.userId
    );

    const record = await get('SELECT * FROM car_care_records WHERE id = ?', [result.lastID]);

    res.status(201).json({
        success: true,
        message: '汽车美容/洗车记录添加成功',
        data: record
    });
}));

/**
 * 获取汽车美容/洗车记录列表
 * GET /api/car-care
 * 查询参数: vehicle_id, service_type, start_date, end_date, limit, offset
 */
router.get('/', authenticateUser, asyncHandler(async (req, res) => {
    const { vehicle_id, service_type, type, start_date, end_date, limit, offset } = req.query;
    const filterType = service_type || type;

    let sql = `SELECT c.*, v.plate_number, v.brand, v.model
               FROM car_care_records c
               JOIN vehicles v ON c.vehicle_id = v.id
               WHERE v.user_id = ?`;
    const params = [req.userId];

    if (vehicle_id) {
        sql += ' AND c.vehicle_id = ?';
        params.push(vehicle_id);
    }
    if (filterType) {
        sql += ' AND c.service_type = ?';
        params.push(filterType);
    }
    if (start_date) {
        sql += ' AND c.care_date >= ?';
        params.push(start_date);
    }
    if (end_date) {
        sql += ' AND c.care_date <= ?';
        params.push(end_date);
    }

    sql += ' ORDER BY c.care_date DESC, c.id DESC';

    if (limit && limit !== 'all' && parseInt(limit) > 0) {
        const lim = parseInt(limit);
        const off = parseInt(offset) > 0 ? parseInt(offset) : 0;
        sql += ' LIMIT ? OFFSET ?';
        params.push(lim, off);
    }

    const records = await query(sql, params);
    res.json({ success: true, data: records });
}));

/**
 * 获取单条汽车美容/洗车记录
 * GET /api/car-care/:id
 */
router.get('/:id', authenticateUser, asyncHandler(async (req, res) => {
    const record = await get(
        `SELECT c.*, v.plate_number, v.brand, v.model
         FROM car_care_records c
         JOIN vehicles v ON c.vehicle_id = v.id
         WHERE c.id = ? AND v.user_id = ?`,
        [req.params.id, req.userId]
    );

    if (!record) {
        return res.status(404).json({ success: false, message: '记录不存在' });
    }

    res.json({ success: true, data: record });
}));

/**
 * 更新汽车美容/洗车记录
 * PUT /api/car-care/:id
 */
router.put('/:id', authenticateUser, asyncHandler(async (req, res) => {
    const {
        care_date,
        mileage,
        service_type,
        service_provider,
        cost,
        description,
        location_name,
        location_lat,
        location_lng,
        notes
    } = req.body;

    const existing = await findOwnedRecord(req.params.id, req.userId);
    if (!existing) {
        return res.status(404).json({ success: false, message: '记录不存在' });
    }

    const rawServiceType = service_type === undefined || service_type === null ? '' : String(service_type).trim();

    if (!care_date || mileage === undefined || mileage === null || mileage === '' || !rawServiceType) {
        return res.status(400).json({ success: false, message: '日期、里程和服务类型不能为空' });
    }

    if (rawServiceType.length > MAX_SERVICE_TYPE_LENGTH) {
        return res.status(400).json({ success: false, message: `服务类型不能超过 ${MAX_SERVICE_TYPE_LENGTH} 个字符` });
    }

    const normalizedType = normalizeServiceType(rawServiceType);

    const mileageNumber = Number(mileage);
    if (!Number.isFinite(mileageNumber) || mileageNumber < 0) {
        return res.status(400).json({ success: false, message: '里程格式不正确' });
    }

    await query(
        `UPDATE car_care_records
         SET care_date = ?, mileage = ?, service_type = ?, service_provider = ?, cost = ?,
             description = ?, location_name = ?, location_lat = ?, location_lng = ?, notes = ?,
             updated_at = CURRENT_TIMESTAMP
         WHERE id = ?`,
        [
            care_date,
            Math.round(mileageNumber),
            normalizedType,
            service_provider || null,
            normalizeCost(cost),
            description || null,
            location_name || null,
            normalizeCoordinate(location_lat),
            normalizeCoordinate(location_lng),
            notes || null,
            req.params.id
        ]
    );

    const { syncToSharedLocation } = require('./locations');
    await syncToSharedLocation(
        location_name || service_provider,
        normalizeCoordinate(location_lat),
        normalizeCoordinate(location_lng),
        'car_care',
        req.userId
    );

    const record = await get('SELECT * FROM car_care_records WHERE id = ?', [req.params.id]);

    res.json({
        success: true,
        message: '汽车美容/洗车记录更新成功',
        data: record
    });
}));

/**
 * 删除汽车美容/洗车记录
 * DELETE /api/car-care/:id
 */
router.delete('/:id', authenticateUser, asyncHandler(async (req, res) => {
    const existing = await findOwnedRecord(req.params.id, req.userId);
    if (!existing) {
        return res.status(404).json({ success: false, message: '记录不存在' });
    }

    await query('DELETE FROM car_care_records WHERE id = ?', [req.params.id]);
    res.json({ success: true, message: '汽车美容/洗车记录已删除' });
}));

router.SERVICE_TYPES = SERVICE_TYPES;
module.exports = router;
