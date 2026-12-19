export interface WalletTransaction {
  id: string;
  amount: number;
  type: 'credit' | 'debit';
  title: string;
  description: string;
  date: string;
  balanceAfter: number;
  orderId?: string;
  coolerId?: string;
}

export interface RiderProfileChange {
  id: string;
  changes: Partial<Record<'phone' | 'vehicleType' | 'vehicleNumber' | 'licenseNumber' | 'upiId', string>>;
  previous: Record<string, string>;
  documents: Partial<Record<'licenseDoc' | 'rcDoc', { id: string; url: string }>>;
  requestedAt: string;
}

export interface User {
  id: string;
  /** Saved delivery addresses, kept on the account so the website and the app share them */
  savedAddresses?: Array<{ id: string; type: 'home' | 'work' | 'other'; text: string; isDefault?: boolean }>;
  name: string;
  email: string;
  role: 'customer' | 'admin' | 'rider' | 'partner' | 'delivery' | 'editor';
  approvalStatus?: 'approved' | 'rejected' | 'suspended' | 'pending_approval';
  shopId?: string;
  shopName?: string;
  vehicleType?: string;
  vehicleNumber?: string;
  licenseNumber?: string;
  licenseDocImage?: string;
  rcDocImage?: string;
  selfieImage?: string;
  fssaiDocImage?: string;
  online?: boolean;
  isOnline?: boolean;
  acceptingOrders?: boolean;
  rating?: number | null;
  ratingCount?: number;
  /** Rider's requested change to phone / vehicle / licence / UPI, waiting for Operations. */
  pendingProfileChange?: RiderProfileChange | null;
  lastProfileChange?: { id: string; status: 'approved' | 'rejected'; fields: string[]; note?: string; decidedAt: string } | null;
  earningsToday?: number;
  deliveriesToday?: number;
  fssaiNumber?: string;
  phone?: string;
  city?: string;
  address?: string;
  walletBalance?: number;
  walletTransactions?: WalletTransaction[];
  activeCoolersCount?: number;
  upiId?: string;
  bankName?: string;
  bankAccountNumber?: string;
  bankIfsc?: string;
  bankAccountMasked?: string;
  totalDeliveries?: number;
  avatar?: string;
  googleId?: string;
  authProvider?: 'local' | 'google';
  emailVerified?: boolean;
  totalOrders?: number;
  totalSpent?: number;
  cashInHand?: number;
  createdAt?: string;
}

export interface WeightOption {
  weight: string; // '500g' | '800g' | '1kg'
  label: string;
  price: number; // BrisketBox discounted price (less than market)
  mrp: number;   // Local market price
  discountPercent: number;
  savings: number;
  netWeight: string;
  grossWeight: string;
  pieces?: string;
  serves?: string;
  badge?: string;
}

export interface Product {
  id: string;
  name: string;
  category: string;
  description: string;
  price: number; // in INR ₹
  mrp?: number;
  unit: string;
  netWeight?: string;
  grossWeight?: string;
  pieces?: string;
  serves?: string;
  eta?: string;
  chillingMethod: string;
  catchDate?: string;
  origin?: string;
  cutStyle: string;
  stock: number;
  image?: string;
  imageUrl?: string;
  vacuumSealed?: boolean;
  featured?: boolean;
  partnerId?: string;
  partnerName?: string;
  partnerAssignedAt?: string;
  partnerAcceptedAt?: string;
  partnerDeclinedAt?: string;
  partnerDeclineHistory?: Array<{ partnerId: string; reason?: string; at?: string }>;
  needsReassignment?: boolean;
  inStock?: boolean;
  rating?: number;
  reviewsCount?: number;
  weightOptions?: WeightOption[];
  priceUpdatedAt?: string;
}

export interface CartItem {
  id?: string;
  product: Product;
  quantity: number;
  selectedCutStyle?: string;
  selectedWeight?: string;
  unitPrice?: number;
  unitMrp?: number;
}

export interface TempLogEntry {
  time: string;
  temp: number;
  event: string;
  source?: 'STAFF_CHECK' | 'SENSOR';
  recordedBy?: string | null;
  at?: string | null;
}

export interface OrderItem {
  productId: string;
  name: string;
  price: number;
  quantity: number;
  unit: string;
  netWeight?: string;
  chillingMethod?: string;
  cutStyle?: string;
  image?: string;
  imageUrl?: string;
}

export interface AddressDetails {
  fullName?: string;
  phone?: string;
  email?: string;
  flatNo?: string;
  building?: string;
  street?: string;
  city?: string;
  state?: string;
  pincode?: string;
  instructions?: string;
  lat?: number;
  lng?: number;
}

