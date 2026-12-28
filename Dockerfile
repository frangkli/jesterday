# The whole site, for any server and for Railway alike. docs/deploy.md says how to use it.
FROM node:26.15.1-alpine3.25 AS build
WORKDIR /app
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
# The pnpm that package.json names, so its version is in one place. Railway refuses the usual cache
# mount here, and Docker keeps this step as a whole until the packages change.
RUN npx --yes "$(node -p 'require("./package.json").packageManager')" install --frozen-lockfile
COPY . .
RUN npx vp build && npx vp pack

FROM node:26.15.1-alpine3.25
ENV NODE_ENV=production MEDIA_DIR=/app/media
WORKDIR /app
# A new volume belongs to whoever owns the folder it is put on.
RUN install -d -o node -g node media
COPY migrations migrations
COPY --from=build /app/.output .output
COPY --from=build /app/dist scripts
USER node
EXPOSE 3000
# node itself, so SIGTERM reaches it and nothing is cut off.
CMD ["node", ".output/server/index.mjs"]
