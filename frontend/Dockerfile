# Build stage — context is repo root (see docker-compose*.yml)
FROM node:18-alpine AS builder

ARG VITE_API_URL=
ENV VITE_API_URL=$VITE_API_URL

# Keep frontend under /app/frontend so generate-sitemap.mjs relative path
# (.../frontend/scripts → ../../backend/db/migrations/004_seed_lessons.sql)
# resolves to /app/backend/db/migrations/004_seed_lessons.sql.
WORKDIR /app/frontend

COPY frontend/package*.json ./

RUN npm ci

COPY frontend/ ./

# Seed file required by scripts/generate-sitemap.mjs during npm run build
COPY backend/db/migrations/004_seed_lessons.sql /app/backend/db/migrations/004_seed_lessons.sql

RUN npm run build

# Development stage
FROM node:18-alpine AS development

WORKDIR /app/frontend

COPY frontend/package*.json ./

RUN npm install

COPY frontend/ ./

# Optional for local docker builds that run npm run build inside this image
COPY backend/db/migrations/004_seed_lessons.sql /app/backend/db/migrations/004_seed_lessons.sql

EXPOSE 3000

CMD ["npm", "run", "dev"]

# Production stage
FROM nginx:alpine AS production

COPY --from=builder /app/frontend/dist /usr/share/nginx/html

COPY frontend/nginx.conf /etc/nginx/nginx.conf
COPY frontend/nginx.prod.conf /etc/nginx/nginx.prod.conf.template
COPY frontend/nginx-includes/security-headers.conf frontend/nginx-includes/security-headers-http.conf frontend/nginx-includes/hsts.conf /etc/nginx/
COPY frontend/docker-entrypoint-ssl.sh /docker-entrypoint.d/90-envsubst-prod.sh
RUN chmod +x /docker-entrypoint.d/90-envsubst-prod.sh

EXPOSE 80 443

CMD ["nginx", "-g", "daemon off;"]
