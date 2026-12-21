import { Helmet } from 'react-helmet-async'

interface SEOProps {
  title?: string
  description?: string
  canonical?: string | null
  type?: 'website' | 'article'
  noindex?: boolean
}

const SITE_NAME = 'MandarinFlash'
const SITE_URL = 'https://mandarinflash.com'
const DEFAULT_DESCRIPTION = 'Free Mandarin Chinese learning platform with interactive flashcards, HSK vocabulary, pinyin chart, and grammar lessons.'
const OG_IMAGE = `${SITE_URL}/og-image.png`

export function SEO({ title, description, canonical, type = 'website', noindex = false }: SEOProps) {
  const fullTitle = title ? `${title} | ${SITE_NAME}` : `${SITE_NAME} — Learn Mandarin Chinese`
  const desc = description || DEFAULT_DESCRIPTION
  // Remove trailing slashes from canonical URLs
  const pathname = window.location.pathname.replace(/\/$/, '') || '/'
  // If canonical is explicitly null, omit it. If undefined, default to current page.
  const url = canonical === null ? null : (canonical || `${SITE_URL}${pathname}`)

  return (
    <Helmet>
      <title>{fullTitle}</title>
      <meta name="description" content={desc} />
      {/* Explicitly override app-shell's noindex for indexable pages */}
      <meta name="robots" content={noindex ? 'noindex, nofollow' : 'index, follow'} />
      {url && <link rel="canonical" href={url} />}
      <meta property="og:title" content={fullTitle} />
      <meta property="og:description" content={desc} />
      <meta property="og:type" content={type} />
      {url && <meta property="og:url" content={url} />}
      <meta property="og:site_name" content={SITE_NAME} />
      <meta property="og:image" content={OG_IMAGE} />
      <meta property="og:image:width" content="1200" />
      <meta property="og:image:height" content="630" />
      <meta name="twitter:card" content="summary_large_image" />
      <meta name="twitter:site" content="@mandarinflash" />
      <meta name="twitter:title" content={fullTitle} />
      <meta name="twitter:description" content={desc} />
      <meta name="twitter:image" content={OG_IMAGE} />
    </Helmet>
  )
}
