# Lens checks

Recommend an independent reviewer only with project evidence and approval. Include both the affected files and upstream contracts in each lens's path patterns. Adapt these checks to the actual product. Skills and external tools require availability and the usual permissions.

## ux

For UI components, templates, mobile screens, shared types and the responses they consume, check:

- The specified journey has no dead ends.
- Loading, empty and error states make sense.
- Labels and messages match the action.
- Labels, contrast and keyboard navigation work.
- The mobile layout remains usable.
- First-time visitors can identify interactive items. List actions stay visible and adjacent controls align.
- Escape closes a panel, menu or dialog from any focus position. Focus returns without opening an unsolicited tooltip.

Consider `design:accessibility-review` or `impeccable` if installed.

## security

For account changes, auth, exposed routes, configuration and uploads, check:

- Enforce authorization on every access.
- Validate SQL, shell, path and template inputs.
- Keep secrets out of code and logs.
- Minimize exposed data.
- Recheck permission when serving cached, persisted or session data after revocation.
- Enforce size limits during reads. Bound queueing, writes and external requests per user or document the exception in the spec.
- Test the next request from an existing session after an identity change. Test concurrent checks of account locks or attempt counters.

## n8n

For workflow JSON containing nodes and connections, check:

- Keep credentials outside JSON.
- Review error handling and the error workflow.
- Check idempotency.
- Authenticate webhooks.

Consider `n8n-validation-expert` or the read-only `validate_workflow` tool if available.

## data

For migrations, models, queries and recurring loads, check:

- Migrations can be reversed.
- Existing data survives.
- Indexes match queries.
- Running clients remain compatible.
- Filter and grouping fields are required or define empty behavior. End sorting with a unique key to stabilize pagination.
- Avoid unused work on each refresh multiplied by all connected clients.

## ai-prompts

For model SDKs, prompt templates, chains and retrieval, check:

- Untrusted inputs cannot override instructions.
- Run available project evaluations for quality regressions.
- Check token usage.
- Verify that each citation identifies supporting evidence.

Use project evaluation skills such as `evaluate-rag` when available.

## concurrency

For event streams, queues, scheduled tasks, workers, cache and polling screens, check:

- Writes and deletions account for updates since the last read.
- Define cancellation, interruption and retry ownership for overlapping requests.
- A background failure preserves navigation and unfinished input.
- Test simultaneous check-then-act operations across clients, workers and tabs. Route authorization races to the security reviewer when present.
- Verify behavior when a queue, cache or external dependency is unavailable.

## Other risks

If none fits, propose a project-specific reviewer with a stable English ID, a localized name, evidence, activation paths and concrete checks. Examples include tax rules, deadlines and a partner's API contract. Confirm the choice with the user.
