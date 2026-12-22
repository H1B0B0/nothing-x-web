# Self-hosting Nothing X Web

Build from the repository root. The multi-stage [Dockerfile](../Dockerfile) compiles the PWA with Node.js 24. The final image contains Static Web Server, its configuration, notices and static assets. It runs as UID and GID 65532 and needs no volumes, secrets or Bluetooth access on the server.

## Dokploy

| Field | Value |
| --- | --- |
| Build type | Dockerfile |
| Branch | `main` |
| Build path | `/` |
| Dockerfile | `Dockerfile` |
| Context | `.` |
| Stage | Leave empty |
| Domain | Dedicated HTTPS origin, path `/` |
| Internal container port | `8080` over HTTP with TLS at the proxy |
| Health check | `GET /health` returns 200 |

Web Serial requires HTTPS or localhost. Allow the browser to reach the site directly. The image blocks framing and microphone access. [Rootless Docker](https://docs.docker.com/engine/security/rootless/) is configured separately on the host.

## Local verification

```sh
docker build -t nothing-x-web:local .
docker run --rm --name nothing-x-web --read-only --cap-drop=ALL --security-opt=no-new-privileges -p 127.0.0.1:4210:8080 nothing-x-web:local
```

Open [the local app](http://127.0.0.1:4210/). After installing test dependencies, run `TEST_DOCKER=1 npm run test:e2e` in another terminal. In PowerShell, set `$env:TEST_DOCKER = "1"` first.

## Hosting on another domain

Update the canonical URL, sharing metadata, manifest association and sitemap links in [index.html](../index.html), [manifest.webmanifest](../public/manifest.webmanifest), [robots.txt](../public/robots.txt) and [the static guide and sitemap generator](../scripts/guides/render.mjs). If you serve `dist` yourself, preserve the security and cache headers in [sws.toml](../docker/sws.toml).

The build emits English and French guides as nested index files. Serve each directory at its trailing-slash URL. Check `/devices/nothing-ear-3/`, `/fr/mac/` and `/sitemap.xml` after deployment. The guides load independently of the offline app cache. The optional macOS companion also checks the origin in [Bridge.swift](../mac/Bridge.swift). For a different domain, update its exact allowlist and rebuild the companion.

When a service worker update is waiting, close all open tabs and installed app windows for that origin, then reopen. Bluetooth grants and preferences are scoped to the origin and browser profile.

Review [asset rights and source credits](../THIRD_PARTY.md) before publishing.
