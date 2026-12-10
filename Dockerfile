FROM node:22-alpine

LABEL maintainer="Faculdade Hub"
LABEL description="Faculdade Hub - Moodle Mobile API Dashboard & Token Manager (Docker / ZimaOS)"

WORKDIR /app

COPY package.json ./
COPY server.js ./
COPY public ./public

RUN mkdir -p /app/data

ENV NODE_ENV=production
ENV PORT=3080
ENV HOST=0.0.0.0
ENV DATA_DIR=/app/data

EXPOSE 3080

VOLUME ["/app/data"]

HEALTHCHECK --interval=30s --timeout=5s --start-period=5s --retries=3 \
  CMD wget -qO- http://127.0.0.1:3080/api/health || exit 1

CMD ["node", "server.js"]
