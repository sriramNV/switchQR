# Stack and architecture

gpt-6.3-astra · base 923ed0778ab18e1f2da10055fc4e0c76ea54a4ec

Changes requested. The scaffold meets the main architecture goals, but batch recovery can stop prematurely and exported error pages can return HTTP 200. Two additional test maintenance issues need attention.

Major · workflow.mjs:279–286. An initial preflight failure saves the batch before state.limit is assigned. Resume loads no catalog rows and defaults the limit to one, stopping a multi item batch after its first milestone. Save the original limit before preflight and test successful batch recovery.

Major · apps/api/src/site/presentation/serve-site.ts:45–50. The static middleware serves exported error documents as successful pages. A local in memory probe reproduced HTTP 200 with the Page not found heading for /404, /404/, /404.html, /_not-found and /_not-found/. Return HTTP 404 for these paths and add packaged regression cases.

Minor · tests/foundation/package.test.mjs:59–61,229–240. Each run creates a unique Compose project and hosted image, but cleanup only stops the application. Containers, networks, volumes and image tags accumulate. Add cleanup scoped to the disposable test resources.

Minor · package.json:11–13 and workflow.mjs:60–61. Neither gate sequence invokes test:export, so AC-3 dependency and private value regressions can pass automated checks. Include the export suite in the required checks.

Reviewed all 47 changed files plus the lockfile against HEAD 923ed07, including untracked files. Separate entry points, configuration redaction and keyboard coverage are strengths.

All 10 configuration and runtime tests passed under Node 24.24.0 with read only permissions. git diff --check HEAD passed. Docker, browser and Git fixture suites were not rerun during this review. Hosted integration remains pending.
