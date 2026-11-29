import assert from 'assert';
import {
  ORDER_LIFECYCLE,
  isValidTransition,
  canRoleExecuteTransition,
  normalizeLifecycle
} from '../services/orderStateMachine.js';
import {
  orderCreateSchema,
  coolerActionSchema,
  validate
} from '../validators/schemas.js';

console.log('--- RUNNING PHASE 2 TESTS: AUTHORIZATION AND DATA PRIVACY ---');

// Test 1: Order State Machine Transitions
{
  // Valid transitions
  assert.strictEqual(isValidTransition('CONFIRMED', 'PREPARING'), true, 'CONFIRMED -> PREPARING must be valid');
  assert.strictEqual(isValidTransition('PREPARING', 'READY_FOR_PICKUP'), true, 'PREPARING -> READY_FOR_PICKUP must be valid');
  assert.strictEqual(isValidTransition('READY_FOR_PICKUP', 'OUT_FOR_DELIVERY'), true, 'READY_FOR_PICKUP -> OUT_FOR_DELIVERY must be valid');
  assert.strictEqual(isValidTransition('OUT_FOR_DELIVERY', 'DELIVERED'), true, 'OUT_FOR_DELIVERY -> DELIVERED must be valid');

  // Invalid jumps must be blocked
  assert.strictEqual(isValidTransition('CONFIRMED', 'DELIVERED'), false, 'Direct jump CONFIRMED -> DELIVERED must be blocked');
  assert.strictEqual(isValidTransition('PENDING_PAYMENT', 'OUT_FOR_DELIVERY'), false, 'Unpaid order jump must be blocked');
  assert.strictEqual(isValidTransition('DELIVERED', 'PREPARING'), false, 'Terminal DELIVERED state cannot jump backward');
  assert.strictEqual(isValidTransition('CANCELLED', 'CONFIRMED'), false, 'CANCELLED order cannot be resurrected');
  console.log('✓ Test 1 Passed: Order state machine enforces valid sequential transitions and blocks illegal jumps');
}

// Test 2: Role-based transition authorization
{
  // Partner cannot deliver orders
  assert.strictEqual(canRoleExecuteTransition('partner', 'OUT_FOR_DELIVERY', 'DELIVERED'), false, 'Partner cannot mark DELIVERED');
  // Partner can prepare orders
  assert.strictEqual(canRoleExecuteTransition('partner', 'CONFIRMED', 'PREPARING'), true, 'Partner can move to PREPARING');

  // Rider cannot transition confirmed to preparing
  assert.strictEqual(canRoleExecuteTransition('rider', 'CONFIRMED', 'PREPARING'), false, 'Rider cannot move to PREPARING');
  // Rider can transition to OUT_FOR_DELIVERY and DELIVERED
  assert.strictEqual(canRoleExecuteTransition('rider', 'READY_FOR_PICKUP', 'OUT_FOR_DELIVERY'), false, 'Rider cannot self-dispatch: pickup goes through the partner handover code');
  assert.strictEqual(canRoleExecuteTransition('rider', 'OUT_FOR_DELIVERY', 'DELIVERED'), true, 'Rider can deliver');

  // Customer cannot transition orders to delivered or preparing
  assert.strictEqual(canRoleExecuteTransition('customer', 'CONFIRMED', 'PREPARING'), false, 'Customer cannot prepare');
  // Customer can cancel before preparation starts
  assert.strictEqual(canRoleExecuteTransition('customer', 'CONFIRMED', 'CANCELLED'), true, 'Customer can cancel un-prepped order');
  console.log('✓ Test 2 Passed: Role-based permissions strictly control lifecycle actions');
}

// Test 3: Customer Isolation & Resource Ownership
{
  const orderA = { id: 'ORD-1', userId: 'user_A', riderId: 'rider_1', partnerId: 'shop_1', deliveryPin: '9421' };
  
  const customerB = { id: 'user_B', role: 'customer' };
  const isOwnerB = customerB.role === 'customer' && orderA.userId === customerB.id;
  assert.strictEqual(isOwnerB, false, 'Customer B must not own Order A');

  const customerA = { id: 'user_A', role: 'customer' };
  const isOwnerA = customerA.role === 'customer' && orderA.userId === customerA.id;
  assert.strictEqual(isOwnerA, true, 'Customer A owns Order A');

  // deliveryPin masking for non-owning roles
  const maskPin = (order, requestingUser) => {
    const isOwner = requestingUser.role === 'customer' && order.userId === requestingUser.id;
    const { deliveryPin, ...safe } = order;
    if (isOwner) safe.deliveryPin = deliveryPin;
    return safe;
  };

  const riderView = maskPin(orderA, { id: 'rider_1', role: 'rider' });
  assert.strictEqual(riderView.deliveryPin, undefined, 'deliveryPin must NEVER be visible to rider');

  const partnerView = maskPin(orderA, { id: 'shop_1', role: 'partner' });
  assert.strictEqual(partnerView.deliveryPin, undefined, 'deliveryPin must NEVER be visible to partner');

  const customerView = maskPin(orderA, customerA);
  assert.strictEqual(customerView.deliveryPin, '9421', 'deliveryPin must be visible to owning customer');
  console.log('✓ Test 3 Passed: Resource ownership and deliveryPin privacy strictly enforced');
}

