#!/usr/bin/env node

/**
 * Generate sitemap.xml with static routes and dynamic lesson routes
 * 
 * Usage:
 *   node scripts/generate-sitemap.mjs [--api-url=http://localhost:8080]
 */

import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

const SITE_URL = 'https://mandarinflash.com'

// Parse command line args
const args = process.argv.slice(2)
const apiUrlArg = args.find(arg => arg.startsWith('--api-url='))
const API_URL = apiUrlArg ? apiUrlArg.split('=')[1] : process.env.VITE_API_URL || 'http://localhost:8080'

// Static routes with their priority and change frequency
const staticRoutes = [
  { loc: '/', priority: '1.0', changefreq: 'daily' },
  { loc: '/vocabulary', priority: '0.9', changefreq: 'daily' },
  { loc: '/lessons', priority: '0.9', changefreq: 'weekly' },
  { loc: '/lessons/grammar', priority: '0.9', changefreq: 'weekly' },
  { loc: '/lessons/topics', priority: '0.9', changefreq: 'weekly' },
  { loc: '/try', priority: '0.7', changefreq: 'monthly' },
  { loc: '/learn', priority: '0.8', changefreq: 'weekly' },
  { loc: '/flashcards', priority: '0.8', changefreq: 'weekly' },
  { loc: '/practice', priority: '0.8', changefreq: 'weekly' },
  { loc: '/review', priority: '0.7', changefreq: 'weekly' },
  { loc: '/hsk', priority: '0.8', changefreq: 'weekly' },
  { loc: '/dictionary', priority: '0.8', changefreq: 'weekly' },
  { loc: '/pinyin', priority: '0.7', changefreq: 'monthly' },
  { loc: '/terms', priority: '0.3', changefreq: 'yearly' },
  { loc: '/privacy', priority: '0.3', changefreq: 'yearly' },
]

async function fetchLessons() {
  try {
    console.log(`Fetching lessons from ${API_URL}/api/v1/lessons...`)
    
    const response = await fetch(`${API_URL}/api/v1/lessons`)
    
    if (!response.ok) {
      console.warn(`Failed to fetch lessons: ${response.status} ${response.statusText}`)
      console.warn('Continuing with static routes only...')
      return []
    }
    
    const data = await response.json()
    
    if (!data.lessons || !Array.isArray(data.lessons)) {
      console.warn('Invalid lessons response format, expected { lessons: [...] }')
      return []
    }
    
    console.log(`Found ${data.lessons.length} lessons`)
    
    return data.lessons.map(lesson => ({
      loc: `/lessons/${lesson.slug}`,
      priority: '0.7',
      changefreq: 'monthly',
      lastmod: lesson.updated_at ? new Date(lesson.updated_at).toISOString().split('T')[0] : undefined
    }))
  } catch (error) {
    console.warn(`Error fetching lessons: ${error.message}`)
    console.warn('Continuing with static routes only...')
    return []
  }
}

function generateSitemap(routes) {
  const urls = routes.map(route => {
    const loc = `${SITE_URL}${route.loc}`
    const lastmod = route.lastmod ? `\n    <lastmod>${route.lastmod}</lastmod>` : ''
    
    return `  <url>
    <loc>${loc}</loc>${lastmod}
    <changefreq>${route.changefreq}</changefreq>
    <priority>${route.priority}</priority>
  </url>`
  }).join('\n')

  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls}
</urlset>`
}

async function main() {
  console.log('Generating sitemap.xml...')
  
  // Fetch dynamic lesson routes
  const lessonRoutes = await fetchLessons()
  
  // Combine static and dynamic routes
  const allRoutes = [...staticRoutes, ...lessonRoutes]
  
  console.log(`Total routes: ${allRoutes.length} (${staticRoutes.length} static + ${lessonRoutes.length} lessons)`)
  
  // Generate sitemap XML
  const sitemap = generateSitemap(allRoutes)
  
  // Write to public directory (for dev) and dist directory (for production)
  const publicPath = path.join(__dirname, '..', 'public', 'sitemap.xml')
  const distPath = path.join(__dirname, '..', 'dist', 'sitemap.xml')
  
  fs.writeFileSync(publicPath, sitemap, 'utf-8')
  console.log(`✓ Written to ${publicPath}`)
  
  if (fs.existsSync(path.dirname(distPath))) {
    fs.writeFileSync(distPath, sitemap, 'utf-8')
    console.log(`✓ Written to ${distPath}`)
  }
  
  console.log('✓ Sitemap generation complete')
}

main().catch(error => {
  console.error('Error generating sitemap:', error)
  process.exit(1)
})
