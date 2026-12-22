# The frontend is platform-independent. Build it on the builder's native CPU.
FROM --platform=$BUILDPLATFORM node:24.24.0-alpine@sha256:deb5d6677935319519001805859a80efb24b45a7e9e291f574809f3b938eba6f AS build
USER node
WORKDIR /home/node/app
COPY --chown=node:node package.json package-lock.json ./
RUN --mount=type=cache,target=/home/node/.npm,uid=1000,gid=1000 \
    npm ci --prefer-offline --no-audit --no-fund --ignore-scripts

COPY --chown=node:node . .
RUN npm run build && chmod -R a=rX dist

FROM joseluisq/static-web-server:2.44.4@sha256:9816c7236b4ff2b591f0866870943efd56887803bf6fd4e7d7195790933b58d9 AS server

FROM scratch
LABEL org.opencontainers.image.source="https://github.com/H1B0B0/nothing-x-web"
COPY --from=server --chmod=0555 /static-web-server /static-web-server
COPY --chmod=0444 docker/sws.toml /sws.toml
COPY --chmod=0444 LICENSE docker/static-web-server.LICENSE /licenses/
COPY --from=build --chown=0:0 /home/node/app/dist/ /public/
USER 65532:65532
EXPOSE 8080
ENTRYPOINT ["/static-web-server", "--config-file", "/sws.toml"]
