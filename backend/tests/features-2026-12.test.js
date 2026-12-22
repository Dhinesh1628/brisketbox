// Tests for the six December 2026 features: honest-weight receipt, freshness passport, pack photo,
// recipe to cart, festival / pre-booking days, and apartment group orders.
import { describe, it, before, after } from 'node:test';
import { STARTER_CATALOG, STARTER_PHOTO_IDS } from '../data/starterCatalog.js';
import fs from 'node:fs';
import assert from 'node:assert/strict';
import jwt from 'jsonwebtoken';
import { db } from '../db.js';

process.env.NODE_ENV = 'test'; // disables the server's background timers so the process can exit
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test_jwt_secret_features_suite_32bytes_long_x!';
process.env.RAZORPAY_WEBHOOK_SECRET = process.env.RAZORPAY_WEBHOOK_SECRET || 'test_webhook_secret_key_12345';
process.env.RAZORPAY_KEY_ID = process.env.RAZORPAY_KEY_ID || 'rzp_test_placeholder';
process.env.RAZORPAY_KEY_SECRET = process.env.RAZORPAY_KEY_SECRET || 'test_secret_placeholder';

let server;
let baseUrl;
const JWT_SECRET = process.env.JWT_SECRET;

const request = async (path, options = {}) => {
  const res = await fetch(`${baseUrl}${path}`, {
    method: options.method || 'GET',
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    body: options.body ? JSON.stringify(options.body) : undefined,
    signal: AbortSignal.timeout(10000)
  });
  const type = res.headers.get('content-type') || '';
  let data = null;
  if (type.includes('application/json')) data = await res.json().catch(() => null);
  else data = Buffer.from(await res.arrayBuffer());
  return { status: res.status, data, type };
};
const auth = (u) => ({ Authorization: `Bearer ${jwt.sign({ id: u.id, email: u.email, role: u.role }, JWT_SECRET, { expiresIn: '1h' })}` });

// 1x1 PNG
const PNG_B64 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

