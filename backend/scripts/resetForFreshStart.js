/**
 * Fresh start: removes every order, every customer account and the records that hang off them.
 * Products, stock, coupons, special days, cold boxes and admin / butcher / rider accounts are kept
 * (their counters go back to zero and every cold box becomes available).
 *
 * Look first (changes nothing):   node --env-file=.env backend/scripts/resetForFreshStart.js
 * Back up, then delete:           node --env-file=.env backend/scripts/resetForFreshStart.js --delete
 */
import dns from 'node:dns';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import mongoose from 'mongoose';
import { CashDeposit } from '../models/CashDeposit.js';
import { Contact } from '../models/Contact.js';
import { Cooler } from '../models/Cooler.js';
import { CouponUsage } from '../models/CouponUsage.js';
import { DeliverySlot } from '../models/DeliverySlot.js';
import { GroupOrder } from '../models/GroupOrder.js';
import { Order } from '../models/Order.js';
import { OtpCode } from '../models/OtpCode.js';
import { PackPhoto } from '../models/PackPhoto.js';
import { PasswordReset } from '../models/PasswordReset.js';
import { PaymentEvent } from '../models/PaymentEvent.js';
import { PayoutRequest } from '../models/PayoutRequest.js';
import { PushSubscription } from '../models/PushSubscription.js';
import { Refund } from '../models/Refund.js';
import { User } from '../models/User.js';
import { UserDocument } from '../models/UserDocument.js';
import { WalletLedger } from '../models/WalletLedger.js';

const EMPTIED = [Order, PaymentEvent, Refund, CouponUsage, WalletLedger, CashDeposit, PayoutRequest, GroupOrder, PackPhoto, Contact, OtpCode, PasswordReset];

/** Counts what the reset would remove. */
export async function plan() {
  const customers = await User.collection.find({ role: 'customer' }, { projection: { id: 1 } }).toArray();
  const rows = {};
  for (const model of EMPTIED) rows[model.modelName] = await model.collection.countDocuments();
  rows['Customer accounts'] = customers.length;
  rows['Staff accounts kept'] = await User.collection.countDocuments({ role: { $ne: 'customer' } });
  return { rows, customerIds: customers.map(c => c.id) };
}

/** Writes everything the reset touches to one file, then deletes. Nothing is deleted if the backup fails. */
export async function reset(backupFile) {
  const { customerIds } = await plan();
  const ofCustomers = { userId: { $in: customerIds } };
  const backup = {};
  for (const model of [...EMPTIED, User, UserDocument, PushSubscription, Cooler, DeliverySlot]) {
    backup[model.collection.collectionName] = await model.collection.find({}).toArray();
  }
  fs.mkdirSync(path.dirname(backupFile), { recursive: true });
  fs.writeFileSync(backupFile, mongoose.mongo.BSON.EJSON.stringify(backup), { flag: 'wx' });

  for (const model of EMPTIED) await model.collection.deleteMany({});
  await UserDocument.collection.deleteMany(ofCustomers);
  await PushSubscription.collection.deleteMany(ofCustomers);
  await User.collection.deleteMany({ role: 'customer' });
  await User.collection.updateMany({}, {
    $set: { walletBalance: 0, walletTransactions: [], cashInHand: 0, earningsToday: 0, deliveriesToday: 0, totalDeliveries: 0, activeCoolersCount: 0, rating: null, ratingCount: 0 }
  });
  await Cooler.collection.updateMany({}, { $set: { status: 'available', currentOrderId: null, currentUserId: null, currentUserName: null } });
  await DeliverySlot.collection.updateMany({}, { $set: { bookedCount: 0, confirmedCount: 0, holds: [] } });
}

async function main() {
  if (!process.env.MONGODB_URI) throw new Error('MONGODB_URI is not set. Run with: node --env-file=.env backend/scripts/resetForFreshStart.js');
  try { dns.setServers(['8.8.8.8', '1.1.1.1']); } catch { /* keep the system resolvers */ }
  // A direct connection: this must fail loudly rather than fall back to any local data.
  await mongoose.connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 15000, autoIndex: false, autoCreate: false });
  console.log(`Database: ${mongoose.connection.name}`);
  console.table((await plan()).rows);
  if (!process.argv.includes('--delete')) {
    console.log('Nothing was changed. Run again with --delete to back up and remove these.');
  } else {
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    const file = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'backups', `fresh-start-${stamp}.json`);
    await reset(file);
    console.log(`Backup saved to ${file}`);
    console.table((await plan()).rows);
    console.log('Done. The backup holds customer details: keep it private, and delete it when you no longer need it.');
  }
  await mongoose.disconnect();
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch(async err => {
    console.error('Failed:', err.message);
    await mongoose.disconnect().catch(() => {});
    process.exit(1);
  });
}