export interface DeliveryAddress {
  id: string;
  tag: 'Home' | 'Work' | 'Other';
  flatNo: string;
  building?: string;
  street: string;
  area: string;
  city: string;
  state?: string;
  pincode: string;
  formattedAddress: string;
}

export type OrderPipelineStatus = 
  | 'PENDING'
  | 'CONFIRMED'
  | 'PREPARING'
  | 'QUALITY_CHECK'
  | 'PACKED'
  | 'RIDER_ASSIGNED'
  | 'PICKED_UP'
  | 'OUT_FOR_DELIVERY'
  | 'DELIVERED'
  | 'COOLER_RETURNED'
  | 'CANCELLED';

export type PaymentStatus = 'PENDING' | 'PAID' | 'FAILED' | 'REFUNDED' | 'REFUND_PENDING';

/** Ordered vs packed weight for each weighed line, recorded when the shop packs the order. */
export interface WeightReport {
  items: Array<{
    productId: string;
    name: string;
    orderedGrams: number;
    packedGrams: number | null;
    status: 'full' | 'under' | 'unweighed';
    refund: number;
  }>;
  allFull: boolean;
  totalRefund: number;
  at?: string;
}

export interface Order {
  id: string;
  orderNumber?: string;
  userId: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  deliveryAddress: string;
  addressDetails?: AddressDetails;
  city: string;
  items: OrderItem[];
  subtotal: number;
  discountAmount?: number;
  couponCode?: string | null;
  shippingFee: number;
  walletDeduction?: number;
  walletPaid?: boolean;
  total: number;
  totalAmount?: number;
  status: string;
  orderStatus?: OrderPipelineStatus;
  paymentMethod: string;
  paymentStatus?: PaymentStatus;
  razorpayOrderId?: string;
  razorpayPaymentId?: string;
  razorpaySignature?: string;
  coolerId: string;
  coolerModel: string;
  refundId?: string;
  refundTxnId?: string;
  refundProcessedAt?: string;
  liveTemp?: number | null;
  deliveryExecutive?: string;
  tempLog: TempLogEntry[];
  deliverySlot: string;
  deliverySlotId?: string | null;
  deliveryType?: 'scheduled' | 'express';
  expressFee?: number;
  promisedBy?: string | null;
  rescheduleCount?: number;
  customerPolicy?: {
    canCancel: boolean;
    cancelReason: string | null;
    canReschedule: boolean;
    rescheduleReason: string | null;
    cancelUntil: string | null;
  };
  trackingCode: string;
  createdAt: string;
  deliveryNotes?: string;
  tipAmount?: number;
  deliveryPin?: string;
  pickupCode?: string;
  riderAcceptedAt?: string | null;
  pickupAttempts?: number;
  pickupLockedUntil?: string | null;
  coolerReturned?: boolean;
  coolerDetails?: Cooler;
  weighedWeight?: number | string;
  batchLotId?: string;
  sealTag?: string;
  butcherName?: string;
  weightReport?: WeightReport | null;
  passportToken?: string | null;
  packPhotoId?: string | null;
  packPhotoAt?: string | null;
  groupOrderId?: string | null;
  groupCode?: string | null;
  groupBuilding?: string | null;
  /** Delivery city (Bengaluru, Kolkata or Mumbai). */
  serviceCity?: string | null;
  isPreorder?: boolean;
  specialDayName?: string | null;
  podImage?: string;
  handoverNotes?: string;
  deliveredAt?: string;
  packedAt?: string;
  outForDeliveryAt?: string;
  lifecycleTimestamps?: {
    confirmedAt?: string;
    preparingAt?: string;
    packedAt?: string;
    outForDeliveryAt?: string;
    deliveredAt?: string;
  };
  riderId?: string;
  riderName?: string;
  riderFullName?: string;
  riderPhone?: string;
  riderVehicle?: string;
  riderEta?: string;
  partnerId?: string;
  partnerName?: string;
  /** The supplying shop's FSSAI number, added by the server for the customer's invoice. */
  partnerFssai?: string;
  customerRating?: { riderRating: number | null; shopRating: number | null; comment?: string; at?: string } | null;
  weightAdjustment?: {
    amount: number;
    codReduced: number;
    walletCredited: number;
    items: { productId: string; name: string; orderedGrams: number; packedGrams: number; refund: number }[];
    at: string;
  } | null;
  partnerAssignedAt?: string;
  partnerAcceptedAt?: string;
  partnerDeclinedAt?: string;
  partnerDeclineHistory?: Array<{ partnerId: string; reason?: string; at?: string }>;
  needsReassignment?: boolean;
  lifecycleStatus?: string;
  assignedRider?: {
    fullName?: string;
    firstName: string;
    riderId: string;
    vehicle: string;
    status: string;
    estimatedArrival: string;
    maskedPhone: string;
    secureCall: boolean;
    profilePhoto?: string;
    rating?: number;
    totalDeliveries?: number;
    phone?: string;
  };
  riderLocation?: {
    lat: number;
    lng: number;
    heading?: number;
    speed?: number;
    timestamp?: string;
  } | null;
  cashCollected?: number;
  itemPrepList?: Array<{
    productId: string;
    name?: string;
    cutDone: boolean;
    netWeight?: string;
    batchLotId?: string;
    cutStyle?: string;
  }>;
  dressingLossLog?: {
    carcassType: string;
    grossWeight: number;
    dressedWeight: number;
    lossGrams: number;
    lossPercent: number;
  };
}

