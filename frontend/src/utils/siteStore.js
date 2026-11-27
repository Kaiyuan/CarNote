import { reactive, readonly } from 'vue'
import { systemAPI } from '../api'

const state = reactive({
    siteName: 'CarNote',
    siteDescription: '',
    siteIcon: null,
    allowRegistration: true,
    isFirstUser: false,
    hasVip: false,
    frontendMods: [],
    afdianWebhookToken: '',
    afdianWebhookKey: '',
    afdianHomeUrl: '',
    afdianAdvancedUrl: '',
    afdianPremiumUrl: '',
    debugMode: false,
    emailVerificationEnabled: false,
    smtpReady: false,
    smtpFrom: 'noreply@carnote.com',
    websiteAnalytics: '',
    footerCopyright: '',
    privateConfigLoaded: false,
    loading: false
})

export const useSiteStore = () => {
    const setHasVip = (val) => {
        state.hasVip = val
    }

    const fetchConfig = async () => {
        state.loading = true
        try {
            const res = await systemAPI.getConfig()
            if (res.success) {
                state.siteName = res.data.siteName || 'CarNote'
                state.siteDescription = res.data.siteDescription || ''
                state.siteIcon = res.data.siteIcon
                state.allowRegistration = res.data.allowRegistration
                state.isFirstUser = res.data.isFirstUser
                state.afdianHomeUrl = res.data.afdianHomeUrl || ''
                state.afdianAdvancedUrl = res.data.afdianAdvancedUrl || ''
                state.afdianPremiumUrl = res.data.afdianPremiumUrl || ''
                state.debugMode = res.data.debugMode || false
                state.emailVerificationEnabled = res.data.emailVerificationEnabled || false
                state.smtpReady = res.data.smtpReady || false
                state.smtpFrom = res.data.smtpFrom || 'noreply@carnote.com'
                state.websiteAnalytics = res.data.websiteAnalytics || ''
                state.footerCopyright = res.data.footerCopyright || ''
                state.hasVip = res.data.hasVip || false
                state.frontendMods = res.data.frontendMods || []

                // Update document title and meta
                document.title = state.siteName
                updateMetaDescription(state.siteDescription)
            }
        } catch (e) {
            console.error('Failed to fetch site config:', e)
        } finally {
            state.loading = false
        }
    }

    const fetchPrivateConfig = async () => {
        state.privateConfigLoaded = false
        try {
            const res = await systemAPI.getPrivateConfig()
            if (res.success) {
                state.afdianWebhookToken = res.data.afdianWebhookToken || ''
                state.afdianWebhookKey = res.data.afdianWebhookKey || ''
                state.privateConfigLoaded = true
            }
        } catch (e) {
            console.error('Failed to fetch private site config:', e)
        }
    }

    const updateMetaDescription = (desc) => {
        let meta = document.querySelector('meta[name="description"]')
        if (!meta) {
            meta = document.createElement('meta')
            meta.name = 'description'
            document.head.appendChild(meta)
        }
        meta.content = desc
    }

    const updateConfig = async (updates) => {
        try {
            const res = await systemAPI.updateConfig(updates)
            if (res.success) {
                if (updates.site_name) {
                    state.siteName = updates.site_name
                    document.title = state.siteName
                }
                if (updates.site_description) {
                    state.siteDescription = updates.site_description
                    updateMetaDescription(state.siteDescription)
                }
                if (updates.allow_registration !== undefined) {
                    state.allowRegistration = updates.allow_registration
                }
                if (updates.afdian_webhook_token !== undefined) {
                    state.afdianWebhookToken = updates.afdian_webhook_token
                }
                if (updates.afdian_webhook_key !== undefined) {
                    state.afdianWebhookKey = updates.afdian_webhook_key
                }
                if (updates.debug_mode !== undefined) {
                    state.debugMode = updates.debug_mode === 'true' || updates.debug_mode === true
                }
                if (updates.afdian_home_url !== undefined) {
                    state.afdianHomeUrl = updates.afdian_home_url
                }
                if (updates.afdian_advanced_url !== undefined) {
                    state.afdianAdvancedUrl = updates.afdian_advanced_url
                }
                if (updates.afdian_premium_url !== undefined) {
                    state.afdianPremiumUrl = updates.afdian_premium_url
                }
                if (updates.email_verification_enabled !== undefined) {
                    state.emailVerificationEnabled = updates.email_verification_enabled === 'true' || updates.email_verification_enabled === true
                }
                if (updates.website_analytics !== undefined) {
                    state.websiteAnalytics = updates.website_analytics
                }
                if (updates.footer_copyright !== undefined) {
                    state.footerCopyright = updates.footer_copyright
                }
                return true
            }
        } catch (e) {
            console.error('Failed to update config:', e)
            throw e
        }
    }

    return {
        state: readonly(state),
        fetchConfig,
        fetchPrivateConfig,
        updateConfig,
        setHasVip,
        setSiteIcon: (url) => { state.siteIcon = url }
    }
}
