import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import { VitePWA } from 'vite-plugin-pwa'
import path from 'path'
import fs from 'fs'
import pkg from './package.json'

const vipFrontendPath = path.resolve(__dirname, '../vip/frontend');
const hasVip = fs.existsSync(path.join(vipFrontendPath, 'index.js'));

// Vite 配置
export default defineConfig({
    resolve: {
        alias: {
            '@': path.resolve(__dirname, './src'),
            '@vip': vipFrontendPath,
            // 确保位于项目外的 VIP 模块能正确解析这些核心依赖，并共用单例
            'vue': path.resolve(__dirname, 'node_modules/vue'),
            'vue-router': path.resolve(__dirname, 'node_modules/vue-router'),
            'primevue': path.resolve(__dirname, 'node_modules/primevue'),
            '@/api': path.resolve(__dirname, 'src/api'),
            '@/utils': path.resolve(__dirname, 'src/utils')
        }
    },
    define: {
        __HAS_VIP__: hasVip,
        __APP_VERSION__: JSON.stringify(pkg.version)
    },
    plugins: [
        vue(),
        VitePWA({
            registerType: 'autoUpdate',
            includeAssets: ['favicon.ico', 'apple-touch-icon.png', 'masked-icon.svg', 'pwa-192x192.png', 'pwa-512x512.png'],
            manifest: {
                name: 'CarNote 车记录',
                short_name: 'CarNote',
                description: `您的车辆全能管家 v${pkg.version}`,
                theme_color: '#101828',
                icons: [
                    {
                        src: 'pwa-192x192.png',
                        sizes: '192x192',
                        type: 'image/png'
                    },
                    {
                        src: 'pwa-512x512.png',
                        sizes: '512x512',
                        type: 'image/png'
                    }
                ]
            },
            workbox: {
                globPatterns: ['**/*.{js,css,html,ico,png,svg,json,woff2}'],
                maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
                cleanupOutdatedCaches: true,
                cacheId: `carnote-v${pkg.version}`
            }
        })
    ],
    server: {
        port: 53301,
        // 允许 Vite 访问项目根目录之外的文件 (VIP 模块)
        fs: {
            allow: [
                path.resolve(__dirname, '.'),
                vipFrontendPath
            ]
        },
        proxy: {
            // API 代理到后端
            '/api': {
                target: 'http://localhost:53300',
                changeOrigin: true,
                secure: false
            },
            '/uploads': {
                target: 'http://localhost:53300',
                changeOrigin: true,
                secure: false
            }
        }
    },
    build: {
        outDir: 'dist',
        assetsDir: 'assets',
        sourcemap: false
    }
})
