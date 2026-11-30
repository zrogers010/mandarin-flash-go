#!/usr/bin/env node
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const SITE_URL = 'https://mandarinflash.com';
const SITE_NAME = 'MandarinFlash';
const DEFAULT_DESCRIPTION = 'Free Mandarin Chinese learning platform with interactive flashcards, HSK vocabulary, pinyin chart, grammar lessons, and more.';
const OG_IMAGE = `${SITE_URL}/og-image.png`;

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
    noindex: true
  },
  '/signup': {
    title: 'Sign Up',
    description: 'Create a free account to save your progress, track your HSK study, and access all MandarinFlash features.',
    noindex: true
  },
  '/forgot-password': {
    title: 'Forgot Password',
    description: 'Reset your MandarinFlash password. Enter your email to receive a password reset link.',
    noindex: true
  },
  '/reset-password': {
    title: 'Reset Password',
    description: 'Set a new password for your MandarinFlash account.',
    noindex: true
  },
  '/404': {
    title: 'Page Not Found',
    description: "This page doesn't exist. Navigate back to explore HSK vocabulary, flashcards, and Chinese lessons.",
    noindex: true
  }
};

function generateHTML(route, metadata, baseHTML) {
  const fullTitle = route === '/' 
    ? metadata.title 
    : `${metadata.title} | ${SITE_NAME}`;
  
  const canonical = route === '/404' ? SITE_URL : `${SITE_URL}${route}`;
  
  // Replace the base template meta tags with route-specific ones
  let html = baseHTML;
  
  // Replace title
  html = html.replace(
    /<title>.*?<\/title>/,
    `<title>${fullTitle}</title>`
  );
  
  // Replace or add description
  html = html.replace(
    /<meta name="description" content=".*?"( \/)?>/, 
    `<meta name="description" content="${metadata.description}" />`
  );
  
  // Replace canonical
  html = html.replace(
    /<link rel="canonical" href=".*?"( \/)?>/, 
    `<link rel="canonical" href="${canonical}" />`
  );
  
  // Add or update robots meta
  if (metadata.noindex) {
    if (html.includes('<meta name="robots"')) {
      html = html.replace(
        /<meta name="robots" content=".*?"( \/)?>/,
        '<meta name="robots" content="noindex, nofollow" />'
      );
    } else {
      // Insert after charset or at start of head
      html = html.replace(
        /(<head[^>]*>)/,
        `$1\n    <meta name="robots" content="noindex, nofollow" />`
      );
    }
  }
  
  // Update OG tags
  html = html.replace(
    /<meta property="og:title" content=".*?"( \/)?>/, 
    `<meta property="og:title" content="${fullTitle}" />`
  );
  html = html.replace(
    /<meta property="og:description" content=".*?"( \/)?>/, 
    `<meta property="og:description" content="${metadata.description}" />`
  );
  html = html.replace(
    /<meta property="og:url" content=".*?"( \/)?>/, 
    `<meta property="og:url" content="${canonical}" />`
  );
  
  // Update Twitter tags
  html = html.replace(
    /<meta name="twitter:title" content=".*?"( \/)?>/, 
    `<meta name="twitter:title" content="${fullTitle}" />`
  );
  html = html.replace(
    /<meta name="twitter:description" content=".*?"( \/)?>/, 
    `<meta name="twitter:description" content="${metadata.description}" />`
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
  
  console.log('Generating pre-rendered HTML for routes...');
  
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
}

main();
