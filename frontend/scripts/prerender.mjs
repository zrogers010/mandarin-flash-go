#!/usr/bin/env node
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { loadSeedLessons } from './parse-seed-lessons.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const SITE_URL = 'https://mandarinflash.com';
const SITE_NAME = 'MandarinFlash';
const DEFAULT_DESCRIPTION = 'Free Mandarin Chinese learning platform with interactive flashcards, HSK vocabulary, pinyin chart, grammar lessons, and more.';
const OG_IMAGE = `${SITE_URL}/og-image.png`;

/** Escape text/attribute values for safe injection into HTML. */
function escapeHtml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

// Route definitions with their meta data
const routes = {
  '/': {
    title: 'MandarinFlash — Learn Mandarin Chinese',
    description: 'Learn Mandarin Chinese with free HSK vocabulary flashcards, scored quizzes, and a Chinese-English dictionary. Study HSK 1–5 words with pinyin, tones, and progress tracking.',
    noindex: false
  },
  '/hsk': {
    title: 'HSK Study Guide',
    description: 'Study for the HSK exam with MandarinFlash. Browse vocabulary for HSK levels 1-5 (HSK 6 coming soon), practice with flashcards, and track your progress.',
    noindex: false
  },
  '/dictionary': {
    title: 'Chinese Dictionary',
    description: 'Search over 120,000 Chinese words and phrases. Look up characters, pinyin, or English meanings from CC-CEDICT and all HSK 1–5 vocabulary.',
    noindex: false
  },
  '/vocabulary': {
    title: 'HSK Vocabulary',
    description: 'Browse and search all HSK vocabulary levels 1-5. Filter by level, search by Chinese, pinyin, or English. Practice with flashcards and track your progress.',
    noindex: false
  },
  '/pinyin': {
    title: 'Pinyin Chart',
    description: 'Interactive Mandarin pinyin chart with audio for all 400+ syllables. Master pronunciation and tones with our comprehensive guide.',
    noindex: false
  },
  '/lessons': {
    title: 'Chinese Lessons',
    description: 'Browse all available lessons across grammar and topic categories. Learn essential Chinese grammar patterns and vocabulary organized by real-life topics.',
    noindex: false
  },
  '/lessons/grammar': {
    title: 'Grammar Lessons',
    description: 'Master essential Chinese grammar patterns and sentence structures. Step-by-step lessons with examples and practice.',
    noindex: false
  },
  '/lessons/topics': {
    title: 'Topic Lessons',
    description: 'Learn vocabulary organized by real-life topics and categories. Food, travel, school, and more.',
    noindex: false
  },
  '/try': {
    title: 'Try a Sample Lesson',
    description: 'Try a sample Chinese lesson before signing up. Experience interactive vocabulary learning with no account required.',
    noindex: false
  },
  '/learn': {
    title: 'Learn Mandarin',
    description: 'Learn Mandarin Chinese with interactive tools — pinyin pronunciation chart, structured grammar lessons, and topic-based vocabulary.',
    noindex: false
  },
  '/flashcards': {
    title: 'Flashcards & Quizzes',
    description: 'Practice Chinese vocabulary with interactive flashcards and scored quizzes. Test your HSK knowledge and track your progress.',
    noindex: false
  },
  '/practice': {
    title: 'Practice Chinese',
    description: 'Practice speaking, listening, and writing Chinese. Interactive exercises for all skill levels.',
    noindex: false
  },
  '/review': {
    title: 'Review Vocabulary',
    description: 'Spaced-repetition review of Chinese words you\'ve studied. Keep your vocabulary fresh with smart review scheduling.',
    noindex: false
  },
  '/terms': {
    title: 'Terms of Service',
    description: 'Terms of Service for MandarinFlash. Read our terms and conditions for using the platform.',
    noindex: false
  },
  '/privacy': {
    title: 'Privacy Policy',
    description: 'Privacy Policy for MandarinFlash. Learn how we collect, use, and protect your personal information.',
    noindex: false
  },
  '/login': {
    title: 'Sign In',
    description: 'Sign in to your MandarinFlash account to access your saved progress, flashcards, and study history.',
    noindex: true,
    nocanonical: true
  },
  '/signup': {
    title: 'Create Account',
    description: 'Create a free account to save your progress, track your HSK study, and access all MandarinFlash features.',
    noindex: true,
    nocanonical: true
  },
  '/forgot-password': {
    title: 'Forgot Password',
    description: 'Reset your MandarinFlash password. Enter your email to receive a password reset link.',
    noindex: true,
    nocanonical: true
  },
  '/reset-password': {
    title: 'Reset Password',
    description: 'Set a new password for your MandarinFlash account.',
    noindex: true,
    nocanonical: true
  },
  '/404': {
    title: 'Page Not Found',
    description: "This page doesn't exist. Navigate back to explore HSK vocabulary, flashcards, and Chinese lessons.",
    noindex: true
  }
};

