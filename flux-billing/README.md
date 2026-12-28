# Flux AI usage policy · 2026-12-21

1 Flux Token = USD 0.001. A paid provider attempt costs `0` when unbilled,
otherwise `max(1, provider_nanos / 1_000_000)` Tokens. Larger charges retain
fractional Tokens: $0.0004 → 1 FT; $0.0014 → 1.4 FT. Integer nanodollars retain
provider costs before applying that minimum. Retired flat fees never debit money.

## Coverage

- Nutrition: scans, Dr. Flux chat, plans and rework, training import and calorie
  estimates, food edits/refinement, explicit meal generation and “Another”.
- Career: project/skill analysis, preparation and practice review, job/resume and
  outreach generation, research, live code helpers and podcast audio.
- Finance: authenticated Gemini analysis and Google Search tools.
- Scribe: audio transcription, minutes and questions; shared account plus its
  existing access allow-list remains mandatory.
- Path: both Google and Anthropic user requests require a verified shared Flux
  account, budget and consent; existing activation rules continue to apply.
- Trends: research/OCR proxy the verified cookie to Nutrition's metered gateway.
- Bubble / scheduled Trends generation: receipts are platform-paid, with no
  arbitrary user's wallet charged. Glow's local effects and Portfolio's local
  animation do not call paid models, so no AI allowance is deducted.

Local features, bundled food assets, saved recipes, deterministic USDA lookup,
browser alerts and calendar export are free.

## Accounting and security

Each provider attempt reserves budget atomically before generation. An idempotent
UUID receipt is settled before application JSON parsing; paid malformed answers,
fallback attempts and retries count independently. SDK hidden retries are disabled.
Google countTokens is free; content and framing are counted without unsupported
Developer API fields. Output is bounded to the available budget.

Provider usage is rated at versioned published rates, including cached input,
thinking, audio and known search pricing. These are not claimed to be a final
provider invoice: discounts, free shared tool allowances and invoice corrections
require reconciliation. Raw provider cost and the minimum-adjusted debit remain
separate. Existing USD wallets keep their USD budget; previously unconverted
allocations keep their Token count. No retroactive minimum charges.

Google HTTP 4xx/5xx, blocked prompts and other unbilled responses release their
reservation. SAFETY and non-standard stops follow Google's billing FAQ; stopped
streams use billable delivered usage. Missing/ambiguous metadata stays pending
instead of fabricating a free call or an exact bill. Admin reconciliation applies
invoice deltas once; replaying an older reference cannot undo a later adjustment.

Browser roles have no ledger/function permissions. Users cannot supply billed
user IDs or fees. Signed HttpOnly cookies identify users, mutations reject foreign
Origins/cross-site browser requests, model/config/output allow-lists protect
provider credentials, and reservations impose shared daily/pending request limits.
Stale profile saves cannot restore spent balance. API keys remain server-only.
These controls reduce abuse; provider-side project spend caps, monitoring and
key rotation remain necessary operational controls.

## Rollout dependency — not yet applied to production

Apply `supabase/migrations/20261221_ai_usage_policy.sql` **once in the shared Flux
account database before publishing any application server**. It is standalone,
additive and repeatable, and supersedes 20261203's historical policy. Do not apply
the old migration after it. Snapshot wallets/users and verify the SQL tests first.
Only authorized administrators should run migrations or supply service credentials.

Nutrition/Career/Finance need the shared database's service-role credential (or
their existing verified JWT signing secret). Scribe also needs shared billing
credentials. Path must explicitly configure `FLUX_BILLING_SUPABASE_URL` and
`FLUX_BILLING_SERVICE_ROLE_KEY` for the **shared account database**, not its separate
chart database. Trends uses Nutrition's gateway; deploy Nutrition first. No keys
belong in VITE_/NEXT_PUBLIC_ variables. Missing billing configuration fails closed
for paid AI while browsing and authentication stay available.

Existing and new users must explicitly accept policy version 2026-12-21 before
paid generation. Accepting does not automatically repeat a prior paid action.
Usage and reservations are available in Settings. Reconcile unknown receipts
through Nutrition's existing admin-only billing endpoints using an auditable
invoice reference; there is no invented automatic invoice settlement.

## References

- https://aistudio.google.com/docs/pricing
- https://aistudio.google.com/docs/billing#am-i-charged-for-failed-requests
- https://platform.claude.com/docs/en/about-claude/pricing
