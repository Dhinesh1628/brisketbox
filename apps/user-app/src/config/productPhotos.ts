// Extra photos for the product page carousel: the finished dish for the products the website pairs with
// one (same pictures and names as the website's productVisuals.ts). Products not listed here show only
// their own photo, so no product is shown with a dish it was not cooked into.
export interface ProductPhoto {
  path: string;
  caption?: string;
}

const COOKED: Record<string, ProductPhoto[]> = {
  prod_1: [{ path: '/images/products/cooked_surmai_tawa_fry.webp', caption: 'Cooked: Mangalore Surmai Tawa Fry' }],
  prod_2: [{ path: '/images/products/cooked_white_pomfret.webp', caption: 'Cooked: Rechado White Pomfret Fry' }],
  prod_3: [{ path: '/images/products/cooked_tiger_prawns.webp', caption: 'Cooked: Butter Garlic Jumbo Prawns' }],
  prod_4: [{ path: '/images/products/cooked_mutton_rogan_josh.webp', caption: 'Cooked: Kashmiri Mutton Rogan Josh' }],
  prod_5: [{ path: '/images/products/cooked_chicken_breast.webp', caption: 'Cooked: Herb-Crusted Chicken Breast' }],
  prod_6: [{ path: '/images/products/cooked_nati_koli.webp', caption: 'Cooked: Andhra Nati Koli Pepper Roast' }],
  prod_7: [{ path: '/images/products/cooked_fish_tikka.webp', caption: 'Cooked: Amritsari Crispy Fish Tikka' }],
  // The Feast Box holds prod_1, prod_3 and prod_4, so it shows each of their finished dishes.
  prod_8: [
    { path: '/images/products/cooked_surmai_tawa_fry.webp', caption: 'In the box: Surmai Tawa Fry' },
    { path: '/images/products/cooked_tiger_prawns.webp', caption: 'In the box: Butter Garlic Prawns' },
    { path: '/images/products/cooked_mutton_rogan_josh.webp', caption: 'In the box: Mutton Rogan Josh' },
  ],
};

export function productPhotos(productId: string, mainImage: string): ProductPhoto[] {
  return [{ path: mainImage }, ...(COOKED[productId] || [])];
}