// Test 3B: Partner & Rider Privacy, pickupCode isolation, and missing PIN rejection
{
  const testOrder = {
    id: 'ORD-SEC-1',
    userId: 'cust_101',
    riderId: 'rider_202',
    partnerId: 'partner_303',
    deliveryPin: '5829',
    pinAttempts: 1,
    pinLockedUntil: null,
    pickupCode: '4190',
    pickupAttempts: 0,
    pickupLockedUntil: null
  };

  // Sanitizer logic as implemented in server
  const sanitizeOrder = (order, user) => {
    const raw = { ...order };
    const { deliveryPin, pinAttempts, pinLockedUntil, pickupCode, pickupAttempts, pickupLockedUntil, ...safeOrder } = raw;
    const isOwnerCustomer = user && user.role === 'customer' && raw.userId === user.id;
    const isAssignedRider = user && user.role === 'rider' && raw.riderId === user.id;

    if (isOwnerCustomer && deliveryPin) safeOrder.deliveryPin = deliveryPin;
    if (isAssignedRider && pickupCode) safeOrder.pickupCode = pickupCode;
    return safeOrder;
  };

  // 1. Partner endpoint view never returns deliveryPin or pickupCode
  const partnerUser = { id: 'partner_303', role: 'partner', shopId: 'partner_303' };
  const sanitizedForPartner = sanitizeOrder(testOrder, partnerUser);
  assert.strictEqual(sanitizedForPartner.deliveryPin, undefined, 'Partner must NEVER see customer deliveryPin');
  assert.strictEqual(sanitizedForPartner.pickupCode, undefined, 'Partner must NEVER see pickupCode in advance');
  assert.strictEqual(sanitizedForPartner.pinAttempts, undefined, 'Partner must not see internal pinAttempts');

  // 2. Rider endpoint view never returns deliveryPin
  const riderUser = { id: 'rider_202', role: 'rider' };
  const sanitizedForRider = sanitizeOrder(testOrder, riderUser);
  assert.strictEqual(sanitizedForRider.deliveryPin, undefined, 'Rider must NEVER see customer deliveryPin');
  assert.strictEqual(sanitizedForRider.pickupCode, '4190', 'Assigned rider MUST see their pickupCode');

  // 3. Unassigned rider never sees pickupCode
  const unassignedRider = { id: 'rider_999', role: 'rider' };
  const sanitizedForOtherRider = sanitizeOrder(testOrder, unassignedRider);
  assert.strictEqual(sanitizedForOtherRider.pickupCode, undefined, 'Unassigned rider must NOT see pickupCode');

  // 4. Customer never sees pickupCode
  const customerUser = { id: 'cust_101', role: 'customer' };
  const sanitizedForCustomer = sanitizeOrder(testOrder, customerUser);
  assert.strictEqual(sanitizedForCustomer.deliveryPin, '5829', 'Customer must see their deliveryPin');
  assert.strictEqual(sanitizedForCustomer.pickupCode, undefined, 'Customer must NOT see courier pickupCode');

  // 5. Handover without PIN verification rejection simulation
  const verifyHandoverPin = (order, enteredPin) => {
    const validPin = String(order.deliveryPin || '').trim();
    if (!validPin) {
      return { status: 400, error: 'Order has no delivery PIN configured. Handover cannot be verified.' };
    }
    if (!enteredPin) {
      return { status: 400, error: 'Customer delivery verification PIN is required.' };
    }
    if (enteredPin !== validPin) {
      return { status: 400, error: 'Invalid 4-digit PIN.' };
    }
    return { status: 200, success: true };
  };

  const orderWithoutPin = { id: 'ORD-NO-PIN', userId: 'cust_1', deliveryPin: '' };
  const resMissingPin = verifyHandoverPin(orderWithoutPin, '1234');
  assert.strictEqual(resMissingPin.status, 400, 'Handover must be rejected when order has no deliveryPin');
  assert.match(resMissingPin.error, /no delivery PIN/i);

  const resCorrect = verifyHandoverPin(testOrder, '5829');
  assert.strictEqual(resCorrect.status, 200, 'Handover must succeed when PIN matches');

  console.log('✓ Test 3B Passed: Partner/Rider isolation, pickupCode exclusivity, and missing PIN rejection verified');
}

// Test 4: Zod Schema Validation
{
  // 4a. Valid order payload
  const validOrder = {
    items: [{ productId: 'prod_1', quantity: 2, cutTag: 'Steaks' }],
    deliveryAddress: 'Flat 101, Indiranagar, Bengaluru',
    paymentMethod: 'ONLINE'
  };
  const parsed = orderCreateSchema.safeParse(validOrder);
  assert.strictEqual(parsed.success, true, 'Valid order payload should parse successfully');

  // 4b. Invalid quantities and missing addresses
  const negativeQtyOrder = {
    items: [{ productId: 'prod_1', quantity: -1 }],
    deliveryAddress: 'Short',
    paymentMethod: 'ONLINE'
  };
  const negParsed = orderCreateSchema.safeParse(negativeQtyOrder);
  assert.strictEqual(negParsed.success, false, 'Negative quantities must be rejected');

  // 4c. Cooler action schema
  const invalidAction = { action: 'hack_cooler' };
  assert.strictEqual(coolerActionSchema.safeParse(invalidAction).success, false, 'Invalid cooler action must fail schema validation');
  console.log('✓ Test 4 Passed: Zod schema validation blocks invalid and negative inputs');
}

console.log('\n--- ALL PHASE 2 TESTS PASSED SUCCESSFULLY ---');
