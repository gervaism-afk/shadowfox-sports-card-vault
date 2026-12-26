# Vault disaster recovery

Production Vercel Cron requests /api/admin/recovery daily during the 05 UTC hour. Admin → System status shows the last verified recovery point and allows a retry. Investigate a failed run or a gap over 36 hours. After a timeout allow six minutes for the lock to expire. Do not share the service key or store credentials.

Each private shadowfox-production-backups snapshot contains all 18 application tables at one consistent database read, a minimal account directory, and a manifest for card-images. The archive preserves source JSON, project URL and deployed commit. This is an application data backup. It excludes passwords, authentication sessions, infrastructure secrets, provider settings and unsynced local edits. Review the export function and requiredTables on schema changes. New copies are read back and hashed. Unchanged versions are checked against the previous manifest and storage inventory. The job stops at a 940 MB budget. Monitor monthly provider quotas separately. Keep 30 days and a minimum of seven completed snapshots when available. Delete old photos only after all retained manifests release them.

## Recovery drill

On an isolated encrypted workstation, install the locked dependencies including dev dependencies. Supply BLOB_READ_WRITE_TOKEN from the private store through a secure environment. Use a fresh directory outside the repository. Run `node node_modules/tsx/dist/cli.mjs scripts/recover-vault.ts YYYY-MM-DD PRIVATE_DIRECTORY`. This downloads a full copy and consumes transfer quota. The script checks the archive digest, stages table rows in temporary Postgres, checks counts and extracts every photo by hashed key. Require VERIFIED.txt. Protect downloaded personal data and remove temporary copies after the drill.

## Rebuild after loss

1. Stop writes and backup schedules. Preserve the last good store. Choose a verified point before the incident.
2. In a separate clean Supabase project reconstruct the schema from the recorded Git commit, supabase/schema.sql and applicable migrations. Reconcile provider and extension settings. Keep signups, scheduled tasks and outbound messages disabled during validation.
3. Decompress archive.json.gz. Use database.accounts to reconcile verified identities. Preserve original IDs where possible or map all foreign keys and owner paths to replacement accounts. Require password resets and manually verify administrator roles before enabling sign-in.
4. Load database.tables into staging first. Resolve profile trigger conflicts, generated fields and parent keys before dependent rows. Prevent history and cleanup triggers from duplicating events. Review pending deletion jobs before enabling them. Never restore active sessions from device metadata.
5. Use key(photo) in lib/vault-recovery.ts to match each database.photos entry to its extracted file. Upload to the private card-images bucket under the original name and MIME type with any necessary owner remapping. Update old project references in cards, history and recovery records.
6. Compare counts, validate owner isolation with two accounts, open photos, check Tim Horton quantities and hidden subsets and confirm backups resume. Switch production only after independent approval. Preserve the original environment for rollback.
