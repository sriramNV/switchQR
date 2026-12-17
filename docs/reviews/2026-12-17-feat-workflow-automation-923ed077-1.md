# Stack and architecture

gpt-6.3-astra · base 923ed0778ab18e1f2da10055fc4e0c76ea54a4ec

Changes requested. All four previous findings are resolved. One AC-2 routing defect remains, and container shutdown needs attention.

Major · apps/api/src/site/presentation/serve-site.ts:81–82. Every extension is classified as an asset. An in-memory NestJS probe with Accept: text/html returned plain text 404s for /gone.html and /old/index.html, omitting the required recovery page. Treat HTML documents as pages and add packaged regression cases.

Minor · apps/api/src/bootstrap.ts:38–42. Both earlier Docker verification runs reported exit 137 during shutdown. The initialized app registered zero SIGTERM listeners. Add graceful shutdown handling and verify the container exits before Docker forces termination.

Confirmed the previous batch recovery, error document, cleanup and export gate fixes. Direct error documents returned HTML 404 for GET, HEAD and Range probes.

Reviewed 48 changed files plus the lockfile against HEAD 923ed07, including untracked files. Separate build entry points and configuration redaction are strengths.

All 12 configuration, runtime and selected gate tests passed under Node 24.24.0 with read only permissions. git diff --check HEAD passed. Docker, browser, build and Git fixture suites were not rerun. Hosted integration remains pending.