export interface Cooler {
  id: string;
  qrCode: string;
  model: string;
  status: 'available' | 'assigned' | 'in_transit' | 'with_customer' | 'return_requested' | 'returned' | 'sanitizing' | 'damaged' | 'maintenance' | 'decommissioned';
  currentOrderId?: string | null;
  currentUserId?: string | null;
  currentUserName?: string | null;
  cyclesUsed: number;
  lastSanitizedDate: string;
  maxHoldingHours: number;
  assignedHub: string;
  maintenanceReason?: string;
}

export interface TempReading {
  time: string;
  temp: number;
  status: 'OK' | 'TOO LOW' | 'TOO HIGH';
  event: string;
}

export interface TempCheckReport {
  found: boolean;
  coolerId: string;
  requiredMin: number;
  requiredMax: number;
  order?: {
    orderId: string;
    orderStatus: string;
    delivered: boolean;
    orderedAt: string;
  };
  readings?: TempReading[];
  ignoredReadings?: number;
  summary?: {
    lowest: number;
    highest: number;
    average: number;
  };
  verdict: {
    status: 'CORRECT' | 'DEFECTIVE' | 'NO_ORDER' | 'NO_READINGS';
    reason?: string;
    title?: string;
    reasons?: string[];
  };
}

export interface FleetDetailsReport {
  found: boolean;
  coolerId: string;
  qrCode?: string;
  model?: string;
  coolerStatus?: string;
  hub?: string;
  limitHours: number;
  thisDelivery?: {
    orderId: string;
    deliveredAt: string;
    returnedAt: string | null;
  };
  decision: {
    status: 'ELIGIBLE' | 'NOT_ELIGIBLE' | 'WAIT' | 'NOT_DELIVERED_YET' | 'NO_ORDER';
    hoursKept?: number;
    hoursSinceDelivery?: number;
    ifReturnedNow?: 'ELIGIBLE' | 'NOT_ELIGIBLE';
    refundAmount?: number;
    reason: string;
    refundRecorded?: string;
  };
  history: {
    deliveries: number;
    returned: number;
    averageReturnHours: number | null;
    medianReturnHours: number | null;
    recoveryRatePct: number;
    returnsWithoutOrder: Array<{
      id: string;
      status: string;
      refundAmount: number;
      when: string;
    }>;
  };
}

export interface CoolerHealthScore {
  score: number;
  grade: 'A' | 'B' | 'C' | 'D';
  agingStatus: 'optimal' | 'moderate' | 'aging' | 'retire_recommended';
  deductions: string[];
}

export interface CoolerHealthReport {
  success: boolean;
  found: boolean;
  cooler: Cooler;
  tempCheck: TempCheckReport;
  fleetDetails: FleetDetailsReport;
  health: CoolerHealthScore;
}

export interface FleetHealthOverview {
  success: boolean;
  summary: {
    total: number;
    optimal: number;
    tempDefects: number;
    agingAlerts: number;
    maintenanceCount: number;
    complianceRatePct: number;
    avgFleetReturnHours: number;
  };
  fleet: Array<{
    id: string;
    qrCode: string;
    model: string;
    status: string;
    assignedHub: string;
    cyclesUsed: number;
    lastSanitizedDate: string;
    tempVerdict: string;
    tempSummary?: { lowest: number; highest: number; average: number } | null;
    returnStatus: string;
    healthScore: number;
    healthGrade: 'A' | 'B' | 'C' | 'D';
    agingStatus: 'optimal' | 'moderate' | 'aging' | 'retire_recommended';
  }>;
}

export interface AdminMetrics {
  totalRevenue: number;
  totalOrders: number;
  activeOrders: number;
  coolersInCustody: number;
  totalCoolersFleet: number;
  availableCoolers: number;
  coldChainCompliance: number | null;
  productsCount: number;
}
