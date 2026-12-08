#!/bin/bash
set -e

echo "Testing nginx routing configuration..."

# Start nginx in the background with the dist directory
docker run -d --name nginx-test \
  -v "$(pwd)/dist:/usr/share/nginx/html:ro" \
  -v "$(pwd)/nginx.conf:/etc/nginx/nginx.conf:ro" \
  -v "$(pwd)/nginx-includes:/etc/nginx:ro" \
  -p 8888:80 \
  nginx:alpine

# Wait for nginx to be ready
sleep 2

# Function to test a route
test_route() {
  local url="$1"
  local expected_status="$2"
  local description="$3"
  
  echo -n "Testing $description... "
  
  status=$(curl -s -o /dev/null -w "%{http_code}" "http://localhost:8888$url")
  
  if [ "$status" = "$expected_status" ]; then
    echo "✓ $status"
  else
    echo "✗ Expected $expected_status, got $status"
    docker logs nginx-test
    docker stop nginx-test && docker rm nginx-test
    exit 1
  fi
}

# Test cases
echo ""
echo "Testing routes that should return 200:"
test_route "/" "200" "Homepage"
test_route "/vocabulary" "200" "Vocabulary (prerendered)"
test_route "/hsk" "200" "HSK (prerendered)"
test_route "/lessons" "200" "Lessons hub (prerendered)"
test_route "/lessons/grammar" "200" "Grammar lessons (prerendered)"
test_route "/lessons/basic-sentence-structure" "200" "Lesson detail (dynamic)"
test_route "/vocabulary/123" "200" "Vocabulary detail (dynamic with ID)"
test_route "/login" "200" "Login (prerendered)"
test_route "/reset-password?token=test" "200" "Reset password with token (prerendered + query)"
test_route "/dashboard" "200" "Dashboard (protected, client-side routing)"
test_route "/settings" "200" "Settings (protected, client-side routing)"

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
  docker stop nginx-test && docker rm nginx-test
  exit 1
fi

# Cleanup
docker stop nginx-test && docker rm nginx-test

echo ""
echo "✅ All nginx routing tests passed!"
