/**
 * Database backup and restore.
 * The admin page reads the database in small pages and saves them as one file on the admin's device.
 * Password hashes, sign-in codes, reset codes and push keys are left out of the file.
 * Restoring only adds records that are missing; it never overwrites or deletes anything.
 */
import mongoose from 'mongoose';

const { EJSON } = mongoose.mongo.BSON;

const SKIPPED = /(^system\.|otpcodes$|passwordresets$|pushsubscriptions$)/;
const PAGE_BYTES = 3_000_000; // stays under the hosting limit for one response
const PAGE_DOCS = 500;

const db = () => mongoose.connection.db;

export async function backupCollections() {
  const names = (await db().listCollections({}, { nameOnly: true }).toArray())
    .map(c => c.name)
    .filter(name => !SKIPPED.test(name))
    .sort();
  return Promise.all(names.map(async name => ({ name, count: await db().collection(name).countDocuments() })));
}

/** One page of a collection as Extended JSON text, so dates and ids survive the round trip. Null if unknown. */
export async function backupPage(name, skip = 0) {
  if (!(await backupCollections()).some(c => c.name === name)) return null;
  const options = name.endsWith('users') ? { projection: { password: 0 } } : {};
  const cursor = db().collection(name).find({}, options).sort({ _id: 1 }).skip(skip).limit(PAGE_DOCS);
  const docs = [];
  let bytes = 0;
  let full = false;
  for await (const doc of cursor) {
    const text = EJSON.stringify(doc, { relaxed: false });
    bytes += Buffer.byteLength(text);
    if (docs.length && bytes > PAGE_BYTES) { full = true; break; }
    docs.push(text);
  }
  const more = full || docs.length === PAGE_DOCS;
  return `{"docs":[${docs.join(',')}],"next":${more ? skip + docs.length : null}}`;
}

/** Adds the file's missing records. With write=false it only counts what would be added. */
export async function restoreBackup(fileText, { write = false } = {}) {
  const file = EJSON.parse(fileText, { relaxed: true });
  if (file?.app !== 'brisketbox' || !file.collections) throw new Error('This is not a BrisketBox backup file.');
  const report = {};
  for (const [name, docs] of Object.entries(file.collections)) {
    if (SKIPPED.test(name) || !docs.length) continue;
    const collection = db().collection(name);
    const present = new Set((await collection.find({ _id: { $in: docs.map(d => d._id) } }, { projection: { _id: 1 } }).toArray()).map(d => String(d._id)));
    const missing = docs.filter(d => !present.has(String(d._id)));
    let added = 0;
    let refused = 0;
    if (write) {
      for (const doc of missing) {
        try {
          await collection.insertOne(doc);
          added++;
        } catch (err) {
          if (err.code !== 11000) throw err; // another record already uses the same email, phone or number
          refused++;
        }
      }
    }
    report[name] = { inFile: docs.length, alreadyThere: present.size, missing: missing.length, added, refused };
  }
  return report;
}
