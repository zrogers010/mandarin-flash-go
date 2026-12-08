#!/usr/bin/env node

/**
 * Generate sitemap.xml with static routes and dynamic lesson routes
 * 
 * Reads lesson slugs from backend SQL seed file at build time (no API needed)
 */

import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

const SITE_URL = 'https://mandarinflash.com'

// Path to SQL seed file with lesson data
const LESSONS_SQL_PATH = path.join(__dirname, '..', '..', 'backend', 'db', 'migrations', '004_seed_lessons.sql')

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

function parseLessonSlugs() {
  if (!fs.existsSync(LESSONS_SQL_PATH)) {
    console.error(`ERROR: Lesson seed file not found at ${LESSONS_SQL_PATH}`)
    console.error('This is required for sitemap generation.')
    process.exit(1)
  }
  
  const sqlContent = fs.readFileSync(LESSONS_SQL_PATH, 'utf-8')
  
  // Extract lesson slugs from INSERT INTO lessons statements
  // Format: INSERT INTO lessons (slug, title, ...) VALUES (\n  'slug-name',
  const insertBlocks = sqlContent.split('INSERT INTO lessons')
  const slugs = []
  
  for (const block of insertBlocks) {
    if (!block.includes('VALUES')) continue
    
    // Get the first value after VALUES (which is the slug)
    const valuesMatch = block.match(/VALUES\s*\(\s*'([^']+)'/)
    if (valuesMatch) {
      slugs.push(valuesMatch[1])
    }
  }
  
  if (slugs.length === 0) {
    console.error('ERROR: No lesson slugs found in seed file')
    console.error('Expected to find INSERT INTO lessons ... VALUES statements')
    process.exit(1)
  }
  
  console.log(`Found ${slugs.length} lesson slugs from seed file`)
  
  return slugs.map(slug => ({
    loc: `/lessons/${slug}`,
    priority: '0.7',
    changefreq: 'monthly'
  }))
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

function main() {
  console.log('Generating sitemap.xml...')
  
  // Parse lesson slugs from SQL seed file
  const lessonRoutes = parseLessonSlugs()
  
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

try {
  main()
} catch (error) {
  console.error('Error generating sitemap:', error)
  process.exit(1)
}
