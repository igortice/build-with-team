# Knowledge areas

Start from your own assessment of the project. Use this index to find a blind spot. Read the relevant sections and [existing lens checks](lenses.md) selectively. The examples are prompts for judgment. Extend or discard them freely.

- [Domain and architecture](#domain-and-architecture) — rules, ownership, evolving contracts
- [Web and mobile](#web-and-mobile) — navigation, interruptions, device state
- [User experience and accessibility](#user-experience-and-accessibility) — feedback, recovery, assistive technology
- [Discovery](#discovery) — public routes, indexing, search
- [Services and integrations](#services-and-integrations) — retries, payments, reconciliation
- [Data, privacy and security](#data-privacy-and-security) — migrations, isolation, access
- [Concurrency and automation](#concurrency-and-automation) — races, jobs, n8n
- [AI and evaluation](#ai-and-evaluation) — evidence, retrieval, tools, regressions
- [Quality and performance](#quality-and-performance) — test sensitivity, cost under load
- [Operations and documentation](#operations-and-documentation) — recovery, deployment, instructions

## Domain and architecture

Trace one business decision from its input to every place that enforces it. A discount may be rounded differently in the quote and invoice. Compare both at the rounding boundary and across an older client. If a single domain function and its contract tests already cover both paths, retain them. Look for risks beyond software conventions, such as a drawing import silently changing units.

## Web and mobile

Trace redirects, saved forms, deep links and app lifecycle events. A return from an external payment app can replay submission after the app restarts. Exercise cancel, resume and reopening the same link. Reuse existing state restoration and integration tests if they cover interrupted sessions, including on the affected platform.

## User experience and accessibility

Follow a complete task with keyboard and assistive technology. After an asynchronous error, check where focus lands, whether the message is announced and whether the user knows how to recover without losing input. Extend [UX](lenses.md#ux) when its owner can review those states. Leave claims about actual device behavior to a permitted acceptance check.

## Discovery

For public content, inspect navigation, rendered links, filters, canonical URLs and redirects. Two filter orders may expose duplicate collections while important products lack links. Compare rendered output for both routes and follow a product link. Existing route tests may suffice. A private tenant dashboard using the same filter widget usually needs access isolation instead. Search traffic requires separate evidence.

## Services and integrations

Map who owns each state before and after a timeout, refund or webhook. A provider may confirm a charge while the local order still appears unpaid. Replay duplicate and reordered events in a fixture. Check reconciliation and a single financial effect. Keep the existing integration owner if the contract suite already covers these transitions.

## Data, privacy and security

Follow a record across migration, caching, export, retention and deletion. Change tenants or revoke access after caching, then repeat the request. Check scope at delivery and logs for excessive detail. Combine [data](lenses.md#dados) and [security](lenses.md#seguranca) checks where they already cover both storage and readers.

## Concurrency and automation

Identify who can change state between read and write. Insert a new notification before marking the visible set as read. Interrupt a worker after a side effect and replay the job. Check pending records, duplicate effects and recovery. Reuse [concurrency](lenses.md#concorrencia) and, for workflow exports, [n8n](lenses.md#n8n) including its credential, webhook, error and skill guidance. Cover other schedulers and event systems on their own terms.

## AI and evaluation

Trace acquisition, retrieval, context selection, generation and any tool calls separately. Inspect the actual method before assuming vector search. For a Python service using PageIndex, try two similar pages where only one supports the answer, then remove the evidence. Verify the retrieved passage, claim, citation and behavior when no answer is supported. Check untrusted text, data boundaries, latency and cost. Extend [prompt checks](lenses.md#prompts-ia) or the test reviewer when existing evaluations can detect the failure. Distinguish a retrieval miss from an unsupported conclusion.

## Quality and performance

Inspect what a passing test actually proves. A fixture may hide pagination drift or one request per row. Vary cardinality, force a dependency failure and compare counts and latency with the project's baseline. Use existing test ownership when a regression check exposes the defect. Do not import generic numerical targets.

## Operations and documentation

Compare real configuration, release order, rollback instructions and diagnostics. A new worker may encounter a message left by its predecessor. Check an old payload against both versions and walk through recovery in a safe fixture. If the runbook and release checks already verify this, retain them. External or costly checks remain pending until authorized and observed.
