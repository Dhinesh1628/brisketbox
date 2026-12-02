import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import { db } from '../db.js';

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test_jwt_secret_audit_hardening_key_32bytes_long!';
process.env.RAZORPAY_WEBHOOK_SECRET = 'test_webhook_secret_key_12345';
process.env.RAZORPAY_KEY_ID = 'rzp_test_placeholder';
process.env.RAZORPAY_KEY_SECRET = 'test_secret_placeholder';

let server;
let baseUrl;

function makeToken(user) {
  return jwt.sign(
    { id: user.id, role: user.role, email: user.email },
    process.env.JWT_SECRET,
    { expiresIn: '1h' }
  );
}

async function request(path, options = {}) {
  const url = `${baseUrl}${path}`;
  const headers = { 'Content-Type': 'application/json', ...(options.headers || {}) };
  const fetchOptions = {
    method: options.method || 'GET',
    headers
  };
  if (options.body) {
    fetchOptions.body = typeof options.body === 'string' ? options.body : JSON.stringify(options.body);
  }
  const res = await fetch(url, fetchOptions);
  let data;
  try {
    data = await res.json();
  } catch (e) {
    data = null;
  }
  return { status: res.status, data };
}

describe('Security Audit & Production Hardening Test Suite', () => {
  let customerUser;
  let otherCustomerUser;
  let riderUser;
  let adminUser;
  let partnerUser;
  let customerToken;
  let otherCustomerToken;
  let riderToken;
  let partnerToken;
  let adminToken;
  let testProduct;

  before(async () => {
    const serverModule = await import('../server.js');
    const app = serverModule.default;
    
    await new Promise((resolve) => {
      server = app.listen(0, () => {
        const port = server.address().port;
        baseUrl = `http://127.0.0.1:${port}`;
        resolve();
      });
    });

    const runId = Date.now().toString(36);

    // Seed test records
    customerUser = {
      id: `cust_audit_${runId}`,
      name: 'Audit Customer',
      email: `audit.cust.${runId}@example.com`,
      role: 'customer',
      walletBalance: 500,
      walletTransactions: []
    };
    otherCustomerUser = {
      id: `cust_other_${runId}`,
      name: 'Other Customer',
      email: `other.cust.${runId}@example.com`,
      role: 'customer',
      walletBalance: 0,
      walletTransactions: []
    };
    riderUser = {
      id: `rider_audit_${runId}`,
      name: 'Fleet Rider',
      email: `rider.audit.${runId}@example.com`,
      role: 'rider',
      approvalStatus: 'approved'
    };
    adminUser = {
      id: `admin_audit_${runId}`,
      name: 'Ops Admin',
      email: `admin.audit.${runId}@example.com`,
      role: 'admin'
    };
    partnerUser = {
      id: `partner_audit_${runId}`,
      shopId: `partner_audit_${runId}`,
      name: 'Audit Master Butcher',
      email: `partner.audit.${runId}@example.com`,
      role: 'partner',
      approvalStatus: 'approved'
    };

    db.insert('users', customerUser);
    db.insert('users', otherCustomerUser);
    db.insert('users', riderUser);
    db.insert('users', partnerUser);
    db.insert('users', adminUser);

    testProduct = {
      id: `prod_audit_${runId}`,
      name: 'Prime Mutton Cut',
      category: 'Mutton',
      price: 450,
      stock: 10
    };
    db.insert('products', testProduct);

    customerToken = makeToken(customerUser);
    otherCustomerToken = makeToken(otherCustomerUser);
    riderToken = makeToken(riderUser);
    partnerToken = makeToken(partnerUser);
    adminToken = makeToken(adminUser);
  });

  after(async () => {
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
    try {
      db.delete('users', customerUser.id);
      db.delete('users', otherCustomerUser.id);
      db.delete('users', riderUser.id);
      db.delete('users', partnerUser.id);
      db.delete('users', adminUser.id);
      db.delete('products', testProduct.id);
    } catch (e) {}
  });

  it('1. Server starts cleanly and health check responds 200', async () => {
    const res = await request('/api/health');
    assert.equal(res.status, 200);
    assert.equal(res.data.status, 'ok');
  });

  it('2. /simulate-temp is removed (404) and staff /temperature records real readings without leaking deliveryPin', async () => {
    const testOrder = {
      id: `ORD-TEMP-${Date.now()}`,
      userId: customerUser.id,
      deliveryPin: '7891',
      liveTemp: null,
      tempLog: [],
      orderStatus: 'OUT_FOR_DELIVERY'
    };
    db.insert('orders', testOrder);

    // /simulate-temp is completely removed -> 404
    const simRes = await request(`/api/orders/${testOrder.id}/simulate-temp`, { method: 'POST' });
    assert.equal(simRes.status, 404);

    // Customer attempting to record staff check -> 403
    const forbidden = await request(`/api/orders/${testOrder.id}/temperature`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${customerToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ temp: 2.1 })
    });
    assert.equal(forbidden.status, 403);

    // Invalid temperature reading -> 400
    const badTemp = await request(`/api/orders/${testOrder.id}/temperature`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ temp: 'invalid_number' })
    });
    assert.equal(badTemp.status, 400);

    // Authorized Admin recording staff check -> 200, updates liveTemp & tempLog with audit info
    const allowed = await request(`/api/orders/${testOrder.id}/temperature`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ temp: 2.4, event: 'Depot dispatch sensor reading' })
    });
    assert.equal(allowed.status, 200);
    assert.equal(allowed.data.success, true);
    assert.equal(allowed.data.liveTemp, 2.4);
    assert.equal(allowed.data.recordedEntry.source, 'STAFF_CHECK');
    assert.equal(allowed.data.recordedEntry.recordedBy, adminUser.name);
    assert.equal(allowed.data.deliveryPin, undefined);

    db.delete('orders', testOrder.id);
  });

  it('3. /api/payments/verify enforces authentication and ownership', async () => {
    const order = {
      id: `ORD-VERIFY-${Date.now()}`,
      razorpayOrderId: `rzp_ord_${Date.now()}`,
      userId: customerUser.id,
      deliveryPin: '4321',
      totalAmount: 450,
      amountInPaise: 45000,
      paymentStatus: 'PAID',
      orderStatus: 'CONFIRMED'
    };
    db.insert('orders', order);

    // Unauthenticated -> 401
    const unauth = await request('/api/payments/verify', {
      method: 'POST',
      body: { razorpay_order_id: order.razorpayOrderId, razorpay_payment_id: 'pay_123' }
    });
    assert.equal(unauth.status, 401);

    // Mismatched customer -> 403
    const forbidden = await request('/api/payments/verify', {
      method: 'POST',
      headers: { Authorization: `Bearer ${otherCustomerToken}` },
      body: { razorpay_order_id: order.razorpayOrderId, razorpay_payment_id: 'pay_123' }
    });
    assert.equal(forbidden.status, 403);

    // Owning customer -> 200, deliveryPin is present for owner
    const ownerRes = await request('/api/payments/verify', {
      method: 'POST',
      headers: { Authorization: `Bearer ${customerToken}` },
      body: { razorpay_order_id: order.razorpayOrderId, razorpay_payment_id: 'pay_123' }
    });
    assert.equal(ownerRes.status, 200);
    assert.equal(ownerRes.data.order.id, order.id);

    db.delete('orders', order.id);
  });

  it('4. Status tampering to DELIVERED is rejected and requires PIN handover', async () => {
    const order = {
      id: `ORD-TAMPER-${Date.now()}`,
      userId: customerUser.id,
      riderId: riderUser.id,
      deliveryPin: '9999',
      orderStatus: 'OUT_FOR_DELIVERY',
      status: 'Out for Delivery'
    };
    db.insert('orders', order);

    // Arbitrary customer cannot update status
    const custTamper = await request(`/api/orders/${order.id}/status`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${otherCustomerToken}` },
      body: { orderStatus: 'PACKED' }
    });
    assert.equal(custTamper.status, 403);

    // Rider cannot jump directly to DELIVERED via status route
    const directDeliver = await request(`/api/orders/${order.id}/status`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${riderToken}` },
      body: { orderStatus: 'DELIVERED' }
    });
    assert.equal(directDeliver.status, 400);
    assert.match(directDeliver.data.error, /handover/i);

    db.delete('orders', order.id);
  });

  it('5. Handover is idempotent and deposit refund occurs only if deposit was paid', async () => {
    const order = {
      id: `ORD-HANDOVER-${Date.now()}`,
      userId: customerUser.id,
      riderId: riderUser.id,
      deliveryPin: '5555',
      orderStatus: 'OUT_FOR_DELIVERY',
      coolerDeposit: 0, // ₹0 deposit
      coolerDepositRefunded: false,
      coolerReturned: false
    };
    db.insert('orders', order);

    const userBefore = db.findById('users', customerUser.id);
    const balanceBefore = userBefore.walletBalance;

    // Handover with PIN
    const handoverRes = await request(`/api/orders/${order.id}/handover`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${riderToken}` },
      body: { pin: '5555', coolerReturned: true }
    });
    assert.equal(handoverRes.status, 200);

    // Wallet balance should NOT increase because deposit was ₹0
    const userAfter = db.findById('users', customerUser.id);
    assert.equal(userAfter.walletBalance, balanceBefore);

    // Calling handover again on already DELIVERED order -> 400
    const repeatRes = await request(`/api/orders/${order.id}/handover`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${riderToken}` },
      body: { pin: '5555', coolerReturned: true }
    });
    assert.equal(repeatRes.status, 400);
    assert.match(repeatRes.data.error, /already been delivered/i);

    db.delete('orders', order.id);
  });

  it('6. Webhook verifies signature, currency, and exact amount', async () => {
    const order = {
      id: `ORD-WEBHOOK-${Date.now()}`,
      orderNumber: `BB-TEST-${Date.now()}`,
      razorpayOrderId: `order_wh_${Date.now()}`,
      userId: customerUser.id,
      totalAmount: 450,
      amountInPaise: 45000,
      paymentStatus: 'PENDING',
      orderStatus: 'PENDING_PAYMENT',
      stockDeducted: false,
      items: [{ productId: testProduct.id, quantity: 1 }]
    };
    db.insert('orders', order);

    // Fake payment with 1 paisa (Attack!)
    const badAmountPayload = {
      event: 'payment.captured',
      payload: {
        payment: {
          entity: {
            id: 'pay_bad_amt_1',
            order_id: order.razorpayOrderId,
            amount: 1, // Attacker paid 1 paisa instead of 45000 paise!
            currency: 'INR'
          }
        }
      }
    };

    const rawBadBody = JSON.stringify(badAmountPayload);
    const badSig = crypto
      .createHmac('sha256', process.env.RAZORPAY_WEBHOOK_SECRET)
      .update(rawBadBody)
      .digest('hex');

    const rejectRes = await request('/api/payments/webhook', {
      method: 'POST',
      headers: { 'x-razorpay-signature': badSig },
      body: rawBadBody
    });

    assert.equal(rejectRes.status, 400);
    assert.match(rejectRes.data.error, /mismatch/i);

    // Order should NOT be confirmed
    const updatedOrder = db.findById('orders', order.id);
    assert.equal(updatedOrder.paymentStatus, 'FAILED');

    db.delete('orders', order.id);
  });

  it('7. Cancel unpaid order does not restore stock; cancel wallet order refunds credit', async () => {
    const prodBefore = db.findById('products', testProduct.id);
    const stockBefore = prodBefore.stock;

    // Unpaid order with stockDeducted: false
    const unpaidOrder = {
      id: `ORD-CANCEL-UNPAID-${Date.now()}`,
      userId: customerUser.id,
      orderStatus: 'PENDING_PAYMENT',
      stockDeducted: false,
      items: [{ productId: testProduct.id, quantity: 2 }]
    };
    db.insert('orders', unpaidOrder);

    const cancelRes = await request(`/api/orders/${unpaidOrder.id}/cancel`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${customerToken}` }
    });
    assert.equal(cancelRes.status, 200);

    // Stock must remain unchanged
    const prodAfter = db.findById('products', testProduct.id);
    assert.equal(prodAfter.stock, stockBefore);

    // Paid with wallet order
    const user = db.findById('users', customerUser.id);
    const walletBefore = user.walletBalance;

    const walletOrder = {
      id: `ORD-CANCEL-WALLET-${Date.now()}`,
      userId: customerUser.id,
      orderStatus: 'CONFIRMED',
      paymentStatus: 'PAID',
      walletDeduction: 150,
      stockDeducted: true,
      items: [{ productId: testProduct.id, quantity: 1 }]
    };
    db.insert('orders', walletOrder);

    const cancelWalletRes = await request(`/api/orders/${walletOrder.id}/cancel`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${customerToken}` }
    });
    assert.equal(cancelWalletRes.status, 200);

    // Wallet must be refunded
    const userAfter = db.findById('users', customerUser.id);
    assert.equal(userAfter.walletBalance, walletBefore + 150);

    db.delete('orders', unpaidOrder.id);
    db.delete('orders', walletOrder.id);
  });

  it('8. Guest abuse is blocked: COD requires login and single-use coupon requires login', async () => {
    // Guest COD order attempt
    const codRes = await request('/api/payments/create-order', {
      method: 'POST',
      body: {
        items: [{ productId: testProduct.id, quantity: 1 }],
        paymentMethod: 'cod',
        addressDetails: { fullName: 'Guest User', phone: '+91 99999 11111' }
      }
    });
    assert.equal(codRes.status, 401);
    assert.match(codRes.data.error, /sign in/i);

    // Single use coupon attempt without auth
    const couponRes = await request('/api/payments/create-order', {
      method: 'POST',
      body: {
        items: [{ productId: testProduct.id, quantity: 1 }],
        couponCode: 'WELCOME50',
        paymentMethod: 'razorpay',
        addressDetails: { fullName: 'Guest User', phone: '+91 99999 11111' }
      }
    });
    assert.equal(couponRes.status, 400);
    assert.match(couponRes.data.error, /sign in/i);
  });

  it('9. Partner and Rider privacy: partner orders and rider orders never return deliveryPin, missing PIN handover fails, pickupCode visible only to assigned rider', async () => {
    const testOrderId = `order_priv_${Date.now()}`;
    const testOrder = {
      id: testOrderId,
      orderNumber: testOrderId,
      userId: customerUser.id,
      partnerId: partnerUser.id,
      riderId: riderUser.id,
      deliveryPin: '7391',
      pickupCode: '8214',
      status: 'Ready for Pickup',
      orderStatus: 'READY_FOR_PICKUP',
      lifecycleStatus: 'READY_FOR_PICKUP',
      total: 450,
      totalAmount: 450,
      items: [{ productId: testProduct.id, quantity: 1, name: testProduct.name, price: 450 }]
    };
    db.insert('orders', testOrder);

    // 1. Partner orders endpoint never returns deliveryPin
    const partnerRes = await request('/api/partner/orders', {
      headers: { Authorization: `Bearer ${partnerToken}` }
    });
    assert.equal(partnerRes.status, 200);
    const foundPartnerOrder = partnerRes.data.find(o => o.id === testOrderId);
    assert.ok(foundPartnerOrder, 'Order must be listed in partner orders');
    assert.equal(foundPartnerOrder.deliveryPin, undefined, 'Partner MUST NOT receive deliveryPin');
    assert.equal(foundPartnerOrder.pickupCode, undefined, 'Partner MUST NOT receive pickupCode');

    // 2. Rider orders endpoint never returns deliveryPin
    const riderRes = await request('/api/rider/orders', {
      headers: { Authorization: `Bearer ${riderToken}` }
    });
    assert.equal(riderRes.status, 200);
    const foundRiderOrder = riderRes.data.find(o => o.id === testOrderId);
    assert.ok(foundRiderOrder, 'Order must be listed in rider orders');
    assert.equal(foundRiderOrder.deliveryPin, undefined, 'Rider MUST NOT receive deliveryPin');
    assert.equal(foundRiderOrder.pickupCode, '8214', 'Assigned rider MUST receive pickupCode');

    // 3. Customer order details gets deliveryPin, but NOT pickupCode
    const custRes = await request(`/api/orders/${testOrderId}`, {
      headers: { Authorization: `Bearer ${customerToken}` }
    });
    assert.equal(custRes.status, 200);
    assert.equal(custRes.data.deliveryPin, '7391', 'Customer MUST receive deliveryPin');
    assert.equal(custRes.data.pickupCode, undefined, 'Customer MUST NOT receive pickupCode');

    // 4. Handover is rejected when order has no deliveryPin
    const orderNoPinId = `order_nopin_${Date.now()}`;
    db.insert('orders', {
      ...testOrder,
      id: orderNoPinId,
      orderNumber: orderNoPinId,
      status: 'Out for Delivery',
      orderStatus: 'OUT_FOR_DELIVERY',
      lifecycleStatus: 'OUT_FOR_DELIVERY',
      deliveryPin: ''
    });

    const handoverNoPinRes = await request(`/api/orders/${orderNoPinId}/handover`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${riderToken}` },
      body: { pin: '7391' }
    });
    assert.equal(handoverNoPinRes.status, 400, 'Handover must fail with 400 when order has no PIN');
    assert.match(handoverNoPinRes.data.error, /no delivery PIN/i);

    // 5. Partner handover endpoint verifies pickupCode correctly
    const wrongPickupRes = await request(`/api/partner/orders/${testOrderId}/handover`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${partnerToken}` },
      body: { pickupCode: '9999' }
    });
    assert.equal(wrongPickupRes.status, 400, 'Wrong pickup code must be rejected');

    const correctPickupRes = await request(`/api/partner/orders/${testOrderId}/handover`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${partnerToken}` },
      body: { pickupCode: '8214' }
    });
    assert.equal(correctPickupRes.status, 200, 'Correct pickup code must be accepted');
    assert.equal(correctPickupRes.data.success, true);

    db.delete('orders', testOrderId);
    db.delete('orders', orderNoPinId);
  });

  it('10. Phase 2 Real Data: partner stats, payout requests, rider online location & earningsToday', async () => {
    // 1. Partner stats endpoint returns real metrics and dailyBreakdown
    const statsRes = await request('/api/partner/stats?range=week', {
      headers: { Authorization: `Bearer ${partnerToken}` }
    });
    assert.equal(statsRes.status, 200);
    assert.equal(typeof statsRes.data.gross, 'number');
    assert.equal(typeof statsRes.data.netPayout, 'number');
    assert.equal(typeof statsRes.data.orderCount, 'number');
    assert.ok(Array.isArray(statsRes.data.dailyBreakdown));
    assert.equal(statsRes.data.dailyBreakdown.length, 7);

    // 2. Partner payout request creates PENDING request
    const deliveredPartnerOrderId = `order_delivered_payout_${Date.now()}`;
    db.insert('orders', {
      id: deliveredPartnerOrderId,
      partnerId: partnerUser.shopId,
      orderStatus: 'DELIVERED',
      lifecycleStatus: 'DELIVERED',
      totalAmount: 10000,
      createdAt: new Date().toISOString()
    });

    const payoutRes = await request('/api/partner/payout-requests', {
      method: 'POST',
      headers: { Authorization: `Bearer ${partnerToken}` },
      body: {
        amount: 5000,
        bankName: 'Axis Bank',
        bankAccountNumber: '987654321012',
        bankIfsc: 'UTIB0001234'
      }
    });
    assert.equal(payoutRes.status, 201);
    assert.equal(payoutRes.data.success, true);
    assert.equal(payoutRes.data.payoutRequest.status, 'PENDING');
    assert.equal(payoutRes.data.payoutRequest.amount, 5000);
    assert.equal(payoutRes.data.payoutRequest.bankAccountNumber, '****1012');
    db.delete('orders', deliveredPartnerOrderId);

    // 3. Rider location update streams GPS coordinates
    const locRes = await request('/api/rider/location', {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${riderToken}` },
      body: {
        lat: 12.9716,
        lng: 77.5946,
        speed: 25,
        heading: 180
      }
    });
    assert.equal(locRes.status, 200);
    assert.equal(locRes.data.success, true);
    assert.equal(locRes.data.location.lat, 12.9716);

    // 4. Rider me returns real earningsToday and rating
    const riderMeRes = await request('/api/rider/me', {
      headers: { Authorization: `Bearer ${riderToken}` }
    });
    assert.equal(riderMeRes.status, 200);
    assert.equal(typeof riderMeRes.data.earningsToday, 'number');
    // No customer ratings yet -> no rating shown (never an invented default like 4.9)
    assert.equal(riderMeRes.data.ratingCount, 0);
    assert.equal(riderMeRes.data.rating, null);
  });

  it('11. Phase 3 Real-time & Delivery UX: SSE events, masked call logging, rider offer accept/reject, returned-to-hub', async () => {
    // 1. Create a test order for Phase 3
    const orderP3Id = `order_p3_${Date.now()}`;
    db.insert('orders', {
      id: orderP3Id,
      orderNumber: 'BB-P3-TEST',
      userId: customerUser.id,
      customerName: customerUser.name,
      customerPhone: '+919888877777',
      riderId: riderUser.id,
      riderName: riderUser.name,
      partnerId: partnerUser.shopId,
      total: 850,
      totalAmount: 850,
      status: 'Out for Delivery',
      orderStatus: 'OUT_FOR_DELIVERY',
      lifecycleStatus: 'OUT_FOR_DELIVERY',
      deliveryPin: '5566',
      pickupCode: '1122'
    });

    // 2. Masked phone call logging endpoint
    const callRes = await request(`/api/orders/${orderP3Id}/call`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${riderToken}` }
    });
    assert.equal(callRes.status, 200);
    assert.equal(callRes.data.success, true);
    assert.equal(callRes.data.last4, '7777');
    assert.equal(callRes.data.maskedPhone, '+91-XXXX-XX-7777');
    assert.ok(callRes.data.virtualBridge.includes('tel:'));

    // Verify call attempt was logged in database
    const orderAfterCall = db.findById('orders', orderP3Id);
    assert.ok(Array.isArray(orderAfterCall.callLogs));
    assert.equal(orderAfterCall.callLogs.length, 1);
    assert.equal(orderAfterCall.callLogs[0].callerRole, 'rider');

    // 3. Customer unreachable & returned-to-hub lifecycle transition
    const returnRes = await request(`/api/rider/orders/${orderP3Id}/lifecycle`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${riderToken}` },
      body: {
        lifecycleStatus: 'RETURNED_TO_HUB',
        returnReason: 'Customer unanswered after 10m wait',
        podImage: 'data:image/png;base64,doorstep_proof'
      }
    });
    assert.equal(returnRes.status, 200);
    const updatedOrder = db.findById('orders', orderP3Id);
    assert.equal(updatedOrder.lifecycleStatus, 'RETURNED_TO_HUB');
    assert.equal(updatedOrder.orderStatus, 'RETURNED_TO_HUB');
    assert.equal(updatedOrder.returnReason, 'Customer unanswered after 10m wait');
    assert.ok(updatedOrder.lifecycleTimestamps?.returnedToHubAt);

    // 4. Rider order offer accept/reject
    const offerOrderId = `order_offer_${Date.now()}`;
    db.insert('orders', {
      id: offerOrderId,
      orderNumber: 'BB-OFFER-1',
      userId: customerUser.id,
      customerName: customerUser.name,
      riderId: riderUser.id,
      partnerId: partnerUser.shopId,
      total: 600,
      totalAmount: 600,
      orderStatus: 'PREPARING',
      lifecycleStatus: 'PREPARING'
    });

    const acceptRes = await request(`/api/rider/orders/${offerOrderId}/accept`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${riderToken}` }
    });
    assert.equal(acceptRes.status, 200);
    assert.equal(acceptRes.data.success, true);

    const rejectRes = await request(`/api/rider/orders/${offerOrderId}/reject`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${riderToken}` },
      body: { reason: 'Delivery distance too far' }
    });
    assert.equal(rejectRes.status, 200);
    const rejectedOrder = db.findById('orders', offerOrderId);
    assert.equal(rejectedOrder.riderId, null, 'Rider must be unassigned upon rejection');

    db.delete('orders', orderP3Id);
    db.delete('orders', offerOrderId);
  });

  it('12. Phase 4: Rider and Partner onboarding document persistence and approvalStatus gating', async () => {
    const timestamp = Date.now();
    // Real base64 payloads: the document fields are validated as actual base64 image/PDF
    // data URIs (services/documentUpload.js), so a literal mock string is no longer accepted.
    const mockDlImage = `data:image/png;base64,${Buffer.from('mock_dl_image_data').toString('base64')}`;
    const mockRcImage = `data:image/png;base64,${Buffer.from('mock_rc_image_data').toString('base64')}`;
    const mockSelfieImage = `data:image/png;base64,${Buffer.from('mock_selfie_image_data').toString('base64')}`;
    const mockFssaiImage = `data:image/png;base64,${Buffer.from('mock_fssai_cert_data').toString('base64')}`;

    // 1. Rider onboarding with document KYC
    const riderRegRes = await request('/api/rider/register', {
      method: 'POST',
      body: {
        name: 'Test Onboarding Rider',
        email: `rider_onboarding_${timestamp}@brisketbox.com`,
        phone: '+91 99887 76655',
        password: 'Password@123',
        licenseNumber: 'KA-04-2026-DL',
        licenseDocImage: mockDlImage,
        rcDocImage: mockRcImage,
        selfieImage: mockSelfieImage,
        vehicleType: 'Electric 2-Wheeler (EV)',
        vehicleNumber: 'KA-04-EV-7777',
        upiId: 'rider@okaxis'
      }
    });

    assert.equal(riderRegRes.status, 201);
    assert.equal(riderRegRes.data.rider.approvalStatus, 'pending_approval');
    assert.equal(riderRegRes.data.rider.licenseNumber, 'KA-04-2026-DL');

    const createdRider = db.findById('users', riderRegRes.data.rider.id);
    assert.ok(createdRider, 'Rider record must be stored');
    assert.ok(createdRider.licenseDocId, 'licenseDocId must be saved');
    assert.ok(createdRider.licenseDocUrl, 'licenseDocUrl must be saved');
    assert.equal(createdRider.licenseDocImage, undefined, 'Base64 image must not be stored on user');
    assert.equal(createdRider.approvalStatus, 'pending_approval');

    // Admin endpoint fetches externalized documents
    const adminRiderDocsRes = await request(`/api/admin/users/${createdRider.id}/documents`, {
      headers: { Authorization: `Bearer ${adminToken}` }
    });
    assert.equal(adminRiderDocsRes.status, 200);
    assert.ok(Array.isArray(adminRiderDocsRes.data));
    assert.equal(adminRiderDocsRes.data.length, 3);
    const dlDoc = adminRiderDocsRes.data.find(d => d.docType === 'licenseDoc');
    // The list carries metadata only; the image itself is fetched per document.
    assert.equal(dlDoc?.data, undefined);
    assert.equal(dlDoc?.mimeType, 'image/png');
    const dlFull = await request(`/api/admin/users/${adminRiderDocsRes.data[0].userId}/documents/${dlDoc.id}`, {
      headers: { Authorization: `Bearer ${adminToken}` }
    });
    assert.equal(dlFull.data.data, mockDlImage);

    // Pending rider token cannot access operational endpoints
    const pendingRiderToken = makeToken(createdRider);
    const riderOrdersRes = await request('/api/rider/orders', {
      headers: { Authorization: `Bearer ${pendingRiderToken}` }
    });
    assert.equal(riderOrdersRes.status, 403);
    assert.equal(riderOrdersRes.data.approvalStatus, 'pending_approval');

    // 2. Partner shop onboarding with FSSAI certificate
    const partnerRegRes = await request('/api/partner/register', {
      method: 'POST',
      body: {
        shopName: 'Green Meadows Prime Butcher',
        ownerName: 'Master Butcher Kumar',
        email: `partner_onboarding_${timestamp}@brisketbox.com`,
        phone: '+91 98800 11223',
        password: 'Password@123',
        address: 'Mahadevapura Hub, Bengaluru',
        fssaiNumber: '12345678901234',
        fssaiDocImage: mockFssaiImage,
        operatingHours: '06:00 AM - 10:00 PM'
      }
    });

    assert.equal(partnerRegRes.status, 201);
    assert.equal(partnerRegRes.data.partner.approvalStatus, 'pending_approval');
    assert.equal(partnerRegRes.data.partner.fssaiNumber, '12345678901234');

    const createdPartner = db.findById('users', partnerRegRes.data.partner.id);
    assert.ok(createdPartner, 'Partner record must be stored');
    assert.equal(createdPartner.fssaiNumber, '12345678901234');
    assert.ok(createdPartner.fssaiDocId, 'fssaiDocId must be saved');
    assert.equal(createdPartner.fssaiDocImage, undefined, 'Base64 image must not be stored on user');
    assert.equal(createdPartner.approvalStatus, 'pending_approval');

    // Admin fetches partner documents
    const adminPartnerDocsRes = await request(`/api/admin/users/${createdPartner.id}/documents`, {
      headers: { Authorization: `Bearer ${adminToken}` }
    });
    assert.equal(adminPartnerDocsRes.status, 200);
    assert.equal(adminPartnerDocsRes.data.length, 1);
    assert.equal(adminPartnerDocsRes.data[0].docType, 'fssaiDoc');
    assert.equal(adminPartnerDocsRes.data[0].data, undefined, 'list carries metadata only');
    const fssaiFull = await request(`/api/admin/users/${createdPartner.id}/documents/${adminPartnerDocsRes.data[0].id}`, {
      headers: { Authorization: `Bearer ${adminToken}` }
    });
    assert.equal(fssaiFull.data.data, mockFssaiImage);

    // Pending partner token cannot access operational endpoints
    const pendingPartnerToken = makeToken(createdPartner);
    const partnerOrdersRes = await request('/api/partner/orders', {
      headers: { Authorization: `Bearer ${pendingPartnerToken}` }
    });
    assert.equal(partnerOrdersRes.status, 403);
    assert.equal(partnerOrdersRes.data.approvalStatus, 'pending_approval');

    // Clean up
    db.delete('users', createdRider.id);
    db.delete('users', createdPartner.id);
  });

  it('13. Fix 1: POST /api/rider/orders/:id/reject authorization and lifecycle gating', async () => {
    const otherRider = {
      id: `rider_unassigned_${Date.now()}`,
      name: 'Other Rider',
      email: `other.rider.${Date.now()}@example.com`,
      role: 'rider',
      approvalStatus: 'approved'
    };
    db.insert('users', otherRider);
    const otherRiderToken = makeToken(otherRider);

    const testOrderId = `order_reject_gate_${Date.now()}`;
    db.insert('orders', {
      id: testOrderId,
      orderNumber: 'BB-REJECT-1',
      userId: customerUser.id,
      riderId: riderUser.id,
      orderStatus: 'PREPARING',
      lifecycleStatus: 'PREPARING'
    });

    // 1. Unassigned rider gets 403 Forbidden
    const unassignedRejectRes = await request(`/api/rider/orders/${testOrderId}/reject`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${otherRiderToken}` },
      body: { reason: 'I did not receive this offer' }
    });
    assert.equal(unassignedRejectRes.status, 403);
    assert.match(unassignedRejectRes.data.error, /not assigned/i);

    // 2. Rejecting after pickup is rejected (400)
    db.update('orders', testOrderId, {
      lifecycleStatus: 'PICKED_UP',
      orderStatus: 'OUT_FOR_DELIVERY'
    });

    const postPickupRejectRes = await request(`/api/rider/orders/${testOrderId}/reject`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${riderToken}` },
      body: { reason: 'Too late to reject' }
    });
    assert.equal(postPickupRejectRes.status, 400);
    assert.match(postPickupRejectRes.data.error, /cannot reject order once picked up/i);

    // 3. Pre-pickup rejection by assigned rider succeeds (200)
    db.update('orders', testOrderId, {
      lifecycleStatus: 'READY_FOR_PICKUP',
      orderStatus: 'PREPARING'
    });

    const validRejectRes = await request(`/api/rider/orders/${testOrderId}/reject`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${riderToken}` },
      body: { reason: 'Vehicle puncture before pickup' }
    });
    assert.equal(validRejectRes.status, 200);
    assert.equal(validRejectRes.data.success, true);

    // 4. The run is offered to another rider automatically, never back to the one who rejected it
    const orderAfterReject = db.findById('orders', testOrderId);
    assert.equal(validRejectRes.data.reassigned, true, 'another approved rider exists, so the run must be re-offered');
    assert.ok(orderAfterReject.riderId, 'run must be offered to the next rider');
    assert.notEqual(orderAfterReject.riderId, riderUser.id, 'must not be re-offered to the rejecting rider');
    assert.equal(orderAfterReject.rejectionReason, 'Vehicle puncture before pickup');
    assert.deepEqual(orderAfterReject.riderRejectHistory.map(h => h.riderId), [riderUser.id]);

    // 5. If every rider rejects, no rider is ever offered the run twice and it lands in the admin queue
    const seen = new Set([riderUser.id]);
    let current = db.findById('orders', testOrderId);
    for (let guard = 0; current.riderId && guard < 50; guard++) {
      assert.ok(!seen.has(current.riderId), `rider ${current.riderId} was offered the run twice`);
      seen.add(current.riderId);
      const nextRiderUser = db.findById('users', current.riderId);
      const res = await request(`/api/rider/orders/${testOrderId}/reject`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${makeToken(nextRiderUser)}` },
        body: { reason: 'Busy' }
      });
      assert.equal(res.status, 200);
      current = db.findById('orders', testOrderId);
    }
    assert.equal(current.riderId, null, 'after all riders reject, the run returns to the dispatch queue');

    db.delete('orders', testOrderId);
    db.delete('users', otherRider.id);
  });

  it('14. Fix 2: POST /api/orders/:id/call rider/partner ownership and customer-call blocking for partners', async () => {
    const otherPartner = {
      id: `partner_other_${Date.now()}`,
      shopId: `shop_other_${Date.now()}`,
      name: 'Other Shop Partner',
      email: `other.partner.${Date.now()}@example.com`,
      role: 'partner',
      approvalStatus: 'approved'
    };
    db.insert('users', otherPartner);
    const otherPartnerToken = makeToken(otherPartner);

    const callOrderId = `order_call_auth_${Date.now()}`;
    db.insert('orders', {
      id: callOrderId,
      orderNumber: 'BB-CALL-1',
      userId: customerUser.id,
      customerPhone: '+91 99887 71122',
      partnerId: partnerUser.shopId,
      riderId: riderUser.id,
      assignedRider: {
        id: riderUser.id,
        name: riderUser.name,
        phone: '+91 98800 55443'
      },
      orderStatus: 'PREPARING'
    });

    // 1. Unassigned rider receives 403 when calling
    const otherRider = {
      id: `rider_call_unassigned_${Date.now()}`,
      name: 'Unassigned Fleet Rider',
      email: `unassigned.rider.${Date.now()}@example.com`,
      role: 'rider',
      approvalStatus: 'approved'
    };
    db.insert('users', otherRider);
    const otherRiderToken = makeToken(otherRider);

    const unassignedRiderCallRes = await request(`/api/orders/${callOrderId}/call`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${otherRiderToken}` }
    });
    assert.equal(unassignedRiderCallRes.status, 403);
    assert.match(unassignedRiderCallRes.data.error, /not assigned/i);

    // 2. Non-owner partner receives 403 when calling
    const nonOwnerPartnerCallRes = await request(`/api/orders/${callOrderId}/call`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${otherPartnerToken}` }
    });
    assert.equal(nonOwnerPartnerCallRes.status, 403);
    assert.match(nonOwnerPartnerCallRes.data.error, /do not own/i);

    // 3. Partner calling customer directly is blocked with 403
    const partnerToCustomerCallRes = await request(`/api/orders/${callOrderId}/call`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${partnerToken}` },
      body: { target: 'customer' }
    });
    assert.equal(partnerToCustomerCallRes.status, 403);
    assert.match(partnerToCustomerCallRes.data.error, /blocked from calling customers directly/i);

    // 4. Partner calling assigned rider succeeds with 200 and masks rider phone
    const partnerToRiderCallRes = await request(`/api/orders/${callOrderId}/call`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${partnerToken}` }
    });
    assert.equal(partnerToRiderCallRes.status, 200);
    assert.equal(partnerToRiderCallRes.data.target, 'rider');
    assert.equal(partnerToRiderCallRes.data.last4, '5443');
    assert.equal(partnerToRiderCallRes.data.maskedPhone, '+91-XXXX-XX-5443');

    // 5. Assigned rider calling customer succeeds with 200 and masks customer phone
    const riderToCustomerCallRes = await request(`/api/orders/${callOrderId}/call`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${riderToken}` }
    });
    assert.equal(riderToCustomerCallRes.status, 200);
    assert.equal(riderToCustomerCallRes.data.target, 'customer');
    assert.equal(riderToCustomerCallRes.data.last4, '1122');
    assert.equal(riderToCustomerCallRes.data.maskedPhone, '+91-XXXX-XX-1122');

    // Clean up
    db.delete('orders', callOrderId);
    db.delete('users', otherPartner.id);
    db.delete('users', otherRider.id);
  });

  it('15. Fix 3: POST /api/partner/payout-requests available balance enforcement and account masking', async () => {
    // 1. Partner with no bank or UPI configured returns 400 'Add a payout account first'
    const unconfiguredPartner = {
      id: `partner_unbanked_${Date.now()}`,
      shopId: `shop_unbanked_${Date.now()}`,
      name: 'Unbanked Butcher',
      email: `unbanked.${Date.now()}@example.com`,
      role: 'partner',
      approvalStatus: 'approved',
      bankName: '',
      bankAccountNumber: '',
      bankIfsc: '',
      upiId: ''
    };
    db.insert('users', unconfiguredPartner);
    const unbankedPartnerToken = makeToken(unconfiguredPartner);

    const noAccountRes = await request('/api/partner/payout-requests', {
      method: 'POST',
      headers: { Authorization: `Bearer ${unbankedPartnerToken}` },
      body: { amount: 1000 }
    });
    assert.equal(noAccountRes.status, 400);
    assert.match(noAccountRes.data.error, /add a payout account first/i);

    // 2. Partner with bank configured but 0 delivered orders has 0 available balance
    unconfiguredPartner.bankName = 'State Bank of India';
    unconfiguredPartner.bankAccountNumber = '556677889900';
    unconfiguredPartner.bankIfsc = 'SBIN0001234';
    db.update('users', unconfiguredPartner.id, unconfiguredPartner);

    const zeroBalanceRes = await request('/api/partner/payout-requests', {
      method: 'POST',
      headers: { Authorization: `Bearer ${unbankedPartnerToken}` },
      body: { amount: 500 }
    });
    assert.equal(zeroBalanceRes.status, 400);
    assert.match(zeroBalanceRes.data.error, /exceeds available balance/i);

    // 3. Insert delivered order: total ₹2000 -> 85% net payout = ₹1700
    const deliveredOrder = {
      id: `order_payout_test_${Date.now()}`,
      partnerId: unconfiguredPartner.shopId,
      orderStatus: 'DELIVERED',
      lifecycleStatus: 'DELIVERED',
      totalAmount: 2000,
      createdAt: new Date().toISOString()
    };
    db.insert('orders', deliveredOrder);

    // Requesting ₹2000 exceeds ₹1700 -> 400
    const overlimitRes = await request('/api/partner/payout-requests', {
      method: 'POST',
      headers: { Authorization: `Bearer ${unbankedPartnerToken}` },
      body: { amount: 2000 }
    });
    assert.equal(overlimitRes.status, 400);
    assert.match(overlimitRes.data.error, /exceeds available balance/i);

    // Requesting ₹1000 succeeds -> 201
    const validPayoutRes = await request('/api/partner/payout-requests', {
      method: 'POST',
      headers: { Authorization: `Bearer ${unbankedPartnerToken}` },
      body: { amount: 1000 }
    });
    assert.equal(validPayoutRes.status, 201);
    assert.equal(validPayoutRes.data.success, true);
    assert.equal(validPayoutRes.data.payoutRequest.amount, 1000);
    assert.equal(validPayoutRes.data.payoutRequest.bankAccountNumber, '****9900');
    assert.equal(validPayoutRes.data.availableBalance, 700);

    // Subsequent request of ₹800 exceeds remaining ₹700 -> 400
    const secondOverlimitRes = await request('/api/partner/payout-requests', {
      method: 'POST',
      headers: { Authorization: `Bearer ${unbankedPartnerToken}` },
      body: { amount: 800 }
    });
    assert.equal(secondOverlimitRes.status, 400);
    assert.match(secondOverlimitRes.data.error, /exceeds available balance/i);

    // Verify GET /api/partner/payout-requests returns masked account number
    const listPayoutRes = await request('/api/partner/payout-requests', {
      headers: { Authorization: `Bearer ${unbankedPartnerToken}` }
    });
    assert.equal(listPayoutRes.status, 200);
    assert.ok(Array.isArray(listPayoutRes.data));
    assert.equal(listPayoutRes.data[0].bankAccountNumber, '****9900');

    // Clean up
    db.delete('orders', deliveredOrder.id);
    db.delete('users', unconfiguredPartner.id);
  });

  it('16. Fix 4: SSE /api/events client filtering, PIN stripping, and rider.location routing', async () => {
    const serverModule = await import('../server.js');
    const broadcastEvent = serverModule.broadcastEvent;

    // Connect partner client
    const partnerController = new AbortController();
    const partnerRes = await fetch(`${baseUrl}/api/events`, {
      headers: { Authorization: `Bearer ${partnerToken}` },
      signal: partnerController.signal
    });
    assert.equal(partnerRes.status, 200);
    assert.ok(partnerRes.body);
    const partnerReader = partnerRes.body.getReader();
    const decoder = new TextDecoder();

    // Connect other customer client (who should not receive partner's order events)
    const otherCustController = new AbortController();
    const otherCustRes = await fetch(`${baseUrl}/api/events`, {
      headers: { Authorization: `Bearer ${otherCustomerToken}` },
      signal: otherCustController.signal
    });
    assert.equal(otherCustRes.status, 200);

    // Initial connected chunk
    await partnerReader.read();

    // Broadcast event for partnerUser's shop with sensitive PIN and pickupCode
    broadcastEvent('order.status_changed', {
      orderId: 'ORD-BROADCAST-1',
      partnerId: partnerUser.shopId,
      riderId: riderUser.id,
      userId: customerUser.id,
      deliveryPin: '9999',
      pickupCode: '1234',
      status: 'PACKED'
    });

    const { value: partnerChunk } = await partnerReader.read();
    const partnerText = decoder.decode(partnerChunk);
    assert.ok(partnerText.includes('ORD-BROADCAST-1'), 'Partner must receive their own shop order event');
    assert.ok(!partnerText.includes('9999'), 'deliveryPin must never be sent in SSE payload');
    assert.ok(!partnerText.includes('1234'), 'pickupCode must never be sent in SSE payload');

    // Broadcast rider location for customerUser
    broadcastEvent('rider.location', {
      orderId: 'ORD-BROADCAST-1',
      userId: customerUser.id,
      riderId: riderUser.id,
      location: { lat: 12.92, lng: 77.61 }
    });

    // Partner must NOT receive rider.location
    // Read next chunk with timeout to confirm partner did not receive it
    const partnerLocCheck = await Promise.race([
      partnerReader.read(),
      new Promise(resolve => setTimeout(() => resolve('timeout'), 150))
    ]);
    assert.equal(partnerLocCheck, 'timeout', 'Partner must not receive rider location stream');

    partnerController.abort();
    otherCustController.abort();
  });

  it('17. Fix 5: Server-side order auto-decline and dispatch reassignment hardening', async () => {
    const now = Date.now();
    const runId = Date.now().toString(36);

    // Create Partner B
    const partnerUserB = {
      id: `partner_b_${runId}`,
      shopId: `shop_b_${runId}`,
      name: 'Butcher Shop B',
      email: `partner.b.${runId}@example.com`,
      role: 'partner',
      approvalStatus: 'approved'
    };
    db.insert('users', partnerUserB);
    const partnerTokenB = makeToken(partnerUserB);

    // 1. Unassigned paid order older than 3 minutes (createdAt 10m ago, partnerId null)
    const unassignedPaidOrderId = `order_unassigned_${runId}`;
    db.insert('orders', {
      id: unassignedPaidOrderId,
      orderNumber: `BB-UNASSIGNED-${runId}`,
      partnerId: null,
      partnerAssignedAt: null,
      userId: customerUser.id,
      orderStatus: 'CONFIRMED',
      lifecycleStatus: 'CONFIRMED',
      paymentStatus: 'PAID',
      totalAmount: 649,
      createdAt: new Date(now - 10 * 60 * 1000).toISOString()
    });

    // 2. Order assigned to Partner A 4 minutes ago, unaccepted
    const partnerAOrderId = `order_partner_a_${runId}`;
    db.insert('orders', {
      id: partnerAOrderId,
      orderNumber: `BB-PARTNERA-${runId}`,
      partnerId: partnerUser.shopId,
      partnerAssignedAt: new Date(now - 4 * 60 * 1000).toISOString(),
      userId: customerUser.id,
      orderStatus: 'CONFIRMED',
      lifecycleStatus: 'CONFIRMED',
      stockDeducted: true,
      items: [{ productId: testProduct.id, quantity: 1 }],
      createdAt: new Date(now - 15 * 60 * 1000).toISOString()
    });

    // 3. Partner B loads its orders -> does NOT affect Partner A or unassigned orders
    const resB = await request('/api/partner/orders', {
      headers: { Authorization: `Bearer ${partnerTokenB}` }
    });
    assert.equal(resB.status, 200);

    const partnerABefore = db.findById('orders', partnerAOrderId);
    assert.equal(partnerABefore.partnerId, partnerUser.shopId, 'Partner B load must not touch Partner A order');
    assert.equal(partnerABefore.needsReassignment, undefined, 'needsReassignment not set yet');

    const unassignedBefore = db.findById('orders', unassignedPaidOrderId);
    assert.equal(unassignedBefore.orderStatus, 'CONFIRMED', 'Unassigned order must NOT be declined');
    assert.equal(unassignedBefore.partnerId, null);

    // 4. Partner A loads its orders -> Partner A's stale order is offered to the next shop automatically
    const resA = await request('/api/partner/orders', {
      headers: { Authorization: `Bearer ${partnerToken}` }
    });
    assert.equal(resA.status, 200);

    const partnerAAfter = db.findById('orders', partnerAOrderId);
    assert.ok(partnerAAfter.partnerId, 'order must be offered to another available shop');
    assert.notEqual(partnerAAfter.partnerId, partnerUser.shopId, 'never re-offered to the shop that timed out');
    assert.ok(partnerAAfter.partnerAssignedAt, 'new 3-minute window starts for the new shop');
    assert.equal(partnerAAfter.needsReassignment, false, 'no admin action needed when another shop took it');
    assert.equal(partnerAAfter.orderStatus, 'CONFIRMED', 'Must NOT be cancelled on single shop timeout');
    assert.equal(partnerAAfter.stockDeducted, true, 'Stock must NOT be released on reassignment');
    assert.equal(Array.isArray(partnerAAfter.partnerDeclineHistory), true);
    assert.equal(partnerAAfter.partnerDeclineHistory.length, 1);
    assert.equal(partnerAAfter.partnerDeclineHistory[0].partnerId, partnerUser.shopId);
    assert.equal(partnerAAfter.partnerDeclineHistory[0].reason, 'timeout_no_response');

    // 5. Scheduled order for slot 5 hours away is NOT touched
    const futureDate = new Date(now + 5 * 3600 * 1000);
    const dateStr = futureDate.toISOString().slice(0, 10);
    const futureHour = String(futureDate.getHours()).padStart(2, '0');
    const futureEndHour = String((futureDate.getHours() + 2) % 24).padStart(2, '0');
    const futureSlotId = `${dateStr}_${futureHour}-${futureEndHour}`;

    const scheduledOrderId = `order_scheduled_${runId}`;
    db.insert('orders', {
      id: scheduledOrderId,
      orderNumber: `BB-SCHED-${runId}`,
      partnerId: partnerUser.shopId,
      partnerAssignedAt: new Date(now - 5 * 60 * 1000).toISOString(), // assigned 5 mins ago
      deliverySlotId: futureSlotId,
      slotStartTime: futureDate.toISOString(),
      userId: customerUser.id,
      orderStatus: 'CONFIRMED',
      lifecycleStatus: 'CONFIRMED',
      createdAt: new Date(now - 10 * 60 * 1000).toISOString()
    });

    await request('/api/partner/orders', {
      headers: { Authorization: `Bearer ${partnerToken}` }
    });

    const scheduledAfter = db.findById('orders', scheduledOrderId);
    assert.equal(scheduledAfter.partnerId, partnerUser.shopId, 'Scheduled order 5h away must not be touched');
    assert.equal(scheduledAfter.needsReassignment || false, false);

    // 6. After 3 partner timeouts, order is cancelled with stock released, slot released, and refund state set
    const initialProduct = db.findById('products', testProduct.id);
    const initialStock = initialProduct.stock;

    const order3TimeoutsId = `order_3timeouts_${runId}`;
    db.insert('orders', {
      id: order3TimeoutsId,
      orderNumber: `BB-3TIMEOUT-${runId}`,
      partnerId: partnerUser.shopId,
      partnerAssignedAt: new Date(now - 4 * 60 * 1000).toISOString(),
      userId: customerUser.id,
      orderStatus: 'CONFIRMED',
      lifecycleStatus: 'CONFIRMED',
      paymentStatus: 'PAID',
      totalAmount: 499,
      stockDeducted: true,
      slotReleased: false,
      deliverySlotId: '2026-11-28_18-20',
      items: [{ productId: testProduct.id, quantity: 1, name: testProduct.name, price: testProduct.price }],
      partnerDeclineHistory: [
        { partnerId: 'partner_shop_1', reason: 'timeout_no_response', at: new Date(now - 12 * 60 * 1000).toISOString() },
        { partnerId: 'partner_shop_2', reason: 'timeout_no_response', at: new Date(now - 8 * 60 * 1000).toISOString() }
      ],
      createdAt: new Date(now - 15 * 60 * 1000).toISOString(),
      paidAt: new Date(now - 15 * 60 * 1000).toISOString()
    });

    await request('/api/partner/orders', {
      headers: { Authorization: `Bearer ${partnerToken}` }
    });

    const order3After = db.findById('orders', order3TimeoutsId);
    assert.equal(order3After.orderStatus, 'CANCELLED', 'Order must be CANCELLED after 3 partner timeouts');
    assert.equal(order3After.stockDeducted, false, 'Stock must be marked un-deducted');
    assert.equal(order3After.slotReleased, true, 'Delivery slot must be released');
    assert.equal(order3After.paymentStatus, 'REFUND_PENDING', 'Refund state must be REFUND_PENDING');
    assert.equal(order3After.refundAmount, 499, 'Refund amount must equal totalAmount');

    const updatedProduct = db.findById('products', testProduct.id);
    assert.equal(updatedProduct.stock, initialStock + 1, 'Product stock must be restored by cancelOrder');

    // 7. Scheduled order paid a day before its slot: first shop timeout must reassign, not cancel.
    // Its acceptance window opened 20 min ago (slot starts in 40 min), so the 30-min rule must not fire
    // just because payment happened 24h ago.
    const soonSlotStart = new Date(now + 40 * 60 * 1000);
    const paidEarlyOrderId = `order_paid_early_${runId}`;
    db.insert('orders', {
      id: paidEarlyOrderId,
      orderNumber: `BB-PAIDEARLY-${runId}`,
      partnerId: partnerUser.shopId,
      partnerAssignedAt: new Date(now - 4 * 60 * 1000).toISOString(),
      slotStartTime: soonSlotStart.toISOString(),
      userId: customerUser.id,
      orderStatus: 'CONFIRMED',
      lifecycleStatus: 'CONFIRMED',
      paymentStatus: 'PAID',
      totalAmount: 549,
      stockDeducted: true,
      createdAt: new Date(now - 24 * 3600 * 1000).toISOString(),
      paidAt: new Date(now - 24 * 3600 * 1000).toISOString()
    });

    // Pause every other shop so no one else can take it: it must fall back to the admin queue.
    const otherShops = db.get('users').filter(u => u.role === 'partner' && u.id !== partnerUser.id && u.acceptingOrders !== false);
    otherShops.forEach(u => db.update('users', u.id, { acceptingOrders: false }));

    await request('/api/partner/orders', {
      headers: { Authorization: `Bearer ${partnerToken}` }
    });

    otherShops.forEach(u => db.update('users', u.id, { acceptingOrders: true }));

    const paidEarlyAfter = db.findById('orders', paidEarlyOrderId);
    assert.equal(paidEarlyAfter.orderStatus, 'CONFIRMED', 'Early-paid scheduled order must NOT be cancelled on first timeout');
    assert.equal(paidEarlyAfter.needsReassignment, true, 'With no other shop accepting, order returns to dispatch queue');
    assert.equal(paidEarlyAfter.partnerId, null);
    assert.equal(paidEarlyAfter.paymentStatus, 'PAID', 'No refund on reassignment');

    // Clean up
    db.delete('orders', unassignedPaidOrderId);
    db.delete('orders', partnerAOrderId);
    db.delete('orders', scheduledOrderId);
    db.delete('orders', order3TimeoutsId);
    db.delete('orders', paidEarlyOrderId);
    db.delete('users', partnerUserB.id);
  });

  it('18. Auto-dispatch: store pause is persisted and a new COD order is routed to a live shop', async () => {
    // Pause every shop except partnerUser, then pause partnerUser via the API.
    const others = db.get('users').filter(u => u.role === 'partner' && u.id !== partnerUser.id && u.acceptingOrders !== false);
    others.forEach(u => db.update('users', u.id, { acceptingOrders: false }));

    try {
      const bad = await request('/api/partner/store-status', {
        method: 'PATCH', headers: { Authorization: `Bearer ${partnerToken}` }, body: { acceptingOrders: 'no' }
      });
      assert.equal(bad.status, 400);

      const pause = await request('/api/partner/store-status', {
        method: 'PATCH', headers: { Authorization: `Bearer ${partnerToken}` }, body: { acceptingOrders: false }
      });
      assert.equal(pause.status, 200);
      assert.equal(db.findById('users', partnerUser.id).acceptingOrders, false, 'pause persisted server-side');

      const me = await request('/api/partner/me', { headers: { Authorization: `Bearer ${partnerToken}` } });
      assert.equal(me.data.acceptingOrders, false);

      // Customers cannot toggle a shop
      const forbidden = await request('/api/partner/store-status', {
        method: 'PATCH', headers: { Authorization: `Bearer ${customerToken}` }, body: { acceptingOrders: true }
      });
      assert.equal(forbidden.status, 403);

      // With every shop paused, a COD order goes to the admin dispatch queue
      const placeOrder = () => request('/api/orders', {
        method: 'POST',
        headers: { Authorization: `Bearer ${customerToken}` },
        body: { items: [{ productId: testProduct.id, quantity: 1 }], paymentMethod: 'cash', deliveryAddress: 'Dispatch test lane' }
      });
      const queued = await placeOrder();
      assert.equal(queued.status, 201, JSON.stringify(queued.data));
      const queuedOrder = db.findById('orders', (queued.data.order || queued.data).id);
      assert.equal(queuedOrder.partnerId, null);
      assert.equal(queuedOrder.needsReassignment, true);

      // Shop goes live -> the next COD order is auto-assigned to it, no admin step needed
      await request('/api/partner/store-status', {
        method: 'PATCH', headers: { Authorization: `Bearer ${partnerToken}` }, body: { acceptingOrders: true }
      });
      const routed = await placeOrder();
      assert.equal(routed.status, 201, JSON.stringify(routed.data));
      const routedOrder = db.findById('orders', (routed.data.order || routed.data).id);
      assert.equal(routedOrder.partnerId, partnerUser.shopId);
      assert.ok(routedOrder.partnerAssignedAt);
      assert.equal(routedOrder.needsReassignment, false);

      // ...and it shows up in that shop's own order list
      const list = await request('/api/partner/orders', { headers: { Authorization: `Bearer ${partnerToken}` } });
      assert.ok(list.data.some(o => o.id === routedOrder.id), 'routed order visible to the shop');

      db.delete('orders', queuedOrder.id);
      db.delete('orders', routedOrder.id);
    } finally {
      others.forEach(u => db.update('users', u.id, { acceptingOrders: true }));
      db.update('users', partnerUser.id, { acceptingOrders: true });
    }
  });

  it('19. A rider going online picks up the oldest run waiting for a rider, never one they rejected', async () => {
    const runId = Date.now().toString(36);
    const now = Date.now();
    const rejectedRun = { id: `wait_rej_${runId}`, userId: customerUser.id, partnerId: partnerUser.shopId, riderId: null,
      orderStatus: 'CONFIRMED', lifecycleStatus: 'CONFIRMED', createdAt: new Date(now - 30 * 60000).toISOString(),
      riderRejectHistory: [{ riderId: riderUser.id, reason: 'Busy', at: new Date(now - 20 * 60000).toISOString() }] };
    const oldest = { id: `wait_old_${runId}`, userId: customerUser.id, partnerId: partnerUser.shopId, riderId: null,
      orderStatus: 'PREPARING', lifecycleStatus: 'PREPARING', createdAt: new Date(now - 25 * 60000).toISOString() };
    const newer = { id: `wait_new_${runId}`, userId: customerUser.id, partnerId: partnerUser.shopId, riderId: null,
      orderStatus: 'CONFIRMED', lifecycleStatus: 'CONFIRMED', createdAt: new Date(now - 5 * 60000).toISOString() };
    const cancelled = { id: `wait_cxl_${runId}`, userId: customerUser.id, riderId: null,
      orderStatus: 'CANCELLED', lifecycleStatus: 'CANCELLED', createdAt: new Date(now - 60 * 60000).toISOString() };
    [rejectedRun, oldest, newer, cancelled].forEach(o => db.insert('orders', o));
    // Older waiting orders left by other tests must not interfere
    const stale = db.get('orders').filter(o => !o.riderId && ['CONFIRMED', 'PREPARING', 'READY_FOR_PICKUP'].includes(o.orderStatus)
      && ![rejectedRun.id, oldest.id, newer.id].includes(o.id));
    stale.forEach(o => db.update('orders', o.id, { riderId: 'parked_for_test' }));

    try {
      const res = await request('/api/rider/status', {
        method: 'PATCH', headers: { Authorization: `Bearer ${riderToken}` }, body: { online: true }
      });
      assert.equal(res.status, 200);
      assert.equal(res.data.pickedUpWaitingOrderId, oldest.id);
      assert.equal(db.findById('orders', oldest.id).riderId, riderUser.id);
      assert.equal(db.findById('orders', rejectedRun.id).riderId, null, 'never re-offered a run the rider rejected');
      assert.equal(db.findById('orders', newer.id).riderId, null, 'one run per toggle');
      assert.equal(db.findById('orders', cancelled.id).riderId, null);

      // Going offline assigns nothing
      const off = await request('/api/rider/status', {
        method: 'PATCH', headers: { Authorization: `Bearer ${riderToken}` }, body: { online: false }
      });
      assert.equal(off.data.pickedUpWaitingOrderId, undefined);
      assert.equal(db.findById('orders', newer.id).riderId, null);
    } finally {
      stale.forEach(o => db.update('orders', o.id, { riderId: null }));
      [rejectedRun, oldest, newer, cancelled].forEach(o => db.delete('orders', o.id));
    }
  });
});
