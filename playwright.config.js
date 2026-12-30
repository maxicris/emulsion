import { defineConfig } from '@playwright/test'
export default defineConfig({
  testDir:'checks',
  use:{
    baseURL:'http://localhost:3000',
    launchOptions: process.env.CHROMIUM ? {executablePath:process.env.CHROMIUM} : {}
  },
  webServer:{ command:'npm run dev -- --port 3000 --strictPort',url:'http://localhost:3000',reuseExistingServer:true }
})
