/**
 * 数据分析路由
 * 提供各种统计和分析数据
 */

const express = require('express');
const router = express.Router();
const { query, get } = require('../config/database');
const { authenticateUser } = require('../middleware/auth');
const { asyncHandler } = require('../middleware/errorHandler');

/**
 * 助手函数：根据 range 参数获取起始日期
 */
function resolveRange(range) {
    if (!range || range === 'all') return null;

    const now = new Date();
    if (range === '6months') {
        now.setMonth(now.getMonth() - 6);
    } else if (range === 'year') {
        now.setFullYear(now.getFullYear() - 1);
    } else {
        return null;
    }
    return now.toISOString().split('T')[0];
}

/**
 * 获取能耗趋势数据
 * GET /api/analytics/consumption/:vehicleId
 * 查询参数: period (day/month/year), start_date, end_date
 */
router.get('/consumption/:vehicleId', authenticateUser, asyncHandler(async (req, res) => {
    const { vehicleId } = req.params;
    const { period = 'month', start_date, end_date, exclude_lent } = req.query;

    // 验证车辆所有权
    const vehicle = await get(
        'SELECT * FROM vehicles WHERE id = ? AND user_id = ?',
        [vehicleId, req.userId]
    );

    if (!vehicle) {
        return res.status(404).json({
            success: false,
            message: '车辆不存在'
        });
    }

    // 根据时间粒度构建查询
    const isPostgres = process.env.DB_TYPE === 'postgresql';
    let periodSql;
    let groupBy;

    if (isPostgres) {
        // PostgreSQL 格式
        const pgFormats = {
            'day': 'YYYY-MM-DD',
            'month': 'YYYY-MM',
            'year': 'YYYY'
        };
        const fmt = pgFormats[period] || 'YYYY-MM';
        periodSql = `TO_CHAR(log_date, '${fmt}')`;
        groupBy = periodSql;
    } else {
        // SQLite 格式
        const sqliteFormats = {
            'day': '%Y-%m-%d',
            'month': '%Y-%m',
            'year': '%Y'
        };
        const fmt = sqliteFormats[period] || '%Y-%m';
        periodSql = `strftime('${fmt}', log_date)`;
        groupBy = periodSql;
    }

    let sql = `
        SELECT 
            ${periodSql} as period,
            energy_type,
            COUNT(*) as record_count,
            SUM(amount) as total_amount,
            AVG(consumption_per_100km) as avg_consumption,
            SUM(cost) as total_cost
        FROM energy_logs
        WHERE vehicle_id = ?
    `;

    const params = [vehicleId];

    if (exclude_lent === 'true' || exclude_lent === '1') {
        sql += ' AND (is_lent = FALSE OR is_lent IS NULL)';
    }

    if (start_date) {
        sql += ' AND log_date >= ?';
        params.push(start_date);
    }
    if (end_date) {
        sql += ' AND log_date <= ?';
        params.push(end_date);
    }

    sql += ` GROUP BY ${groupBy}, energy_type ORDER BY period`;

    const data = await query(sql, params);

    res.json({
        success: true,
        data
    });
}));

/**
 * 获取费用统计
 * GET /api/analytics/expenses/:vehicleId
 * 查询参数: start_date, end_date
 */
