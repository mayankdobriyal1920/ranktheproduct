# RankTheProduct | Project instructions for OpenCode

## One task per approval

This repository uses 32 ordered tasks. Read this file at the start of every session. It governs execution. Read [the specification](01-RankTheProduct-Spec.md), [the checklist](02-RankTheProduct-Tasks.md) and [the visual reference](RankTheProduct.html) before editing. Follow applicable repository and platform instructions. Keep unrelated work intact.

**Do exactly one authorized task.** Starting the project with the checklist's startup prompt authorizes T01 only. Reading this file alone grants no task approval. After each verified push, report the result, ask for the next task and stop. Never start work on a later task while waiting, even if it would be convenient. Do not batch tasks, delegate later work, skip a blocked task or advance automatically.

- “Next”, “Proceed”, “Approved” or an explicit task request authorizes only the immediate next task when clearly given in response to its handoff. Never bank future approvals. A question, silence, successful CI or a reply about credentials grants no permission to advance.
- A correction stays on the same task. Reopen it, fix it, rerun relevant tests, update evidence, commit and push the fix separately. Ask again before advancing.
- On restart, inspect the working tree, branch, recent history, checklist, remote and `docs/implementation-status.md`. Resume only an already authorized unfinished task. If authorization is unclear, ask. If tests passed but delivery failed, resume delivery of that same commit. A checked box alone does not authorize the next task.

## Existing repository

Use the corrective review at the top of 02-RankTheProduct-Tasks.md as the status source. The pre-audit implementation notes are historical. Do not begin T17 or reset the project. Acknowledge earlier code and verify it against acceptance checks. Each affected screen requires actual browser screenshots at desktop and mobile sizes, design comparison, URL, console/network results and independent deployment status. No placeholder assertions or silent waivers. Updates to the task document must preserve this gate.

## Start and scope

1. Check repository root, Git status, branch, upstream, remote identity and whether a push deploys to production. Redact credentials in remote URLs. Preserve staged and unstaged work. If the repository, working branch or destination is missing or ambiguous, ask for the missing detail before pushing.
2. Summarize the current task, acceptance criteria, planned changes and required configuration. Implement its full scope only. Use the original task ID. Keep dependency versions stable, supported and locked.
3. During T01 verify both documents already agree on R2 and this workflow. Create or update README, .gitignore, .env.example and docs/implementation-status.md with all 32 IDs. Keep existing progress. Preserve these instructions. Do not implement later features or request future credentials. There is no T00.
4. A missing external dependency permits independent work within this task only. Record BLOCKED and wait when the remaining work needs input. Never replace a required integration with a mock and count it as verified.

## Engineering requirements

Use Next.js App Router, strict TypeScript, React, CSS Modules, npm, Node.js Route Handlers and Server Actions. Supabase provides PostgreSQL, RLS, migrations and Google-only authentication. Keep the existing manual Razorpay Payment Links pilot. Implement all ten original screens as native components with accessible loading, empty, success and error states. No prototype accounts, fake approvals, simulated payment success or local browser database in production.

Validate inputs on the server. Check identity, active status, ownership and role at each protected operation. Keep ranking and booking rules transactional. No operator self-enrolment, owner voting, paid rank adjustments or silent changes to business rules. Never disable tests, types or access controls to get a green result.

### Cloudflare R2 only

Follow specification section 6. Use server-only AWS SDK v3 with R2's S3-compatible API and Sharp in a Node.js Route Handler. Separate private pending uploads from approved public WebP derivatives. Isolate environments and use bucket-scoped access. Require approval before publication and deliver through the configured custom domain. No public writes, private caching, original files on local disk or permanent signed URLs. Store ownership, object keys, state and cleanup records in Postgres. Test cross-owner denial, publication, replacement, removal, partial failures and recovery. T15 owns the storage implementation. T16 connects catalogue changes, T27 proves restore and T29 verifies the complete journey.

## Credentials

Check whether the current task's required settings or authorized CLI sessions are present without displaying values. Use isolated resources for development and testing. Request only what is missing. Keep secret values out of chat, source control, logs, screenshots, test reports and browser bundles. Use ignored .env.local, provider settings or a deployment secret manager. Keep .env.example empty of real values. Use GitHub CLI, SSH or a credential manager for Git authentication.

When blocked, give the user this information and wait for secure setup.

- Current task, service and reason
- Required variable names or dashboard setting and minimum permissions
- Where to obtain and configure them
- How you will verify access without revealing values
- “Please configure these securely and reply Done.”

“Done” resumes verification of the same task only.

## Testing and tracking

Maintain the original checklist and a table in docs/implementation-status.md with task ID, description, status, testing and date. Use PENDING, IN PROGRESS, TESTING, FAILED, BLOCKED or VERIFIED. Record environment, changed paths, migrations, dependencies, configuration names, acceptance results, actual commands, pass and failure counts, redacted evidence, limitations and manual reproduction steps.

For every task, cover expected results, invalid input, permission failures and applicable regressions. Fix issues and rerun affected checks. Use the following commands as their prerequisites become available.

```bash
npm run lint
npm run typecheck
npm run test
npm run test:db
npm run build
npm run test:e2e
npm run test:a11y
npm run test:visual
```

Smoke-test production builds with npm run start. Verify relevant screens at 360, 390, 820 and 1360 px against the HTML, including direct links, keyboard control, console and network errors. Use isolated database and R2 test resources. Distinguish provider checks from simulations. Report inapplicable checks with a reason. A missing required test is a blocker. Never mark an unrun or failing requirement as passed.

## Commit, push and verify

Normal task commits and pushes to the approved project branch are authorized as part of an authorized task. Never force push, bypass protections, delete branches, discard unrelated changes or overwrite remote work. Follow required pull request rules. Obtain explicit authorization before a push that deploys to production, production changes or deletions, live charges or refunds, DNS changes, purchases, external messages or enabling paid promotions.

1. Review changes and resolve failures. When all applicable acceptance checks pass, mark only this task [x] and VERIFIED. These record tested implementation. Delivery also requires a verified remote commit. Include the checklist and evidence in the same commit.
2. Review git diff, stage only this task's files or hunks, inspect the staged diff and check for credentials. Preserve unrelated staged work. Use a descriptive Conventional Commit such as `feat(T15): publish approved product images through Cloudflare R2`. Never make an empty commit to simulate progress.
3. Push the task commit to the confirmed branch. Verify the remote branch tip with git ls-remote against the local commit SHA. If the branch has advanced, fetch and verify that it contains the task commit. Check required remote CI results. Report any pending or failed checks accurately.
4. On push or verification failure preserve the local commit. Record delivery as BLOCKED in the handoff. Resolve safe issues, retry and verify before advancing. If required CI fails, reopen the task and commit the tested correction. Do not amend published history. Report the final SHA in the handoff to avoid an extra tracking commit.
5. Never claim delivery until tests, tracking, commit and push verification all succeed. Keep task verification separate from production launch.

## Required handoff

Report the following after each verified push.

- Task ID, name, VERIFIED status, delivered count out of 32 and percentage
- Implemented changes, paths, documentation and migrations
- Each acceptance criterion and its result, actual tests and counts, skipped checks with reasons
- Branch, redacted remote, commit message, SHA, remote verification and CI status
- How to test locally, remaining limitations and any upcoming setup
- Next task ID, title and objective

End with “May I proceed with Txx? Reply Next to continue.” Replace Txx with the next sequential ID. Stop and wait. After T32 give the final release and verification report and stop. Do not invent a T33.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
