import * as Vue from 'vue'
import * as VueRouter from 'vue-router'
import * as PrimeVueUseToast from 'primevue/usetoast'
import * as apiModule from '@/api'
import * as siteStoreModule from '@/utils/siteStore'
import * as loggerModule from '@/utils/logger'

const logger = loggerModule.default

let vipBaseUrl = '/mod-assets/vip'

// Vite 打包的模块命名空间对象默认没有 __esModule: true，
// 补充 __esModule: true 防止 vue3-sfc-loader 的 Babel interop 二次包装 default
function asEsModule(mod) {
    return Object.assign({ __esModule: true }, mod)
}

const baseModuleCache = {
    vue: asEsModule(Vue),
    'vue-router': asEsModule(VueRouter),
    'primevue/usetoast': asEsModule(PrimeVueUseToast),
    '@/api': asEsModule(apiModule),
    '@/utils/siteStore': asEsModule(siteStoreModule),
    '@/utils/logger': asEsModule(loggerModule)
}

function resolveModSpecifier(specifier, refPath = '/mod-assets/') {
    if (baseModuleCache[specifier]) return specifier
    if (specifier.startsWith('@vip/')) {
        return `${vipBaseUrl}/${specifier.slice(5)}`
    }
    if (specifier.startsWith('@mod/')) {
        return `/mod-assets/${specifier.slice(5)}`
    }
    if (specifier.startsWith('./') || specifier.startsWith('../')) {
        try {
            return new URL(specifier, `http://local${refPath}`).pathname
        } catch (e) {
            return specifier
        }
    }
    return specifier
}

const sfcOptions = {
    moduleCache: baseModuleCache,
    pathResolve({ refPath, relPath }) {
        return resolveModSpecifier(relPath, refPath)
    },
    async getFile(url) {
        const res = await fetch(url, { credentials: 'same-origin' })
        if (!res.ok) {
            throw new Error(`加载模块文件失败 (${res.status}): ${url}`)
        }
        let content = await res.text()

        if (url.endsWith('.js') || url.endsWith('.mjs')) {
            // 将动态 import('...') 重写为运行时模块加载器调用
            content = content.replace(/\bimport\s*\(/g, 'globalThis.__carNoteLoadMod(')
            return {
                getContentData: () => content,
                type: '.mjs'
            }
        }
        if (url.endsWith('.css')) {
            return {
                getContentData: () => content,
                type: '.css'
            }
        }
        return {
            getContentData: () => content,
            type: '.vue'
        }
    },
    addStyle(textContent) {
        if (!textContent) return
        const style = Object.assign(document.createElement('style'), { textContent })
        const ref = document.head.getElementsByTagName('style')[0] || null
        document.head.insertBefore(style, ref)
    },
    log(type, ...args) {
        if (type === 'error') {
            logger.error('[MOD]', ...args)
        }
    }
}

export async function loadModFile(specifier) {
    const { loadModule } = await import('vue3-sfc-loader')
    const resolved = resolveModSpecifier(specifier)
    return loadModule(resolved, sfcOptions)
}

globalThis.__carNoteLoadMod = loadModFile

export async function loadExternalMods(app, router, frontendMods = []) {
    if (!Array.isArray(frontendMods) || frontendMods.length === 0) return

    for (const modMeta of frontendMods) {
        if (!modMeta || !modMeta.entry) continue
        if (modMeta.name === 'vip' && modMeta.baseUrl) {
            vipBaseUrl = modMeta.baseUrl
        }
        try {
            logger.info(`[MOD] 正在加载前端模块 (${modMeta.name})...`)
            const mod = await loadModFile(modMeta.entry)
            if (mod && typeof mod.init === 'function') {
                await mod.init(app, router, { loadModFile, baseUrl: modMeta.baseUrl })
                logger.info(`[MOD] 前端模块加载成功: ${modMeta.name}`)
            }
        } catch (err) {
            logger.error(`[MOD] 加载前端模块 ${modMeta.name} 失败:`, err)
        }
    }
}
