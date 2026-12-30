# Build context is the repository root (see docker-compose.yml).
FROM node:22-slim

WORKDIR /app
COPY package.json package-lock.json ./
COPY packages ./packages

RUN npm ci --no-audit --no-fund

WORKDIR /app/packages/lab-api
ENV PORT=4000
EXPOSE 4000
CMD ["node", "src/server.js"]
