#!/bin/bash
set -euo pipefail

echo "Testing nginx routing configuration..."

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
FRONTEND_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
DIST_DIR="$FRONTEND_DIR/dist"

if [ ! -d "$DIST_DIR" ]; then
  echo "ERROR: dist/ not found. Run npm run build first."
  exit 1
fi

if [ ! -f "$DIST_DIR/404.html" ]; then
  echo "ERROR: dist/404.html missing. Prerender must generate it."
  exit 1
fi

cleanup() {
  docker rm -f nginx-test >/dev/null 2>&1 || true
}
trap cleanup EXIT

cleanup

# Mount individual config files (same pattern as scripts/check_nginx_cache.sh).
# Do NOT mount nginx-includes over /etc/nginx — that conflicts with nginx.conf
# and hides the image's mime.types (read-only mountpoint failure in CI).
docker run -d --name nginx-test \
  --add-host backend:127.0.0.1 \
  -v "$FRONTEND_DIR/nginx.conf:/etc/nginx/nginx.conf:ro" \
  -v "$FRONTEND_DIR/nginx-includes/security-headers-http.conf:/etc/nginx/security-headers-http.conf:ro" \
  -v "$DIST_DIR:/usr/share/nginx/html:ro" \
  -p 8888:80 \
  nginx:alpine

# Wait for nginx to be ready
for i in 1 2 3 4 5; do
  if curl -sf -o /dev/null "http://localhost:8888/health" 2>/dev/null || \
     curl -sf -o /dev/null "http://localhost:8888/" 2>/dev/null; then
    break
  fi
  sleep 1
done

test_route() {
  local url="$1"
  local expected_status="$2"
  local description="$3"

  echo -n "Testing $description... "

  # Do NOT follow redirects (-L): seeded lesson URLs must be HTTP 200, not 301
  status=$(curl -s -o /dev/null -w "%{http_code}" "http://localhost:8888$url")

  if [ "$status" = "$expected_status" ]; then
    echo "✓ $status"
  else
    echo "✗ Expected $expected_status, got $status"
    docker logs nginx-test || true
    exit 1
  fi
}

test_lesson_canonical() {
  local url="$1"
  local expected_canonical="$2"
  local description="$3"

  echo -n "Testing $description canonical... "

  status=$(curl -s -o /tmp/nginx-lesson-body.html -w "%{http_code}" "http://localhost:8888$url")
  if [ "$status" != "200" ]; then
    echo "✗ Expected 200, got $status"
    docker logs nginx-test || true
    exit 1
  fi

  if ! grep -q "<link rel=\"canonical\" href=\"${expected_canonical}\"" /tmp/nginx-lesson-body.html; then
    echo "✗ Missing canonical ${expected_canonical}"
    grep -E 'rel="canonical"' /tmp/nginx-lesson-body.html || true
    exit 1
  fi

  if grep -q '<link rel="canonical" href="https://mandarinflash.com/"' /tmp/nginx-lesson-body.html; then
    echo "✗ Still serving homepage canonical"
    exit 1
  fi

  echo "✓ 200 + ${expected_canonical}"
}

echo ""
echo "Testing routes that should return 200:"
test_route "/" "200" "Homepage"
test_route "/vocabulary" "200" "Vocabulary (prerendered)"
test_route "/hsk" "200" "HSK (prerendered)"
test_route "/lessons" "200" "Lessons hub (prerendered)"
test_route "/lessons/grammar" "200" "Grammar lessons (prerendered)"
test_route "/lessons/basic-sentence-structure" "200" "Lesson detail (prerendered)"
test_route "/lessons/measure-words" "200" "Lesson detail measure-words (prerendered)"
test_route "/vocabulary/123" "200" "Vocabulary detail (dynamic with ID)"
test_route "/login" "200" "Login (prerendered)"
test_route "/reset-password?token=test" "200" "Reset password with token (prerendered + query)"
test_route "/dashboard" "200" "Dashboard (protected, client-side routing)"
test_route "/settings" "200" "Settings (protected, client-side routing)"

echo ""
echo "Testing seeded lesson pages serve their own canonical (not homepage):"
test_lesson_canonical \
  "/lessons/basic-sentence-structure" \
  "https://mandarinflash.com/lessons/basic-sentence-structure" \
  "basic-sentence-structure"
test_lesson_canonical \
  "/lessons/measure-words" \
  "https://mandarinflash.com/lessons/measure-words" \
  "measure-words"

echo ""
echo "Testing routes that should return 404:"
test_route "/this-page-does-not-exist" "404" "Unknown route"
test_route "/random/fake/path" "404" "Deep unknown route"

echo ""
echo "Testing that 404.html has noindex:"
content=$(curl -s "http://localhost:8888/nonexistent")
if echo "$content" | grep -q "noindex"; then
  echo "✓ 404 page contains noindex meta tag"
else
  echo "✗ 404 page missing noindex meta tag"
  exit 1
fi

echo ""
echo "✅ All nginx routing tests passed!"
