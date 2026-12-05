/**
 * Puts missing records from an admin backup file back into the database. Never overwrites or deletes.
 *
 * Look first (changes nothing):  node --env-file=.env backend/scripts/restoreBackup.js <backup file>
 * Add the missing records:       node --env-file=.env backend/scripts/restoreBackup.js <backup file> --write
 *
 * Passwords are not in backup files. After restoring accounts, reset the admin password with
 * backend/scripts/createAdmin.js, then reset other people's passwords from the admin page.
 */
import dns from 'node:dns';
import fs from 'node:fs';
import mongoose from 'mongoose';
import { restoreBackup } from '../services/databaseBackup.js';

const file = process.argv[2];
const write = process.argv.includes('--write');

try {
  if (!file || !process.env.MONGODB_URI) throw new Error('Usage: node --env-file=.env backend/scripts/restoreBackup.js <backup file> [--write]');
  const text = fs.readFileSync(file, 'utf8');
  try { dns.setServers(['8.8.8.8', '1.1.1.1']); } catch { /* keep the system resolvers */ }
  await mongoose.connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 15000, autoIndex: false, autoCreate: false });
  console.log(`Database: ${mongoose.connection.name}`);
  console.table(await restoreBackup(text, { write }));
  console.log(write ? 'Done.' : 'Nothing was changed. Run again with --write to add the missing records.');
} catch (err) {
  console.error('Failed:', err.message);
  process.exitCode = 1;
} finally {
  await mongoose.disconnect().catch(() => {});
}
