# Mehrstufiger Build: Die Laufzeit enthält weder Quellcode noch Build-Werkzeuge.
# Alpine-Version fest: Ab Alpine 3.25 gibt es postgresql16-client nicht mehr,
# die Datensicherung braucht aber pg_dump/pg_restore passend zu PostgreSQL 16.
# Beim Umstieg auf PostgreSQL 17 zusammen mit dem Client-Paket anheben.
FROM node:22-alpine3.24 AS nodebasis
ENV NPM_CONFIG_UPDATE_NOTIFIER=false

FROM nodebasis AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci

FROM nodebasis AS builder
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
# Prisma benötigt beim Generieren eine syntaktisch gültige URL, stellt aber
# während des Builds keine Datenbankverbindung her. Die echte URL kommt erst
# beim Containerstart aus Docker Compose.
ENV DATABASE_URL="postgresql://build:build@localhost:5432/build?schema=public"
# Prisma Client muss vor dem Next-Build erzeugt werden.
RUN npx prisma generate
RUN npm run build

FROM nodebasis AS runner
WORKDIR /app
ENV NODE_ENV=production

# Nicht als root laufen.
RUN apk add --no-cache age postgresql16-client \
  && addgroup -g 1001 -S nodejs && adduser -S nextjs -u 1001 \
  && mkdir -p /var/lib/fortbildungsportal/sicherungen \
  && chown -R nextjs:nodejs /var/lib/fortbildungsportal

COPY --from=builder /app/public ./public
# Lokal eingebettetes Logo und Schriften für die Teilnahmebescheinigungen.
COPY --from=builder /app/src/assets/teilnahmebescheinigung ./src/assets/teilnahmebescheinigung
COPY --from=builder /app/.next ./.next
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/package.json ./package.json
# Schema, Migrationen und Seed werden zur Laufzeit für `prisma migrate deploy`
# gebraucht.
COPY --from=builder /app/prisma ./prisma
COPY --from=builder /app/prisma.config.ts ./prisma.config.ts
# Wiederherstellungswerkzeuge werden sowohl für den RvS-Download als auch als
# Teil der verschlüsselten Betriebsdokumentation benötigt.
COPY --from=builder /app/ops ./ops

USER nextjs
EXPOSE 3000

# Migrationen vor dem Start anwenden — sonst läuft die App gegen ein veraltetes
# Schema, wenn jemand das Deploy-Skript vergisst.
CMD ["sh", "-c", "npx prisma migrate deploy && npm run start"]