describe('December 2026 features', () => {
  const run = Date.now().toString(36);
  const users = {
    customer: { id: `ft_cust_${run}`, name: 'Asha Rao', email: `ft.cust.${run}@example.com`, role: 'customer', phone: '+919811100011', city: 'Bengaluru' },
    neighbour: { id: `ft_nb_${run}`, name: 'Ravi Kumar', email: `ft.nb.${run}@example.com`, role: 'customer', phone: '+919822200022', city: 'Bengaluru' },
    shopA: { id: `ft_partA_${run}`, shopId: `ft_shopA_${run}`, shopName: 'Fresh Cuts Indiranagar', name: 'Imran Shaikh', email: `ft.a.${run}@example.com`, role: 'partner', approvalStatus: 'approved' },
    shopB: { id: `ft_partB_${run}`, shopId: `ft_shopB_${run}`, shopName: 'Shop B', name: 'Owner B', email: `ft.b.${run}@example.com`, role: 'partner', approvalStatus: 'approved' },
    rider: { id: `ft_rider_${run}`, name: 'Feature Rider', email: `ft.rider.${run}@example.com`, role: 'rider', approvalStatus: 'approved', isOnline: true },
    admin: { id: `ft_admin_${run}`, name: 'Admin', email: `ft.admin.${run}@example.com`, role: 'admin' }
  };
  const address = (pincode) => ({ fullName: 'Test', email: 't@example.com', phone: '9811100011', flatNo: '4B', building: 'Prestige Lakeside', street: '1st Main', city: 'Bengaluru', state: 'Karnataka', pincode });
  let hidden = [];
  let cheapProduct;

  before(async () => {
    const app = (await import('../server.js')).default;
    await new Promise(resolve => { server = app.listen(0, () => { baseUrl = `http://127.0.0.1:${server.address().port}`; resolve(); }); });
    Object.values(users).forEach(u => db.insert('users', u));
    hidden = db.get('users').filter(u => (u.role === 'partner' || u.role === 'rider') && u.approvalStatus === 'approved' && !Object.values(users).some(x => x.id === u.id));
    hidden.forEach(u => db.update('users', u.id, { approvalStatus: 'hidden_for_test' }));
    cheapProduct = db.get('products').filter(p => (p.stock ?? 0) > 5 && p.price < 499 && !/egg/i.test(p.unit || '')).sort((a, b) => a.price - b.price)[0];
    assert.ok(cheapProduct, 'a cheap in-stock product exists');
  });

  after(async () => {
    hidden.forEach(u => db.update('users', u.id, { approvalStatus: 'approved' }));
    db.get('orders').filter(o => String(o.id).includes(run) || [users.customer.id, users.neighbour.id].includes(o.userId)).map(o => o.id).forEach(id => db.delete('orders', id));
    (db.get('groupOrders') || []).filter(g => [users.customer.id, users.neighbour.id].includes(g.organiserId)).forEach(g => db.delete('groupOrders', g.id));
    (db.get('packPhotos') || []).filter(p => String(p.orderId).includes(run)).forEach(p => db.delete('packPhotos', p.id));
    Object.values(users).forEach(u => db.delete('users', u.id));
    if (server) await new Promise(r => server.close(r));
  });

  const insertOrder = (suffix, extra = {}) => {
    const id = `ft_order_${suffix}_${run}`;
    db.insert('orders', {
      id, orderNumber: `BB-FT-${suffix}-${run}`, userId: users.customer.id, customerName: users.customer.name,
      customerPhone: users.customer.phone, customerEmail: users.customer.email, deliveryAddress: '4B Prestige Lakeside',
      partnerId: users.shopA.shopId, partnerName: users.shopA.shopName, partnerAssignedAt: new Date().toISOString(),
      orderStatus: 'CONFIRMED', lifecycleStatus: 'CONFIRMED', status: 'Confirmed',
      paymentMethod: 'Cash on Delivery (Pay at Doorstep)', paymentStatus: 'PENDING', deliveryPin: '4321', pickupCode: '1234',
      items: [
        { productId: 'prod_1', name: 'Surmai Steaks', price: 600, quantity: 1, netWeight: '500g', unit: '500g' },
        { productId: 'prod_4', name: 'Mutton Curry Cut', price: 1000, quantity: 1, netWeight: '1kg', unit: '1kg' }
      ],
      subtotal: 1600, total: 1600, totalAmount: 1600, createdAt: new Date().toISOString(), tempLog: [], ...extra
    });
    return id;
  };

  describe('Honest weight, passport and pack photo', () => {
    let orderId;
    let passportToken;

    it('records ordered vs packed weight, refunds the short line, and issues a passport', async () => {
      orderId = insertOrder('pack');
      const accept = await request(`/api/partner/orders/${orderId}/status`, { method: 'PATCH', headers: auth(users.shopA), body: { status: 'Preparing Cut', lifecycleStatus: 'PREPARING' } });
      assert.equal(accept.status, 200, JSON.stringify(accept.data));
      assert.ok(db.findById('orders', orderId).lifecycleTimestamps.preparingAt, 'cutting start time recorded');

      const temp = await request(`/api/orders/${orderId}/temperature`, { method: 'POST', headers: auth(users.shopA), body: { temp: 2.1, source: 'STAFF_CHECK' } });
      assert.equal(temp.status, 200);
      assert.ok(temp.data.recordedEntry.at, 'reading has an ISO timestamp');
      assert.match(temp.data.recordedEntry.time, /^\d{2}:\d{2}$/);

      const pack = await request(`/api/partner/orders/${orderId}/status`, {
        method: 'PATCH', headers: auth(users.shopA),
        body: {
          status: 'Cold Box Packed', lifecycleStatus: 'READY_FOR_PICKUP', weighedWeight: '500g', batchLotId: 'LOT-1', coolerId: 'BOX-1',
          itemPrepList: [{ productId: 'prod_1', weighedGrams: 450 }, { productId: 'prod_4', weighedGrams: 1010 }]
        }
      });
      assert.equal(pack.status, 200, JSON.stringify(pack.data));
      const order = db.findById('orders', orderId);
      assert.equal(order.weighedWeight, 500, 'stored as grams (a "500g" string broke MongoDB)');
      const [surmai, mutton] = order.weightReport.items;
      assert.equal(surmai.status, 'under');
      assert.equal(surmai.orderedGrams, 500);
      assert.equal(surmai.packedGrams, 450);
      assert.equal(surmai.refund, 60); // 600 x 50/500
      assert.equal(mutton.status, 'full');
      assert.equal(order.weightReport.allFull, false);
      assert.equal(order.weightReport.totalRefund, order.weightAdjustment.amount);
      assert.match(order.passportToken, /^[A-Za-z0-9_-]{12}$/);
      passportToken = order.passportToken;
    });

    it('serves the public passport without any personal data', async () => {
      const res = await request(`/api/passport/${passportToken}`);
      assert.equal(res.status, 200);
      const p = res.data;
      assert.equal(p.shop.name, users.shopA.shopName);
      assert.equal(p.shop.butcher, 'Imran');
      assert.equal(p.batchLotId, 'LOT-1');
      assert.equal(p.items[0].packedGrams, 450);
      assert.equal(p.items[0].weightStatus, 'under');
      assert.equal(p.weight.allFull, false);
      assert.equal(p.coldChain.count, 1);
      assert.equal(p.coldChain.allSafe, true);
      assert.ok(p.timeline.packedAt && p.timeline.cuttingStartedAt);
      assert.deepEqual(p.shop.record, { orders: 1, fullWeightPercent: 0 });
      const json = JSON.stringify(p);
      for (const secret of [users.customer.name, users.customer.phone, users.customer.email, '4321', '1234', 'Prestige', users.customer.id]) {
        assert.ok(!json.includes(secret), `passport must not contain ${secret}`);
      }
      assert.equal((await request('/api/passport/not-a-token')).status, 404);
      assert.equal((await request('/api/passport/AAAAAAAAAAAA')).status, 404);
    });

    it('takes a pack photo from the shop preparing the order only, and serves it', async () => {
      const other = await request(`/api/partner/orders/${orderId}/pack-photo`, { method: 'POST', headers: auth(users.shopB), body: { image: `data:image/png;base64,${PNG_B64}` } });
      assert.equal(other.status, 403);
      const bad = await request(`/api/partner/orders/${orderId}/pack-photo`, { method: 'POST', headers: auth(users.shopA), body: { image: 'data:text/html;base64,PHNjcmlwdD4=' } });
      assert.equal(bad.status, 400);
      const cust = await request(`/api/partner/orders/${orderId}/pack-photo`, { method: 'POST', headers: auth(users.customer), body: { image: `data:image/png;base64,${PNG_B64}` } });
      assert.equal(cust.status, 403);

      const ok = await request(`/api/partner/orders/${orderId}/pack-photo`, { method: 'POST', headers: auth(users.shopA), body: { image: `data:image/png;base64,${PNG_B64}` } });
      assert.equal(ok.status, 201, JSON.stringify(ok.data));
      const img = await request(ok.data.packPhotoUrl);
      assert.equal(img.status, 200);
      assert.equal(img.type, 'image/png');
      assert.deepEqual(img.data, Buffer.from(PNG_B64, 'base64'));

      // A retake replaces the old photo.
      const retake = await request(`/api/partner/orders/${orderId}/pack-photo`, { method: 'POST', headers: auth(users.shopA), body: { image: `data:image/png;base64,${PNG_B64}` } });
      assert.equal(retake.status, 201);
      assert.equal((await request(ok.data.packPhotoUrl)).status, 404, 'old photo removed');
      assert.equal(db.findById('orders', orderId).packPhotoId, retake.data.packPhotoId);
      const passport = await request(`/api/passport/${passportToken}`);
      assert.equal(passport.data.packPhotoUrl, retake.data.packPhotoUrl);
      assert.equal((await request('/api/pack-photos/pp_nothere')).status, 404);
    });

    it('rejects a pack photo before the shop has started the order', async () => {
      const fresh = insertOrder('nophoto');
      const res = await request(`/api/partner/orders/${fresh}/pack-photo`, { method: 'POST', headers: auth(users.shopA), body: { image: `data:image/png;base64,${PNG_B64}` } });
      assert.equal(res.status, 400);
    });

    it('marks a fully weighed order as full weight and counts it in the shop record', async () => {
      const id = insertOrder('full', { lifecycleStatus: 'PREPARING', orderStatus: 'PREPARING', partnerAcceptedAt: new Date().toISOString() });
      const pack = await request(`/api/partner/orders/${id}/status`, {
        method: 'PATCH', headers: auth(users.shopA),
        body: { status: 'Cold Box Packed', lifecycleStatus: 'READY_FOR_PICKUP', itemPrepList: [{ productId: 'prod_1', weighedGrams: 505 }, { productId: 'prod_4', weighedGrams: 995 }] }
      });
      assert.equal(pack.status, 200, JSON.stringify(pack.data));
      const order = db.findById('orders', id);
      assert.equal(order.weightReport.allFull, true, '995g of 1kg is within the 2% scale tolerance');
      assert.equal(order.weightAdjustment, undefined);
      const passport = await request(`/api/passport/${order.passportToken}`);
      assert.deepEqual(passport.data.shop.record, { orders: 2, fullWeightPercent: 50 });
    });
  });

  describe('Recipe to cart', () => {
    it('lists recipes for a cut and plans the cheapest packs for N people', async () => {
      const list = await request('/api/recipes?productId=prod_4');
      assert.equal(list.status, 200);
      assert.deepEqual(list.data.map(r => r.id).sort(), ['mutton-biryani', 'mutton-rogan-josh']);

      const plan = await request('/api/recipes/mutton-rogan-josh/plan?people=6');
      assert.equal(plan.status, 200, JSON.stringify(plan.data));
      assert.equal(plan.data.gramsNeeded, 1200);
      assert.ok(plan.data.gramsPacked >= 1200);
      const product = db.findById('products', 'prod_4');
      const { calculateItemUnitPrice } = await import('../services/pricingService.js');
      for (const item of plan.data.items) {
        assert.equal(item.unitPrice, calculateItemUnitPrice(product, item.selectedWeight), 'priced exactly like checkout');
        assert.ok(Number.isInteger(item.quantity) && item.quantity >= 1 && item.quantity <= 20);
      }
      assert.equal(plan.data.total, plan.data.items.reduce((s, i) => s + i.lineTotal, 0));

      assert.equal((await request('/api/recipes/mutton-rogan-josh/plan?people=0')).status, 400);
      assert.equal((await request('/api/recipes/mutton-rogan-josh/plan?people=abc')).status, 400);
      assert.equal((await request('/api/recipes/mutton-rogan-josh/plan?people=31')).status, 400);
      assert.equal((await request('/api/recipes/nope/plan?people=4')).status, 404);
    });

    it('never picks a pricier pack mix than needed', async () => {
      const { choosePacks } = await import('../services/recipes.js');
      const product = { id: 'x', price: 100 }; // 500g 100, 800g 152, 1kg 185
      const cost = (packs) => packs.reduce((s, p) => s + p.unitPrice * p.quantity, 0);
      for (const grams of [150, 500, 501, 800, 900, 1000, 1200, 1500, 2500, 7500]) {
        const packs = choosePacks(grams, product);
        const total = packs.reduce((s, p) => s + p.grams * p.quantity, 0);
        assert.ok(total >= grams, `${grams}g covered`);
        // Brute force over all mixes to confirm the cheapest was chosen.
        let best = Infinity;
        for (let a = 0; a <= 10; a++) for (let b = 0; b <= 10; b++) for (let c = 0; c <= 10; c++) {
          if (a * 1000 + b * 800 + c * 500 >= grams && a + b + c > 0) best = Math.min(best, a * 185 + b * 152 + c * 100);
        }
        assert.equal(cost(packs), best, `cheapest mix for ${grams}g`);
      }
    });

    it('chatbot "Cook ... for 6" returns an add-all action with the planned packs', async () => {
      const res = await request('/api/whatsapp/chatbot/chat', { method: 'POST', body: { message: 'Cook Kashmiri Mutton Rogan Josh for 6' } });
      assert.equal(res.status, 200);
      assert.equal(res.data.action.type, 'ADD_BUNDLE');
      const plan = await request('/api/recipes/mutton-rogan-josh/plan?people=6');
      assert.deepEqual(res.data.action.items, plan.data.items);
      const biryani = await request('/api/whatsapp/chatbot/chat', { method: 'POST', body: { message: 'Cook Hyderabadi Mutton Biryani for 10' } });
      assert.equal(biryani.data.action.items.reduce((s, i) => s + (i.selectedWeight === '1kg' ? 1000 : i.selectedWeight === '800g' ? 800 : 500) * i.quantity, 0) >= 2500, true);
      const recipe = await request('/api/whatsapp/chatbot/chat', { method: 'POST', body: { message: 'Rechado Pomfret Recipe' } });
      assert.match(recipe.data.reply, /Rechado Pomfret/);
      const portions = await request('/api/whatsapp/chatbot/chat', { method: 'POST', body: { message: 'Portions for 6 people?' } });
      assert.notEqual(portions.data.action?.type, 'ADD_BUNDLE', 'portion guide is unchanged');
    });
  });

  describe('Festival days and pre-orders', () => {
    const { getISTComponents } = { getISTComponents: (d) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(d) };
    const dayPlus = (n) => getISTComponents(new Date(Date.now() + n * 86400000));
    let specialId;

    it('offers 7 days of slots: today and tomorrow are regular, later days are pre-orders', async () => {
      const res = await request('/api/delivery/slots');
      const dates = [...new Set(res.data.slots.map(s => s.date))];
      assert.ok(dates.length >= 6, `about a week of dates (${dates.length})`);
      assert.ok(res.data.slots.filter(s => s.date === dayPlus(1)).every(s => !s.isPreorder && s.dayLabel === 'Tomorrow'));
      assert.ok(res.data.slots.filter(s => s.date === dayPlus(3)).every(s => s.isPreorder));
    });

    it('only admins add festival days, with validation, and their slots carry the name and capacity', async () => {
      const date = dayPlus(3);
      assert.equal((await request('/api/admin/special-days', { method: 'POST', headers: auth(users.customer), body: { date, name: 'Bakrid' } })).status, 403);
      assert.equal((await request('/api/admin/special-days', { method: 'POST', headers: auth(users.admin), body: { date: dayPlus(-1), name: 'Past' } })).status, 400);
      assert.equal((await request('/api/admin/special-days', { method: 'POST', headers: auth(users.admin), body: { date: dayPlus(30), name: 'Too far' } })).status, 400);
      assert.equal((await request('/api/admin/special-days', { method: 'POST', headers: auth(users.admin), body: { date: '2026-13-45', name: 'Bad' } })).status, 400);
      const created = await request('/api/admin/special-days', { method: 'POST', headers: auth(users.admin), body: { date, name: 'Bakrid', maxOrdersPerSlot: 3 } });
      assert.equal(created.status, 201, JSON.stringify(created.data));
      specialId = created.data.id;
      assert.equal((await request('/api/admin/special-days', { method: 'POST', headers: auth(users.admin), body: { date, name: 'Again' } })).status, 409);

      const list = await request('/api/special-days');
      assert.ok(list.data.some(d => d.id === specialId && d.name === 'Bakrid'));
      const slots = (await request('/api/delivery/slots')).data.slots.filter(s => s.date === date);
      assert.ok(slots.length > 0);
      assert.ok(slots.every(s => s.event === 'Bakrid' && s.isPreorder && s.maxCapacity === 3 && s.label.includes('(Bakrid)')));
    });

    it('places a festival pre-order, keeps the shop from starting it early, and caps COD pre-orders', async () => {
      const slot = (await request('/api/delivery/slots')).data.slots.find(s => s.date === dayPlus(3));
      const place = () => request('/api/payments/create-order', {
        method: 'POST', headers: { ...auth(users.customer), 'Idempotency-Key': `t${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}` },
        body: { items: [{ productId: cheapProduct.id, quantity: 1 }], paymentMethod: 'cod', deliverySlotId: slot.id, addressDetails: address('560038') }
      });
      const first = await place();
      assert.equal(first.status, 201, JSON.stringify(first.data));
      const order = first.data.order;
      assert.equal(order.isPreorder, true);
      assert.equal(order.specialDayName, 'Bakrid');
      assert.match(order.deliverySlot, /Bakrid/);

      const holder = order.partnerId === users.shopA.shopId ? users.shopA : users.shopB;
      assert.equal(order.partnerId, holder.shopId);
      const start = await request(`/api/partner/orders/${order.id}/status`, { method: 'PATCH', headers: auth(holder), body: { status: 'Preparing Cut', lifecycleStatus: 'PREPARING' } });
      assert.equal(start.status, 400);
      assert.match(start.data.error, /pre-order/i);
      // Declining (handing it to another shop) is still allowed.
      const decline = await request(`/api/partner/orders/${order.id}/status`, { method: 'PATCH', headers: auth(holder), body: { lifecycleStatus: 'CANCELLED', declineReason: 'Closed that day' } });
      assert.equal(decline.status, 200, JSON.stringify(decline.data));

      assert.equal((await place()).status, 201);
      const third = await place();
      assert.equal(third.status, 400);
      assert.match(third.data.error, /cash-on-delivery pre-orders/);
    });

    it('removes a festival day', async () => {
      assert.equal((await request(`/api/admin/special-days/${specialId}`, { method: 'DELETE', headers: auth(users.admin) })).status, 200);
      assert.equal((await request(`/api/admin/special-days/${specialId}`, { method: 'DELETE', headers: auth(users.admin) })).status, 404);
    });
  });

  describe('Apartment group orders', () => {
    let code;
    let slotId;

    it('starts a group with validation and shows it publicly without personal data', async () => {
      const slots = (await request('/api/delivery/slots')).data.slots;
      slotId = slots.find(s => s.date === new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date(Date.now() + 86400000))).id;
      assert.equal((await request('/api/groups', { method: 'POST', body: { building: 'Prestige Lakeside', pincode: '560038', slotId } })).status, 401);
      assert.equal((await request('/api/groups', { method: 'POST', headers: auth(users.shopA), body: { building: 'Prestige Lakeside', pincode: '560038', slotId } })).status, 403);
      assert.equal((await request('/api/groups', { method: 'POST', headers: auth(users.customer), body: { building: 'P', pincode: '560038', slotId } })).status, 400);
      assert.equal((await request('/api/groups', { method: 'POST', headers: auth(users.customer), body: { building: 'Prestige Lakeside', pincode: '5600', slotId } })).status, 400);
      assert.equal((await request('/api/groups', { method: 'POST', headers: auth(users.customer), body: { building: 'Prestige Lakeside', pincode: '560038', slotId: '2020-01-01_06-08' } })).status, 400);

      const created = await request('/api/groups', { method: 'POST', headers: auth(users.customer), body: { building: '  Prestige   Lakeside ', pincode: '560 038', slotId } });
      assert.equal(created.status, 201, JSON.stringify(created.data));
      code = created.data.code;
      assert.match(code, /^[A-Z2-9]{6}$/);
      assert.equal(created.data.building, 'Prestige Lakeside');
      assert.equal(created.data.isOpen, true);
      assert.equal(created.data.memberCount, 0);

      const pub = await request(`/api/groups/${code.toLowerCase()}`);
      assert.equal(pub.status, 200);
      assert.equal(pub.data.organiserFirstName, 'Asha');
      assert.ok(!JSON.stringify(pub.data).includes(users.customer.id) && !JSON.stringify(pub.data).includes('Rao'));
      assert.equal((await request('/api/groups/ZZZZZZ')).status, 404);
    });

    it('a neighbour joins: same slot, shop and rider, and the lower delivery fee', async () => {
      const group = db.get('groupOrders').find(g => g.code === code);
      const join = await request('/api/payments/create-order', {
        method: 'POST', headers: auth(users.neighbour),
        body: { items: [{ productId: cheapProduct.id, quantity: 1 }], paymentMethod: 'cod', groupCode: code, deliverySlotId: 'ignored', addressDetails: address('560038') }
      });
      assert.equal(join.status, 201, JSON.stringify(join.data));
      const order = join.data.order;
      assert.equal(order.groupOrderId, group.id);
      assert.equal(order.deliverySlotId, group.slotId, 'the group slot is used, not the requested one');
      assert.equal(order.shippingFee, 20);
      assert.equal(order.partnerId, group.partnerId);
      assert.equal(order.riderId, group.riderId);

      const pub = await request(`/api/groups/${code}`);
      assert.equal(pub.data.memberCount, 1);
      const mine = await request('/api/groups/mine', { headers: auth(users.neighbour) });
      assert.equal(mine.status, 200);
      assert.deepEqual(mine.data.map(g => g.code), [code]);
      assert.deepEqual(mine.data[0].myOrderIds, [order.id]);
      assert.equal(mine.data[0].isOrganiser, false);
    });

    it('refuses wrong pincode, guests, express and unknown codes', async () => {
      const body = (extra) => ({ items: [{ productId: cheapProduct.id, quantity: 1 }], paymentMethod: 'cod', groupCode: code, addressDetails: address('560038'), ...extra });
      const wrongPin = await request('/api/payments/create-order', { method: 'POST', headers: auth(users.neighbour), body: body({ addressDetails: address('560001') }) });
      assert.equal(wrongPin.status, 400);
      assert.match(wrongPin.data.error, /560038/);
      assert.equal(wrongPin.data.groupError, true);
      assert.equal((await request('/api/payments/create-order', { method: 'POST', body: body({ paymentMethod: 'razorpay' }) })).status, 401);
      assert.equal((await request('/api/payments/create-order', { method: 'POST', headers: auth(users.neighbour), body: body({ deliveryType: 'express' }) })).status, 400);
      assert.equal((await request('/api/payments/create-order', { method: 'POST', headers: auth(users.neighbour), body: body({ groupCode: 'ZZZZZZ' }) })).status, 404);
    });

    it('only the organiser closes it, and a closed group takes no orders', async () => {
      assert.equal((await request(`/api/groups/${code}/close`, { method: 'POST', headers: auth(users.neighbour) })).status, 403);
      const closed = await request(`/api/groups/${code}/close`, { method: 'POST', headers: auth(users.customer) });
      assert.equal(closed.status, 200);
      assert.equal(closed.data.isOpen, false);
      const late = await request('/api/payments/create-order', {
        method: 'POST', headers: auth(users.neighbour),
        body: { items: [{ productId: cheapProduct.id, quantity: 1 }], paymentMethod: 'cod', groupCode: code, addressDetails: address('560038') }
      });
      assert.equal(late.status, 409);
    });
  });
  describe('Delivery area: Bengaluru, Kolkata and Mumbai', () => {
    it('refuses orders and groups outside the three cities, before any stock or slot is taken', async () => {
      const slots = await request('/api/delivery/slots');
      const slot = slots.data.slots[0];
      const stockBefore = db.get('products').find(p => p.id === cheapProduct.id).stock;
      const body = (addressDetails, extra = {}) => ({ items: [{ productId: cheapProduct.id, quantity: 1 }], paymentMethod: 'cod', deliverySlotId: slot.id, addressDetails, ...extra });

      const hyd = await request('/api/payments/create-order', { method: 'POST', headers: auth(users.customer), body: body({ ...address('500034'), city: 'Hyderabad' }) });
      assert.equal(hyd.status, 400);
      assert.equal(hyd.data.notServiceable, true);
      assert.match(hyd.data.error, /only in Bengaluru, Kolkata and Mumbai/);

      const thane = await request('/api/payments/create-order', { method: 'POST', headers: auth(users.customer), body: body({ ...address('400601'), city: 'Thane' }) });
      assert.equal(thane.status, 400, 'Thane (4006xx) is outside the Mumbai area');

      const byCity = await request('/api/payments/create-order', { method: 'POST', headers: auth(users.customer), body: { items: [{ productId: cheapProduct.id, quantity: 1 }], paymentMethod: 'cod', deliverySlotId: slot.id, deliveryAddress: 'Flat 2, Adyar', city: 'Chennai' } });
      assert.equal(byCity.status, 400, 'a named city outside the area without a pincode is refused');

      const legacy = await request('/api/orders', { method: 'POST', headers: auth(users.customer), body: { items: [{ productId: cheapProduct.id, quantity: 1 }], deliveryAddress: 'Road 12, Banjara Hills, Hyderabad 500034' } });
      assert.equal(legacy.status, 400, 'the older orders route checks the area too');

      assert.equal(db.get('products').find(p => p.id === cheapProduct.id).stock, stockBefore, 'no stock taken');

      const group = await request('/api/groups', { method: 'POST', headers: auth(users.customer), body: { building: 'Banjara Heights', pincode: '500034', slotId: slot.id } });
      assert.equal(group.status, 400);
      assert.match(group.data.error, /only in Bengaluru/);
    });

    it('maps pincodes and names to the right city', async () => {
      const { checkServiceArea, cityForPincode, serviceCityFromName, staffCity } = await import('../services/serviceArea.js');
      assert.equal(cityForPincode('560 103'), 'Bengaluru');
      assert.equal(cityForPincode('700091'), 'Kolkata');
      assert.equal(cityForPincode('400050'), 'Mumbai');
      assert.equal(cityForPincode('400104'), 'Mumbai');
      assert.equal(cityForPincode('400703'), null, 'Navi Mumbai is not included by default');
      assert.equal(cityForPincode('500034'), null);
      assert.equal(serviceCityFromName('Calcutta'), 'Kolkata');
      assert.equal(serviceCityFromName('Bombay'), 'Mumbai');
      assert.equal(serviceCityFromName('Bangalore'), 'Bengaluru');
      assert.equal(checkServiceArea({ addressDetails: address('700020') }).city, 'Kolkata', 'the pincode decides over the city text');
      assert.equal(checkServiceArea({ deliveryAddress: 'Bandra West, Mumbai 400050' }).city, 'Mumbai');
      assert.equal(staffCity({}), 'Bengaluru', 'older shop and rider accounts are in Bengaluru');
    });

    it('offers an order only to shops and riders in its own city', async () => {
      const { assignPartnerForOrder, assignFleetRiderForOrder } = await import('../dispatch.js');
      const { getExpressAvailability } = await import('../services/expressDelivery.js');
      const mShop = { id: `ft_partM_${run}`, shopId: `ft_shopM_${run}`, shopName: 'Mumbai Cuts', name: 'Owner M', email: `ft.m.${run}@example.com`, role: 'partner', approvalStatus: 'approved', city: 'Mumbai' };
      const mRider = { id: `ft_riderM_${run}`, name: 'Mumbai Rider', email: `ft.rm.${run}@example.com`, role: 'rider', approvalStatus: 'approved', isOnline: true, city: 'Mumbai' };
      db.insert('users', mShop);
      db.insert('users', mRider);
      try {
        for (let i = 0; i < 4; i++) {
          assert.equal((await assignPartnerForOrder(null, { city: 'Mumbai' })).partnerId, mShop.shopId);
          assert.equal((await assignFleetRiderForOrder(null, { city: 'Mumbai' })).riderId, mRider.id);
          assert.notEqual((await assignPartnerForOrder(null, { city: 'Bengaluru' })).partnerId, mShop.shopId);
          assert.notEqual((await assignFleetRiderForOrder(null, { city: 'Bengaluru' })).riderId, mRider.id);
        }
        assert.equal((await assignPartnerForOrder(null, { city: 'Kolkata' })).partnerId, null, 'no Kolkata shop: the order waits in the admin queue');
        assert.equal((await assignFleetRiderForOrder(null, { city: 'Kolkata' })).riderId, null);
        const noon = new Date('2026-12-04T06:30:00.000Z');
        const kol = await getExpressAvailability(noon, { city: 'Kolkata' });
        assert.equal(kol.available, false, 'no express where the city has no shop');

        // A Mumbai checkout goes to the Mumbai shop and is stored with its city.
        const slots = await request('/api/delivery/slots');
        const res = await request('/api/payments/create-order', {
          method: 'POST', headers: auth(users.customer),
          body: { items: [{ productId: cheapProduct.id, quantity: 1 }], paymentMethod: 'cod', deliverySlotId: slots.data.slots[0].id, addressDetails: { ...address('400050'), city: 'Mumbai', state: 'Maharashtra' } }
        });
        assert.equal(res.status, 201, JSON.stringify(res.data).slice(0, 300));
        const placed = res.data.order;
        assert.equal(placed.serviceCity, 'Mumbai');
        assert.equal(placed.city, 'Mumbai', 'the order city follows the address, not the profile');
        assert.match(placed.deliveryAddress, /Mumbai - 400050/);

        // Admin manual assign keeps to the city too: Mumbai order -> Mumbai rider and shop only.
        const wrongRider = await request(`/api/admin/orders/${placed.id}/assign`, { method: 'PATCH', headers: auth(users.admin), body: { riderId: users.rider.id } });
        assert.equal(wrongRider.status, 400);
        assert.match(wrongRider.data.error, /rides in Bengaluru, but this order is for Mumbai/);
        const wrongShop = await request(`/api/admin/orders/${placed.id}/assign`, { method: 'PATCH', headers: auth(users.admin), body: { partnerId: users.shopA.shopId } });
        assert.equal(wrongShop.status, 400);
        const rightRider = await request(`/api/admin/orders/${placed.id}/assign`, { method: 'PATCH', headers: auth(users.admin), body: { riderId: mRider.id } });
        assert.equal(rightRider.status, 200);
        assert.equal(rightRider.data.riderId, mRider.id);
        assert.equal(placed.partnerId, mShop.shopId);
        assert.equal(placed.riderId, mRider.id);
      } finally {
        db.delete('users', mShop.id);
        db.delete('users', mRider.id);
      }
    });

    it('records the city on shop and rider sign-up, and admin can change it', async () => {
      const bad = await request('/api/partner/register', { method: 'POST', body: { shopName: 'X Shop', ownerName: 'X', email: `ft.x.${run}@example.com`, password: 'longpassword1', city: 'Hyderabad' } });
      assert.equal(bad.status, 400);
      assert.match(bad.data.error, /Bengaluru, Kolkata, Mumbai/);
      const setCity = await request(`/api/admin/users/${users.rider.id}/city`, { method: 'PATCH', headers: auth(users.admin), body: { city: 'Calcutta' } });
      assert.equal(setCity.status, 200);
      assert.equal(setCity.data.city, 'Kolkata');
      assert.equal((await request(`/api/admin/users/${users.rider.id}/city`, { method: 'PATCH', headers: auth(users.customer), body: { city: 'Mumbai' } })).status, 403);
      assert.equal((await request(`/api/admin/users/${users.customer.id}/city`, { method: 'PATCH', headers: auth(users.admin), body: { city: 'Mumbai' } })).status, 404, 'only shops and riders');
      await request(`/api/admin/users/${users.rider.id}/city`, { method: 'PATCH', headers: auth(users.admin), body: { city: 'Bengaluru' } });
    });
  });

  describe('Starter catalogue', () => {
    it('admin adds 35 chicken, mutton, fish and egg products once; others cannot', async () => {
      const ids = STARTER_CATALOG.map(p => p.id);
      const cleanup = () => ids.forEach(id => db.findById('products', id) && db.delete('products', id));
      cleanup();
      try {
        assert.equal(STARTER_CATALOG.length, 35);
        assert.ok(!STARTER_CATALOG.some(p => /pork/i.test(p.name + p.category)));
        const denied = await request('/api/admin/products/starter-catalog', { method: 'POST', headers: auth(users.customer) });
        assert.equal(denied.status, 403);
        const first = await request('/api/admin/products/starter-catalog', { method: 'POST', headers: auth(users.admin) });
        assert.equal(first.status, 201);
        assert.equal(first.data.added, 35);
        const again = await request('/api/admin/products/starter-catalog', { method: 'POST', headers: auth(users.admin) });
        assert.equal(again.data.added, 0);
        assert.equal(again.data.skipped, 35);
        assert.equal(again.data.photosUpdated, 0);

        // A product added while it still had a "photo coming soon" picture gets its photo on the next press;
        // a photo admin uploaded is never replaced.
        db.update('products', 'sc_fish_rohu', { image: '/images/products/placeholder-fish.webp', imageUrl: '/images/products/placeholder-fish.webp' });
        db.update('products', 'sc_fish_katla', { image: '/uploads/admin-own-photo.webp', imageUrl: '/uploads/admin-own-photo.webp' });
        const refresh = await request('/api/admin/products/starter-catalog', { method: 'POST', headers: auth(users.admin) });
        assert.equal(refresh.data.photosUpdated, 1);
        assert.equal(db.findById('products', 'sc_fish_rohu').image, '/images/products/sc_fish_rohu.webp');
        assert.equal(db.findById('products', 'sc_fish_katla').image, '/uploads/admin-own-photo.webp');
        const list = await request('/api/products');
        const all = Array.isArray(list.data) ? list.data : list.data.products;
        const eggs = all.filter(p => p.category === 'Eggs');
        assert.equal(eggs.length, 6);
        assert.equal(all.find(p => p.id === 'sc_fish_hilsa').stock, 0, 'hilsa is seasonal, starts out of stock');
        assert.equal(all.find(p => p.id === 'sc_chicken_wings').image, '/images/products/sc_chicken_wings.webp');
        // The photo list matches the files: every listed photo exists and no photo file is left unused.
        const dir = new URL('../../frontend/public/images/products/', import.meta.url);
        const files = new Set(fs.readdirSync(dir).filter(n => /^sc_.*\.webp$/.test(n)).map(n => n.replace(/\.webp$/, '')));
        assert.deepEqual([...STARTER_PHOTO_IDS].filter(id => !files.has(id)), [], 'listed photo is missing');
        assert.deepEqual([...files].filter(id => !STARTER_PHOTO_IDS.has(id)), [], 'photo file not in STARTER_PHOTO_IDS');
        for (const p of STARTER_CATALOG) assert.ok(p.price > 0 && p.mrp >= p.price && p.unit && p.netWeight && p.grossWeight && p.description, p.id);
      } finally {
        cleanup();
      }
    });
  });
});
