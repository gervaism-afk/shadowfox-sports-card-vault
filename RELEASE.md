# ShadowFox v2.0.0 Professional Edition

Released December 4, 2026. Production: https://shadowfox-sports-card-vault.vercel.app/

## Supported functionality

| Area | Release behavior |
| --- | --- |
| Scanning | Front/back AI identification through configured OpenRouter; editable suggestions and uncertainties; local OCR fallback; cropping; consecutive scan/save/reset. |
| Collection | Card and photo management, atomic duplicate quantities, filters, bulk changes, binders, want list, set completion, paginated exports and backup/restore. |
| Pricing | Saved-card completed-sale lookup through Apify, conservative identity/grade matching, exclusion review, selected-sale CAD medians with evidence; manual research fallback. |
| Portfolio | Current valuation, pricing coverage and allocations; private daily observed snapshots, comparisons and CSV history. |
| Admin | Authorized users/collections dashboard, search/pagination, content/catalogue/system tools, account safeguards and activity history. |
| Seller | Purchase/sale ledger, known-cost profit, CSV, listing drafts, lot prices, fees and shipping calculations. |
| Grading | Saved grader/grade fields, grade-aware comparables, submission expenses, break-even and grade-specific resale scenarios. |

## Verification evidence

- 73 unit tests; 25 database security groups; 50 distinct browser scenarios passed across the full suite and focused reruns. Browser fixtures cover isolated destructive cases without touching customer records.
- TypeScript, optimized Next.js production build and dependency audit passed; audit returned zero known vulnerabilities.
- Authenticated production: collection and admin data loaded; system checks confirmed database and image storage; portfolio capture, reload and CSV download worked.
- Live OpenRouter identification read synthetic front/back card photos and surfaced uncertainty. A disposable card was saved through consecutive scanning, reopened with uploaded photos, edited to CAD 1.23 and reloaded successfully.
- A disposable financial record was created, edited from purchase to sale, and reloaded: CAD 5.00 sale less CAD 0.50 selling costs produced CAD 4.50 proceeds and CAD 2.00 profit against CAD 2.50 cost.
- Two actual Apify lookups completed. No trustworthy exact comparables were available for those cards; hidden offers, pick-list listings, wrong variants and autograph mismatches were excluded. The selected-comparable success path passed browser fixtures; no live matching sale was fabricated to exercise it.
- Seller and grading calculators returned the expected net proceeds, grading break-even and gain-versus-raw figures in production.
- Disposable records and their photos were removed. Original database counts returned to 299 card entries / 300 copies, five profiles and zero financial records. The real portfolio snapshot remains; existing customer records were not edited.
- No browser errors or Vercel error/fatal runtime logs were observed during these checks.

## Operating limits

- Automatic pricing requires a saved card, suitable public sales and provider availability. The existing allowance is 50 new lookups per UTC month across the app; results cache for 24 hours. Pricing is reviewed research and does not silently overwrite values.
- Snapshot history starts with explicit observations. It does not reconstruct earlier prices or run unattended daily valuation. Inventory changes affect comparisons; they are not investment returns. Export history separately from collection backup.
- AI suggestions require collector review. Identification is not authentication, condition grading or a guaranteed catalogue match. No physical camera hardware certification is implied by browser testing.
- Seller tools prepare drafts and track records; they do not post listings or execute payments. Grading tools model costs and possible proceeds; they do not assign guaranteed grades or submit cards to grading companies.
- Existing public image URLs remain public. Existing password-protection and database-helper advisories are documented in the release report; unrelated security settings were preserved.

Release acceptance is based on these working flows and stated limits, not the version label alone.