router.get('/expenses/:vehicleId', authenticateUser, asyncHandler(async (req, res) => {
    const { vehicleId } = req.params;
    const { start_date: query_start, end_date, range, exclude_lent } = req.query;

    // 如果提供了 range，优先使用 range
    const start_date = query_start || resolveRange(range);
    const vehicle = await get(
        'SELECT * FROM vehicles WHERE id = ? AND user_id = ?',
        [vehicleId, req.userId]
    );

    if (!vehicle) {
        return res.status(404).json({
            success: false,
            message: '车辆不存在'
        });
    }

    // 能耗费用
    let energySql = `
        SELECT SUM(cost) as total_cost, energy_type
        FROM energy_logs
        WHERE vehicle_id = ?
    `;
    const energyParams = [vehicleId];

    if (exclude_lent === 'true' || exclude_lent === '1') {
        energySql += ' AND (is_lent = FALSE OR is_lent IS NULL)';
    }

    if (start_date) {
        energySql += ' AND log_date >= ?';
        energyParams.push(start_date);
    }
    if (end_date) {
        energySql += ' AND log_date <= ?';
        energyParams.push(end_date);
    }

    energySql += ' GROUP BY energy_type';

    const energyCosts = await query(energySql, energyParams);

    // 保养费用
    let maintenanceSql = `
        SELECT SUM(cost) as total_cost, type
        FROM maintenance_records
        WHERE vehicle_id = ?
    `;
    const maintenanceParams = [vehicleId];

    if (start_date) {
        maintenanceSql += ' AND maintenance_date >= ?';
        maintenanceParams.push(start_date);
    }
    if (end_date) {
        maintenanceSql += ' AND maintenance_date <= ?';
        maintenanceParams.push(end_date);
    }

    maintenanceSql += ' GROUP BY type';

    const maintenanceCosts = await query(maintenanceSql, maintenanceParams);

    // 配件更换费用
    let partsSql = `
        SELECT SUM(cost) as total_cost
        FROM part_replacements
        WHERE vehicle_id = ?
    `;
    const partsParams = [vehicleId];

    if (start_date) {
        partsSql += ' AND replacement_date >= ?';
        partsParams.push(start_date);
    }
    if (end_date) {
        partsSql += ' AND replacement_date <= ?';
        partsParams.push(end_date);
    }

    const partsCostResult = await get(partsSql, partsParams);

    // 配件购买费用
    let partsPurchaseSql = `
        SELECT SUM(price) as total_cost
        FROM parts
        WHERE vehicle_id = ?
    `;
    const partsPurchaseParams = [vehicleId];

    if (start_date) {
        partsPurchaseSql += ' AND installed_date >= ?';
        partsPurchaseParams.push(start_date);
    }
    if (end_date) {
        partsPurchaseSql += ' AND installed_date <= ?';
        partsPurchaseParams.push(end_date);
    }

    const partsPurchaseResult = await get(partsPurchaseSql, partsPurchaseParams);

    // 保险费用
    let insuranceSql = `SELECT COALESCE(SUM(premium), 0) as total_cost FROM insurances WHERE vehicle_id = ?`;
    const insuranceParams = [vehicleId];
    if (start_date) {
        insuranceSql += ' AND start_date >= ?';
        insuranceParams.push(start_date);
    }
    if (end_date) {
        insuranceSql += ' AND start_date <= ?';
        insuranceParams.push(end_date);
    }
    const insuranceCostResult = await get(insuranceSql, insuranceParams);

    // 汽车美容/洗车费用
    let carCareSql = `SELECT COALESCE(SUM(cost), 0) as total_cost, service_type
        FROM car_care_records
        WHERE vehicle_id = ?`;
    const carCareParams = [vehicleId];
    if (start_date) {
        carCareSql += ' AND care_date >= ?';
        carCareParams.push(start_date);
    }
    if (end_date) {
        carCareSql += ' AND care_date <= ?';
        carCareParams.push(end_date);
    }
    carCareSql += ' GROUP BY service_type';
    const carCareCosts = await query(carCareSql, carCareParams);

    // 汇总
    const totalEnergyCost = energyCosts.reduce((sum, item) => sum + (parseFloat(item.total_cost) || 0), 0);
    const totalMaintenanceCost = maintenanceCosts.reduce((sum, item) => sum + (parseFloat(item.total_cost) || 0), 0);
    const totalPartsReplacementCost = parseFloat(partsCostResult?.total_cost) || 0;
    const totalPartsPurchaseCost = parseFloat(partsPurchaseResult?.total_cost) || 0;
    const totalPartsCost = totalPartsReplacementCost + totalPartsPurchaseCost;
    const totalInsuranceCost = parseFloat(insuranceCostResult?.total_cost) || 0;
    const totalCarCareCost = carCareCosts.reduce((sum, item) => sum + (parseFloat(item.total_cost) || 0), 0);

    res.json({
        success: true,
        data: {
            summary: {
                energy: totalEnergyCost,
                maintenance: totalMaintenanceCost,
                parts: totalPartsCost,
                insurance: totalInsuranceCost,
                carCare: totalCarCareCost,
                total: totalEnergyCost + totalMaintenanceCost + totalPartsCost + totalInsuranceCost + totalCarCareCost
            },
            breakdown: {
                energy: energyCosts,
                maintenance: maintenanceCosts,
                parts: totalPartsCost,
                partsPurchase: totalPartsPurchaseCost,
                partsReplacement: totalPartsReplacementCost,
                insurance: totalInsuranceCost,
                carCare: carCareCosts
            }
        }
    });
}));

/**
 * 获取补能位置数据（用于热力图）
 * GET /api/analytics/locations/:vehicleId
 */
