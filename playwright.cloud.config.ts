import { defineConfig, devices } from '@playwright/test';

/** Signed-in journeys against the local Firebase emulators: `npm run test:emulator`. */
export default defineConfig({
    testDir: './e2e/cloud',
    forbidOnly: !!process.env.CI,
    retries: process.env.CI ? 1 : 0,
    workers: 1,
    reporter: [['list']],
    use: {
        ...devices['Desktop Chrome'],
        baseURL: 'http://localhost:3100',
        launchOptions: { executablePath: process.env.CHROMIUM_PATH || undefined },
    },
    webServer: {
        command: 'npx vite --port 3100 --strictPort',
        url: 'http://localhost:3100',
        reuseExistingServer: false,
        env: {
            ...process.env,
            VITE_USE_FIREBASE_EMULATOR: 'true',
            VITE_FIREBASE_API_KEY: 'demo-key',
            VITE_FIREBASE_AUTH_DOMAIN: 'localhost',
            VITE_FIREBASE_PROJECT_ID: 'demo-wanderlog',
            VITE_FIREBASE_STORAGE_BUCKET: 'demo-wanderlog.appspot.com',
            VITE_FIREBASE_MESSAGING_SENDER_ID: '0',
            VITE_FIREBASE_APP_ID: '1:0:web:demo',
        },
    },
});