// Seeded lesson detail pages — metadata from 004_seed_lessons.sql (matches LessonDetail SEO)
const seedLessons = loadSeedLessons();
for (const lesson of seedLessons) {
  routes[`/lessons/${lesson.slug}`] = {
    title: lesson.title,
    description: lesson.description,
    noindex: false
  };
}

function generateHTML(route, metadata, baseHTML) {
  const fullTitle = route === '/' 
    ? metadata.title 
    : `${metadata.title} | ${SITE_NAME}`;
  const safeTitle = escapeHtml(fullTitle);
  const safeDescription = escapeHtml(metadata.description);
  
  // No trailing slash in canonical URLs (match nginx behavior)
  const canonical = route === '/404' ? SITE_URL : `${SITE_URL}${route}`;
  const safeCanonical = escapeHtml(canonical);
  
  // Replace the base template meta tags with route-specific ones
  // Mark all prerendered tags with data-rh="true" so react-helmet-async replaces them
  let html = baseHTML;
  
  // Replace title
  html = html.replace(
    /<title>.*?<\/title>/,
    `<title data-rh="true">${safeTitle}</title>`
  );
  
  // Replace or add description
  html = html.replace(
    /<meta name="description" content=".*?"( \/)?>/, 
    `<meta name="description" content="${safeDescription}" data-rh="true" />`
  );
  
  // Handle canonical - omit for auth pages (nocanonical: true)
  if (metadata.nocanonical) {
    // Remove canonical tag entirely for auth pages
    html = html.replace(
      /<link rel="canonical" href=".*?"( \/)?>\n?/g, 
      ''
    );
  } else {
    // Replace canonical for other pages
    html = html.replace(
      /<link rel="canonical" href=".*?"( \/)?>/, 
      `<link rel="canonical" href="${safeCanonical}" data-rh="true" />`
    );
  }
  
  // Add or update robots meta
  if (metadata.noindex) {
    if (html.includes('<meta name="robots"')) {
      html = html.replace(
        /<meta name="robots" content=".*?"( \/)?>/,
        '<meta name="robots" content="noindex, nofollow" data-rh="true" />'
      );
    } else {
      // Insert after charset or at start of head
      html = html.replace(
        /(<head[^>]*>)/,
        `$1\n    <meta name="robots" content="noindex, nofollow" data-rh="true" />`
      );
    }
  }
  
  // Update OG tags
  html = html.replace(
    /<meta property="og:title" content=".*?"( \/)?>/, 
    `<meta property="og:title" content="${safeTitle}" data-rh="true" />`
  );
  html = html.replace(
    /<meta property="og:description" content=".*?"( \/)?>/, 
    `<meta property="og:description" content="${safeDescription}" data-rh="true" />`
  );
  
  if (metadata.nocanonical) {
    // Remove og:url for auth pages
    html = html.replace(
      /<meta property="og:url" content=".*?"( \/)?>\n?/g,
      ''
    );
  } else {
    html = html.replace(
      /<meta property="og:url" content=".*?"( \/)?>/, 
      `<meta property="og:url" content="${safeCanonical}" data-rh="true" />`
    );
  }
  
  // Update Twitter tags
  html = html.replace(
    /<meta name="twitter:title" content=".*?"( \/)?>/, 
    `<meta name="twitter:title" content="${safeTitle}" data-rh="true" />`
  );
  html = html.replace(
    /<meta name="twitter:description" content=".*?"( \/)?>/, 
    `<meta name="twitter:description" content="${safeDescription}" data-rh="true" />`
  );
  
  return html;
}