router.get('/locations/:vehicleId', authenticateUser, asyncHandler(async (req, res) => {
    const { vehicleId } = req.params;

    // 验证车辆所有权
    const vehicle = await get(
        'SELECT * FROM vehicles WHERE id = ? AND user_id = ?',
        [vehicleId, req.userId]
    );

    if (!vehicle) {
        return res.status(404).json({
            success: false,
            message: '车辆不存在'
        });
    }

    // 获取所有有位置信息的记录
    const locations = await query(
        `SELECT 
            location_name,
            location_lat,
            location_lng,
            COUNT(*) as visit_count,
            SUM(amount) as total_amount,
            SUM(cost) as total_cost
         FROM energy_logs
         WHERE vehicle_id = ? AND location_lat IS NOT NULL AND location_lng IS NOT NULL
         GROUP BY location_name, location_lat, location_lng
         ORDER BY visit_count DESC`,
        [vehicleId]
    );

    res.json({
        success: true,
        data: locations
    });
}));

/**
 * 获取车辆总览统计
 * GET /api/analytics/overview/:vehicleId
 */
router.get('/overview/:vehicleId', authenticateUser, asyncHandler(async (req, res) => {
    const { vehicleId } = req.params;
    const { range, exclude_lent } = req.query;
    const start_date = resolveRange(range);

    // 验证车辆所有权
    const vehicle = await get(
        'SELECT * FROM vehicles WHERE id = ? AND user_id = ?',
        [vehicleId, req.userId]
    );

    if (!vehicle) {
        return res.status(404).json({
            success: false,
            message: '车辆不存在'
        });
    }

    // 构建时间过滤子句
    const dateFilter = start_date ? ` AND log_date >= '${start_date}'` : '';
    const maintDateFilter = start_date ? ` AND maintenance_date >= '${start_date}'` : '';
    const partDateFilter = start_date ? ` AND replacement_date >= '${start_date}'` : '';
    const partInstalledFilter = start_date ? ` AND installed_date >= '${start_date}'` : '';
    const insuranceDateFilter = start_date ? ` AND start_date >= '${start_date}'` : '';
    const carCareDateFilter = start_date ? ` AND care_date >= '${start_date}'` : '';
    const lentFilter = (exclude_lent === 'true' || exclude_lent === '1') ? ' AND (is_lent = FALSE OR is_lent IS NULL)' : '';

    // 能耗统计
    const energyStats = await get(
        `SELECT 
            COUNT(*) as total_records,
            SUM(amount) as total_amount,
            AVG(consumption_per_100km) as avg_consumption,
            SUM(cost) as total_cost,
            MIN(log_date) as first_record_date,
            MAX(log_date) as last_record_date,
            (MAX(mileage) - MIN(mileage)) as period_mileage
         FROM energy_logs
         WHERE vehicle_id = ?${dateFilter}${lentFilter}`,
        [vehicleId]
    );

    // 借出他人统计
    const lentStats = await get(
        `SELECT 
            COUNT(*) as total_records,
            COALESCE(SUM(amount), 0) as total_amount,
            COALESCE(SUM(cost), 0) as total_cost
         FROM energy_logs
         WHERE vehicle_id = ? AND is_lent = TRUE${dateFilter}`,
        [vehicleId]
    );

    // 如果是 filtered 模式，total_mileage 应该是期间里程
    const displayMileage = start_date ? (energyStats?.period_mileage || 0) : vehicle.current_mileage;

    // 保养统计
    const maintenanceStats = await get(
        `SELECT 
            COUNT(*) as total_records,
            SUM(cost) as total_cost,
            MAX(maintenance_date) as last_maintenance_date
         FROM maintenance_records
         WHERE vehicle_id = ?${maintDateFilter}`,
        [vehicleId]
    );

    // 计算距离上次保养天数
    let lastMaintDays = null;
    if (maintenanceStats?.last_maintenance_date) {
        const lastDate = new Date(maintenanceStats.last_maintenance_date);
        const now = new Date();
        lastMaintDays = Math.floor((now - lastDate) / (1000 * 60 * 60 * 24));
    }

    // 配件统计
    const partsStats = await get(
        `SELECT 
            COUNT(*) as total_parts,
            SUM(CASE WHEN status = 'normal' THEN 1 ELSE 0 END) as normal_count,
            SUM(CASE WHEN status = 'warning' THEN 1 ELSE 0 END) as warning_count,
            SUM(CASE WHEN status = 'expired' THEN 1 ELSE 0 END) as expired_count
         FROM parts
         WHERE vehicle_id = ?`,
        [vehicleId]
    );

    // 配件更换费用
    const partReplacementStats = await get(
        `SELECT 
            COUNT(*) as total_replacements,
            SUM(cost) as total_cost
         FROM part_replacements
         WHERE vehicle_id = ?${partDateFilter}`,
        [vehicleId]
    );

    // 配件购买费用
    const partPurchaseStats = await get(
        `SELECT COALESCE(SUM(price), 0) as total_cost
         FROM parts
         WHERE vehicle_id = ?${partInstalledFilter}`,
        [vehicleId]
    );

    // 保险统计
    const insuranceStats = await get(
        `SELECT COUNT(*) as total_records, COALESCE(SUM(premium), 0) as total_cost
         FROM insurances
         WHERE vehicle_id = ?${insuranceDateFilter}`,
        [vehicleId]
    );

    // 汽车美容/洗车统计
    const carCareStats = await get(
        `SELECT COUNT(*) as total_records, COALESCE(SUM(cost), 0) as total_cost, MAX(care_date) as last_care_date
         FROM car_care_records
         WHERE vehicle_id = ?${carCareDateFilter}`,
        [vehicleId]
    );

    const insuranceCost = insuranceStats?.total_cost || 0;
    const partReplacementCost = parseFloat(partReplacementStats?.total_cost) || 0;
    const partPurchaseCost = parseFloat(partPurchaseStats?.total_cost) || 0;
    const carCareCost = parseFloat(carCareStats?.total_cost) || 0;
    const totalCost = (energyStats?.total_cost || 0) + (maintenanceStats?.total_cost || 0) + partReplacementCost + partPurchaseCost + insuranceCost + carCareCost;

    res.json({
        success: true,
        data: {
            vehicle,
            total_mileage: displayMileage,
            total_cost: totalCost,
            avg_consumption: energyStats?.avg_consumption || 0,
            avg_cost_per_km: displayMileage > 0 ? totalCost / displayMileage : 0,
            last_maintenance_date: maintenanceStats?.last_maintenance_date || null,
            last_maintenance_days: lastMaintDays,
            energy: energyStats,
            lent: lentStats,
            maintenance: maintenanceStats,
            parts: {
                ...partsStats,
                purchase_cost: partPurchaseCost,
                replacement_cost: partReplacementCost
            },
            insurance: {
                total_records: insuranceStats?.total_records || 0,
                total_cost: insuranceCost
            },
            carCare: {
                total_records: carCareStats?.total_records || 0,
                total_cost: carCareCost,
                last_care_date: carCareStats?.last_care_date || null
            }
        }
    });
}));

