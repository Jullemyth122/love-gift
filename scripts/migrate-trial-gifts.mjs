// Run `node scripts/migrate-trial-gifts.mjs` to preview, then add --apply to update both Firebase stores.
// Uses the existing server credentials; never prints gift contents or credentials.
import nextEnv from '@next/env';
import { migrateTrialGifts } from '../lib/server/trial-migration.ts';

nextEnv.loadEnvConfig(process.cwd());
try {
  if (process.argv.slice(2).some(arg => arg !== '--apply')) throw new Error('Only --apply is supported. Omit it for a dry run.');
  console.log(JSON.stringify(await migrateTrialGifts(process.argv.includes('--apply')), null, 2));
} catch (error) {
  console.error(error instanceof Error ? error.message : 'Migration failed.');
  process.exitCode = 1;
}
