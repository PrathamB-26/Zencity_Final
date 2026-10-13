# Multi-stage production Dockerfile for ZenCity Backend
FROM node:20-alpine AS builder

WORKDIR /app

COPY package*.json ./
RUN apk add --no-cache python3 make g++ && npm install --omit=dev && npm cache clean --force

FROM node:20-alpine AS runner

WORKDIR /app

ENV NODE_ENV=production
ENV PORT=5000

COPY --from=builder /app/node_modules ./node_modules
COPY . .

# Ensure uploads directory exists and is owned by non-root node user
RUN mkdir -p /app/uploads && chown -R node:node /app

# Switch to non-root user for security hardening
USER node

EXPOSE 5000

# Container healthcheck probe
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD wget --no-verbose --tries=1 --spider http://127.0.0.1:5000/health || exit 1

CMD ["node", "server.js"]
