FROM node:24-alpine AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci --ignore-scripts
COPY . .
RUN npm run build

# The API needs only openid-client (node:sqlite is built in); --omit=dev still installs the frontend's runtime packages, which it ignores.
FROM node:24-alpine AS api
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev --ignore-scripts
COPY server ./server
RUN mkdir /data && chown node /data
ENV DB_FILE=/data/eshelf.db
USER node
CMD ["node", "server/index.js"]

FROM caddy:2-alpine AS web
COPY Caddyfile /etc/caddy/Caddyfile
COPY --from=build /app/dist /srv
