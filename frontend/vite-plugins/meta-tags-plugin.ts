import type { Plugin } from 'vite'
import * as fs from 'fs'
import * as path from 'path'

interface RouteMetadata {
  path: string
  title: string
  description: string
  noindex?: boolean
}

const SITE_NAME = 'MandarinFlash'
const SITE_URL = 'https://mandarinflash.com'
const DEFAULT_DESCRIPTION = 'Free Mandarin Chinese learning platform with interactive flashcards, HSK vocabulary, pinyin chart, and grammar lessons.'

// Define route-specific metadata
const routeMetadata: RouteMetadata[] = [
  {
    path: '/',
    title: 'MandarinFlash — Learn Mandarin Chinese',
    description: 'Free Mandarin Chinese learning platform with interactive flashcards, HSK vocabulary, pinyin chart, grammar lessons, and more.',
  },
  {
    path: '/vocabulary',
    title: 'HSK Vocabulary',
    description: 'Browse thousands of HSK vocabulary words with pinyin, tones, definitions, and example sentences. Filter by HSK level 1-5.',
  },
  {
    path: '/flashcards',
    title: 'Chinese Flashcards',
    description: 'Practice Chinese vocabulary with interactive flashcards. Drill HSK words with pinyin, tones, and instant feedback.',
  },
  {
    path: '/dictionary',
    title: 'Chinese Dictionary',
    description: 'Search Chinese-English dictionary by characters, pinyin, or English meaning. Instant lookup with HSK levels and example sentences.',
  },
  {
    path: '/hsk',
    title: 'HSK Levels Guide',
    description: 'Complete guide to HSK levels 1-5. Learn about vocabulary counts, difficulty progression, and study shortcuts for each level.',
  },
  {
    path: '/pinyin',
    title: 'Interactive Pinyin Chart',
    description: 'Master Mandarin pronunciation with our interactive pinyin chart. Audio for all 400+ syllables, organized by initials and finals.',
  },
  {
    path: '/lessons',
    title: 'Chinese Lessons',
    description: 'Structured Chinese lessons covering grammar patterns and topic vocabulary. Learn essential patterns and real-world vocabulary.',
  },
  {
    path: '/lessons/grammar',
    title: 'Grammar Lessons',
    description: 'Master essential Chinese grammar patterns and sentence structures with clear explanations and examples.',
  },
  {
    path: '/lessons/topics',
    title: 'Topic Lessons',
    description: 'Learn vocabulary organized by real-life topics like food, travel, and everyday conversations.',
  },
  {
    path: '/learn',
    title: 'Learn Chinese',
    description: 'Your hub for learning Mandarin: grammar lessons, pinyin chart, and topic vocabulary all in one place.',
  },
  {
    path: '/practice',
    title: 'Practice Chinese',
    description: 'Practice Chinese with flashcards, quizzes, spaced-repetition review, and HSK vocabulary drills.',
  },
  {
    path: '/review',
    title: 'Review Vocabulary',
    description: 'Spaced-repetition review of Chinese words you\'ve studied. Keep your vocabulary fresh with smart review scheduling.',
  },
  {
    path: '/terms',
    title: 'Terms of Service',
    description: 'Terms of Service for MandarinFlash.',
  },
  {
    path: '/privacy',
    title: 'Privacy Policy',
    description: 'Privacy Policy for MandarinFlash. Learn how we protect your data.',
  },
]

function generateMetaTags(route: RouteMetadata): string {
  const fullTitle = route.path === '/' ? route.title : `${route.title} | ${SITE_NAME}`
  const canonical = `${SITE_URL}${route.path}`
  const robots = route.noindex ? 'noindex, nofollow' : 'index, follow'

  return `    <title>${fullTitle}</title>
    <meta name="description" content="${route.description}" />
    <meta name="robots" content="${robots}" />
    <meta property="og:title" content="${fullTitle}" />
    <meta property="og:description" content="${route.description}" />
    <meta property="og:type" content="website" />
    <meta property="og:url" content="${canonical}" />
    <meta property="og:site_name" content="${SITE_NAME}" />
    <meta property="og:image" content="${SITE_URL}/og-image.png" />
    <meta property="og:image:width" content="1200" />
    <meta property="og:image:height" content="630" />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:site" content="@mandarinflash" />
    <meta name="twitter:title" content="${fullTitle}" />
    <meta name="twitter:description" content="${route.description}" />
    <meta name="twitter:image" content="${SITE_URL}/og-image.png" />
    <link rel="canonical" href="${canonical}" />`
}

export function metaTagsPlugin(): Plugin {
  let distDir: string

  return {
    name: 'meta-tags-plugin',
    apply: 'build',
    configResolved(config) {
      distDir = config.build.outDir
    },
    closeBundle() {
      // Read the built index.html
      const indexPath = path.join(distDir, 'index.html')
      
      if (!fs.existsSync(indexPath)) {
        console.warn('[meta-tags-plugin] index.html not found in dist directory')
        return
      }

      let html = fs.readFileSync(indexPath, 'utf-8')

      // For each route, create a copy of index.html with route-specific meta tags
      for (const route of routeMetadata) {
        // Skip homepage as it uses the default index.html
        if (route.path === '/') {
          // Update the main index.html with homepage metadata
          const metaTags = generateMetaTags(route)
          
          // Replace the meta tags section (from <title> to </head>)
          html = html.replace(
            /<title>.*?<\/title>[\s\S]*?<link rel="canonical"[^>]*>/,
            metaTags
          )
          
          fs.writeFileSync(indexPath, html, 'utf-8')
          console.log(`[meta-tags-plugin] Updated ${route.path}`)
          continue
        }

        // Create directory structure for the route
        const routePath = route.path.substring(1) // Remove leading slash
        const routeDir = path.join(distDir, routePath)
        
        if (!fs.existsSync(routeDir)) {
          fs.mkdirSync(routeDir, { recursive: true })
        }

        // Create a copy of index.html with route-specific meta tags
        const routeHtml = html.replace(
          /<title>.*?<\/title>[\s\S]*?<link rel="canonical"[^>]*>/,
          generateMetaTags(route)
        )

        fs.writeFileSync(path.join(routeDir, 'index.html'), routeHtml, 'utf-8')
        console.log(`[meta-tags-plugin] Generated ${route.path}/index.html`)
      }
    },
  }
}
