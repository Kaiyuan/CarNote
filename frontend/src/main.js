/**
 * Vue 主入口文件
 * 初始化 Vue 应用并注册 PrimeVue 组件
 */

import { createApp } from 'vue'
import App from './App.vue'
import router from './router'
import PrimeVue from 'primevue/config'
import logger from './utils/logger'
import { initTheme } from './utils/theme'
import { installI18n, startAutoLocalization } from './i18n'

// PrimeVue 样式
import 'primevue/resources/themes/lara-light-blue/theme.css'
import 'primevue/resources/primevue.min.css'
import 'primeicons/primeicons.css'
import 'primeflex/primeflex.css'
import './assets/styles/main.css'

// PrimeVue 组件
import Button from 'primevue/button'
import InputText from 'primevue/inputtext'
import InputNumber from 'primevue/inputnumber'
import Card from 'primevue/card'
import DataTable from 'primevue/datatable'
import Column from 'primevue/column'
import Dialog from 'primevue/dialog'
import Toast from 'primevue/toast'
import ToastService from 'primevue/toastservice'
import ConfirmationService from 'primevue/confirmationservice'
import ConfirmDialog from 'primevue/confirmdialog'
import Dropdown from 'primevue/dropdown'
import Calendar from 'primevue/calendar'
import Textarea from 'primevue/textarea'
import Chip from 'primevue/chip'
import Tag from 'primevue/tag'
import Menubar from 'primevue/menubar'
import Chart from 'primevue/chart'

// 初始化主题与国际化
initTheme()

// 创建应用
const app = createApp(App)
installI18n(app)

// 使用插件
app.use(router)
app.use(PrimeVue, { ripple: true })
app.use(ToastService)
app.use(ConfirmationService)

// 注册全局组件
// 注册全局组件
app.component('Button', Button)
app.component('InputText', InputText)
app.component('InputNumber', InputNumber)
app.component('Card', Card)
app.component('DataTable', DataTable)
app.component('Column', Column)
app.component('Dialog', Dialog)
app.component('Toast', Toast)
app.component('ConfirmDialog', ConfirmDialog)
app.component('Dropdown', Dropdown)
app.component('Calendar', Calendar)
app.component('Textarea', Textarea)
app.component('Chip', Chip)
app.component('Tag', Tag)
app.component('Menubar', Menubar)
app.component('Chart', Chart)

import Avatar from 'primevue/avatar'
import Badge from 'primevue/badge'
import Tooltip from 'primevue/tooltip'
import SelectButton from 'primevue/selectbutton'

import Sidebar from 'primevue/sidebar'

// 防御 PrimeVue Tooltip 在目标节点为 null 或内部 getTarget(el) 返回 null 时抛出 $_ptooltipModifiers 错误
const safeTooltip = {
    mounted(el, binding) {
        if (!el || el.nodeType !== 1) return
        try { Tooltip.mounted?.(el, binding) } catch (_) {}
    },
    updated(el, binding) {
        if (!el || el.nodeType !== 1) return
        try { Tooltip.updated?.(el, binding) } catch (_) {}
    },
    beforeUnmount(el, binding) {
        if (!el || el.nodeType !== 1) return
        try { Tooltip.beforeUnmount?.(el, binding) } catch (_) {}
    },
    unmounted(el, binding) {
        if (!el || el.nodeType !== 1) return
        try { Tooltip.unmounted?.(el, binding) } catch (_) {}
    }
}

app.component('Avatar', Avatar)
app.component('Badge', Badge)
app.directive('tooltip', safeTooltip)
app.component('SelectButton', SelectButton)
app.component('Sidebar', Sidebar)
import Checkbox from 'primevue/checkbox'
import Divider from 'primevue/divider'
import ProgressSpinner from 'primevue/progressspinner'

app.component('Checkbox', Checkbox)
app.component('Divider', Divider)
app.component('ProgressSpinner', ProgressSpinner)

import TabView from 'primevue/tabview'
import TabPanel from 'primevue/tabpanel'
import MultiSelect from 'primevue/multiselect'
app.component('TabView', TabView)
app.component('TabPanel', TabPanel)
app.component('MultiSelect', MultiSelect)

import { useSiteStore } from './utils/siteStore'
import { loadExternalMods } from './utils/modLoader'

// --- 扩展模块加载封装 ---
const startApp = async () => {
    // 1. 构建时已内嵌模块的场景（本地开发或自带模块构建）
    if (typeof __HAS_VIP__ !== 'undefined' && __HAS_VIP__) {
        try {
            const vipModule = await import('@vip/index.js');
            if (vipModule && typeof vipModule.init === 'function') {
                logger.info('[MOD] 正在加载内置前端模块...');
                await vipModule.init(app, router);
            }
        } catch (err) {
            logger.error('[MOD] 加载内置前端模块失败:', err);
        }
    } else {
        // 2. 运行时动态检测后端挂载的外部扩展模块 (/app/mod/*)
        try {
            const siteStore = useSiteStore();
            await siteStore.fetchConfig();
            if (siteStore.state.frontendMods && siteStore.state.frontendMods.length > 0) {
                await loadExternalMods(app, router, siteStore.state.frontendMods);
            }
        } catch (err) {
            logger.error('[MOD] 运行时检测外部模块失败:', err);
        }
    }

    // 挂载应用
    app.mount('#app');
    startAutoLocalization();
}

startApp();
