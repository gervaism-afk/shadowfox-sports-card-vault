# Vault disaster recovery

Production Vercel Cron requests /api/admin/recovery daily during the 05 UTC hour. Admin → System status shows the last verified recovery point and allows a retry. Investigate a failed run or a gap over 36 hours. After a timeout allow six minutes for the lock to expire. Do not share the service key or store credentials.

Format 2 protects 18 public data tables and six vault_internal tables in one consistent database read, plus a minimal account directory and a card-images manifest. The private tables are beta_settings, beta_invites, beta_reports, beta_mail, support_requests and incidents. Format 1 only guarantees the original 18 tables. Preserve the archive, corresponding Git revision and all referenced photo objects together. A shared photo can be needed by multiple archives.

Treat every archive as confidential. It contains personal data and invitation codes. Passwords, sessions, unsynced changes, provider credentials including beta_sender, job locks and I/O samples are excluded. Maintain separate access to the hosting accounts and secret manager. Reconfigure integrations after recovery. Review the export and requiredTables on schema changes. The storage guard is 940 MB. Retention is 30 days with a minimum of seven successful snapshots. Check transfer limits before a full drill.

## Recovery drill

Use a trusted isolated machine and a clean checkout with locked development dependencies and Sharp. Provide only the private store credential through secure process configuration. Keep all application and database credentials unset. Run from the repository root with the UTC snapshot date.

```sh
node node_modules/tsx/dist/cli.mjs scripts/drill-check.ts YYYY-MM-DD
```

The drill uses in-memory PostgreSQL and local Auth and Storage stand-ins. It imports the rows with constraints, compares all typed fields, checks account visibility and cross-account updates, verifies current photo links and downloads, hashes and decodes every photo. Require the final VERIFIED count to match the manifest. The optional --rows-only switch skips photo downloads and cannot certify the files. Never use a failed drill as authorization to switch production. Keep the last working environment and try an earlier verified point if needed.

## Emergency extraction

On an isolated encrypted workstation, install the locked dependencies including dev dependencies. Supply BLOB_READ_WRITE_TOKEN from the private store through a secure environment. Use a fresh directory outside the repository. Run `node node_modules/tsx/dist/cli.mjs scripts/recover-vault.ts YYYY-MM-DD PRIVATE_DIRECTORY`. This downloads a full copy and consumes transfer quota. The script checks the archive digest, stages table rows in temporary Postgres, checks counts and extracts every photo by hashed key. Require VERIFIED.txt. Protect downloaded personal data and remove temporary copies after the drill.

## Rebuild after loss

1. Stop writes and backup schedules. Preserve the last good store. Choose a verified point before the incident.
2. In a separate clean Supabase project reconstruct the schema from the recorded Git commit, supabase/schema.sql and applicable migrations. Reconcile provider and extension settings. Keep signups, scheduled tasks and outbound messages disabled during validation.
3. Decompress archive.json.gz. Use database.accounts to reconcile verified identities. Preserve original IDs where possible or map all foreign keys and owner paths to replacement accounts. Require password resets and manually verify administrator roles before enabling sign-in.
4. Load database.tables into staging first. Resolve profile trigger conflicts, generated fields and parent keys before dependent rows. Prevent history and cleanup triggers from duplicating events. Review pending deletion jobs before enabling them. Never restore active sessions from device metadata.
5. Use key(photo) in lib/vault-recovery.ts to match each database.photos entry to its extracted file. Upload to the private card-images bucket under the original name and MIME type with any necessary owner remapping. Update old project references in cards, history and recovery records.
6. Compare counts, validate owner isolation with two accounts, open photos, check Tim Horton quantities and hidden subsets and confirm backups resume. Switch production only after independent approval. Preserve the original environment for rollback.

### Rebuild checkpoints

- Record the last safe UTC time, affected features and selected snapshot. Changes after the snapshot require reconciliation. If only one account is affected, prefer selective recovery.
- Include profiles.full_name. Restore auth identities before profiles, binders and cards before binder_cards, and beta_invites before beta_mail. Restrict trigger suppression to the isolated import. Commit deferred invitation references before re-enabling triggers. Keep foreign keys and row-level policies in place.
- Keep registration closed during recovery. Reconcile redeemed and revoked codes against post-snapshot activity. Revoke uncertain outstanding invitations before reopening. Do not resend historical mail or replay support alerts. Review restored retention deadlines and resolved incidents.
- Before cutover, test password reset, sign-in, private photo access, an offline save and second-device sync using controlled accounts. Confirm the health check returns VAULT_OK and a fresh backup succeeds. If checks fail, keep traffic on the original environment when safe or remain in maintenance mode. Preserve both copies and reconcile any intervening writes before rolling back.
