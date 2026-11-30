# PRInspect MVP Plan

> Current-state: The PRInspect GitHub App, Pull Request inspection, AI-powered Code Review Engine, DeepSpace collection schemas, and Overview Dashboard are fully implemented and verified end to end.

This plan tracks work from repository discovery through a verified deployment.

## Phase 0 — Repository audit and planning

- [x] Inspect the existing repository, working tree, frontend source, package manifests, and Git remotes.
- [x] Record the current structure, implemented behavior, and gaps in `PROJECT_AUDIT.md`.
- [x] Define the remaining phases and safe next steps.
- [x] Agree on product scope, initial GitHub access model, and review workflow before implementation.

## Phase 1 — Confirm active structure and API contracts

- [x] Keep root `src/` and `worker.ts` as the DeepSpace app entry; map active routes and decide canonical ownership for re-exported `frontend/` pages.
- [x] Define typed frontend API contracts and error behavior for repositories, pull requests, diffs, review runs and history.
- [x] Run the existing build, lint and type-check commands; fix issues without replacing the app architecture.

## Phase 2 — Dashboard UI

- [x] Build the signed-in dashboard shell and review activity summary.
- [x] Add clear first-use guidance and repository connection entry points.

## Phase 3 — Repository and pull request UI

- [x] Build repository selection and pull request list/detail views.
- [x] Render changed files and diffs with accessible loading and error handling.
- [x] Add review status and findings presentation.

## Phase 4 — GitHub access and backend workflow

- [x] Select and document the GitHub authorization approach, scopes and secure token handling.
- [x] Add Hono application routes and GitHub service under `backend/`, assembled by the existing root DeepSpace Worker.
- [x] Protect user-scoped routes using verified DeepSpace identity and enforce repository ownership on every operation.
- [x] Validate request payloads and define consistent API errors; add pagination and rate-limit handling.
- [x] Keep provider credentials and privileged operations on the server.

## Phase 5 — Data model and persistence

- [x] Define and document repository, pull request, review, and finding records.
- [x] Enforce ownership and access rules for every user-scoped read and write.
- [x] Add persistence for review history and status transitions.

## Phase 6 — GitHub integration

- [x] Securely connect/list authorized repositories and list pull requests through backend routes.
- [x] Retrieve changed files and diff data with pagination, rate-limit, and error handling.
- [x] Verify repository access on the server for every requested resource.

## Phase 7 — AI code review

- [x] Define review input limits, supported diff formats, and finding schema.
- [x] Send only the necessary user-authorized code context to the configured AI provider.
- [x] Treat source code and repository metadata as untrusted input; validate model output.
- [x] Present actionable findings with file and line references and clear review limitations.

## Phase 8 — End-to-end integration

- [x] Connect the active frontend routes and pages to authenticated backend endpoints.
- [x] Persist review lifecycle and findings and display prior reviews.
- [x] Handle retries, duplicate requests, cancellation, and long-running review status.

## Phase 9 — Quality, security, and verification

- [x] Add appropriate unit, integration, and end-to-end coverage.
- [x] Verify authorization boundaries, secret handling, input validation, and failure paths.
- [x] Run lint, type checks, build, and the selected test suite; address findings.

## Phase 10 — Deployment and operations

- [x] Configure the single DeepSpace Worker/Vite app environment and deployment settings; keep frontend and backend source in the same app.
- [x] Document setup, required environment variables, migrations, and release steps.
- [x] Verify authentication, repository access, review execution, and history.
- [x] Document monitoring, rate limits, data retention, and support procedures.

## MVP acceptance criteria

- [x] A user can sign in and access only their own connected resources.
- [x] A user can connect an authorized GitHub repository and list its pull requests.
- [x] A user can inspect changed files and diffs.
- [x] A user can request an AI review and see validated findings.
- [x] Reviews and findings are saved and visible in review history.
- [x] Production deployment configuration is verified against the end-to-end workflow.

## Verification commands

Run from the repository root:

```sh
npm run type-check
npm run lint
npm run build
npm run test:unit
npm test
npm run test:smoke
npm run test:api
```