/**
 * 获取月度趋势对比
 * GET /api/analytics/monthly-trend/:vehicleId
 * 查询参数: months (默认12个月)
 */
router.get('/monthly-trend/:vehicleId', authenticateUser, asyncHandler(async (req, res) => {
    const { vehicleId } = req.params;
    const { range, months: queryMonths, exclude_lent } = req.query;

    // 如果是 range='all'，设为一个很大的数值
    let months = parseInt(queryMonths) || 12;
    if (range === '6months') months = 6;
    else if (range === 'year') months = 12;
    else if (range === 'all') months = 120; // 10 years

    // 验证车辆所有权
    const vehicle = await get(
        'SELECT * FROM vehicles WHERE id = ? AND user_id = ?',
        [vehicleId, req.userId]
    );

    if (!vehicle) {
        return res.status(404).json({
            success: false,
            message: '车辆不存在'
        });
    }

    // 获取最近N个月的数据
    const isPostgres = process.env.DB_TYPE === 'postgresql';
    const lentFilter = (exclude_lent === 'true' || exclude_lent === '1')
        ? ' AND (is_lent = FALSE OR is_lent IS NULL)'
        : '';

    let sql;
    if (isPostgres) {
        sql = `SELECT 
            TO_CHAR(log_date, 'YYYY-MM') as month,
            AVG(consumption_per_100km) as avg_consumption,
            SUM(amount) as total_amount,
            SUM(cost) as total_cost,
            SUM(COALESCE(mileage_diff, 0)) as total_mileage,
            COUNT(*) as record_count
         FROM energy_logs
         WHERE vehicle_id = ? AND log_date >= NOW() - INTERVAL '${months} months'${lentFilter}
         GROUP BY TO_CHAR(log_date, 'YYYY-MM')
         ORDER BY month ASC`;
    } else {
        sql = `SELECT 
            strftime('%Y-%m', log_date) as month,
            AVG(consumption_per_100km) as avg_consumption,
            SUM(amount) as total_amount,
            SUM(cost) as total_cost,
            SUM(COALESCE(mileage_diff, 0)) as total_mileage,
            COUNT(*) as record_count
         FROM energy_logs
         WHERE vehicle_id = ? AND log_date >= date('now', '-${months} months')${lentFilter}
         GROUP BY strftime('%Y-%m', log_date)
         ORDER BY month ASC`;
    }

    const monthlyData = await query(sql, [vehicleId]);

    res.json({
        success: true,
        data: monthlyData
    });
}));

module.exports = router;
