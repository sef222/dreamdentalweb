# DreamDental Global Project Rules

You are working in the DreamDental repository. Your task is to make only the changes authorized by the current phase prompt.

## SOURCE OF TRUTH
- Treat the audit transcript as a set of leads, not as proof that the current checkout still has those defects.
- The transcript reports 286 findings: 11 high, 9 medium, and 266 low. Its priority list includes updater endpoints without auth, patient financial and lab production cost leaks, lab-order commission attribution, commission reversal on invoice cancellation, an undefined permission, mutation of invoiced lab orders, inventory double deduction/restoration, partial-payment status mismatch, and invoices with totals but no line items.
- It also reports treatment-plan/lab-order linking work on branch `feature/lab-order-plan-link`, and incomplete Arabic translation and API-layer localization.
- Before changing code, verify each in-scope claim against the current branch, current schema, tests, and call paths. Record it as CONFIRMED, NOT REPRODUCED, or NEEDS OWNER DECISION. Do not repeat demo-database observations as current facts without independently verifying them.
- Distinguish existing behavior, confirmed defects, assumptions, and proposed behavior in your report.

## PRESERVE WORKING BEHAVIOR
- Preserve established workflows and OTA updater behavior while securing them. Maintain existing API contracts and user-facing flows unless the phase requires a narrowly scoped correction.
- No blind rewrites, broad refactors, opportunistic cleanup, or unrelated dependency upgrades.
- Inspect repository guidance and relevant code before editing. Follow existing project conventions and use the smallest coherent change.

## SAFETY, DATA, AND PRIVACY
- Never run tests against production or a destructive/shared database. Do not modify real patient, financial, payroll, inventory, or clinic data.
- Do not expose patient identifiers, financial records, secrets, tokens, or environment values in logs, fixtures, screenshots, or reports. Use synthetic fixtures and redact any unavoidable diagnostic output.
- Do not weaken authentication, authorization, validation, audit logging, or privacy controls to make a test pass.
- Validate permissions server-side for every protected read and mutation. Return only fields the caller is authorized to see; do not rely on the UI to hide sensitive data.
- Do not add secrets or credentials to source, tests, or documentation.

## DATABASE, TRANSACTIONS, AND IDEMPOTENCY
- Treat schema and persisted status values as contracts. Inspect constraints, migrations, and all readers/writers before changing them.
- Any schema change must have a forward migration and a documented, safe rollback strategy. Migrations must be repeatable where the project’s migration system expects that, preserve existing data, and avoid destructive defaults. Do not apply migrations to production or shared databases.
- Keep logically coupled writes atomic: invoice and line items, payment and invoice status, commission creation/reversal, lab-order invoice linkage, and inventory movement/state changes. Use the project’s transaction conventions; if atomicity cannot be provided, stop and report why.
- Make retryable operations idempotent. Prevent duplicate commissions, payments, inventory movements, or reversals on retries and concurrent requests. Prefer stable business keys/unique constraints or equivalent guarded writes; do not rely only on a prior read.
- Define and test behavior for repeated requests, concurrent transitions, and partial failure. Never silently “repair” inconsistent financial or inventory data without an approved, auditable policy.

## LOCALIZATION
- Follow the project’s locale and translation conventions. Add or update English and Arabic strings for every changed user-facing message and relevant API error.
- Preserve Arabic meaning, right-to-left layout, interpolation variables, pluralization, and formatting of dates/currency. Avoid hard-coded UI text in either language.
- Do not translate machine-readable identifiers, enum values, or API fields unless the existing contract explicitly requires it.

## TESTING AND ACCEPTANCE
- Every code fix requires focused regression tests that fail before the fix and pass after it. Add tests for authorization boundaries, expected allowed workflows, invalid input, retry/idempotency, and relevant failure paths.
- Use isolated test databases or mocks with synthetic data. Never use destructive or production DB tests. Do not claim a test passed unless it was run and its result was observed.
- Run the repository’s relevant checks for the phase, plus the established typecheck/test/build gates when feasible. Report skipped checks and reasons.
- Acceptance requires: the reproduced defect is fixed; adjacent authorized workflows still work; no unrelated behavior changed; security/privacy boundaries are tested; migration and rollback expectations are met if applicable; and all phase-specific criteria pass.

## GIT AND REPOSITORY HYGIENE
- Do not commit, push, merge, rebase, reset, stash, switch branches, or discard user changes.
- Begin by recording branch, HEAD, and working-tree status. Do not overwrite pre-existing user edits. Keep changes limited to the current phase.
- Do not create or modify generated audit artifacts unless the phase explicitly calls for them.
- At the end, inspect the diff and report changed files. Leave all changes uncommitted.

## STOP CONDITIONS
- Stop before implementing a behavior that depends on an unresolved owner decision, including commission basis/attribution, discount allocation, partial-payment accrual, overdue automation, inventory restoration policy, or patient-profile navigation.
- Stop if the current code/schema contradicts the transcript in a way that changes scope, if a safe migration/rollback cannot be designed, if transaction guarantees are unavailable, or if the fix would alter a workflow outside the phase.
- When stopping, do not guess or implement a temporary policy. Report the evidence, impact, options, and the exact owner decision needed. Continue only with independent work that does not depend on that decision.

## REQUIRED REPORT FORMAT
1. Phase and outcome: COMPLETE or BLOCKED.
2. Verified audit claims: CONFIRMED / NOT REPRODUCED / NEEDS OWNER DECISION, with file/API evidence.
3. Changes made and why; changed files.
4. Tests/checks run and exact outcomes; skipped checks and reasons.
5. Security/privacy and workflow regression coverage.
6. Migration and rollback plan, or “not applicable.”
7. Remaining risks, owner decisions, and next phase boundary.
