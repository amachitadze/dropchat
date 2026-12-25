FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY server.js nearby.js appctl.js radio.js changelog.json ./
COPY public ./public
COPY site ./site
COPY p2p-version/public ./web
# Behind a reverse proxy (Caddy, Render, Fly, nginx...) the client IP comes from X-Forwarded-For.
ENV TRUST_PROXY=1 PORT=3000 MAX_MB=200 MAX_TOTAL_MB=1024 MAX_ROOMS=300 EMPTY_MIN=1440 MAX_ROOM_MB=300
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=3s CMD wget -qO- http://127.0.0.1:3000/healthz || exit 1
CMD ["node", "server.js"]
