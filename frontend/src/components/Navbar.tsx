import React, { useState, useEffect, useRef, useMemo } from 'react';
import { searchProductsWithTypoTolerance } from '../utils/searchUtils';
import { SUPPORT_PHONE, SUPPORT_PHONE_DISPLAY } from '../config/support';
import { 
  ShoppingBag, 
  MapPin, 
  LogOut, 
  Menu, 
  X,
  Search,
  Zap,
  RotateCcw,
  User as UserIcon,
  ShieldAlert,
  Sun,
  Moon,
  ChevronDown,
  Wallet,
  Clock,
  Sparkles,
  Percent,
  Plus,
  Minus,
  ArrowRight,
  Check,
  TrendingUp,
  HelpCircle,
  VolumeX,
  Bell,
  Settings,
  Utensils,
  Bike,
  LayoutGrid,
  ChevronRight
} from 'lucide-react';
import { useDeliveryInfo } from '../hooks/useDeliveryInfo';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { useTheme } from '../context/ThemeContext';
import { useSound } from '../context/SoundContext';
import { api } from '../api';
import type { DeliveryAddress, Product } from '../types';
import { InstallMenuItem } from './InstallMenuItem';

interface NavbarProps {
  currentTab: string;
  setCurrentTab: (tab: string) => void;
  onOpenAuth: (roleHint?: 'customer' | 'admin') => void;
  selectedCity: string;
  setSelectedCity: (city: string) => void;
  searchQuery: string;
  setSearchQuery: (query: string) => void;
  currentAddress?: DeliveryAddress | null;
  onOpenLocationModal?: () => void;
  selectedCategory?: string;
  onSelectCategory?: (category: string) => void;
  hideAnnouncementOnPhone?: boolean;
  /** False when the chosen place is outside the delivery cities. */
  isServiceable?: boolean;
  onOpenSupport?: () => void;
}

export interface SubCategoryNav {
  name: string;
  searchTerm?: string;
  categoryFilter?: string;
}

export interface CategoryNavGroup {
  id: string;
  name: string;
  categoryValue: string;
  image: string;
  subCategories: SubCategoryNav[];
}

export const CATEGORY_NAV_DATA: CategoryNavGroup[] = [
  {
    id: 'chicken',
    name: 'Chicken',
    categoryValue: 'Fresh Chicken',
    image: '/images/products/prod_6.webp',
    subCategories: [
      { name: 'Curry Cuts', searchTerm: 'Curry Cut' },
      { name: 'Boneless & Breast Fillets', searchTerm: 'Boneless' },
      { name: 'Country Chicken (Nati Koli)', searchTerm: 'Country Chicken' },
      { name: 'Drumsticks, Wings & Lollipop', searchTerm: 'Wings' },
      { name: 'Chicken Keema', searchTerm: 'Chicken Mince' },
      { name: 'Biryani Cuts', searchTerm: 'Biryani' },
      { name: 'Chicken Combos', searchTerm: 'Combo' }
    ]
  },
  {
    id: 'mutton',
    name: 'Mutton',
    categoryValue: 'Tender Mutton',
    image: '/images/products/prod_4.webp',
    subCategories: [
      { name: 'Biryani & Curry Cut', searchTerm: 'Biryani' },
      { name: 'Rich Rogan Josh Cuts', searchTerm: 'Rogan Josh' },
      { name: 'Goat Chops & Shoulder', searchTerm: 'Goat' },
      { name: 'Keema, Paya & Liver', searchTerm: 'Goat' },
      { name: 'Mutton Curry Cuts (Bone-in)', searchTerm: 'Curry Cut' },
      { name: 'Special Feast Combos', searchTerm: 'Feast' }
    ]
  },
  {
    id: 'fish',
    name: 'Fish & Seafood',
    categoryValue: 'Fish & Seafood',
    image: '/images/products/prod_1.webp',
    subCategories: [
      { name: 'Surmai (Seer Fish) Steaks', searchTerm: 'Surmai' },
      { name: 'White Pomfret (Whole Cleaned)', searchTerm: 'Pomfret' },
      { name: 'Jumbo Sea Prawns (Deveined)', searchTerm: 'Prawns' },
      { name: 'Bengali Fish: Rohu, Katla, Bhetki', searchTerm: 'Bengali' },
      { name: 'Bangda, Rawas & Bombil', searchTerm: 'Rawas' },
      { name: 'Crab & Squid', searchTerm: 'Crab' },
      { name: 'Fresh Seafood Selection', categoryFilter: 'Fish & Seafood' }
    ]
  },
  {
    id: 'eggs',
    name: 'Eggs',
    categoryValue: 'Eggs',
    image: '/images/products/placeholder-eggs.webp',
    subCategories: [
      { name: 'Classic Eggs', searchTerm: 'Classic Eggs' },
      { name: 'Brown & Country Eggs', searchTerm: 'Eggs' },
      { name: 'Duck Eggs', searchTerm: 'Duck' }
    ]
  },
  {
    id: 'ready_to_cook',
    name: 'Ready to Cook',
    categoryValue: 'Ready to Cook',
    image: '/images/products/prod_7.webp',
    subCategories: [
      { name: 'Amritsari Crispy Fish Tikka', searchTerm: 'Tikka' },
      { name: 'Marinated Skillet Roasts', searchTerm: 'Roast' },
      { name: 'Herb Butter Sizzlers', searchTerm: 'Butter' },
      { name: 'Quick Pan Fries', searchTerm: 'Fry' }
    ]
  },
  {
    id: 'combos',
    name: 'Combos & Feasts',
    categoryValue: 'Combo Box',
    image: '/images/products/prod_8.webp',
    subCategories: [
      { name: 'Grand Coastal Seafood Feast', searchTerm: 'Feast' },
      { name: 'Weekend Family Value Packs', searchTerm: 'Box' },
      { name: 'Mutton + Chicken Combos', searchTerm: 'Combo' },
      { name: 'Party Starter Platters', searchTerm: 'Feast' }
    ]
  },
  {
    id: 'specials',
    name: 'BrisketBox Specials',
    categoryValue: 'All',
    image: '/images/hero_banner_meat.webp',
    subCategories: [
      { name: 'Fresh Chilled Cuts', categoryFilter: 'All' },
      { name: 'Fresh Fish & Seafood', categoryFilter: 'Fish & Seafood' },
      { name: 'Fresh Poultry Cuts', categoryFilter: 'Fresh Chicken' },
      { name: 'All Master Cuts', categoryFilter: 'All' }
    ]
  }
];

const TRENDING_SEARCH_CHIPS = [
  { label: 'Curry cut', term: 'Curry cut' },
  { label: 'Biryani cut', term: 'Biryani' },
  { label: 'Surmai steaks', term: 'Surmai' },
  { label: 'Boneless fillets', term: 'Boneless' },
  { label: 'Jumbo prawns', term: 'Prawns' },
  { label: 'White pomfret', term: 'Pomfret' },
];

