/**
 * 车辆扩展信息工具
 * 统一处理车架号、车贷及车险所需车辆资料的规范化。
 */

function normalizeText(value, maxLength) {
    if (value === undefined || value === null) return null;
    const text = String(value).trim();
    if (!text) return null;
    return text.slice(0, maxLength);
}

function normalizeInteger(value, min = 0) {
    if (value === undefined || value === null || value === '') return null;
    const num = Number(value);
    if (!Number.isFinite(num) || num < min) return null;
    return Math.trunc(num);
}

function normalizeDecimal(value, min = 0) {
    if (value === undefined || value === null || value === '') return null;
    const num = Number(value);
    if (!Number.isFinite(num) || num < min) return null;
    return Math.round(num * 100) / 100;
}

function normalizeBoolean(value) {
    return value === true || value === 1 || value === '1' || value === 'true' || value === 'on';
}

function normalizeDate(value) {
    if (value === undefined || value === null || value === '') return null;
    if (value instanceof Date && !Number.isNaN(value.getTime())) {
        return value.toISOString().slice(0, 10);
    }
    const text = String(value).trim();
    if (!text) return null;
    return text.slice(0, 10);
}

/**
 * 规范化车辆扩展字段；更新时可传入现有记录，未提交的字段保持原值。
 * @param {Object} body 请求体
 * @param {Object} existing 现有车辆记录
 */
function normalizeVehicleExtras(body = {}, existing = {}) {
    const hasOwn = (key) => Object.prototype.hasOwnProperty.call(body, key);
    const pick = (key) => (hasOwn(key) ? body[key] : existing[key]);

    const vin = normalizeText(pick('vin'), 17);
    const hasCarLoan = normalizeBoolean(pick('has_car_loan'));

    return {
        vin: vin ? vin.toUpperCase() : null,
        engine_number: normalizeText(pick('engine_number'), 50),
        color: normalizeText(pick('color'), 30),
        registration_date: normalizeDate(pick('registration_date')),
        usage_nature: normalizeText(pick('usage_nature'), 50),
        seats: normalizeInteger(pick('seats'), 1),
        displacement: normalizeDecimal(pick('displacement'), 0),
        purchase_price: normalizeDecimal(pick('purchase_price'), 0),
        has_car_loan: hasCarLoan,
        loan_periods: hasCarLoan ? normalizeInteger(pick('loan_periods'), 1) : null,
        loan_monthly_payment: hasCarLoan ? normalizeDecimal(pick('loan_monthly_payment'), 0) : null
    };
}

module.exports = {
    normalizeVehicleExtras,
    normalizeBoolean
};
