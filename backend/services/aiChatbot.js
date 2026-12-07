import mongoose from 'mongoose';
import { Product } from '../models/Product.js';
import { Order } from '../models/Order.js';
import { normalizePhone } from '../models/User.js';
import { db } from '../db.js';
import { COUPON_REGISTRY } from './couponService.js';
import { calculateItemUnitPrice } from './pricingService.js';
import { findRecipe, planRecipe } from './recipes.js';
import { askAssistant, aiEnabled, looksLikeQuestion } from './aiAssistant.js';

/**
 * Master Butcher & Culinary Concierge Engine
 * Provides comprehensive butcher knowledge, step-by-step chef recipes,
 * portion planning, cold-chain telemetry, and automated cart execution.
 */

async function ruleBasedReply(userMessage, userPhone = '', cartSummary = null) {
  const text = (userMessage || '').trim();
  const lower = text.toLowerCase();

  // Load latest live catalog & active orders from database (MongoDB sole source of truth)
  const isMongo = mongoose.connection && mongoose.connection.readyState === 1;
  let products = [];
  let orders = [];
  if (isMongo) {
    [products, orders] = await Promise.all([
      Product.find().lean(),
      Order.find().lean()
    ]);
  } else {
    products = db.get('products') || [];
    orders = db.get('orders') || [];
  }

  // Helper product lookup
  const getProd = (id) => products.find(p => p.id === id);
  const surmai = getProd('prod_1');
  const pomfret = getProd('prod_2');
  const prawns = getProd('prod_3');
  const mutton = getProd('prod_4');
  const chickenBreast = getProd('prod_5');
  const natiKoli = getProd('prod_6');
  const fishTikka = getProd('prod_7');
  const feastBox = getProd('prod_8');

  // Prices and pack sizes always come from the live catalog (never hard-coded), and a missing
  // product never crashes a reply.
  const nameOf = (p, fallback) => p?.name || fallback;
  const rupees = (p) => (p && typeof p.price === 'number' ? `₹${p.price}` : '');
  const priced = (p) => (p && typeof p.price === 'number' ? `₹${p.price} / ${p.unit || p.netWeight || '500g'}` : 'see app for price');
  const withPrice = (label, p) => (rupees(p) ? `${label} (${rupees(p)})` : label);

  // =========================================================================
  // 0. DIRECT ACTION: VIEW / OPEN / CHECK CART & CHECKOUT
  // =========================================================================
  if (
    lower.includes('view my cart') ||
    lower.includes('view cart') ||
    lower.includes('show cart') ||
    lower.includes('open cart') ||
    lower.includes('my cart') ||
    lower.includes('check cart') ||
    lower.includes('what is in my cart') ||
    lower.includes('cart me kya hai') ||
    lower.includes('cart items') ||
    lower === 'cart' ||
    lower.includes('checkout') ||
    lower.includes('proceed to pay')
  ) {
    if (cartSummary && cartSummary.items && cartSummary.items.length > 0) {
      const itemsList = cartSummary.items.map(i => `• ${i.qty}x *${i.name}* (${i.weight || '500g'}) — ₹${i.price * i.qty}`).join('\n');
      return {
        reply: `🛒 *Here is what is currently in your BrisketBox Cart:*\n\n${itemsList}\n\n• *Subtotal:* ₹${cartSummary.subtotal}\n• *Total:* ₹${cartSummary.total || cartSummary.subtotal}\n${cartSummary.couponCode ? `• *Applied Deal:* ${cartSummary.couponCode}` : '• *Tip:* Type *"Show deals"* to see today\'s coupons!'}\n\n⚡ *Express Dispatch:* Packed fresh for chilled doorstep delivery!\n\nI have unlocked the Cart Drawer for you below:`,
        action: {
          type: 'OPEN_CART'
        },
        actionCard: {
          title: `Active Cart (${cartSummary.items.length} items • ₹${cartSummary.total || cartSummary.subtotal})`,
          subtitle: 'Click below to review delivery address & proceed to pay',
          buttonText: 'Open Cart Drawer & Checkout →',
          actionType: 'OPEN_CART'
        },
        suggestedReplies: [
          cartSummary.couponCode ? "Proceed to Checkout" : "Show today's deals",
          "Add 500g Surmai Steaks",
          "Delivery details"
        ]
      };
    } else {
      return {
        reply: `🛒 *Your BrisketBox Cart is currently empty!*\n\nOur depot is stocked with fresh chicken, mutton and seafood.\n\nHere are the top picks you can add with 1 click:\n1. *${nameOf(surmai, 'Surmai Steaks')}* (${priced(surmai)})\n2. *${nameOf(mutton, 'Mutton Curry Cut')}* (${priced(mutton)})\n3. *${nameOf(prawns, 'Jumbo Prawns')}* (${priced(prawns)})\n\nTell me what you'd like (e.g. *"Add 500g Surmai to my cart"*), or click below to view the catalog!`,
        action: {
          type: 'OPEN_CART'
        },
        actionCard: {
          title: 'Browse Fresh Cuts Catalog',
          subtitle: 'Fresh chicken, mutton and seafood',
          buttonText: 'Explore Fresh Cuts',
          actionType: 'OPEN_CART'
        },
        products: [surmai, mutton, prawns].filter(Boolean),
        suggestedReplies: [
          withPrice("Add Surmai Steaks", surmai),
          withPrice("Add Mutton Curry Cut", mutton),
          withPrice("Add Jumbo Prawns", prawns),
          "Show today's deals"
        ]
      };
    }
  }

  // =========================================================================
  // 1. DIRECT ACTION: APPLY COUPON / OFFERS
  // =========================================================================
  if (lower.includes('apply coupon') || lower.includes('discount') || lower.includes('coupon') || lower.includes('offer') || lower.includes('deal')) {
    // Only real, active coupons from the server registry: the checkout rejects any other code.
    const now = new Date();
    const coupons = Object.values(COUPON_REGISTRY)
      .filter(c => c.isActive && (!c.validUntil || new Date(c.validUntil) > now));
    const subtotal = Number(cartSummary?.subtotal) || 0;
    const savingOn = (c) => (c.type === 'percentage'
      ? Math.min(Math.round((subtotal * c.discountPercent) / 100), c.maxDiscount)
      : Math.min(c.discount, subtotal));
    // Best coupon this cart already qualifies for (per-customer limits are checked at checkout).
    const best = coupons
      .filter(c => subtotal > 0 && subtotal >= (c.minOrderValue || 0))
      .sort((a, b) => savingOn(b) - savingOn(a))[0] || null;
    const dealLines = coupons.map(c => `• *${c.code}*: ${c.description}`).join('\n');
    const suggestedReplies = [
      withPrice("Add Surmai Steaks", surmai),
      withPrice("Add Mutton Curry Cut", mutton),
      withPrice("Add Jumbo Prawns", prawns),
      "View my Cart"
    ];

    if (!best) {
      return {
        reply: `🎟️ *Today's deals:*\n\n${dealLines || 'No coupons are running right now.'}\n\n${subtotal > 0 ? 'Your cart does not reach the minimum order for these yet. Add a little more and ask me again!' : 'Add some cuts to your cart and I can apply the best one for you.'}`,
        suggestedReplies
      };
    }

    return {
      reply: `🎉 *Best deal for your cart: ${best.code}*\n\n• ${best.description}\n• *You save:* about ₹${savingOn(best)} on this cart\n\nOther deals:\n${dealLines}\n\nTap below to apply it. The final discount is confirmed at checkout.`,
      action: {
        type: 'APPLY_COUPON',
        code: best.code
      },
      actionCard: {
        title: `Apply ${best.code}`,
        subtitle: best.description,
        buttonText: 'Apply Coupon to Cart',
        actionType: 'APPLY_COUPON',
        code: best.code
      },
      suggestedReplies
    };
  }

  // =========================================================================
  // 1B. RECIPE TO CART: "Cook Mutton Rogan Josh for 6"
  // =========================================================================
  const peopleMatch = lower.match(/\bfor\s+(\d{1,2})\b/);
  const plannedRecipe = peopleMatch && (lower.includes('cook') || lower.includes('make') || /\bpeople|persons?|guests\b/.test(lower))
    ? findRecipe(lower)
    : null;
  if (plannedRecipe) {
    const product = getProd(plannedRecipe.productId);
    try {
      const plan = planRecipe(plannedRecipe, parseInt(peopleMatch[1], 10), product);
      const packs = plan.items.map(i => `• ${i.quantity} x ${i.selectedWeight} ${i.name} — ₹${i.lineTotal}`).join('\n');
      return {
        reply: `🍽️ *${plan.recipe.title} for ${plan.people}*\n\nAbout ${plan.recipe.gramsPerPerson}g per person, so you need ${plan.gramsNeeded}g. The best-value packs:\n${packs}\n\n• *Total:* ₹${plan.total} (${plan.gramsPacked}g)\n\nTap below to add them all to your cart.`,
        action: {
          type: 'ADD_BUNDLE',
          items: plan.items,
          label: `${plan.recipe.title} for ${plan.people}`
        },
        actionCard: {
          title: `${plan.recipe.title} for ${plan.people}`,
          subtitle: `${plan.gramsPacked}g • ₹${plan.total}`,
          buttonText: 'Add all to cart',
          actionType: 'ADD_BUNDLE',
          items: plan.items,
          label: `${plan.recipe.title} for ${plan.people}`
        },
        products: [product].filter(Boolean),
        suggestedReplies: [
          `Cook ${plannedRecipe.title} for ${Math.max(1, plan.people - 2)}`,
          `Cook ${plannedRecipe.title} for ${Math.min(30, plan.people + 2)}`,
          'View my cart'
        ]
      };
    } catch (planErr) {
      return {
        reply: `🍽️ ${planErr.message}`,
        suggestedReplies: ['Show me fresh cuts', 'Portions for 6 people?']
      };
    }
  }

  // =========================================================================
  // 2. DIRECT ACTION: ADD TO CART RECOGNITION
  // =========================================================================
  if (lower.includes('add to cart') || lower.includes('add') || lower.includes('order') || lower.includes('buy') || lower.includes('khareed') || lower.includes('pack')) {
    // Detect item
    let targetProd = null;
    let qty = 1;
    let weight = '500g';

    if (lower.includes('surmai') || lower.includes('seer')) {
      targetProd = surmai;
    } else if (lower.includes('prawn') || lower.includes('jheenga')) {
      targetProd = prawns;
    } else if (lower.includes('mutton') || lower.includes('goat') || lower.includes('gosht') || lower.includes('rogan')) {
      targetProd = mutton;
    } else if (lower.includes('nati koli') || lower.includes('country chicken')) {
      targetProd = natiKoli;
    } else if (lower.includes('breast') || lower.includes('chicken breast') || lower.includes('boneless')) {
      targetProd = chickenBreast;
    } else if (lower.includes('pomfret') || lower.includes('paplet')) {
      targetProd = pomfret;
    } else if (lower.includes('tikka')) {
      targetProd = fishTikka;
    } else if (lower.includes('feast') || lower.includes('box')) {
      targetProd = feastBox;
    }

    // Detect weight if 1kg
    if (lower.includes('1kg') || lower.includes('1 kg') || lower.includes('one kg') || lower.includes('1000g')) {
      weight = '1kg';
    }

    if (targetProd) {
      return {
        reply: `🛒 *Added to your BrisketBox Cart!* \n\n• *Item:* ${targetProd.name}\n• *Pack Size:* ${weight}\n• *Price:* ₹${calculateItemUnitPrice(targetProd, weight)}\n• *Packaging:* Packed in a cold box.\n\nDoorstep delivery!`,
        action: {
          type: 'ADD_TO_CART',
          productId: targetProd.id,
          productName: targetProd.name,
          quantity: qty,
          selectedWeight: weight,
          price: calculateItemUnitPrice(targetProd, weight)
        },
        actionCard: {
          title: `View Cart & Checkout (${targetProd.name})`,
          subtitle: `₹${calculateItemUnitPrice(targetProd, weight)} • Doorstep delivery`,
          buttonText: 'Open Cart & Proceed',
          actionType: 'OPEN_CART'
        },
        products: [targetProd].filter(Boolean),
        suggestedReplies: [
          "Show today's deals",
          "Add Mutton Rogan Josh",
          "How is my order packed?",
          "Checkout Now"
        ]
      };
    }
  }

  // =========================================================================
  // 3. RECIPES & STEP-BY-STEP COOKING CONSULTATION
  // =========================================================================
  if (lower.includes('recipe') || lower.includes('cook') || lower.includes('how to make') || lower.includes('banaye') || lower.includes('kaise banaye') || lower.includes('masala') || lower.includes('marinate')) {
    
    // Goan Rechado Pomfret Recipe (was suggested by other replies but had no answer)
    if (lower.includes('pomfret') || lower.includes('rechado') || lower.includes('paplet')) {
      return {
        reply: `👨‍🍳 *Chef Master Recipe: Goan Rechado Pomfret*\n\n⏱️ *Prep Time:* 20 Mins • *Cook Time:* 12 Mins • *Serves:* 2\n\n📌 *Ingredients:*\n• 1 whole Pomfret (about 400g), cleaned with slits on both sides\n• 8 Kashmiri chillies + 1 tsp cumin + 6 peppercorns + 4 cloves\n• 8 garlic cloves + 1 inch ginger + 1/2 tsp turmeric\n• 3 tbsp toddy or coconut vinegar + 1 tsp sugar + salt\n• Oil for shallow frying\n\n🔥 *Step-by-Step Method:*\n1. *Masala:* Soak the chillies in the vinegar for 15 mins, then grind everything into a thick red paste.\n2. *Stuff:* Fill the slits and the belly cavity with the masala. Rest for 15 mins.\n3. *Fry:* Shallow fry on medium heat for 5-6 mins per side until the masala caramelises.\n4. *Serve:* With lemon wedges, onion rings and pao or rice.\n\n💡 *Master Butcher Tip:* Deep slits down to the bone let the rechado reach the centre, so the whole fish is flavoured, not just the skin.`,
        recipe: {
          title: 'Goan Rechado Pomfret',
          prepTime: '20 mins',
          cookTime: '12 mins',
          difficulty: 'Medium',
          servings: 'Serves 2'
        },
        products: [pomfret].filter(Boolean),
        suggestedReplies: [
          "Cook Goan Rechado Pomfret for 4",
          withPrice("Add Pomfret", pomfret),
          "Surmai Tawa Fry Recipe"
        ]
      };
    }

    // Mutton Biryani Recipe (checked before Rogan Josh, which also matches "mutton")
    if (lower.includes('biryani') || lower.includes('biriyani')) {
      return {
        reply: `👨‍🍳 *Chef Master Recipe: Hyderabadi Mutton Biryani*\n\n⏱️ *Prep Time:* 30 Mins (+ 4 hrs marination) • *Cook Time:* 60 Mins • *Serves:* 4\n\n📌 *Ingredients:*\n• 1kg Mutton Curry Cut (bone-in)\n• 1 cup thick yogurt + 2 tbsp ginger-garlic paste + 2 tsp red chilli powder\n• 3 onions, sliced and fried golden (birista)\n• 3 cups aged basmati rice, soaked 30 mins\n• Whole spices, mint, coriander, saffron milk and 4 tbsp ghee\n\n🔥 *Step-by-Step Method:*\n1. *Marinate:* Mix mutton with yogurt, ginger-garlic, chilli, half the birista, mint and salt. Rest at least 4 hours.\n2. *Rice:* Boil rice with whole spices until 70% cooked, then drain.\n3. *Layer:* Spread the raw marinated mutton in a heavy pot, cover with rice, birista, saffron milk and ghee.\n4. *Dum:* Seal the lid with dough. Cook 10 mins on high, then 45 mins on the lowest heat.\n5. *Rest:* Leave sealed for 10 mins before opening.\n\n💡 *Master Butcher Tip:* Use pieces with some bone and fat; they stay juicy through the long dum.`,
        recipe: {
          title: 'Hyderabadi Mutton Biryani',
          prepTime: '30 mins',
          cookTime: '60 mins',
          difficulty: 'Hard',
          servings: 'Serves 4'
        },
        products: [mutton].filter(Boolean),
        suggestedReplies: [
          "Cook Hyderabadi Mutton Biryani for 6",
          "Cook Hyderabadi Mutton Biryani for 10",
          withPrice("Add Mutton Curry Cut", mutton)
        ]
      };
    }

    // Surmai Tawa Fry Recipe
    if (lower.includes('surmai') || lower.includes('fish') || lower.includes('tawa fry')) {
      return {
        reply: `👨‍🍳 *Chef Master Recipe: Crispy Surmai Tawa Fry*\n\n⏱️ *Prep Time:* 10 Mins • *Cook Time:* 8 Mins • *Serves:* 3-4\n\n📌 *Ingredients:*\n• 500g Center-cut Surmai Steaks (BrisketBox Fresh)\n• 2 tbsp Kashmiri Red Chili Powder + 1/2 tsp Turmeric\n• 1 tbsp Ginger-Garlic Paste + 1 tbsp Lemon Juice\n• 1/2 cup Fine Rava (Semolina) for outer crisp crust\n• Salt to taste & Coconut oil for shallow frying\n\n🔥 *Step-by-Step Method:*\n1. *Marination:* Mix chili powder, turmeric, ginger-garlic, lemon juice & salt into a thick paste. Coat each Surmai steak generously. Rest for 15 mins.\n2. *Crust:* Dredge both sides of the marinated steak in fine rava for that iconic coastal crunch.\n3. *Sear:* Heat coconut oil in a cast iron tawa over medium-high heat. Place steaks gently.\n4. *Flip:* Fry for 3.5 to 4 minutes per side until golden crimson and crisp on edges.\n5. *Finish:* Garnish with fried curry leaves and lemon wedges!\n\n💡 *Master Butcher Tip:* Never crowd the tawa! Surmai has firm, succulent center flakes; high heat seals in the natural moisture.`,
        recipe: {
          title: 'Crispy Surmai Tawa Fry',
          prepTime: '10 mins',
          cookTime: '8 mins',
          difficulty: 'Easy',
          servings: 'Serves 3-4'
        },
        products: [surmai].filter(Boolean),
        suggestedReplies: [
          "Cook Crispy Surmai Tawa Fry for 4",
          withPrice("Add Surmai Steaks to Cart", surmai),
          "Rechado Pomfret Recipe",
          "Butter Garlic Prawns Recipe"
        ]
      };
    }

    // Mutton Rogan Josh Recipe
    if (lower.includes('mutton') || lower.includes('rogan') || lower.includes('goat') || lower.includes('biryani')) {
      return {
        reply: `👨‍🍳 *Chef Master Recipe: Kashmiri Mutton Rogan Josh*\n\n⏱️ *Prep Time:* 15 Mins • *Cook Time:* 45 Mins • *Serves:* 4\n\n📌 *Ingredients:*\n• 500g Bone-in Goat Curry Cut\n• 3 tbsp Pure Mustard Oil or Ghee\n• Whole Spices: 2 Black Cardamoms, 4 Green Cardamoms, 1 Cinnamon stick, 4 Cloves\n• 2 tsp Kashmiri Red Chili Powder (for deep crimson rogan color)\n• 1 tsp Fennel Powder (Saunf) + 1 tsp Dry Ginger Powder (Sonth)\n• 1/2 cup Whisked Yogurt & a pinch of Asafoetida (Hing)\n\n🔥 *Step-by-Step Method:*\n1. *Smoke Oil:* Heat mustard oil in a heavy handi until lightly smoking, then let it cool slightly.\n2. *Sear Cuts:* Add whole spices, hing, and BrisketBox mutton pieces. Sear on high heat for 6-8 mins until lightly browned.\n3. *Aromatics:* Whisk chili powder into 2 tbsp water, pour in. Add yogurt slowly while stirring continuously on low heat to prevent curdling.\n4. *Simmer:* Add fennel and ginger powders with 1.5 cups hot water. Cover and slow-simmer on dum (low heat) for 35-40 mins (or 3-4 whistles in pressure cooker).\n5. *Result:* Melt-in-mouth tender meat with a fragrant red oil layer floating on top!\n\n💡 *Master Butcher Tip:* Our bone-in cuts include marrow bone chunks. Slow cooking releases natural gelatin and bone collagen, giving you that rich, velvety restaurant-grade gravy.`,
        recipe: {
          title: 'Authentic Kashmiri Mutton Rogan Josh',
          prepTime: '15 mins',
          cookTime: '45 mins',
          difficulty: 'Medium',
          servings: 'Serves 4'
        },
        products: [mutton].filter(Boolean),
        suggestedReplies: [
          "Cook Kashmiri Mutton Rogan Josh for 6",
          withPrice("Add Mutton Curry Cut", mutton),
          "Nati Koli Pepper Roast Recipe"
        ]
      };
    }

    // Butter Garlic Prawns Recipe
    if (lower.includes('prawn') || lower.includes('jheenga') || lower.includes('garlic')) {
      return {
        reply: `👨‍🍳 *Chef Master Recipe: Sizzling Butter Garlic Jumbo Prawns*\n\n⏱️ *Prep Time:* 5 Mins • *Cook Time:* 5 Mins • *Serves:* 2-3\n\n📌 *Ingredients:*\n• 500g Sea Tiger Prawns (BrisketBox Deveined & Tail-On)\n• 3 tbsp Salted Butter + 1 tbsp Olive Oil (prevents butter burning)\n• 8-10 Garlic Cloves, finely minced\n• 2 Slit Green Chilies + 1/2 tsp Crushed Black Pepper\n• 1 tbsp Fresh Lemon Juice + Chopped Coriander/Parsley\n\n🔥 *Step-by-Step Method:*\n1. *Prep:* Pat prawns completely dry with paper towel. Season with salt and black pepper.\n2. *Aroma:* Melt butter and oil in a wide skillet over medium heat. Sauté minced garlic until fragrant and translucent (do not brown!).\n3. *Toss:* Crank heat to high! Add prawns in a single layer. Sear 2 minutes per side until they turn vibrant coral pink and curl into a 'C' shape.\n4. *Garnish:* Squeeze fresh lemon juice, toss green chilies and fresh herbs.\n5. *Serve:* Sizzle hot with garlic bread or steamed rice!\n\n💡 *Master Butcher Tip:* Never overcook prawns! Once they form a 'C' shape, pull them off the stove immediately. If they curl into an 'O', they become rubbery.`,
        recipe: {
          title: 'Sizzling Butter Garlic Jumbo Prawns',
          prepTime: '5 mins',
          cookTime: '5 mins',
          difficulty: 'Easy',
          servings: 'Serves 2-3'
        },
        products: [prawns].filter(Boolean),
        suggestedReplies: [
          "Cook Butter Garlic Prawns for 4",
          withPrice("Add Jumbo Prawns", prawns),
          "Surmai Tawa Fry Recipe"
        ]
      };
    }

    // Andhra Nati Koli Pepper Roast Recipe
    if (lower.includes('chicken') || lower.includes('nati koli') || lower.includes('pepper') || lower.includes('country chicken')) {
      return {
        reply: `👨‍🍳 *Chef Master Recipe: Andhra Nati Koli Pepper Roast*\n\n⏱️ *Prep Time:* 10 Mins • *Cook Time:* 30 Mins • *Serves:* 3-4\n\n📌 *Ingredients:*\n• 500g Country Chicken Nati Koli (BrisketBox Bone-In Curry Cut)\n• 2 tbsp Freshly Crushed Black Peppercorns\n• 2 sprigs Fresh Curry Leaves + 4 Green Chilies\n• 1 large Onion sliced + 1 tbsp Ginger-Garlic Paste\n• 1/2 tsp Turmeric + 1 tsp Coriander Powder\n\n🔥 *Step-by-Step Method:*\n1. *Par-Boil/Cook:* Country fowl has dense, organic muscle fibers. Pressure cook the chicken with turmeric, salt, 1/2 tsp pepper, and 1/2 cup water for 3-4 whistles until tender.\n2. *Tawa Roast:* In a pan, heat 2 tbsp oil, crackle mustard seeds, curry leaves, and green chilies. Add onions and fry until golden.\n3. *Combine:* Add the cooked chicken along with its concentrated stock. Reduce on high flame until gravy thickens.\n4. *Pepper Glaze:* Sprinkle freshly ground black pepper generously. Roast on medium flame for 5 mins until dark and aromatic!\n\n💡 *Master Butcher Tip:* Desi Nati Koli has 3x more flavor than broiler chicken, but requires 3-4 whistles to reach that fall-off-the-bone tenderness!`,
        recipe: {
          title: 'Andhra Nati Koli Pepper Roast',
          prepTime: '10 mins',
          cookTime: '30 mins',
          difficulty: 'Medium',
          servings: 'Serves 3-4'
        },
        products: [natiKoli].filter(Boolean),
        suggestedReplies: [
          "Cook Andhra Nati Koli Pepper Roast for 4",
          withPrice("Add Country Chicken Cut", natiKoli),
          "Mutton Rogan Josh Recipe"
        ]
      };
    }
  }

  // =========================================================================
  // 4. PORTION PLANNING & PARTY ESTIMATOR
  // =========================================================================
  if (lower.includes('people') || lower.includes('person') || lower.includes('guests') || lower.includes('party') || lower.includes('dinner') || lower.includes('kitna') || lower.includes('quantity') || lower.includes('how much') || lower.includes('servings')) {
    let numGuests = 4;
    const match = lower.match(/\b(\d+)\s*(people|person|guests|log|members)?\b/);
    if (match && parseInt(match[1])) {
      numGuests = parseInt(match[1]);
    }

    const boneInKg = (numGuests * 0.25).toFixed(1);
    const bonelessKg = (numGuests * 0.18).toFixed(1);
    const fishKg = (numGuests * 0.20).toFixed(1);

    return {
      reply: `⚖️ *Portion Guide for ${numGuests} People:*\n\nHere is an estimated weight guide per guest:\n\n🍗 *Bone-In Cuts (Chicken/Mutton):* ~*${boneInKg} kg* (Calculated at ~250g per adult to account for bones).\n🥩 *Boneless Fillets / Boti / Breast:* ~*${bonelessKg} kg* (Calculated at ~180g meat per adult).\n🐟 *Fish Steaks (Surmai / Pomfret):* ~*${fishKg} kg* (Approx 1 to 2 steaks per person).\n🦐 *Prawns:* ~*${Math.ceil(numGuests * 4)} - ${Math.ceil(numGuests * 6)} pieces* (~${bonelessKg} kg).\n\n💡 *Suggestions for ${numGuests} guests:*\n• Option A: 1kg Mutton Curry Cut + 500g Surmai Steaks\n• Option B: 1kg Country Chicken + 500g Prawns\n\nWould you like me to add these items to your cart?`,
      actionCard: {
        title: `Weekend Feast Box (Serves ${numGuests})`,
        subtitle: 'Curated mix of Surmai Steaks, Prawns & Mutton',
        buttonText: 'Add Party Box to Cart',
        actionType: 'ADD_TO_CART',
        productId: 'prod_8',
        productName: nameOf(feastBox, 'Grand Coastal Feast Box'),
        price: feastBox?.price ?? null
      },
      products: [feastBox, mutton, surmai, prawns].filter(Boolean),
      suggestedReplies: [
        "Add 1kg Mutton Rogan Josh",
        "Add 500g Surmai Steaks",
        "Add 500g Jumbo Prawns",
        "Show today's deals"
      ]
    };
  }

  // =========================================================================
  // 5. PACKAGING & FRESHNESS
  // =========================================================================
  if (lower.includes('frozen') || lower.includes('fresh') || lower.includes('chilled') || lower.includes('temperature') || lower.includes('formalin') || lower.includes('ammonia') || lower.includes('antibiotic') || lower.includes('safe') || lower.includes('quality')) {
    return {
      reply: `❄️ *Fresh meat and seafood:*\n\nWe deliver fresh meat and fish daily. Cuts travel in a cold box to stay chilled on the road.`,
      suggestedReplies: [
        "View fish cuts",
        "View mutton cuts",
        "How is meat packed?"
      ]
    };
  }

  // =========================================================================
  // 6. PACKAGING & DELIVERY
  if (lower.includes('box') || lower.includes('cooler') || lower.includes('refund') || lower.includes('250') || lower.includes('return') || lower.includes('wapas') || lower.includes('deposit') || lower.includes('pack')) {
    return {
      reply: `📦 *Packaging & Delivery:*\n\nEvery order is packed in a cold box to keep meat chilled during delivery. You do not need to return any box, and there are no extra deposits or fees.`,
      suggestedReplies: [
        "View fish cuts",
        "View mutton cuts",
        "Show today's deals"
      ]
    };
  }

  // 6B. "WHICH IS BEST / WHAT DO YOU RECOMMEND"
  // Honest answer: no single best item and no sales claims. Suggest by what the customer is cooking.
  // =========================================================================
  const namesACategory = /fish|seafood|prawn|crab|squid|mutton|goat|lamb|chicken|egg|murga|machli/.test(lower);
  if (!namesACategory && /\b(best|top|popular|favou?rite|recommend|suggest|must try|good one|which one|what should i)\b/.test(lower)) {
    return {
      reply: `🍽️ *There is no single best one, it depends on what you are cooking.* A few easy picks:\n\n• *Family curry:* ${nameOf(mutton, 'Mutton Curry Cut')} (${priced(mutton)})\n• *Quick pan meal:* ${nameOf(fishTikka, 'Fish Tikka')} (${priced(fishTikka)})\n• *Lean and high protein:* ${nameOf(chickenBreast, 'Chicken Breast')} (${priced(chickenBreast)})\n• *Party starter:* ${nameOf(prawns, 'Jumbo Prawns')} (${priced(prawns)})\n• *A mix of fish, prawns and mutton:* ${nameOf(feastBox, 'Feast Box')} (${priced(feastBox)})\n\nTell me how many people you are cooking for, or what you like, and I will narrow it down.`,
      products: [mutton, fishTikka, chickenBreast, prawns, feastBox].filter(Boolean),
      suggestedReplies: ["Dinner for 4 people?", "Today's fish", "Mutton cuts", "Show today's deals"]
    };
  }

  // =========================================================================
  // 6C. A SPECIFIC PRODUCT NAMED IN FULL ("goat liver", "hilsa", "duck eggs")
  // Runs before the broad category lists so a specific cut never gets a generic answer.
  // =========================================================================
  const foundReply = (found) => {
    const lines = found.map(p => `• *${p.name}* (${priced(p)})${p.description ? `\n   ${p.description}` : ''}`).join('\n\n');
    return {
      reply: `🛒 *Here is what I found:*\n\n${lines}\n\nOpen a product page for a step-by-step cooking guide, or tap + Add below.`,
      products: found,
      suggestedReplies: [...found.slice(0, 2).map(p => withPrice(`Add ${p.name}`, p)), 'Dinner for 4 people?', "Show today's deals"]
    };
  };
  const nameWordsOf = (p) => (p.name || '').toLowerCase().split(/[^a-z]+/).filter(w => w.length >= 3);
  const namedInFull = products
    .map(p => ({ p, n: nameWordsOf(p).length }))
    .filter(x => x.n > 0 && nameWordsOf(x.p).every(w => lower.includes(w.replace(/s$/, ''))))
    .sort((a, b) => b.n - a.n)
    .slice(0, 3)
    .map(x => x.p);
  if (namedInFull.length) return foundReply(namedInFull);

  // =========================================================================
  // 7. SURMAI & SEAFOOD SPECIFIC
  // =========================================================================
  if (lower.includes('surmai') || lower.includes('seer') || lower.includes('fish') || lower.includes('pomfret') || lower.includes('prawn') || lower.includes('tikka') || lower.includes('machli')) {
    return {
      reply: `🐟 *Seafood Selection:*\n\n1. *${nameOf(surmai, 'Surmai Steaks')}* (${priced(surmai)})\n   • *Cut:* Center-cut round steaks.\n   • *Best For:* Rava Tawa Fry or Fish Curry.\n\n2. *${nameOf(pomfret, 'White Pomfret')}* (${priced(pomfret)})\n   • *Cut:* Cleaned whole pomfret.\n   • *Best For:* Stuffed pan fry or curry.\n\n3. *${nameOf(prawns, 'Jumbo Prawns')}* (${priced(prawns)})\n   • *Cut:* Cleaned and deveined with tails on.\n   • *Best For:* Garlic Butter Prawns or Prawn Curry.\n\n4. *${nameOf(fishTikka, 'Fish Tikka')}* (${priced(fishTikka)})\n   • *Cut:* Boneless fish cubes spiced for pan-frying.\n   • *Best For:* Pan fry or grill.\n\nFresh cuts, portioned and packed chilled for delivery.`,
      products: [surmai, pomfret, prawns, fishTikka].filter(Boolean),
      suggestedReplies: [
        withPrice("Add Surmai Steaks", surmai),
        withPrice("Add Jumbo Prawns", prawns),
        "Surmai Tawa Fry Recipe",
        "Show today's deals"
      ]
    };
  }

  // =========================================================================
  // 8. MUTTON SPECIFIC
  // =========================================================================
  if (lower.includes('mutton') || lower.includes('goat') || lower.includes('gosht') || lower.includes('lamb') || lower.includes('biryani')) {
    return {
      reply: `🥩 *Tender Goat (Mutton) Cuts:*\n\n• *Product:* ${nameOf(mutton, 'Mutton Curry Cut')} (${priced(mutton)})\n• *Cut Specification:* Bone-in curry and biryani cuts including shoulder chunks, ribs, and marrow bones.\n• *Cleaning:* Cleaned and portioned cuts, packed chilled for delivery.\n• *Cooking Time:* Cooks tender in pressure cooker or slow-simmered in a pot.\n\nIdeal for Rogan Josh or Dum Biryani!`,
      products: [mutton].filter(Boolean),
      suggestedReplies: [
        withPrice("Add Mutton Curry Cut", mutton),
        "Mutton Rogan Josh Recipe",
        "Portion for 4 people?",
        "Show today's deals"
      ]
    };
  }

  // =========================================================================
  // 9. CHICKEN SPECIFIC
  // =========================================================================
  if (lower.includes('chicken') || lower.includes('murga') || lower.includes('nati koli') || lower.includes('breast')) {
    return {
      reply: `🍗 *Fresh Chicken Cuts:*\n\n1. *${nameOf(chickenBreast, 'Chicken Breast')}* (${priced(chickenBreast)})\n   • *Cut:* Boneless breast fillets.\n   • *Best For:* Grilling, pan-searing, and curries.\n\n2. *${nameOf(natiKoli, 'Country Chicken')}* (${priced(natiKoli)})\n   • *Cut:* Country chicken bone-in curry cuts.\n   • *Flavor Profile:* Firm muscle texture with deep flavor.\n   • *Best For:* Pepper Roast or country chicken curry.\n\nFresh cuts portioned and delivered chilled.`,
      products: [chickenBreast, natiKoli].filter(Boolean),
      suggestedReplies: [
        withPrice("Add Chicken Breast", chickenBreast),
        withPrice("Add Country Chicken", natiKoli),
        "Nati Koli Pepper Roast Recipe",
        "Show today's deals"
      ]
    };
  }

  // =========================================================================
  // 10. LIVE ORDER & TRACKING INQUIRY
  // =========================================================================
  if (lower.includes('track') || lower.includes('status') || lower.includes('where is my order') || lower.includes('delivery') || lower.includes('kaha hai')) {
    // Only ever surface an order that actually belongs to this phone number — never another
    // customer's data, and never a guess (orders[0]) if the requester's own order isn't found.
    const normalizedCaller = normalizePhone(userPhone);
    const myOrders = normalizedCaller
      ? orders.filter(o => normalizePhone(o.customerPhone) === normalizedCaller)
      : [];
    const myOrder = myOrders.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))[0] || null;

    if (!myOrder) {
      return {
        reply: `🛵 *Order Tracking:*\n\nI couldn't find an order linked to this number yet. Once you place an order, message me again and I'll pull up its live tracking status.`,
        suggestedReplies: [
          "Check today's specials",
          "Show today's deals"
        ]
      };
    }

    return {
      reply: `🛵 *Order Tracking:*\n\n• *Tracking ID:* \`${myOrder.trackingCode}\`\n• *Status:* ${myOrder.status}\n\nYou can track the progress of your order in real time on the order tracking page!`,
      action: {
        type: 'OPEN_TRACKING'
      },
      actionCard: {
        title: 'Order Tracking',
        subtitle: `Status: ${myOrder.status}`,
        buttonText: 'Open Live Tracking Map',
        actionType: 'OPEN_TRACKING'
      },
      suggestedReplies: [
        "Order delivery details",
        "Check today's specials",
        "Show today's deals"
      ]
    };
  }

  // =========================================================================
  // 10B. ANY PRODUCT BY NAME (covers the whole live catalog, not only the first eight)
  // =========================================================================
  const STOP = new Set(['the','and','for','you','your','what','which','with','have','show','give','tell','about','this','that','any','can','get','want','need','how','much','price','cost','are','does','please','hai','kya','mein']);
  const words = lower.split(/[^a-z]+/).filter(w => w.length >= 3 && !STOP.has(w));
  if (words.length) {
    const found = products
      .map(p => {
        const hay = `${p.name || ''} ${p.category || ''}`.toLowerCase();
        return { p, score: words.filter(w => hay.includes(w)).length };
      })
      .filter(x => x.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, 3)
      .map(x => x.p);
    if (found.length) {
      return foundReply(found);
    }
  }

  // =========================================================================
  // 11. DEFAULT HELPER
  return {
    reply: `👋 *Welcome to BrisketBox.*\n\nHere is what I can help you with:\n\n1. 🛒 *Orders:* Tell me what to add (for example *"Add 500g Surmai and 1kg Mutton"*).\n2. 👨‍🍳 *Recipes:* Ask how to cook any cut, from simple tawa fry to mutton curry.\n3. ⚖️ *Portions:* Tell me how many people you are cooking for.\n4. 🎟️ *Deals:* Ask for today's discount coupon.\n\nWhat would you like to cook today?`,
    suggestedReplies: [
      "Surmai Tawa Fry",
      "Mutton Rogan Josh",
      "Jumbo Prawns",
      "Dinner for 4 people?",
      "Show today's deals"
    ]
  };
}

/**
 * Entry point for the chat widget. Actions (cart, coupons, tracking, recipes to cart, portion plans)
 * always use the rule-based answer. Free-form questions that only got an informational answer are
 * offered to the AI first; if it is off, limited or fails, the rule-based answer is used.
 */
export async function processCustomerMessage(userMessage, userPhone = '', cartSummary = null, meta = {}) {
  const ruleReply = await ruleBasedReply(userMessage, userPhone, cartSummary);

  const isAction = Boolean(ruleReply.action || ruleReply.actionCard || ruleReply.recipe);
  if (isAction || !aiEnabled() || !looksLikeQuestion(userMessage)) return ruleReply;

  const isMongo = mongoose.connection && mongoose.connection.readyState === 1;
  const products = isMongo ? await Product.find().lean() : (db.get('products') || []);
  const aiText = await askAssistant({ text: userMessage, products, ip: meta.ip });
  if (!aiText) return ruleReply;

  return {
    reply: aiText,
    // Keep the product cards the rules found, so the customer can still tap + Add.
    ...(ruleReply.products?.length ? { products: ruleReply.products } : {}),
    suggestedReplies: ["View my cart", "Dinner for 4 people?", "Show today's deals", "Today's fish"]
  };
}
