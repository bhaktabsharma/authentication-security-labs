# Build context is the repository root (see docker-compose.yml).
FROM node:22-slim

WORKDIR /app
COPY package.json package-lock.json ./
COPY packages ./packages

RUN npm ci --no-audit --no-fund

WORKDIR /app/packages/apps/pulsewave-analytics
ENV PORT=4004
EXPOSE 4004
CMD ["node", "src/server.js"]
