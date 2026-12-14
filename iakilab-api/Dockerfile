FROM node:22-bookworm-slim AS build
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --ignore-scripts
COPY prisma ./prisma
RUN npm run db:generate
COPY tsconfig.json ./
COPY src ./src
COPY scripts ./scripts
RUN npm run build

FROM node:22-bookworm-slim AS runtime
ENV NODE_ENV=production PATH="/usr/lib/postgresql/18/bin:/opt/a1/bin:$PATH"
RUN apt-get update \
    && apt-get install -y --no-install-recommends ca-certificates curl \
    && install -d -m 0755 /etc/apt/keyrings \
    && curl --fail --silent --show-error --location https://www.postgresql.org/media/keys/ACCC4CF8.asc \
         --output /etc/apt/keyrings/postgresql-pgdg.asc \
    && chmod 0644 /etc/apt/keyrings/postgresql-pgdg.asc \
    && printf '%s\n' 'deb [signed-by=/etc/apt/keyrings/postgresql-pgdg.asc] https://apt.postgresql.org/pub/repos/apt bookworm-pgdg main' \
         > /etc/apt/sources.list.d/pgdg.list \
    && apt-get update \
    && apt-get install -y --no-install-recommends python3-venv openssl age postgresql-client-18 \
    && pg_dump --version | grep -E '^pg_dump \(PostgreSQL\) 18\.' \
    && pg_restore --version | grep -E '^pg_restore \(PostgreSQL\) 18\.' \
    && rm -rf /var/lib/apt/lists/*
COPY scripts/requirements-a1.txt /tmp/requirements-a1.txt
RUN python3 -m venv /opt/a1 && /opt/a1/bin/pip install --no-cache-dir -r /tmp/requirements-a1.txt
WORKDIR /app
COPY --from=build /app/package.json /app/package-lock.json ./
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/build ./build
COPY prisma ./prisma
COPY scripts/pdf-a1.py scripts/pdf-a1.py
COPY scripts/backup-local.py scripts/backup-local.py
COPY assets ./assets
RUN install -d -o node -g node -m 0700 /run/iakilab-a1 /app/private-storage
USER node
CMD ["node", "build/scripts/start-railway.js"]
