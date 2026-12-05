import type { Product, WeightOption } from '../types';

/**
 * The pack sizes a customer can choose. Prices must match calculateItemUnitPrice on the server.
 */
export function getProductWeightOptions(product: Product): WeightOption[] {
  if (product.weightOptions && product.weightOptions.length > 0) {
    return product.weightOptions;
  }

  const basePrice = Number(product.price) || 200;
  const baseMrp = Number(product.mrp) > basePrice ? Number(product.mrp) : basePrice;
  const unit = (product.unit || '500g').trim();

  // Anything not listed as a 500g pack (eggs, "6 pcs", 100g liver, 1kg family packs, combos) is
  // sold in its own pack only: offering 500g / 800g / 1kg for it would misstate what arrives.
  if (unit.toLowerCase().replace(/\s+/g, '') !== '500g' || product.category?.toLowerCase() === 'eggs') {
    return [
      {
        weight: unit,
        label: unit,
        price: basePrice,
        mrp: baseMrp,
        discountPercent: Math.round(((baseMrp - basePrice) / baseMrp) * 100),
        savings: baseMrp - basePrice,
        netWeight: product.netWeight || unit,
        grossWeight: product.grossWeight || unit,
        pieces: product.pieces,
        serves: product.serves || ''
      }
    ];
  }

  // Standard Meat & Seafood: 500g, 800g, 1kg (As requested by Tanishqa)
  const netNum = parseInt(product.netWeight || '450', 10) || 450;
  const grossNum = parseInt(product.grossWeight || '500', 10) || 500;

  // 1. 500g Regular
  const p500 = basePrice;
  const mrp500 = baseMrp;
  const disc500 = Math.round(((mrp500 - p500) / mrp500) * 100);

  // 2. 800g Family Pack (1.6x multiplier, but BrisketBox gives extra discount at 1.52x)
  const p800 = Math.round(basePrice * 1.52);
  const mrp800 = Math.round(baseMrp * 1.6);
  const disc800 = Math.round(((mrp800 - p800) / mrp800) * 100);

  // 3. 1kg Value Pack (2.0x multiplier, but BrisketBox gives extra discount at 1.85x)
  const p1000 = Math.round(basePrice * 1.85);
  const mrp1000 = Math.round(baseMrp * 2.0);
  const disc1000 = Math.round(((mrp1000 - p1000) / mrp1000) * 100);

  return [
    {
      weight: '500g',
      label: '500g',
      price: p500,
      mrp: mrp500,
      discountPercent: disc500,
      savings: mrp500 - p500,
      netWeight: `${netNum}g`,
      grossWeight: `${grossNum}g`,
      pieces: product.pieces || '4-6 cuts',
      serves: product.serves || 'Serves 2-3'
    },
    {
      weight: '800g',
      label: '800g',
      price: p800,
      mrp: mrp800,
      discountPercent: disc800,
      savings: mrp800 - p800,
      netWeight: `${Math.round(netNum * 1.6)}g`,
      grossWeight: '800g',
      pieces: '6-9 cuts',
      serves: 'Serves 3-4',
      badge: 'Family Pack'
    },
    {
      weight: '1kg',
      label: '1kg',
      price: p1000,
      mrp: mrp1000,
      discountPercent: disc1000,
      savings: mrp1000 - p1000,
      netWeight: `${Math.round(netNum * 2)}g`,
      grossWeight: '1000g (1kg)',
      pieces: '8-12 cuts',
      serves: 'Serves 4-6'
    }
  ];
}

/** "500g net" for weights; counts such as "6 eggs" are shown as they are. */
export const netLabel = (value: string) => (/^[\d.\s-]+(g|gm|kg)$/i.test(value.trim()) ? `${value} net` : value);
