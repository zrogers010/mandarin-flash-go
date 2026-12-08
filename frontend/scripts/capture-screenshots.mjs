#!/usr/bin/env node

/**
 * Capture screenshots of auth pages for the launch-ready report
 */

import { chromium } from 'playwright'
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

const BASE_URL = 'http://localhost:3000'
const OUTPUT_DIR = path.join(__dirname, '..', '..', 'artifacts')

// Ensure output directory exists
if (!fs.existsSync(OUTPUT_DIR)) {
  fs.mkdirSync(OUTPUT_DIR, { recursive: true })
}

const pages = [
  { name: 'login', path: '/login' },
  { name: 'signup', path: '/signup' },
  { name: 'forgot-password', path: '/forgot-password' },
  { name: 'reset-password', path: '/reset-password?token=dummy-token-for-screenshot' },
]

const viewports = [
  { name: 'desktop', width: 1280, height: 800 },
  { name: 'mobile', width: 390, height: 844 },
]

async function captureScreenshots() {
  console.log('Launching browser...')
  const browser = await chromium.launch({ headless: true })
  
  for (const page of pages) {
    for (const viewport of viewports) {
      const context = await browser.newContext({
        viewport: { width: viewport.width, height: viewport.height },
      })
      
      const browserPage = await context.newPage()
      
      const url = `${BASE_URL}${page.path}`
      console.log(`Capturing ${page.name} at ${viewport.name} (${viewport.width}x${viewport.height})...`)
      
      try {
        await browserPage.goto(url, { waitUntil: 'networkidle' })
        
        // Wait a bit for any animations to settle
        await browserPage.waitForTimeout(500)
        
        const filename = `${page.name}-${viewport.name}.png`
        const filepath = path.join(OUTPUT_DIR, filename)
        
        await browserPage.screenshot({ 
          path: filepath,
          fullPage: true,
        })
        
        console.log(`  ✓ Saved to ${filename}`)
      } catch (error) {
        console.error(`  ✗ Error capturing ${page.name} at ${viewport.name}:`, error.message)
      } finally {
        await context.close()
      }
    }
  }
  
  await browser.close()
  console.log('\nAll screenshots captured!')
  console.log(`Output directory: ${OUTPUT_DIR}`)
}

captureScreenshots().catch(error => {
  console.error('Error:', error)
  process.exit(1)
})
