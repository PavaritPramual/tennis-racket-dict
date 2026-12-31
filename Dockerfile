FROM node:24-bookworm-slim
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --ignore-scripts --no-audit --no-fund
COPY tsconfig.json .env.example ./
COPY scripts/setup.ts scripts/database.ts scripts/pipeline.ts ./scripts/
COPY src/lib/catalog/*.ts ./src/lib/catalog/
COPY tests/fixtures/intake.json ./tests/fixtures/
COPY src/lib/local-config.ts ./src/lib/
COPY tests/unit/*.test.ts ./tests/unit/
USER node
CMD ["npm", "run", "check"]
