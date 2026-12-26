/**
 * 汽车美容/洗车服务类型工具
 * 内置常用类型使用固定英文标识，同时允许用户输入自定义类型文本。
 */

const SERVICE_TYPES = ['wash', 'detailing', 'wax', 'interior', 'coating', 'other'];
const MAX_SERVICE_TYPE_LENGTH = 50;

/**
 * 规范化服务类型：去除首尾空白，内置类型保持原标识，自定义类型保留用户输入。
 * 超过字段长度上限时截断，避免写入数据库失败。
 * @param {*} value
 * @returns {string|null}
 */
function normalizeServiceType(value) {
    if (value === undefined || value === null) return null;
    const raw = String(value).trim();
    if (!raw) return null;
    return raw.slice(0, MAX_SERVICE_TYPE_LENGTH);
}

module.exports = {
    SERVICE_TYPES,
    MAX_SERVICE_TYPE_LENGTH,
    normalizeServiceType
};
