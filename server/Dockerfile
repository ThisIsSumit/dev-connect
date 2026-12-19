# The API and the background worker, from one image:
#   node dist/index.js        (the default)
#   node dist/jobs/worker.js  (the worker service in docker-compose.yml)
FROM node:20-slim AS base
# package-lock.json is written by npm 11; `npm ci` in Node 20's own npm 10 says it's out of date.
RUN npm install -g npm@11
WORKDIR /app

FROM base AS build
COPY package.json package-lock.json ./
RUN npm ci
COPY tsconfig.json tsconfig.build.json ./
COPY src ./src
RUN npm run build

FROM base
ENV NODE_ENV=production
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY --from=build /app/dist ./dist
USER node
CMD ["node", "dist/index.js"]
