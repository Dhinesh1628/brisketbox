/**
 * Fresh start: takes every order, every customer account and the records that hang off them out of
 * the shop. Nothing is thrown away: each record is first copied into an archive collection in the
 * same database (archive_<time>__<collection>) and only the copied records are removed.
 * Products, stock, coupons, festival days, cold boxes and admin / butcher / rider accounts stay;
 * staff counters go back to zero and cold boxes become available.
 */
import mongoose from 'mongoose';
import { CashDeposit } from '../models/CashDeposit.js';
import { Contact } from '../models/Contact.js';
import { TicketPhoto } from '../models/TicketPhoto.js';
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

const EMPTIED = [Order, PaymentEvent, Refund, CouponUsage, WalletLedger, CashDeposit, PayoutRequest, GroupOrder, PackPhoto, Contact, TicketPhoto, OtpCode, PasswordReset];
const BATCH = 500;

/** What a fresh start would take out of the shop right now. */
export async function freshStartCounts() {
  return {
    orders: await Order.collection.countDocuments(),
    paidOrders: await Order.collection.countDocuments({ paymentStatus: 'PAID' }),
    customers: await User.collection.countDocuments({ role: 'customer' })
  };
}

/** Copies matching records into the archive. Returns their ids; throws if any copy is missing. */
async function archive(model, filter, prefix) {
  const docs = await model.collection.find(filter).toArray();
  if (!docs.length) return [];
  const target = mongoose.connection.db.collection(`${prefix}__${model.collection.collectionName}`);
  for (let i = 0; i < docs.length; i += BATCH) await target.insertMany(docs.slice(i, i + BATCH));
  const ids = docs.map(d => d._id);
  if (await target.countDocuments({ _id: { $in: ids } }) !== ids.length) {
    throw new Error(`Could not archive ${model.collection.collectionName}; nothing more was removed.`);
  }
  return ids;
}

const moveOut = async (model, filter, prefix) => {
  const ids = await archive(model, filter, prefix);
  if (ids.length) await model.collection.deleteMany({ _id: { $in: ids } });
  return ids.length;
};

export async function runFreshStart(now = new Date()) {
  const prefix = `archive_${now.toISOString().replace(/\D/g, '')}`;
  const customerIds = (await User.collection.find({ role: 'customer' }, { projection: { id: 1 } }).toArray()).map(u => u.id);

  // Staff, cold boxes and slots are changed in place, so keep how they were.
  await archive(User, { role: { $ne: 'customer' } }, `${prefix}_before`);
  await archive(Cooler, {}, `${prefix}_before`);
  await archive(DeliverySlot, {}, `${prefix}_before`);

  const removed = { orders: 0, customers: 0 };
  for (const model of EMPTIED) {
    const count = await moveOut(model, {}, prefix);
    if (model === Order) removed.orders = count;
  }
  const ofCustomers = { userId: { $in: customerIds } };
  await moveOut(UserDocument, ofCustomers, prefix);
  await moveOut(PushSubscription, ofCustomers, prefix);
  removed.customers = await moveOut(User, { role: 'customer', id: { $in: customerIds } }, prefix);

  await User.collection.updateMany({ role: { $ne: 'customer' } }, {
    $set: { walletBalance: 0, walletTransactions: [], cashInHand: 0, earningsToday: 0, deliveriesToday: 0, totalDeliveries: 0, activeCoolersCount: 0, rating: null, ratingCount: 0 }
  });
  await Cooler.collection.updateMany({}, { $set: { status: 'available', currentOrderId: null, currentUserId: null, currentUserName: null } });
  await DeliverySlot.collection.updateMany({}, { $set: { bookedCount: 0, confirmedCount: 0, holds: [] } });

  return { archive: prefix, removed };
}
