# Build context is the repository root (see docker-compose.yml).
FROM node:22-slim AS build
ARG VITE_LAB_API_URL=http://localhost:4000
ENV VITE_LAB_API_URL=${VITE_LAB_API_URL}

WORKDIR /app
COPY package.json package-lock.json ./
COPY packages ./packages

RUN npm ci --no-audit --no-fund
RUN npm run build -w @aslabs/dashboard

FROM nginx:1.27-alpine
COPY --from=build /app/packages/dashboard/dist /usr/share/nginx/html
EXPOSE 80