function main() {
  const distDir = path.join(__dirname, '..', 'dist');
  const indexPath = path.join(distDir, 'index.html');
  
  if (!fs.existsSync(indexPath)) {
    console.error('Error: dist/index.html not found. Run npm run build first.');
    process.exit(1);
  }
  
  const baseHTML = fs.readFileSync(indexPath, 'utf-8');
  
  // Create app-shell.html: index.html with no canonical and noindex
  // This serves as the fallback for SPA routes and unknown paths
  console.log('Creating app-shell.html...');
  let appShellHTML = baseHTML;
  
  // Remove canonical (Helmet will add the correct one after hydration)
  appShellHTML = appShellHTML.replace(
    /<link rel="canonical" href="[^"]*"[^>]*>/g,
    ''
  );
  
  // Add noindex robots meta (indexable routes override this via Helmet)
  if (appShellHTML.includes('<meta name="robots"')) {
    appShellHTML = appShellHTML.replace(
      /<meta name="robots" content="[^"]*"[^>]*>/,
      '<meta name="robots" content="noindex" data-rh="true" />'
    );
  } else {
    appShellHTML = appShellHTML.replace(
      /(<head[^>]*>)/,
      '$1\n    <meta name="robots" content="noindex" data-rh="true" />'
    );
  }
  
  const appShellPath = path.join(distDir, 'app-shell.html');
  fs.writeFileSync(appShellPath, appShellHTML);
  console.log(`  ✓ app-shell.html created`);
  
  console.log('\nGenerating pre-rendered HTML for routes...');
  
  // Generate HTML for each route
  for (const [route, metadata] of Object.entries(routes)) {
    const html = generateHTML(route, metadata, baseHTML);
    
    let outputPath;
    if (route === '/') {
      // Root stays as index.html
      outputPath = indexPath;
    } else if (route === '/404') {
      // 404 page gets special treatment
      outputPath = path.join(distDir, '404.html');
    } else {
      // Create directory for route and add index.html
      const routeDir = path.join(distDir, route.slice(1)); // Remove leading slash
      fs.mkdirSync(routeDir, { recursive: true });
      outputPath = path.join(routeDir, 'index.html');
    }
    
    fs.writeFileSync(outputPath, html);
    console.log(`  ✓ ${route} -> ${path.relative(distDir, outputPath)}`);
  }
  
  console.log(`\nGenerated ${Object.keys(routes).length} pre-rendered pages.`);
  
  // Validate that every sitemap URL is either prerendered or a valid dynamic route
  console.log('\nValidating sitemap coverage...');
  const sitemapPath = path.join(distDir, 'sitemap.xml');
  
  if (!fs.existsSync(sitemapPath)) {
    console.error('Error: sitemap.xml not found');
    process.exit(1);
  }
  
  const sitemapContent = fs.readFileSync(sitemapPath, 'utf-8');
  const sitemapUrls = [...sitemapContent.matchAll(/<loc>https:\/\/mandarinflash\.com([^<]*)<\/loc>/g)]
    .map(match => match[1] || '/');
  
  // Seeded lesson pages must be prerendered. Truly dynamic unseeded /lessons/:slug
  // and /vocabulary/:id may fall back to index.html if they ever appear in the sitemap.
  const seededLessonPaths = new Set(seedLessons.map(l => `/lessons/${l.slug}`));
  const dynamicPatterns = [
    /^\/lessons\/(?!grammar$|topics$)[^/]+$/,  // unseeded /lessons/:slug only
    /^\/vocabulary\/[^/]+$/, // /vocabulary/:id
  ];
  
  let allValid = true;
  for (const url of sitemapUrls) {
    const expectedPath = url === '/' 
      ? path.join(distDir, 'index.html')
      : path.join(distDir, url, 'index.html');

    // Seeded lessons always require their own prerendered HTML
    if (seededLessonPaths.has(url)) {
      if (!fs.existsSync(expectedPath)) {
        console.error(`  ✗ Seeded lesson ${url} missing prerendered file at ${path.relative(distDir, expectedPath)}`);
        allValid = false;
      } else {
        console.log(`  ✓ ${url} (seeded lesson)`);
      }
      continue;
    }

    const isDynamic = dynamicPatterns.some(pattern => pattern.test(url));
    if (isDynamic) {
      console.log(`  ✓ ${url} (dynamic route)`);
      continue;
    }
    
    if (!fs.existsSync(expectedPath)) {
      console.error(`  ✗ Sitemap URL ${url} has no prerendered file at ${path.relative(distDir, expectedPath)}`);
      allValid = false;
    } else {
      console.log(`  ✓ ${url}`);
    }
  }
  
  if (!allValid) {
    console.error('\n❌ Some sitemap URLs are missing prerendered files!');
    process.exit(1);
  }
  
  console.log(`\n✅ All ${sitemapUrls.length} sitemap URLs are valid (prerendered or dynamic routes).`);
  console.log(`   Including ${seedLessons.length} seeded lesson pages.`);
}

main();
