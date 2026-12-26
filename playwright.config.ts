import { defineConfig, devices } from '@playwright/test'

export default defineConfig({
  testDir: 'pruebas/recorrido',
  outputDir: 'resultados',
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  timeout: 45_000,
  reporter: process.env.CI ? [['list'], ['html', { outputFolder: 'informe-pruebas', open: 'never' }]] : 'list',
  use: {
    baseURL: 'http://localhost:5173',
    locale: 'es-SV',
    timezoneId: 'America/El_Salvador',
    trace: 'retain-on-failure',
    launchOptions: process.env.NAVEGADOR ? { executablePath: process.env.NAVEGADOR } : {},
  },
  projects: [{ name: 'telefono', use: { ...devices['Pixel 5'] } }],
  webServer: { command: 'npm run preview', url: 'http://localhost:5173', reuseExistingServer: !process.env.CI },
})
