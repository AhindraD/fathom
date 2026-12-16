# Fathom web app image. Secrets are never baked in: pass them at runtime with env_file.
FROM node:24-bookworm-slim

ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    CI=true
RUN npm install -g pnpm@12.26.0

WORKDIR /app
COPY . .
# Dev dependencies stay installed: the one-shot migrate service uses drizzle-kit from the same image.
RUN NODE_ENV=development pnpm install --frozen-lockfile \
 && pnpm --filter @fathom/web build \
 && chown -R node:node /app

USER node
ENV PORT=3000 HOSTNAME=0.0.0.0
EXPOSE 3000
HEALTHCHECK --interval=10s --timeout=5s --start-period=20s --retries=6 \
  CMD node -e "fetch('http://127.0.0.1:3000/').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["pnpm","--filter","@fathom/web","start"]