export const Navbar: React.FC<NavbarProps> = ({
  currentTab,
  setCurrentTab,
  onOpenAuth,
  selectedCity,
  setSelectedCity,
  searchQuery,
  setSearchQuery,
  currentAddress,
  isServiceable = true,
  onOpenSupport,
  onOpenLocationModal,
  selectedCategory,
  onSelectCategory,
  hideAnnouncementOnPhone = false
}) => {
  const { user, logout } = useAuth();
  const { totalItems, subtotal, setIsCartOpen, items, addItem, updateQuantity, applyCoupon, activeCoupons } = useCart();
  const { theme, toggleTheme } = useTheme();
  const { isSoundEnabled, toggleSound } = useSound();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const delivery = useDeliveryInfo(currentAddress?.pincode);
  const [userDropdownOpen, setUserDropdownOpen] = useState(false);

  /** Every wallet button opens the account page directly on the wallet section, from any page
   * (including when the account page is already open). */
  const openAccountTab = (tab: 'wallet' | 'orders') => {
    setUserDropdownOpen(false);
    try { sessionStorage.setItem('brisketbox_open_tab', tab); } catch { /* storage unavailable */ }
    setCurrentTab('dashboard');
    window.dispatchEvent(new CustomEvent('brisketbox:open-dashboard-tab', { detail: tab }));
  };
  const openWallet = () => openAccountTab('wallet');
  const [offersToast, setOffersToast] = useState<string | null>(null);

  // Swiggy-Grade Search & Autocomplete Engine
  const [allProducts, setAllProducts] = useState<Product[]>([]);
  const [isSearchFocused, setIsSearchFocused] = useState(false);
  const [placeholderIndex, setPlaceholderIndex] = useState(0);
  const [recentSearches, setRecentSearches] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem('brisketbox_recent_searches');
      return saved ? JSON.parse(saved) : ['Surmai', 'Biryani Cut', 'Boneless', 'Prawns'];
    } catch {
      return ['Surmai', 'Biryani Cut', 'Boneless', 'Prawns'];
    }
  });

  const searchContainerRef = useRef<HTMLDivElement>(null);
  const mobileSearchRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const searchPlaceholders = useMemo(() => [
    'Search chicken, mutton, or fish...',
    'Search for surmai steaks...',
    'Search for jumbo prawns...',
    'Search for mutton curry cut...',
    'Search for chicken breast...',
    'Search for white pomfret...'
  ], []);

  // Cycling placeholder text every 2.8 seconds when inactive (Swiggy pattern)
  useEffect(() => {
    if (isSearchFocused || searchQuery.trim()) return;
    const interval = setInterval(() => {
      setPlaceholderIndex((prev) => (prev + 1) % searchPlaceholders.length);
    }, 2800);
    return () => clearInterval(interval);
  }, [isSearchFocused, searchQuery, searchPlaceholders.length]);

  // Pre-load products into memory for instantaneous 0ms search autocomplete
  useEffect(() => {
    let isMounted = true;
    api.getProducts().then((data) => {
      if (isMounted && data && Array.isArray(data)) {
        setAllProducts(data);
      }
    }).catch((err) => {
      console.warn('Could not prefetch products for search:', err);
    });
    return () => { isMounted = false; };
  }, []);

  // Licious-Style Categories Mega-Flyout State
  const [categoriesMenuOpen, setCategoriesMenuOpen] = useState(false);
  const [hoveredCategoryIndex, setHoveredCategoryIndex] = useState(0);
  const categoriesDropdownRef = useRef<HTMLDivElement>(null);

  const handleSelectCategoryFromMenu = (catValue: string) => {
    if (onSelectCategory) {
      onSelectCategory(catValue);
    }
    setSearchQuery('');
    setCurrentTab('catalog');
    setCategoriesMenuOpen(false);
    setTimeout(() => {
      document.getElementById('catalog-grid-top')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 100);
  };

  const handleSelectSubCategory = (sub: SubCategoryNav, parentCatValue: string) => {
    if (sub.categoryFilter && onSelectCategory) {
      onSelectCategory(sub.categoryFilter);
    } else if (onSelectCategory) {
      onSelectCategory(parentCatValue);
    }
    if (sub.searchTerm) {
      setSearchQuery(sub.searchTerm);
    } else {
      setSearchQuery('');
    }
    setCurrentTab('catalog');
    setCategoriesMenuOpen(false);
    setTimeout(() => {
      document.getElementById('catalog-grid-top')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 100);
  };

  // Close dropdown upon outside click
  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        searchContainerRef.current && 
        !searchContainerRef.current.contains(target) &&
        (!mobileSearchRef.current || !mobileSearchRef.current.contains(target))
      ) {
        setIsSearchFocused(false);
      }
      if (
        categoriesDropdownRef.current &&
        !categoriesDropdownRef.current.contains(target)
      ) {
        setCategoriesMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  // Live matching cuts with typo tolerance (Item 9)
  const searchResult = useMemo(() => {
    return searchProductsWithTypoTolerance(searchQuery, allProducts, 6);
  }, [allProducts, searchQuery]);

  const matchingProducts = searchResult.products;
  const typoSuggestion = searchResult.isTypoCorrected ? searchResult.suggestedTerm : null;

  const handleSelectSearchTerm = (term: string) => {
    const cleanTerm = term.replace(/^[^\w]+/, '').trim();
    setSearchQuery(cleanTerm);
    setIsSearchFocused(false);
    if (currentTab !== 'catalog') {
      setCurrentTab('catalog');
    }
    // Record to recent searches
    const updated = [cleanTerm, ...recentSearches.filter(s => s.toLowerCase() !== cleanTerm.toLowerCase())].slice(0, 6);
    setRecentSearches(updated);
    try {
      localStorage.setItem('brisketbox_recent_searches', JSON.stringify(updated));
    } catch {}
  };

  const handleClearRecent = () => {
    setRecentSearches([]);
    try {
      localStorage.removeItem('brisketbox_recent_searches');
    } catch {}
  };

  const handleRemoveRecentItem = (termToRemove: string, e: React.MouseEvent) => {
    e.stopPropagation();
    const updated = recentSearches.filter(s => s !== termToRemove);
    setRecentSearches(updated);
    try {
      localStorage.setItem('brisketbox_recent_searches', JSON.stringify(updated));
    } catch {}
  };

  const getItemQuantityInCart = (productId: string) => {
    const item = items.find(i => i.product.id === productId);
    return item ? item.quantity : 0;
  };

  const handleQuickAdd = (product: Product, e: React.MouseEvent) => {
    e.stopPropagation();
    addItem(product, 1, product.cutStyle || 'Standard Cut', product.unit || '500g', product.price, product.mrp);
  };

  const handleQuickUpdateQuantity = (productId: string, newQty: number, e: React.MouseEvent) => {
    e.stopPropagation();
    updateQuantity(productId, newQty);
  };

  const handleViewAllResults = () => {
    setIsSearchFocused(false);
    if (currentTab !== 'catalog') {
      setCurrentTab('catalog');
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Escape') {
      setIsSearchFocused(false);
    } else if (e.key === 'Enter') {
      if (searchQuery.trim()) {
        handleSelectSearchTerm(searchQuery.trim());
      }
    }
  };

  const handleOffersClick = () => {
    if (activeCoupons && activeCoupons.length > 0) {
      applyCoupon(activeCoupons[0].code);
      setOffersToast(`Active Deal Applied: ${activeCoupons[0].code} added to your cart!`);
    } else {
      setOffersToast('No active discount coupons at this time.');
    }
    setTimeout(() => setOffersToast(null), 4000);
  };

  const renderSearchDropdown = () => {
    if (!isSearchFocused) return null;

    const isSearching = Boolean(searchQuery.trim());

    return (
      <div className="absolute left-0 right-0 top-full mt-2 bg-white dark:bg-slate-900 rounded-2xl border border-gray-200 dark:border-slate-800 shadow-2xl overflow-hidden z-50 text-xs animate-in fade-in slide-in-from-top-2 duration-150">
        {!isSearching ? (
          <div className="p-4 space-y-4">
            {/* Recent Searches */}
            {recentSearches.length > 0 && (
              <div>
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center gap-1.5 text-gray-500 dark:text-gray-400 font-bold text-xs uppercase tracking-wider">
                    <Clock className="w-3.5 h-3.5 text-gray-400" />
                    <span>Recent Searches</span>
                  </div>
                  <button
                    onClick={handleClearRecent}
                    className="text-xs text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 cursor-pointer"
                  >
                    Clear All
                  </button>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {recentSearches.map((term) => (
                    <div
                      key={term}
                      onClick={() => handleSelectSearchTerm(term)}
                      className="group flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-gray-100 hover:bg-gray-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-gray-800 dark:text-gray-200 cursor-pointer transition text-xs font-medium"
                    >
                      <span>{term}</span>
                      <button
                        onClick={(e) => handleRemoveRecentItem(term, e)}
                        className="text-gray-400 hover:text-gray-700 dark:hover:text-white"
                        title="Remove from history"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Suggested Searches */}
            <div>
              <div className="flex items-center gap-1.5 text-neutral-600 dark:text-neutral-400 font-bold text-xs uppercase tracking-wider mb-2">
                <Search className="w-3.5 h-3.5 text-neutral-500" />
                <span>Suggested Searches</span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {TRENDING_SEARCH_CHIPS.map((chip) => (
                  <button
                    key={chip.term}
                    onClick={() => handleSelectSearchTerm(chip.term)}
                    className="px-3 py-1.5 rounded-full bg-neutral-100 hover:bg-neutral-200 dark:bg-neutral-800 dark:hover:bg-neutral-700 border border-neutral-200 dark:border-neutral-700 text-neutral-800 dark:text-neutral-200 text-xs font-semibold cursor-pointer transition flex items-center gap-1"
                  >
                    <span>{chip.label}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Trust badge */}
            <div className="pt-2 border-t border-gray-100 dark:border-slate-800 flex items-center justify-between text-xs text-gray-500 dark:text-gray-400">
              <span className="flex items-center gap-1 font-semibold text-emerald-600 dark:text-emerald-400">
                <Zap className="w-3.5 h-3.5" /> Chilled Delivery
              </span>
              <span>Chilled fresh delivery</span>
            </div>
          </div>
        ) : (
          <div className="py-2">
            <div className="px-4 py-1.5 flex items-center justify-between border-b border-gray-100 dark:border-slate-800">
              <span className="text-xs font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                Matching Cuts ({matchingProducts.length})
              </span>
              <button
                onClick={handleViewAllResults}
                className="text-xs font-bold text-neutral-900 dark:text-neutral-100 hover:underline flex items-center gap-1 cursor-pointer"
              >
                <span>View all in catalog</span>
                <ArrowRight className="w-3 h-3" />
              </button>
            </div>

            {typoSuggestion && (
              <div className="px-4 py-1.5 bg-neutral-100 dark:bg-neutral-800 border-b border-neutral-200 dark:border-neutral-700 text-xs text-neutral-600 dark:text-neutral-400 flex items-center gap-1.5">
                <span>Did you mean:</span>
                <button
                  type="button"
                  onClick={() => handleSelectSearchTerm(typoSuggestion)}
                  className="font-bold text-neutral-900 dark:text-white underline hover:no-underline cursor-pointer"
                >
                  {typoSuggestion}
                </button>
              </div>
            )}

            {matchingProducts.length === 0 ? (
              <div className="p-6 text-center space-y-2">
                <Search className="w-6 h-6 text-gray-400 mx-auto" />
                <p className="font-bold text-gray-800 dark:text-gray-200 text-xs">
                  No fresh cuts matching "{searchQuery}"
                </p>
                <p className="text-xs text-gray-500 dark:text-gray-400">
                  Try searching for general terms like Chicken, Mutton, Fish, Prawns, or Biryani.
                </p>
                <div className="pt-2 flex flex-wrap gap-1.5 justify-center">
                  {['Chicken', 'Mutton', 'Fish', 'Prawns'].map((term) => (
                    <button
                      key={term}
                      onClick={() => handleSelectSearchTerm(term)}
                      className="px-2.5 py-1 rounded-full bg-gray-100 dark:bg-slate-800 text-gray-700 dark:text-gray-300 text-xs hover:bg-gray-200 dark:hover:bg-slate-700 cursor-pointer font-medium"
                    >
                      {term}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="divide-y divide-gray-100 dark:divide-slate-800/60 max-h-96 overflow-y-auto">
                {matchingProducts.map((product) => {
                  const qty = getItemQuantityInCart(product.id);
                  return (
                    <div
                      key={product.id}
                      onClick={() => {
                        handleSelectSearchTerm(product.name);
                      }}
                      className="px-4 py-3 hover:bg-gray-50 dark:hover:bg-slate-800/60 transition flex items-center justify-between gap-3 cursor-pointer group"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <img
                          src={product.imageUrl || product.image || '/images/products/prod_1.webp'}
                          alt={product.name}
                          className="w-12 h-12 rounded-xl object-cover border border-gray-200 dark:border-slate-700 shrink-0"
                          onError={(e) => {
                            (e.target as HTMLImageElement).src = '/images/products/prod_1.webp';
                          }}
                        />
                        <div className="min-w-0">
                          <h4 className="font-bold text-gray-900 dark:text-white truncate group-hover:text-black dark:group-hover:text-white transition-colors text-xs">
                            {product.name}
                          </h4>
                          <div className="flex items-center gap-2 mt-0.5">
                            {product.cutStyle && (
                              <span className="px-1.5 py-0.5 rounded bg-gray-100 dark:bg-slate-800 text-gray-600 dark:text-gray-400 text-xs font-medium truncate max-w-[140px]">
                                {product.cutStyle}
                              </span>
                            )}
                            <span className="text-gray-400 text-xs">
                              {product.unit || '500g'}
                            </span>
                          </div>
                          <div className="flex items-center gap-1.5 mt-1">
                            <span className="font-extrabold text-gray-950 dark:text-white text-xs">
                              ₹{product.price}
                            </span>
                            {product.mrp && product.mrp > product.price && (
                              <span className="line-through text-gray-400 text-xs">
                                ₹{product.mrp}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Swiggy-Style "+ ADD" / Quantity Stepper Button */}
                      <div className="shrink-0" onClick={(e) => e.stopPropagation()}>
                        {qty === 0 ? (
                          <button
                            onClick={(e) => handleQuickAdd(product, e)}
                            className="px-4 py-1.5 rounded-lg border border-emerald-600 bg-white dark:bg-slate-800 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/60 font-extrabold text-xs shadow-2xs hover:shadow-xs transition flex items-center gap-1 cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5 text-emerald-600" />
                            <span>ADD</span>
                          </button>
                        ) : (
                          <div className="flex items-center rounded-lg border border-emerald-600 bg-emerald-600 text-white font-extrabold text-xs shadow-2xs overflow-hidden">
                            <button
                              onClick={(e) => handleQuickUpdateQuantity(product.id, qty - 1, e)}
                              className="px-2.5 py-1.5 hover:bg-emerald-700 transition cursor-pointer"
                            >
                              <Minus className="w-3 h-3 text-white" />
                            </button>
                            <span className="px-2 font-bold text-white text-xs">
                              {qty}
                            </span>
                            <button
                              onClick={(e) => handleQuickUpdateQuantity(product.id, qty + 1, e)}
                              className="px-2.5 py-1.5 hover:bg-emerald-700 transition cursor-pointer"
                            >
                              <Plus className="w-3 h-3 text-white" />
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}

                <div 
                  onClick={handleViewAllResults}
                  className="px-4 py-2.5 bg-gray-50 dark:bg-slate-800/40 hover:bg-neutral-100 dark:hover:bg-slate-800 text-center font-bold text-neutral-900 dark:text-neutral-100 text-xs cursor-pointer transition flex items-center justify-center gap-1.5"
                >
                  <span>View all results for "{searchQuery}" in catalog</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    );
  };

  const indianCities = [
    { name: 'Bengaluru', locality: 'Indiranagar, 560038' },
    { name: 'Kolkata', locality: 'Park Street, 700016' },
    { name: 'Mumbai', locality: 'Bandra West, 400050' },
    { name: 'Hyderabad', locality: 'Banjara Hills, 500034' },
    { name: 'Delhi NCR', locality: 'Gurugram CyberCity, 122002' },
    { name: 'Pune', locality: 'Koregaon Park, 411001' },
    { name: 'Chennai', locality: 'Adyar, 600020' }
  ];


  // Clean location display logic (No default area: shows 'Select location' until chosen)
  const getLocationHeading = () => {
    if (!currentAddress && !selectedCity) return 'Select location';
    if (!currentAddress) return selectedCity;
    
    if (currentAddress.tag === 'Home' || currentAddress.tag === 'Work') {
      return `${currentAddress.tag} • ${currentAddress.city || selectedCity || 'Select location'}`;
    }
    
    // For GPS or other locations: show area or city
    if (currentAddress.area && currentAddress.city && currentAddress.area.toLowerCase() !== currentAddress.city.toLowerCase()) {
      return `${currentAddress.area}, ${currentAddress.city}`;
    }
    
    return currentAddress.area || currentAddress.city || selectedCity || 'Select location';
  };

  const getLocationSubtitle = () => {
    if (!currentAddress && !selectedCity) return 'Choose delivery address';
    if (!currentAddress) return indianCities.find(c => c.name === selectedCity)?.locality || selectedCity || 'Choose delivery address';
    
    if (currentAddress.formattedAddress) {
      // Clean up and prevent duplicate repeating names in the subtitle
      const parts = currentAddress.formattedAddress.split(',').map(s => s.trim()).filter(Boolean);
      const uniqueParts: string[] = [];
      const seen = new Set<string>();
      for (const p of parts) {
        const lower = p.toLowerCase();
        if (!seen.has(lower)) {
          seen.add(lower);
          uniqueParts.push(p);
        }
      }
      return uniqueParts.slice(0, 2).join(', ');
    }
    
    return currentAddress.street || currentAddress.area || currentAddress.city || 'Choose delivery address';
  };

  const deliveryNote = !isServiceable
    ? 'We do not deliver here yet'
    : delivery.expressAvailable
      ? 'Express delivery available'
      : delivery.nextSlot ? `Next slot: ${delivery.nextSlot}` : '';
  const place = currentAddress || selectedCity ? getLocationHeading() : null;

  const handleAdminTabClick = () => {
    if (!user) {
      onOpenAuth('admin');
      return;
    }
    if (user.role !== 'admin') {
      alert('Access Restricted: Admin credentials required to access the Central Operations Hub. Please sign in with an authorized admin account.');
      onOpenAuth('admin');
      return;
    }
    setCurrentTab('admin');
  };

  return (
    <header className={`sticky ${hideAnnouncementOnPhone ? 'top-0' : '-top-6'} sm:top-0 z-40 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-b border-gray-200 dark:border-slate-800 shadow-2xs transition-colors duration-300`}>
      
      {/* Top announcement (the home banner carries the same line on phones) */}
      <div className={`${hideAnnouncementOnPhone ? 'hidden sm:flex' : 'flex'} bg-[#fcf8f9] dark:bg-slate-950 border-b border-neutral-200 dark:border-slate-800/80 px-3 sm:px-4 h-6 sm:h-8 flex-col justify-center text-xs text-gray-700 dark:text-gray-300 overflow-hidden`}>
        <div className="max-w-7xl w-full mx-auto flex items-center justify-center sm:justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0 truncate">
            <span className="truncate text-gray-800 dark:text-gray-200 font-medium">Cut to order, delivered in a cold box</span>
          </div>

          {SUPPORT_PHONE && (
            <div className="hidden sm:flex items-center gap-3 text-gray-600 dark:text-gray-300 shrink-0">
              <a 
                href={`https://wa.me/${SUPPORT_PHONE.replace(/\D/g, '')}?text=Hello%20BrisketBox%2C%20I%20need%20assistance%20with%20my%20order`}
                target="_blank"
                rel="noopener noreferrer"
                className="hover:text-emerald-600 dark:hover:text-emerald-400 font-semibold flex items-center gap-1 cursor-pointer transition-colors text-gray-700 dark:text-gray-200"
                title="Chat with BrisketBox Customer Support"
              >
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
                <span>Support: {SUPPORT_PHONE_DISPLAY}</span>
              </a>
            </div>
          )}
        </div>
      </div>

      {/* Main Navbar */}
      <div className="max-w-7xl mx-auto px-3 sm:px-4 lg:px-6">
        <div className="flex items-center justify-between h-13 sm:h-16 gap-1.5 sm:gap-2.5 lg:gap-3">
          
          {/* Brand Logo & Location */}
          <div className="flex items-center gap-1.5 sm:gap-2.5 lg:gap-3 min-w-0 shrink">
            <div 
              onClick={() => setCurrentTab('catalog')} 
              className="flex items-center cursor-pointer shrink-0 py-1"
            >
              <img 
                src="/images/logo.webp" 
                alt="BrisketBox - Freshness Sealed with Flavour." 
                className="h-9 lg:h-10 w-auto max-w-[130px] sm:max-w-[140px] lg:max-w-[190px] object-contain hover:opacity-95 transition dark:hidden" 
              />
              <img 
                src="/images/logo-dark.webp" 
                alt="BrisketBox - Freshness Sealed with Flavour." 
                className="h-9 lg:h-10 w-auto max-w-[130px] sm:max-w-[140px] lg:max-w-[190px] object-contain hover:opacity-95 transition hidden dark:block" 
              />
            </div>

            {/* Location Selector Button (Visible on sm+ screens; on mobile it has a dedicated row below) */}
            <button
              onClick={onOpenLocationModal}
              className="hidden sm:flex items-center gap-1.5 sm:gap-2 px-2.5 sm:px-3 py-1 min-h-[44px] rounded-xl bg-white dark:bg-slate-800/90 border border-gray-200 dark:border-slate-700 hover:bg-gray-50 dark:hover:bg-slate-700 text-xs transition cursor-pointer text-left group min-w-0 max-w-[155px] md:max-w-[210px] xl:max-w-[300px] shadow-2xs"
              title="Click to enter custom delivery address or detect location"
              type="button"
            >
              <div className="w-5 h-5 sm:w-6 sm:h-6 lg:w-7 lg:h-7 rounded-lg bg-neutral-100 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300 flex items-center justify-center group-hover:scale-105 transition-transform shrink-0">
                <MapPin className="w-2.5 sm:w-3.5 h-2.5 sm:h-3.5" />
              </div>
              <div className="leading-tight min-w-0 flex-1">
                <span className="block text-xs font-extrabold text-gray-900 dark:text-white line-clamp-1">
                  {place ? `Delivering to ${place}` : 'Select your location'}
                </span>
                {deliveryNote && <span className="block text-xs text-emerald-700 dark:text-emerald-400 truncate whitespace-nowrap">{deliveryNote}</span>}
              </div>
              <ChevronDown className="w-3.5 h-3.5 text-gray-500 shrink-0" />
            </button>
          </div>

          {/* Swiggy-Grade Search Bar - Center Zone */}
          <div ref={searchContainerRef} className="hidden sm:flex flex-1 min-w-[110px] sm:min-w-[120px] md:min-w-[160px] lg:min-w-[200px] max-w-xl mx-1 sm:mx-2 lg:mx-3 relative z-10">
            <div className="relative w-full">
              <Search className={`w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none transition-colors z-10 ${
                isSearchFocused ? 'text-neutral-900 dark:text-white' : 'text-gray-500 dark:text-gray-400'
              }`} />
              <input
                ref={searchInputRef}
                type="search"
                name="brisketbox_catalog_search"
                id="brisketbox_catalog_search"
                autoComplete="off"
                autoCorrect="off"
                spellCheck={false}
                value={searchQuery}
                onFocus={() => setIsSearchFocused(true)}
                onKeyDown={handleKeyDown}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setIsSearchFocused(true);
                  if (currentTab !== 'catalog') {
                    setCurrentTab('catalog');
                  }
                }}
                placeholder={isSearchFocused ? 'Search chicken, mutton, or fish...' : searchPlaceholders[placeholderIndex]}
                className="w-full h-10 pl-10 pr-9 rounded-xl bg-gray-100 dark:bg-slate-800 hover:bg-gray-100/90 dark:hover:bg-slate-700/80 focus:bg-white dark:focus:bg-slate-900 border border-gray-300 dark:border-slate-600 focus:border-neutral-900 dark:focus:border-neutral-100 text-gray-900 dark:text-white text-xs font-medium placeholder-gray-500 dark:placeholder-gray-300 focus:outline-none focus:ring-1 focus:ring-neutral-400 shadow-xs transition-all"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 cursor-pointer"
                  title="Clear search"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* Desktop Autocomplete Dropdown Popover */}
            {renderSearchDropdown()}
          </div>

          {/* Right Navigation & Actions */}
          <div className="flex items-center gap-1 sm:gap-1.5 lg:gap-2 shrink-0">
            
            {/* Categories Flyout Menu */}
            <div ref={categoriesDropdownRef} className="relative hidden xl:block">
              <button
                type="button"
                onClick={() => setCategoriesMenuOpen(!categoriesMenuOpen)}
                className={`h-9 sm:h-10 px-3 rounded-xl text-xs font-bold transition flex items-center gap-1.5 cursor-pointer border ${
                  categoriesMenuOpen
                    ? 'bg-neutral-100 dark:bg-neutral-800 text-neutral-950 dark:text-white border-neutral-400 dark:border-neutral-600 shadow-xs'
                    : 'text-gray-700 dark:text-gray-200 hover:text-black dark:hover:text-white hover:bg-gray-100 dark:hover:bg-slate-800 border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-800/80 shadow-2xs'
                }`}
                aria-expanded={categoriesMenuOpen}
              >
                <LayoutGrid className="w-3.5 sm:w-4 h-3.5 sm:h-4 text-neutral-700 dark:text-neutral-300" />
                <span>Categories</span>
                <ChevronDown className={`w-3.5 h-3.5 text-gray-400 transition-transform duration-200 ${categoriesMenuOpen ? 'rotate-180 text-neutral-900 dark:text-white' : ''}`} />
              </button>

              {/* Flyout Mega Dropdown */}
              {categoriesMenuOpen && (
                <div className="absolute right-0 lg:left-0 top-full mt-2.5 w-[500px] max-w-[90vw] bg-white dark:bg-slate-900 rounded-2xl border border-gray-200 dark:border-slate-800 shadow-2xl z-50 overflow-hidden flex animate-in fade-in slide-in-from-top-2 duration-150">
                  {/* Top Pointer Arrow */}
                  <div className="absolute -top-1.5 right-6 lg:left-8 w-3 h-3 bg-white dark:bg-slate-900 border-t border-l border-gray-200 dark:border-slate-800 rotate-45 z-20 pointer-events-none" />

                  {/* Left Column: Categories List with Circular Platters */}
                  <div className="w-[210px] bg-gray-50/90 dark:bg-slate-950/80 border-r border-gray-150 dark:border-slate-800 py-2 shrink-0 max-h-[380px] overflow-y-auto">
                    {CATEGORY_NAV_DATA.map((cat, idx) => {
                      const isHovered = hoveredCategoryIndex === idx;
                      return (
                        <div
                          key={cat.id}
                          onMouseEnter={() => setHoveredCategoryIndex(idx)}
                          onClick={() => handleSelectCategoryFromMenu(cat.categoryValue)}
                          className={`px-3 py-2.5 flex items-center justify-between gap-2 cursor-pointer transition text-xs font-semibold ${
                            isHovered
                              ? 'bg-white dark:bg-slate-900 text-neutral-950 dark:text-white font-bold shadow-2xs border-l-3 border-neutral-900 dark:border-white'
                              : 'text-gray-700 dark:text-gray-300 hover:bg-white/50 dark:hover:bg-slate-900/50'
                          }`}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <img
                              src={cat.image}
                              alt={cat.name}
                              className="w-7 h-7 rounded-full object-cover border border-gray-200 dark:border-slate-700 shadow-2xs shrink-0"
                            />
                            <span className="truncate">{cat.name}</span>
                          </div>
                          <ChevronRight className={`w-3.5 h-3.5 shrink-0 transition-transform ${isHovered ? 'text-neutral-900 dark:text-white translate-x-0.5' : 'text-gray-400 opacity-40'}`} />
                        </div>
                      );
                    })}
                  </div>

                  {/* Right Column: Sub-categories / Cut Styles */}
                  <div className="flex-1 p-4 bg-white dark:bg-slate-900 flex flex-col justify-between max-h-[380px] overflow-y-auto">
                    <div>
                      <div className="flex items-center justify-between border-b border-gray-100 dark:border-slate-800 pb-2 mb-2">
                        <span className="text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">
                          {CATEGORY_NAV_DATA[hoveredCategoryIndex]?.name} Cuts
                        </span>
                        <span className="text-xs text-emerald-600 dark:text-emerald-400 font-bold">
                          Chilled Fresh
                        </span>
                      </div>

                      <div className="space-y-1">
                        {CATEGORY_NAV_DATA[hoveredCategoryIndex]?.subCategories.map((sub) => (
                          <button
                            key={sub.name}
                            type="button"
                            onClick={() => handleSelectSubCategory(sub, CATEGORY_NAV_DATA[hoveredCategoryIndex].categoryValue)}
                            className="w-full text-left py-2 px-2.5 rounded-lg text-xs font-medium text-gray-700 dark:text-gray-200 hover:text-black dark:hover:text-white hover:bg-neutral-100 dark:hover:bg-neutral-800 transition flex items-center justify-between group cursor-pointer"
                          >
                            <span>{sub.name}</span>
                            <ArrowRight className="w-3.5 h-3.5 text-neutral-900 dark:text-white opacity-0 group-hover:opacity-100 group-hover:translate-x-0.5 transition-all" />
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="pt-3 border-t border-gray-100 dark:border-slate-800 mt-2">
                      <button
                        type="button"
                        onClick={() => handleSelectCategoryFromMenu(CATEGORY_NAV_DATA[hoveredCategoryIndex].categoryValue)}
                        className="text-xs font-bold text-neutral-900 dark:text-white hover:underline flex items-center gap-1 cursor-pointer"
                      >
                        <span>View all {CATEGORY_NAV_DATA[hoveredCategoryIndex]?.name} cuts</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* BrisketBox Offers Button (Visible on extra-wide screens) */}
            <button
              onClick={handleOffersClick}
              title="View and apply active server discounts"
              className="hidden 2xl:flex h-10 px-2.5 rounded-xl text-xs font-bold transition items-center gap-1.5 whitespace-nowrap shrink-0 text-neutral-800 dark:text-neutral-200 bg-neutral-100 hover:bg-neutral-200 dark:bg-neutral-800 dark:hover:bg-neutral-700 border border-neutral-300 dark:border-neutral-700 shadow-2xs cursor-pointer"
            >
              <Percent className="w-3.5 h-3.5 text-neutral-600 dark:text-neutral-400" />
              <span>Offers</span>
              <span className="text-xs bg-neutral-800 dark:bg-neutral-200 text-white dark:text-neutral-900 font-extrabold px-1.5 py-0.5 rounded-full">Deals</span>
            </button>
            
            {/* My Orders / Dashboard Button (Visible on extra-wide screens) */}
            <button
              onClick={() => {
                if (!user) onOpenAuth('customer');
                else openAccountTab('orders');
              }}
              className={`hidden 2xl:flex h-10 px-3 rounded-xl text-xs font-bold cursor-pointer transition items-center gap-1.5 whitespace-nowrap shrink-0 ${
                currentTab === 'dashboard' 
                  ? 'bg-neutral-100 dark:bg-neutral-800 text-neutral-950 dark:text-white font-bold border border-neutral-300 dark:border-neutral-700 shadow-2xs' 
                  : 'text-gray-700 dark:text-gray-200 hover:text-gray-900 dark:hover:text-white hover:bg-gray-100 dark:hover:bg-slate-800 border border-transparent'
              }`}
            >
              <span>Your orders</span>
            </button>

            {/* BrisketBox Vault Wallet Live Pill */}
            {user && (
              <button
                onClick={openWallet}
                title="BrisketBox Vault Wallet - Click to view passbook"
                className="hidden 2xl:flex h-10 px-3 rounded-xl bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/60 dark:hover:bg-emerald-900/60 border border-emerald-300 dark:border-emerald-700/60 text-emerald-800 dark:text-emerald-300 text-xs font-bold items-center gap-1.5 cursor-pointer transition shadow-2xs shrink-0 whitespace-nowrap"
              >
                <Wallet className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                <span className="text-xs font-medium text-emerald-700 dark:text-emerald-400">Wallet:</span>
                <span className="font-extrabold text-emerald-900 dark:text-emerald-200">₹{user.walletBalance ?? 0}</span>
              </button>
            )}

            {/* Sound Effects Toggle Button: Visible on xl+ screens */}
            <button
              onClick={toggleSound}
              className={`hidden xl:flex h-8 sm:h-10 w-8 sm:w-10 rounded-xl border transition-all duration-200 cursor-pointer items-center justify-center shrink-0 active:scale-95 ${
                isSoundEnabled
                  ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-300 dark:border-emerald-700/80 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100'
                  : 'bg-gray-50 dark:bg-slate-800 border-gray-200 dark:border-slate-700 text-gray-400 hover:bg-gray-100 dark:hover:bg-slate-700'
              }`}
              title={isSoundEnabled ? 'Sound effects are ON (Click to mute)' : 'Sound effects are OFF (Click to unmute)'}
              aria-label="Toggle sound effects"
            >
              {isSoundEnabled ? (
                <Bell className="w-3.5 sm:w-4 h-3.5 sm:h-4 text-emerald-600 dark:text-emerald-400" />
              ) : (
                <VolumeX className="w-3.5 sm:w-4 h-3.5 sm:h-4 text-gray-400" />
              )}
            </button>

            {/* Dark / Light Theme Toggle: ALWAYS VISIBLE ON NAVBAR */}
            <button
              onClick={toggleTheme}
              className="min-h-[44px] min-w-[44px] rounded-xl border border-gray-200 dark:border-slate-700 bg-gray-50 dark:bg-slate-800 text-gray-700 dark:text-neutral-200 hover:border-neutral-400 dark:hover:border-neutral-500 transition-all duration-300 cursor-pointer hidden sm:flex items-center justify-center shrink-0 active:scale-95"
              title={theme === 'dark' ? 'Switch to Light Theme' : 'Switch to Dark Theme'}
              aria-label="Toggle theme"
            >
              {theme === 'dark' ? (
                <Sun className="w-3.5 sm:w-4 h-3.5 sm:h-4 text-neutral-100 hover:rotate-45 transition-transform" />
              ) : (
                <Moon className="w-3.5 sm:w-4 h-3.5 sm:h-4 text-gray-700 hover:text-black dark:hover:text-white transition-colors" />
              )}
            </button>

            {/* User Profile or Explicit Login Button */}
            {user ? (
              <div className="hidden sm:block relative shrink-0">
                <button
                  onClick={() => setUserDropdownOpen(!userDropdownOpen)}
                  className="h-10 px-2.5 rounded-xl hover:bg-gray-100 dark:hover:bg-slate-800 text-xs font-semibold text-gray-800 dark:text-gray-200 border border-gray-200 dark:border-slate-700 cursor-pointer flex items-center gap-1.5"
                >
                  {user.avatar ? (
                    <img 
                      src={user.avatar} 
                      alt={user.name} 
                      className="w-6 h-6 rounded-full object-cover border border-gray-300 dark:border-slate-600"
                      referrerPolicy="no-referrer"
                    />
                  ) : (
                    <div className="w-6 h-6 rounded-full bg-neutral-800 dark:bg-neutral-200 text-white dark:text-neutral-900 flex items-center justify-center font-bold text-xs">
                      {user.name.charAt(0)}
                    </div>
                  )}
                  <span className="hidden sm:inline truncate max-w-[80px]">{user.name.split(' ')[0]}</span>
                  <ChevronDown className="w-3.5 h-3.5 text-gray-400 shrink-0" />
                </button>

                {userDropdownOpen && (
                  <div 
                    onClick={() => setUserDropdownOpen(false)}
                    className="absolute right-0 mt-1 w-64 rounded-xl bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 shadow-xl py-2 z-50 text-xs text-gray-700 dark:text-gray-200"
                  >
                    <div className="px-3 py-2 border-b border-gray-100 dark:border-slate-800">
                      <div className="flex items-center gap-2 mb-1">
                        {user.avatar ? (
                          <img 
                            src={user.avatar} 
                            alt={user.name} 
                            className="w-7 h-7 rounded-full object-cover border border-gray-200 dark:border-slate-700 shadow-2xs" 
                            referrerPolicy="no-referrer"
                          />
                        ) : (
                          <div className="w-7 h-7 rounded-full bg-neutral-800 dark:bg-neutral-200 text-white dark:text-neutral-900 flex items-center justify-center font-bold text-xs">
                            {user.name.charAt(0)}
                          </div>
                        )}
                        <div className="overflow-hidden">
                          <p className="font-bold text-gray-900 dark:text-white truncate">{user.name}</p>
                          <p className="text-gray-500 dark:text-gray-400 text-xs truncate">{user.email}</p>
                        </div>
                      </div>
                      {user.authProvider === 'google' && (
                        <div className="mt-1 inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 text-xs font-semibold">
                          <svg className="w-3 h-3 text-emerald-600" viewBox="0 0 20 20" fill="currentColor">
                            <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.857-9.809a.75.75 0 00-1.214-.882l-3.483 4.79-1.88-1.88a.75.75 0 10-1.06 1.061l2.5 2.5a.75.75 0 001.137-.089l4-5.5z" clipRule="evenodd" />
                          </svg>
                          <span>Verified with Google</span>
                        </div>
                      )}
                      <p className="text-gray-600 dark:text-gray-400 text-xs mt-1">
                        Role: <strong className="text-gray-900 dark:text-white uppercase font-semibold">{user.role}</strong>
                      </p>
                      <p className="text-gray-600 dark:text-gray-400 text-xs">
                        BrisketBox Wallet: <strong className="text-emerald-700 dark:text-emerald-400 font-extrabold">₹{user.walletBalance || 0}</strong>
                        <span className="ml-1 text-xs bg-emerald-100 dark:bg-emerald-900/60 text-emerald-800 dark:text-emerald-300 px-1 py-0.5 rounded font-semibold">Store Credit</span>
                      </p>
                      
                    </div>

                    <button
                      onClick={openWallet}
                      className="w-full text-left px-3 py-2 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 font-semibold flex items-center justify-between cursor-pointer"
                    >
                      <span className="flex items-center gap-1.5">
                        <Wallet className="w-3.5 h-3.5 text-emerald-600" />
                        BrisketBox Vault Wallet
                      </span>
                      <span className="px-1.5 py-0.5 bg-emerald-100 dark:bg-emerald-900 text-emerald-700 dark:text-emerald-200 rounded text-xs font-bold">₹{user.walletBalance || 0}</span>
                    </button>

                    <button
                      onClick={() => openAccountTab('orders')}
                      className="w-full text-left px-3 py-2 hover:bg-neutral-100 dark:hover:bg-slate-800 hover:text-black dark:hover:text-white font-bold flex items-center justify-between cursor-pointer"
                    >
                      <span>Your orders</span>
                      <span className="px-1.5 py-0.5 bg-neutral-100 dark:bg-neutral-800 text-neutral-800 dark:text-neutral-200 rounded text-xs font-semibold border border-neutral-200 dark:border-neutral-700">Dashboard</span>
                    </button>

                    

                    <button
                      onClick={() => setCurrentTab('tracking')}
                      className="w-full text-left px-3 py-2 hover:bg-neutral-100 dark:hover:bg-slate-800 hover:text-black dark:hover:text-white cursor-pointer"
                    >
                      Order & Temperature Status
                    </button>

                    {user.role === 'admin' && (
                      <div className="border-t border-gray-100 dark:border-slate-800 my-1 pt-1">
                        <button
                          onClick={() => {
                            handleAdminTabClick();
                            setUserDropdownOpen(false);
                          }}
                          className="w-full text-left px-3 py-2 hover:bg-neutral-100 dark:hover:bg-neutral-800 text-neutral-900 dark:text-neutral-100 font-semibold flex items-center justify-between cursor-pointer"
                        >
                          <span className="flex items-center gap-1.5">
                            <Settings className="w-3.5 h-3.5 text-neutral-600 dark:text-neutral-400" />
                            <span>Admin portal</span>
                          </span>
                          <span className="px-1.5 py-0.5 rounded bg-neutral-100 dark:bg-neutral-800 text-neutral-800 dark:text-neutral-200 text-xs font-bold border border-neutral-300 dark:border-neutral-700">
                            Admin
                          </span>
                        </button>
                      </div>
                    )}

                    {(user.role === 'partner' || user.role === 'admin') && (
                      <div className="border-t border-gray-100 dark:border-slate-800 my-1 pt-1">
                        <button
                          onClick={() => {
                            setCurrentTab('butcher');
                            setUserDropdownOpen(false);
                          }}
                          className="w-full text-left px-3 py-2 hover:bg-neutral-100 dark:hover:bg-neutral-800 text-neutral-900 dark:text-neutral-100 font-semibold flex items-center justify-between cursor-pointer"
                        >
                          <span className="flex items-center gap-1.5">
                            <Utensils className="w-3.5 h-3.5 text-neutral-600 dark:text-neutral-400" />
                            <span>Butcher Station KDS</span>
                          </span>
                          <span className="px-1.5 py-0.5 rounded bg-neutral-100 dark:bg-neutral-800 text-neutral-800 dark:text-neutral-200 text-xs font-bold border border-neutral-300 dark:border-neutral-700">
                            Station
                          </span>
                        </button>
                      </div>
                    )}

                    {(user.role === 'rider' || user.role === 'admin') && (
                      <div className="border-t border-gray-100 dark:border-slate-800 my-1 pt-1">
                        <button
                          onClick={() => {
                            setCurrentTab('rider');
                            setUserDropdownOpen(false);
                          }}
                          className="w-full text-left px-3 py-2 hover:bg-emerald-50 dark:hover:bg-emerald-950/60 text-emerald-900 dark:text-emerald-300 font-semibold flex items-center justify-between cursor-pointer"
                        >
                          <span className="flex items-center gap-1.5">
                            <Bike className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                            <span>Rider Deliveries</span>
                          </span>
                          <span className="px-1.5 py-0.5 rounded bg-emerald-100 dark:bg-emerald-900/60 text-emerald-900 dark:text-emerald-200 text-xs font-bold">
                            Fleet
                          </span>
                        </button>
                      </div>
                    )}

                    <div className="border-t border-gray-100 dark:border-slate-800 my-1"></div>

                    <button
                      onClick={logout}
                      className="w-full text-left px-3 py-1.5 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/50 flex items-center gap-1.5 cursor-pointer"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      Sign Out
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <button
                onClick={() => onOpenAuth('customer')}
                className="hidden sm:flex h-10 px-3.5 rounded-xl bg-gray-900 hover:bg-black dark:bg-white dark:hover:bg-gray-100 dark:text-gray-950 text-white font-bold text-xs cursor-pointer items-center gap-1.5 transition shadow-xs shrink-0 whitespace-nowrap"
              >
                <UserIcon className="w-3.5 h-3.5" />
                <span>Sign In</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => (user ? openAccountTab('orders') : onOpenAuth('customer'))}
              aria-label={user ? 'My account' : 'Sign in'}
              className="sm:hidden min-h-[44px] min-w-[44px] h-10 w-10 flex items-center justify-center rounded-xl text-gray-700 dark:text-gray-200 cursor-pointer shrink-0"
            >
              <UserIcon className="w-5 h-5" />
            </button>

            {/* Cart Button: ALWAYS ACCESSIBLE */}
            <button
              onClick={() => setIsCartOpen(true)}
              aria-label="View Shopping Cart"
              className="min-h-[44px] min-w-[44px] h-10 px-2 sm:px-3.5 rounded-xl bg-[#d11243] hover:bg-[#b80f3b] text-white font-bold text-xs flex items-center justify-center gap-1 sm:gap-2 cursor-pointer shadow-sm hover:shadow-md transition shrink-0 whitespace-nowrap active:scale-95 focus-visible:ring-2 focus-visible:ring-[#d11243]"
            >
              <ShoppingBag className="w-4 h-4 text-white" />
              <span className="hidden sm:inline">Cart</span>
              {totalItems > 0 && (
                <span className="px-1.5 py-0.5 bg-white text-[#d11243] rounded-full text-xs font-extrabold leading-none">
                  {totalItems}
                </span>
              )}
              {subtotal > 0 && (
                <span className="hidden md:inline font-bold pl-1 border-l border-white/40">
                  ₹{subtotal}
                </span>
              )}
            </button>

            {/* Mobile Menu Toggle (screens < sm) */}
            <button
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              aria-label="Toggle Navigation Menu"
              className="sm:hidden min-h-[44px] min-w-[44px] h-10 w-10 flex items-center justify-center rounded-xl border border-gray-200 dark:border-slate-700 text-gray-600 dark:text-gray-300 hover:text-gray-900 dark:hover:text-white shrink-0 focus-visible:ring-2 focus-visible:ring-[#d11243]"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>

          </div>

        </div>
      </div>

      {/* Mobile Dedicated Location Bar (screens < sm) */}
      <div className="sm:hidden px-3 bg-gray-50/90 dark:bg-slate-900/90 border-b border-gray-100 dark:border-slate-800/80">
        <button
          onClick={onOpenLocationModal}
          className="w-full flex items-center gap-2 text-left min-h-[44px] cursor-pointer active:opacity-75 transition-opacity"
          type="button"
        >
          <MapPin className="w-4 h-4 text-neutral-700 dark:text-neutral-300 shrink-0" />
          <span className="min-w-0 flex-1 leading-tight py-1">
            <span className="block text-xs font-extrabold text-gray-900 dark:text-white break-words">
              {place ? `Delivering to ${place}` : 'Select your location'}
            </span>
            {deliveryNote && <span className="block text-xs text-gray-600 dark:text-gray-300">{deliveryNote}</span>}
          </span>
          <span className="shrink-0 flex items-center gap-0.5 text-xs font-bold text-emerald-700 dark:text-emerald-400">
            {currentAddress || selectedCity ? 'Change' : 'Select'}
            <ChevronDown className="w-3.5 h-3.5" />
          </span>
        </button>
      </div>

      {/* Mobile Inline Search Bar (visible only on < sm screens) */}
      <div ref={mobileSearchRef} className="sm:hidden px-3 py-1.5 relative w-full">
        <div className="relative w-full">
          <Search className={`w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none transition-colors ${
            isSearchFocused ? 'text-neutral-900 dark:text-white' : 'text-gray-400'
          }`} />
          <input
            type="text"
            value={searchQuery}
            onFocus={() => setIsSearchFocused(true)}
            onKeyDown={handleKeyDown}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setIsSearchFocused(true);
              if (currentTab !== 'catalog') {
                setCurrentTab('catalog');
              }
            }}
            placeholder={isSearchFocused ? 'Search chicken, mutton, or fish...' : searchPlaceholders[placeholderIndex]}
            className="w-full min-h-[44px] pl-9 pr-8 rounded-xl bg-gray-100/90 dark:bg-slate-800/90 border border-gray-200 dark:border-slate-700 text-gray-900 dark:text-gray-100 text-xs placeholder-gray-400 dark:placeholder-gray-500 focus:outline-none focus:border-neutral-900 dark:focus:border-neutral-100"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="absolute right-2 top-1/2 -translate-y-1/2 min-h-[44px] min-w-[44px] flex items-center justify-center text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 cursor-pointer"
              aria-label="Clear search input"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Mobile Autocomplete Dropdown Popover */}
        {renderSearchDropdown()}
      </div>



      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="md:hidden px-4 pt-2 pb-4 bg-white dark:bg-slate-900 border-b border-gray-200 dark:border-slate-800 space-y-2 text-xs">
          <InstallMenuItem onDone={() => setMobileMenuOpen(false)} />
          {onOpenSupport && (
            <button
              type="button"
              data-testid="menu-chat-support"
              onClick={() => { setMobileMenuOpen(false); onOpenSupport(); }}
              className="w-full min-h-[44px] flex items-center gap-2 px-2.5 rounded-xl border border-neutral-200 dark:border-neutral-800 text-left font-bold text-gray-900 dark:text-white cursor-pointer"
            >
              <HelpCircle className="w-4 h-4" /> Chat & Support
            </button>
          )}
          <div className="pb-2 border-b border-gray-100 dark:border-slate-800">
            {/* Mobile Location Selector */}
            <button
              onClick={() => {
                onOpenLocationModal?.();
                setMobileMenuOpen(false);
              }}
              className="w-full flex items-center justify-between p-2.5 rounded-xl bg-neutral-50 dark:bg-neutral-850 border border-neutral-200 dark:border-neutral-800 text-left text-xs"
              type="button"
            >
              <div className="flex items-center gap-2">
                <MapPin className="w-4 h-4 text-neutral-700 dark:text-neutral-300 shrink-0" />
                <div>
                  <div className="font-bold text-gray-900 dark:text-white flex items-center gap-1">
                    <span>Delivering to {getLocationHeading()}</span>
                  </div>
                  <div className="text-xs text-gray-600 dark:text-gray-300 truncate max-w-[240px]">
                    {getLocationSubtitle()}
                  </div>
                </div>
              </div>
              <span className="text-xs font-bold text-neutral-900 dark:text-neutral-100 underline shrink-0">Change</span>
            </button>
          </div>

          {/* Mobile BrisketBox Wallet Card */}
          {user && (
            <div className="flex items-center justify-between p-2.5 rounded-xl bg-emerald-50/90 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-emerald-100 dark:bg-emerald-900/60 flex items-center justify-center text-emerald-700 dark:text-emerald-300">
                  <Wallet className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-xs uppercase font-bold text-emerald-800 dark:text-emerald-400 tracking-wide">BrisketBox Wallet</div>
                  <div className="font-extrabold text-sm text-emerald-900 dark:text-emerald-100">₹{user.walletBalance ?? 0}</div>
                </div>
              </div>
              <button
                onClick={() => {
                  setMobileMenuOpen(false);
                  openWallet();
                }}
                className="px-2.5 py-1 text-xs font-bold text-emerald-700 dark:text-emerald-300 bg-white dark:bg-slate-800 border border-emerald-300 dark:border-emerald-700 rounded-lg shadow-2xs"
              >
                Passbook →
              </button>
            </div>
          )}

          {/* Theme Toggle in Mobile */}
          <div className="flex items-center justify-between py-2 px-3 rounded-xl bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700">
            <span className="font-bold text-gray-700 dark:text-gray-300 text-xs">
              Theme: {theme === 'dark' ? 'Dark Mode' : 'Light Mode'}
            </span>
            <button
              onClick={toggleTheme}
              className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-700 border border-gray-200 dark:border-slate-600 text-xs font-bold flex items-center gap-1.5 shadow-2xs"
            >
              {theme === 'dark' ? <Sun className="w-3.5 h-3.5 text-neutral-100" /> : <Moon className="w-3.5 h-3.5 text-gray-700" />}
              <span>{theme === 'dark' ? 'Light' : 'Dark'}</span>
            </button>
          </div>

          {/* Sound Effects Toggle in Menu */}
          <div className="flex items-center justify-between py-2 px-3 rounded-xl bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700">
            <span className="font-bold text-gray-700 dark:text-gray-300 text-xs flex items-center gap-1.5">
              <span>Sound Effects:</span>
              <span className={`text-xs font-bold ${isSoundEnabled ? 'text-emerald-600 dark:text-emerald-400' : 'text-gray-500'}`}>
                {isSoundEnabled ? 'On' : 'Off'}
              </span>
            </span>
            <button
              onClick={toggleSound}
              className={`px-2.5 py-1 rounded-lg border text-xs font-bold flex items-center gap-1.5 shadow-2xs cursor-pointer ${
                isSoundEnabled
                  ? 'bg-emerald-50 dark:bg-emerald-950 border-emerald-300 text-emerald-700 dark:text-emerald-300'
                  : 'bg-white dark:bg-slate-700 border-gray-200 dark:border-slate-600 text-gray-700 dark:text-gray-300'
              }`}
              aria-label={isSoundEnabled ? 'Turn sound effects off' : 'Turn sound effects on'}
            >
              {isSoundEnabled ? <Bell className="w-3.5 h-3.5 text-emerald-600" /> : <VolumeX className="w-3.5 h-3.5 text-gray-400" />}
              <span>{isSoundEnabled ? 'Turn Off' : 'Turn On'}</span>
            </button>
          </div>

          <button
            onClick={() => { setCurrentTab('catalog'); setMobileMenuOpen(false); }}
            className="w-full text-left py-2 px-3 rounded-lg bg-gray-50 dark:bg-slate-800 text-gray-800 dark:text-gray-200 font-semibold"
          >Categories</button>
          <button
            onClick={() => { 
              if (!user) onOpenAuth('customer');
              else openAccountTab('orders');
              setMobileMenuOpen(false); 
            }}
            className="w-full text-left py-2 px-3 rounded-lg bg-gray-50 dark:bg-slate-800 text-gray-800 dark:text-gray-200 font-semibold flex items-center justify-between"
          >
            <span>Your orders</span>
            <span className="text-xs px-1.5 py-0.5 rounded bg-neutral-100 dark:bg-neutral-800 text-neutral-800 dark:text-neutral-200 font-bold border border-neutral-200 dark:border-neutral-700">Dashboard</span>
          </button>
          <button
            onClick={() => { 
              setCurrentTab('tracking'); 
              setMobileMenuOpen(false); 
            }}
            className="w-full text-left py-2 px-3 rounded-lg bg-gray-50 dark:bg-slate-800 text-gray-800 dark:text-gray-200 font-semibold flex items-center justify-between"
          >
            <span>Track order</span>
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
          </button>
          
        </div>
      )}

      {/* Swiggy Offers Toast */}
      {offersToast && (
        <div className="fixed top-20 right-6 z-50 bg-emerald-900/95 text-white px-4 py-3 rounded-2xl shadow-2xl text-xs font-bold flex items-center gap-2 border border-emerald-500/30 animate-in fade-in duration-200">
          <Sparkles className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{offersToast}</span>
        </div>
      )}

    </header>
  );
};
