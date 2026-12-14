import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Pressable,
  TextInput,
  RefreshControl,
  Modal,
  Image,
  useWindowDimensions,
  Animated,
  Easing,
  Keyboard,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { FlashList } from '@shopify/flash-list';
import {
  Search, X, Sparkles, Filter, RotateCcw, Mic, Truck, Snowflake, Heart, Plus, Minus,
  ChevronLeft, ChevronRight, MapPin, User, ShoppingBag, Bell, Menu, Grid, List, Tag, Star,
} from 'lucide-react-native';
import { assetUrl } from '../config';
import { api } from '../services/api';
import { ProductCard } from '../components/ProductCard';
import { FloatingCartBar } from '../components/FloatingCartBar';
import { ChefSpotlightCarousel } from '../components/ChefSpotlightCarousel';
import { HomeFooter } from '../components/HomeFooter';
import { CRAVINGS, groupIntoAisles, searchProductsWithTypoTolerance } from '@brisketbox/shared';
import type { Product } from '@brisketbox/shared';
import { haptics } from '../hooks';
import { useVoiceSearch } from '../hooks/useVoiceSearch';
import { useSearchHistory } from '../hooks/useSearchHistory';
import { theme } from '../theme';

// ============================================================================
// CONSTANTS & CONFIG
// ============================================================================

const CATEGORIES = ['All', 'Chicken', 'Mutton', 'Seafood', 'Eggs', 'Ready to Cook', 'Combos'];
const CUT_STYLES = ['All', 'Curry Cut', 'Steaks', 'Boneless Fillet', 'Whole Cleaned', 'Assorted Cuts'];
const PRICE_FILTERS = [
  { label: 'All Prices', value: 'all' },
  { label: 'Under ₹300', value: 'under300' },
  { label: '₹300 - ₹600', value: '300to600' },
  { label: 'Above ₹600', value: 'above600' },
] as const;
const SORTS = [
  { label: 'Featured', value: 'featured' },
  { label: 'Price: Low to High', value: 'price-asc' },
  { label: 'Price: High to Low', value: 'price-desc' },
] as const;

const POPULAR_SEARCHES = [
  'Curry Cut', 'Biryani Cut', 'Surmai Fish', 'Boneless',
  'Jumbo Prawns', 'Pomfret', 'Fish Tikka', 'Feast Combo',
];

// Hero section with proper imagery
const HERO_DATA = {
  headline: 'Fresh cuts.\nChilled delivery.',
  subtext: 'Premium-quality meat and seafood, prepared fresh and delivered chilled.',
  ctaText: 'Shop Now',
  // Using a local asset or remote image for hero
  image: require('../../assets/onboarding/splash-meat.webp'),
};

// Category grid for the 2-column layout
const CATEGORY_GRID = [
  { id: 'chicken', label: 'Chicken', category: 'Chicken', icon: '🍗', image: '/images/products/sc_chicken_curry_small.webp', color: '#FFF1F3' },
  { id: 'mutton', label: 'Mutton', category: 'Mutton', icon: '🥩', image: '/images/products/sc_mutton_boneless.webp', color: '#FFF1F3' },
  { id: 'seafood', label: 'Fish', category: 'Seafood', icon: '🐟', image: '/images/products/sc_fish_rohu.webp', color: '#FFF1F3' },
  { id: 'eggs', label: 'Eggs', category: 'Eggs', icon: '🥚', image: '/images/products/sc_eggs_classic_6.webp', color: '#FFF1F3' },
];

const PLACEHOLDERS = [
  'Search chicken, mutton, prawns, fish...',
  'Search "mutton biryani cut"...',
  'Search "surmai fish steaks"...',
  'Search "chicken curry cut"...',
  'Search "jumbo sea prawns"...',
  'Search "boneless chicken fillets"...',
];

// Product section titles for aisles
const SECTION_TITLES: Record<string, string> = {
  'Fresh Chicken': 'Fresh Cuts',
  'Tender Mutton': 'Mutton Specials',
  'Fish & Seafood': 'Seafood Specials',
  'Eggs': 'Eggs & More',
  'Ready to Cook': 'Ready to Cook',
  'Combos': 'Combos & Feasts',
};

// ============================================================================
// ANIMATED COMPONENTS
// ============================================================================

const AnimatedScrollView = Animated.createAnimatedComponent(ScrollView);
const AnimatedView = Animated.createAnimatedComponent(View);
const AnimatedText = Animated.createAnimatedComponent(Text);
const AnimatedImage = Animated.createAnimatedComponent(Image);

// ============================================================================
// HOME SCREEN
// ============================================================================

interface HomeScreenProps {
  onNavigateToCart: () => void;
  onOpenProduct?: (product: Product) => void;
  categoryRequest?: { name: string; ts: number } | null;
  onOpenGroups?: () => void;
  onOpenChat?: () => void;
  onCategoryChange?: (name: string) => void;
}

export const HomeScreen: React.FC<HomeScreenProps> = ({
  onNavigateToCart,
  onOpenProduct,
  categoryRequest,
  onOpenGroups,
  onOpenChat,
  onCategoryChange,
}) => {
  const { width } = useWindowDimensions();
  const numCols = width >= 520 ? 2 : 2; // Always 2 columns on mobile

  // State
  const [products, setProducts] = useState<Product[]>([]);
  const [selectedCategory, setSelectedCategory] = useState(categoryRequest?.name ?? 'All');
  useEffect(() => { onCategoryChange?.(selectedCategory); }, [selectedCategory, onCategoryChange]);
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [placeholderIdx, setPlaceholderIdx] = useState(0);
  const [cutStyle, setCutStyle] = useState('All');
  const [priceBudget, setPriceBudget] = useState('all');
  const [inStockOnly, setInStockOnly] = useState(false);
  const [sortBy, setSortBy] = useState<'featured' | 'price-asc' | 'price-desc'>('featured');
  const [cravingId, setCravingId] = useState<string | null>(null);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [searchFocused, setSearchFocused] = useState(false);

  // Refs
  const scrollRef = useRef<{ scrollTo: (o: { y: number; animated?: boolean }) => void } | null>(null);
  const flashListRef = useRef<any>(null);
  const catalogY = useRef(0);

  const handleShopNow = () => {
    haptics.buttonPress();
    setSelectedCategory('All');
    setCravingId(null);
    setSearchQuery('');
    setDebouncedQuery('');
    scrollRef.current?.scrollTo({ y: catalogY.current, animated: true });
  };

  // Animations
  const filterSheetTranslate = useRef(new Animated.Value(1)).current;
  const searchBarScale = useRef(new Animated.Value(1)).current;
  const heroCategoriesOpacity = useRef(new Animated.Value(1)).current;
  const heroCategoriesTranslate = useRef(new Animated.Value(0)).current;

  // Hooks
  const searchHistory = useSearchHistory();
  const handleVoiceResult = useCallback((text: string, final = true) => {
    setSearchQuery(text);
    // Partial phrases fill the box as they are spoken; only the finished one is kept in history.
    if (final) searchHistory.addToHistory(text);
  }, [searchHistory]);

  const { isListening: voiceListening, error: voiceError, startListening, stopListening } = useVoiceSearch(handleVoiceResult);
  const searchInput = useRef<React.ComponentRef<typeof TextInput>>(null);
  // One tap starts listening, another stops. The search box is focused so the keyboard's mic is one tap away too.
  const toggleVoice = () => {
    if (voiceListening) return stopListening();
    searchInput.current?.focus();
    return startListening();
  };

  // Category from menu
  const [seenRequest, setSeenRequest] = useState(categoryRequest);
  if (categoryRequest && categoryRequest !== seenRequest) {
    setSeenRequest(categoryRequest);
    setSelectedCategory(categoryRequest.name);
    setCutStyle('All'); setPriceBudget('all'); setInStockOnly(false); setSortBy('featured'); setCravingId(null);
    setSearchQuery(''); setDebouncedQuery('');
  }
  useEffect(() => { if (categoryRequest) scrollRef.current?.scrollTo({ y: 0, animated: true }); }, [categoryRequest]);

  // Placeholder cycling
  useEffect(() => {
    if (searchQuery.trim()) return;
    const id = setInterval(() => setPlaceholderIdx(prev => (prev + 1) % PLACEHOLDERS.length), 2800);
    return () => clearInterval(id);
  }, [searchQuery, PLACEHOLDERS.length]);

  // Debounce search
  useEffect(() => {
    const handler = setTimeout(() => setDebouncedQuery(searchQuery.trim()), 250);
    return () => clearTimeout(handler);
  }, [searchQuery]);

  // Animate filter sheet
  useEffect(() => {
    Animated.spring(filterSheetTranslate, {
      toValue: filtersOpen ? 0 : 1,
      ...theme.design.motion.spring.stiff,
      useNativeDriver: true,
    }).start();
  }, [filtersOpen]);

  // Search focus animations
  const onSearchFocus = () => {
    setSearchFocused(true);
    Animated.spring(searchBarScale, { toValue: 1.01, ...theme.design.motion.spring.snappy, useNativeDriver: true }).start();
    Animated.timing(heroCategoriesOpacity, { toValue: 0, duration: 200, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
    Animated.timing(heroCategoriesTranslate, { toValue: -20, duration: 200, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
    setShowHistory(true);
  };
  const onSearchBlur = () => {
    setSearchFocused(false);
    Animated.spring(searchBarScale, { toValue: 1, ...theme.design.motion.spring.snappy, useNativeDriver: true }).start();
    Animated.timing(heroCategoriesOpacity, { toValue: 1, duration: 300, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
    Animated.timing(heroCategoriesTranslate, { toValue: 0, duration: 300, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
    setTimeout(() => setShowHistory(false), 300);
  };

  // Fetch products
  const fetchProducts = useCallback(async () => {
    try {
      const data = await api.getProducts();
      setProducts(data || []);
      setError(null);
    } catch (err) {
      console.log('Error fetching products:', err);
      setError('Unable to load catalog. Pull down to retry.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    let live = true;
    api.getProducts()
      .then((data) => { if (live) { setProducts(data || []); setError(null); } })
      .catch((err) => { console.log('Error fetching products:', err); if (live) setError('Unable to load catalog. Pull down to retry.'); })
      .finally(() => { if (live) setLoading(false); });
    return () => { live = false; };
  }, []);

  // Filtered products
  const visible = useMemo(() => {
    const typoIds = debouncedQuery
      ? new Set(searchProductsWithTypoTolerance(debouncedQuery, products, 100).products.map((p: Product) => p.id))
      : null;
    const craving = CRAVINGS.find(c => c.id === cravingId);
    return products.filter((p) => {
      if (typoIds && !typoIds.has(p.id)) return false;
      if (selectedCategory !== 'All') {
        const pCat = (p.category || '').toLowerCase();
        const sCat = selectedCategory.toLowerCase();
        if (sCat === 'combos' ? !pCat.includes('combo') : !pCat.includes(sCat)) return false;
      }
      if (cutStyle !== 'All' && !(p.cutStyle || '').toLowerCase().includes(cutStyle.toLowerCase())) return false;
      if (priceBudget === 'under300' && p.price >= 300) return false;
      if (priceBudget === '300to600' && (p.price < 300 || p.price > 600)) return false;
      if (craving && !craving.matches(p)) return false;
      if (inStockOnly && typeof p.stock === 'number' && p.stock <= 0) return false;
      return true;
    }).sort((a, b) =>
      sortBy === 'price-asc' ? a.price - b.price : sortBy === 'price-desc' ? b.price - a.price : 0
    );
  }, [products, debouncedQuery, selectedCategory, cutStyle, priceBudget, cravingId, inStockOnly, sortBy]);

  const showAisles = selectedCategory === 'All' && !cravingId && !debouncedQuery && sortBy === 'featured';
  const aisles = useMemo(() => (showAisles
    ? groupIntoAisles(visible)
    : [{ category: 'results', title: '', emoji: '', products: visible }]), [showAisles, visible]);

  const activeFilterCount =
    (cutStyle !== 'All' ? 1 : 0) + (priceBudget !== 'all' ? 1 : 0) + (inStockOnly ? 1 : 0) + (sortBy !== 'featured' ? 1 : 0);

  const resetFilters = () => {
    setSelectedCategory('All');
    setCutStyle('All'); setPriceBudget('all'); setInStockOnly(false); setSortBy('featured'); setCravingId(null);
    setSearchQuery(''); setDebouncedQuery('');
    haptics.buttonPress();
  };

  const onRefresh = () => { setRefreshing(true); fetchProducts(); haptics.refresh(); };

  const handleQuickSearch = (term: string) => {
    const cleanTerm = term.replace(/^[^\w]+/, '').trim();
    setSearchQuery(cleanTerm);
    searchHistory.addToHistory(cleanTerm);
    haptics.buttonPress();
  };

  const handleClearSearch = () => { setSearchQuery(''); setDebouncedQuery(''); haptics.buttonPress(); };
  const handleCategoryPress = (category: string) => { setSelectedCategory(category); haptics.buttonPress(); };
  const handleCravingPress = (id: string) => { setCravingId(prev => prev === id ? null : id); haptics.buttonPress(); };
  const handleFilterPress = () => { setFiltersOpen(true); haptics.buttonPress(); };
  const handleSortChange = (value: 'featured' | 'price-asc' | 'price-desc') => { setSortBy(value); haptics.buttonPress(); };
  const handleCutStyleChange = (value: string) => { setCutStyle(value); haptics.buttonPress(); };
  const handlePriceChange = (value: string) => { setPriceBudget(value); haptics.buttonPress(); };
  const handleInStockToggle = () => { setInStockOnly(prev => !prev); haptics.toggleOn(); };

  const renderProductCard = useCallback(({ item }: { item: Product }) => (
    <View key={item.id} style={numCols === 2 ? styles.flashItem2 : styles.flashItem1}>
      <ProductCard product={item} onOpen={onOpenProduct} inGrid />
    </View>
  ), [numCols, onOpenProduct]);

  // Animated styles
  const filterSheetStyle = { transform: [{ translateY: filterSheetTranslate.interpolate({ inputRange: [0, 1], outputRange: [0, 300] }) }] };
  const searchBarAnimatedStyle = { transform: [{ scale: searchBarScale }] };
  const heroCategoriesAnimatedStyle = {
    opacity: heroCategoriesOpacity,
    maxHeight: heroCategoriesOpacity.interpolate({ inputRange: [0, 1], outputRange: [0, 360] }),
    transform: [{ translateY: heroCategoriesTranslate }],
  };

  return (
    <SafeAreaView style={styles.container}>
      {/* Main Scroll */}
      <AnimatedScrollView
        ref={scrollRef as React.Ref<any>}
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            colors={[theme.colors.primary]}
            progressBackgroundColor={theme.colors.surface}
          />
        }
        showsVerticalScrollIndicator={false}
        scrollEventThrottle={16}
      >
        {/* Search Bar */}
        <AnimatedView style={[styles.searchSection, searchBarAnimatedStyle]}>
          <View style={styles.searchBarWrapper}>
            <Search size={22} color={theme.colors.primary} style={styles.searchIcon} />
            <TextInput
              ref={searchInput}
              style={styles.searchInput}
              placeholder={PLACEHOLDERS[placeholderIdx]}
              placeholderTextColor={theme.colors.textTertiary}
              value={searchQuery}
              onChangeText={setSearchQuery}
              onFocus={onSearchFocus}
              onBlur={onSearchBlur}
              returnKeyType="search"
              autoCorrect={false}
            />
            {searchQuery.length > 0 && !voiceListening ? (
              <Pressable style={styles.clearBtn} onPress={handleClearSearch} hitSlop={8}>
                <X size={18} color={theme.colors.textTertiary} />
              </Pressable>
            ) : (
              <Pressable
                style={styles.micBtn}
                onPress={toggleVoice}
                accessibilityRole="button"
                accessibilityLabel={voiceListening ? 'Stop voice search' : 'Start voice search'}
                hitSlop={8}
              >
                <Mic size={22} color={voiceListening ? theme.colors.primary : theme.colors.textTertiary} />
              </Pressable>
            )}
          </View>

          {(voiceListening || !!voiceError) && (
            <Text style={styles.voiceNote} accessibilityLiveRegion="polite">{voiceListening ? 'Listening… tap the mic to stop.' : voiceError}</Text>
          )}

          {/* Search History Dropdown */}
          {showHistory && searchHistory.history.length > 0 && !searchQuery && (
            <View style={styles.historyCard}>
              <View style={styles.historyHeader}>
                <Text style={styles.historyTitle}>Recent searches</Text>
                <Pressable onPress={searchHistory.clearHistory} hitSlop={8}>
                  <Text style={styles.historyClear}>Clear all</Text>
                </Pressable>
              </View>
              {searchHistory.history.slice(0, 5).map((item, idx) => (
                <Pressable key={idx} style={styles.historyItem} onPress={() => { setSearchQuery(item); searchHistory.addToHistory(item); haptics.buttonPress(); }} hitSlop={8}>
                  <Text style={styles.historyItemText}>{item}</Text>
                  <Pressable onPress={(e) => { e.stopPropagation(); searchHistory.removeFromHistory(item); }} hitSlop={8}>
                    <X size={14} color={theme.colors.textTertiary} />
                  </Pressable>
                </Pressable>
              ))}
            </View>
          )}

          {/* Quick Search Chips */}
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.quickSearchScroll}>
            <View style={styles.trendingTag}>
              <Sparkles size={14} color={theme.colors.primary} />
              <Text style={styles.trendingText}>Trending</Text>
            </View>
            {POPULAR_SEARCHES.map((chip, idx) => {
              const active = searchQuery.toLowerCase() === chip.replace(/^[^\w]+/, '').trim().toLowerCase();
              return (
                <Pressable key={idx} style={[styles.quickChip, active && styles.quickChipActive]} onPress={() => handleQuickSearch(chip)} hitSlop={8}>
                  <Text style={[styles.quickChipText, active && styles.quickChipTextActive]}>{chip}</Text>
                </Pressable>
              );
            })}
          </ScrollView>
        </AnimatedView>

        {/* Hero Section (auto-hides during search so matches appear above the fold) */}
        {searchQuery.trim().length === 0 && (
        <>
        <AnimatedView style={[styles.heroSection, heroCategoriesAnimatedStyle]}>
          <Pressable style={styles.heroCard} onPress={handleShopNow} hitSlop={8}>
            <Image source={HERO_DATA.image} style={styles.heroImage} resizeMode="cover" />
            <View style={styles.heroOverlay}>
              <View style={styles.heroTopPill}>
                <Snowflake size={12} color="#e0f2fe" />
                <Text style={styles.heroTopPillText}>Keep it Chilled</Text>
              </View>
              <View style={styles.heroContent}>
                <Text style={styles.heroHeadline}>
                  {'Fresh cuts.\n'}
                  <Text style={styles.heroHeadlineAccent}>Chilled delivery.</Text>
                </Text>
                <Text style={styles.heroSubtext}>Premium-quality meat and seafood, prepared fresh and delivered chilled.</Text>
                <Pressable style={styles.heroCta} onPress={handleShopNow} accessibilityRole="button" accessibilityLabel="Shop Now">
                  <Text style={styles.heroCtaText}>Shop Now</Text>
                  <ChevronRight size={16} color={theme.colors.textOnPrimary} strokeWidth={2.5} />
                </Pressable>
              </View>
            </View>
          </Pressable>
        </AnimatedView>

        {/* Category Grid - 2x2 Photo Overlay Cards */}
        <View style={styles.categoryGridSection}>
          <View style={styles.categoryGridHeader}>
            <Text style={styles.sectionTitle}>Shop by Category</Text>
          </View>
          <View style={styles.categoryGrid}>
            {CATEGORY_GRID.map((cat) => (
              <Pressable key={cat.id} style={styles.categoryGridCard} onPress={() => handleCategoryPress(cat.category)} hitSlop={8}>
                <Image source={{ uri: assetUrl(cat.image) }} style={styles.categoryGridImage} resizeMode="cover" />
                <View style={styles.categoryGridOverlay}>
                  <Text style={styles.categoryGridText}>{cat.label}</Text>
                  <View style={styles.categoryGridArrow}>
                    <ChevronRight size={14} color="#141312" strokeWidth={2.5} />
                  </View>
                </View>
              </Pressable>
            ))}
          </View>
        </View>
        </>
        )}

        {/* Category Pills (Horizontal Scroll) */}
        <View style={styles.categoryPillsSection} onLayout={(e) => { catalogY.current = e.nativeEvent.layout.y; }}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.categoryPillsScroll}>
            {CATEGORIES.map((cat) => {
              const active = cat === selectedCategory;
              return (
                <Pressable key={cat} style={[styles.categoryPill, active && styles.categoryPillActive]} onPress={() => handleCategoryPress(cat)} hitSlop={8}>
                  <Text style={[styles.categoryPillText, active && styles.categoryPillTextActive]}>{cat}</Text>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>

        {/* Cravings + Filters */}
        <View style={styles.cravingRow}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.categoryPillsScroll}>
            {CRAVINGS.map((c) => {
              const active = c.id === cravingId;
              return (
                <Pressable key={c.id} style={[styles.categoryPill, active && styles.categoryPillActive]} onPress={() => handleCravingPress(c.id)} hitSlop={8}>
                  <Text style={[styles.categoryPillText, active && styles.categoryPillTextActive]}>{c.label}</Text>
                </Pressable>
              );
            })}
          </ScrollView>
          <Pressable style={styles.filterBtn} onPress={handleFilterPress} hitSlop={8}>
            <Filter size={16} color={theme.colors.textPrimary} strokeWidth={2} />
            <Text style={styles.filterBtnText}>Filters{activeFilterCount > 0 ? ` (${activeFilterCount})` : ''}</Text>
          </Pressable>
        </View>

        {/* Active Search Results Indicator */}
        {debouncedQuery.length > 0 && (
          <View style={styles.searchActiveBanner}>
            <View style={styles.searchActiveText}>
              <Text style={styles.searchActiveTitle}>
                Showing results for <Text style={styles.searchActiveQuery}>&ldquo;{debouncedQuery}&rdquo;</Text>
              </Text>
              <Text style={styles.searchActiveSub}>{visible.length} {visible.length === 1 ? 'cut' : 'cuts'} found</Text>
            </View>
            <Pressable style={styles.searchActiveClearBtn} onPress={handleClearSearch} hitSlop={8}>
              <RotateCcw size={14} color={theme.colors.textOnPrimary} strokeWidth={2} />
              <Text style={styles.searchActiveClearText}>Clear</Text>
            </Pressable>
          </View>
        )}

        {/* Section Header */}
        {debouncedQuery.length === 0 && !showAisles && (
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>{selectedCategory === 'All' ? 'All Cuts' : `${selectedCategory} Cuts`}</Text>
            <Text style={styles.productCount}>{visible.length} Items</Text>
          </View>
        )}

        {/* Content */}
        {loading && !refreshing ? (
          <View style={styles.skeletonGrid}>
            {[0, 1, 2, 3].map((idx) => (
              <View key={idx} style={[styles.skeletonCard]}>
                <View style={styles.skeletonImg} />
                <View style={styles.skeletonBody}>
                  <View style={styles.skeletonLine} />
                  <View style={[styles.skeletonLine, { width: '70%' }]} />
                  <View style={[styles.skeletonLine, { width: '50%' }]} />
                </View>
              </View>
            ))}
          </View>
        ) : error ? (
          <View style={styles.emptyState}>
            <Text style={styles.errorText}>{error}</Text>
            <Pressable style={styles.retryBtn} onPress={fetchProducts} hitSlop={8}>
              <Text style={styles.retryBtnText}>Retry</Text>
            </Pressable>
          </View>
        ) : visible.length === 0 ? (
          <View style={styles.emptyState}>
            <View style={styles.emptyIcon}>
              <Search size={40} color={theme.colors.textTertiary} />
            </View>
            <Text style={styles.emptyTitle}>
              {debouncedQuery.length > 0 ? `No cuts found for "${debouncedQuery}"` : 'No cuts available right now'}
            </Text>
            <Text style={styles.emptySubtitle}>
              {debouncedQuery.length > 0
                ? 'Try simpler terms like "chicken", "biryani", "mutton", or "fish".'
                : 'Check back shortly for incoming fresh morning catch.'}
            </Text>
            {(debouncedQuery.length > 0 || activeFilterCount > 0 || cravingId || selectedCategory !== 'All') && (
              <Pressable style={styles.viewAllBtn} onPress={resetFilters} hitSlop={8}>
                <RotateCcw size={16} color={theme.colors.textOnPrimary} strokeWidth={2} />
                <Text style={styles.viewAllBtnText}>Reset filters</Text>
              </Pressable>
            )}
          </View>
        ) : (
          <>
          {!debouncedQuery && selectedCategory === 'All' && !cravingId && products.length > 0 && (
            <View style={styles.bestSellersSection}>
              <View style={styles.aisleHeader}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <Star size={16} color={theme.colors.primary} fill={theme.colors.primary} />
                  <Text style={styles.aisleTitle}>BestSellers</Text>
                </View>
                <View style={{ flex: 1 }} />
                <Pressable onPress={handleShopNow} hitSlop={8}>
                  <Text style={styles.seeAll}>See all <ChevronRight size={14} color={theme.colors.primary} strokeWidth={2} /></Text>
                </Pressable>
              </View>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.bestSellersScroll}>
                {products.filter((p) => (p.stock ?? 1) > 0).slice(0, 6).map((p) => (
                  <View key={p.id} style={styles.bestSellerItem}>
                    <ProductCard product={p} onOpen={onOpenProduct} />
                  </View>
                ))}
              </ScrollView>
            </View>
          )}
          {!debouncedQuery && (selectedCategory === 'All' || selectedCategory === 'Ready to Cook' || selectedCategory === 'Combos') && (
            <ChefSpotlightCarousel products={products} onOpenProduct={onOpenProduct} />
          )}
          {aisles.map((aisle) => (
            <View key={aisle.category}>
              {!!aisle.title && (
                <View style={styles.aisleHeader}>
                  <Text style={styles.aisleTitle}>{SECTION_TITLES[aisle.title] || aisle.title}</Text>
                  <View style={{ flex: 1 }} />
                  <Pressable onPress={() => { setSelectedCategory(aisle.category || 'All'); scrollRef.current?.scrollTo({ y: catalogY.current, animated: true }); }} hitSlop={8} accessibilityLabel={`View all ${aisle.title}`}>
                    <Text style={styles.seeAll}>See all <ChevronRight size={14} color={theme.colors.primary} strokeWidth={2} /></Text>
                  </Pressable>
                </View>
              )}
              <FlashList
                ref={flashListRef}
                data={aisle.products}
                renderItem={renderProductCard}
                keyExtractor={(item) => item.id}
                numColumns={numCols}
                showsVerticalScrollIndicator={false}
                contentContainerStyle={styles.flashListContent}
                removeClippedSubviews
              />
            </View>
          ))}
          </>
        )}

        <HomeFooter onOpenGroups={() => onOpenGroups?.()} onOpenChat={() => onOpenChat?.()} />
      </AnimatedScrollView>

      {/* Filter Bottom Sheet */}
      <Modal
        visible={filtersOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setFiltersOpen(false)}
        presentationStyle="pageSheet"
      >
        <AnimatedView style={[styles.sheetBackdrop, filterSheetStyle]}>
          <Pressable onPress={() => setFiltersOpen(false)} style={styles.sheetBackdrop} hitSlop={{ top: 100 }} />
          <AnimatedView style={[styles.sheet, filterSheetStyle]}>
            <View style={styles.sheetHeader}>
              <Text style={styles.sheetTitle}>Filter &amp; Sort</Text>
              <Pressable onPress={() => { haptics.buttonPress(); setFiltersOpen(false); }} hitSlop={12}>
                <X size={22} color={theme.colors.textSecondary} strokeWidth={2} />
              </Pressable>
            </View>
            <ScrollView contentContainerStyle={{ padding: 16, gap: 20 }}>
              <View style={styles.sheetSection}>
                <Text style={styles.sheetLabel}>Cut Style</Text>
                <View style={styles.optionWrap}>
                  {CUT_STYLES.map(v => (
                    <Pressable key={v} style={[styles.option, cutStyle === v && styles.optionActive]} onPress={() => handleCutStyleChange(v)} hitSlop={8}>
                      <Text style={[styles.optionText, cutStyle === v && styles.optionTextActive]}>{v}</Text>
                    </Pressable>
                  ))}
                </View>
              </View>

              <View style={styles.sheetSection}>
                <Text style={styles.sheetLabel}>Price Range</Text>
                <View style={styles.optionWrap}>
                  {PRICE_FILTERS.map(v => (
                    <Pressable key={v.value} style={[styles.option, priceBudget === v.value && styles.optionActive]} onPress={() => handlePriceChange(v.value)} hitSlop={8}>
                      <Text style={[styles.optionText, priceBudget === v.value && styles.optionTextActive]}>{v.label}</Text>
                    </Pressable>
                  ))}
                </View>
              </View>

              <View style={styles.sheetSection}>
                <Text style={styles.sheetLabel}>Sort By</Text>
                <View style={styles.optionWrap}>
                  {SORTS.map(v => (
                    <Pressable key={v.value} style={[styles.option, sortBy === v.value && styles.optionActive]} onPress={() => handleSortChange(v.value)} hitSlop={8}>
                      <Text style={[styles.optionText, sortBy === v.value && styles.optionTextActive]}>{v.label}</Text>
                    </Pressable>
                  ))}
                </View>
              </View>

              <Pressable style={[styles.option, inStockOnly && styles.optionActive, { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', width: '100%' }]} onPress={handleInStockToggle} hitSlop={8} accessibilityRole="switch" accessibilityState={{ checked: inStockOnly }}>
                <Text style={[styles.optionText, inStockOnly && styles.optionTextActive]}>In stock only</Text>
                <View style={[{ paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, backgroundColor: inStockOnly ? theme.colors.primary : theme.colors.border }]}>
                  <Text style={{ fontSize: 11, lineHeight: 14, fontWeight: '800', color: inStockOnly ? theme.colors.textOnPrimary : theme.colors.textTertiary }}>
                    {inStockOnly ? 'ON' : 'OFF'}
                  </Text>
                </View>
              </Pressable>
            </ScrollView>
            <View style={styles.sheetFooter}>
              <Pressable style={styles.sheetReset} onPress={resetFilters} hitSlop={8}>
                <Text style={styles.sheetResetText}>Reset</Text>
              </Pressable>
              <Pressable style={styles.sheetApply} onPress={() => { haptics.buttonPress(); setFiltersOpen(false); }} hitSlop={8}>
                <Text style={styles.sheetApplyText}>Show {visible.length} items</Text>
              </Pressable>
            </View>
          </AnimatedView>
        </AnimatedView>
      </Modal>

      {/* Floating Bottom Cart Bar */}
      <FloatingCartBar onPress={onNavigateToCart} />
    </SafeAreaView>
  );
};

// ============================================================================
// STYLES
// ============================================================================

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: theme.colors.bg,
  },
  headerWrapper: {
    backgroundColor: theme.colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.border,
  },
  header: {
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 8,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  menuBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: theme.colors.surfaceSubtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  brandContainer: {
    flex: 1,
    alignItems: 'center',
  },
  logo: {
    width: 120,
    height: 32,
  },
  actionsContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  iconBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: theme.colors.surfaceSubtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  locationPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.colors.bgElevated,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
    gap: 6,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  locationText: {
    fontSize: 12,
    fontWeight: theme.typography.weight.medium,
    color: theme.colors.textSecondary,
    flex: 1,
  },

  scrollContent: {
    paddingBottom: 110,
  },

  searchSection: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    gap: 10,
    backgroundColor: theme.colors.surface,
  },
  searchBarWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.colors.bgElevated,
    borderRadius: theme.radius.lg,
    paddingHorizontal: 14,
    height: 48,
    borderWidth: 1,
    borderColor: theme.colors.border,
    gap: 10,
  },
  searchIcon: { marginLeft: 2 },
  voiceNote: { marginTop: 8, paddingHorizontal: 4, fontSize: 13, lineHeight: 18, color: theme.colors.textSecondary },
  searchInput: {
    flex: 1,
    fontSize: 15,
    color: theme.colors.textPrimary,
    paddingVertical: 0,
    fontFamily: theme.typography.fontFamily.regular,
  },
  clearBtn: { padding: 6, borderRadius: 12, backgroundColor: theme.colors.surfaceSubtle },
  micBtn: { padding: 6, borderRadius: 12, backgroundColor: theme.colors.surfaceSubtle },

  historyCard: {
    marginTop: 4,
    borderRadius: theme.radius.md,
    backgroundColor: theme.colors.surface,
    borderWidth: 1,
    borderColor: theme.colors.border,
    overflow: 'hidden',
  },
  historyHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 14,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.border,
  },
  historyTitle: { fontSize: 13, fontWeight: theme.typography.weight.bold, color: theme.colors.textPrimary },
  historyClear: { fontSize: 12, fontWeight: theme.typography.weight.semiBold, color: theme.colors.primary },
  historyItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 14,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.border,
  },
  historyItemText: { fontSize: 14, color: theme.colors.textPrimary, flex: 1 },

  quickSearchScroll: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 4, paddingRight: 20 },
  trendingTag: { flexDirection: 'row', alignItems: 'center', gap: 5, marginRight: 4 },
  trendingText: { fontSize: 11, fontWeight: theme.typography.weight.bold, color: theme.colors.primary, letterSpacing: 0.5 },
  quickChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: theme.radius.full,
    backgroundColor: theme.colors.surface,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  quickChipActive: { backgroundColor: theme.colors.primaryLight, borderColor: theme.colors.primary },
  quickChipText: { fontSize: 12, fontWeight: theme.typography.weight.medium, color: theme.colors.textSecondary },
  quickChipTextActive: { color: theme.colors.primary, fontWeight: theme.typography.weight.bold },

  // Hero Section
  heroSection: {
    paddingHorizontal: 16,
    paddingTop: 12,
    marginBottom: 8,
  },
  heroCard: {
    position: 'relative',
    minHeight: 220,
    borderRadius: theme.radius.xl,
    overflow: 'hidden',
    backgroundColor: theme.colors.surface,
  },
  heroImage: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    width: '100%',
    height: '100%',
    backgroundColor: theme.colors.surfaceSubtle,
  },
  heroOverlay: {
    position: 'relative',
    minHeight: 204,
    backgroundColor: 'rgba(17, 24, 39, 0.62)',
    paddingHorizontal: 20,
    paddingVertical: 20,
    justifyContent: 'center',
  },
  heroTopPill: {
    position: 'absolute',
    top: 14,
    right: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(15, 23, 42, 0.72)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.16)',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  heroTopPillText: {
    color: '#e0f2fe',
    fontSize: 11,
    lineHeight: 14,
    fontWeight: '700',
  },
  heroContent: { maxWidth: 270 },
  heroHeadline: {
    fontSize: 25,
    fontWeight: '800',
    color: theme.colors.textOnPrimary,
    lineHeight: 30,
    letterSpacing: -0.3,
    marginBottom: 6,
  },
  heroHeadlineAccent: {
    color: '#fb7185',
  },
  heroSubtext: {
    fontSize: 14,
    color: 'rgba(255, 255, 255, 0.9)',
    lineHeight: 21,
    marginBottom: 16,
  },
  heroCta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: theme.colors.primary,
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: theme.radius.full,
    alignSelf: 'flex-start',
  },
  heroCtaText: {
    color: theme.colors.textOnPrimary,
    fontSize: 13,
    fontWeight: theme.typography.weight.semiBold,
  },

  // Category Grid
  categoryGridSection: {
    paddingHorizontal: 16,
    paddingTop: 4,
    paddingBottom: 12,
    backgroundColor: theme.colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.border,
  },
  categoryGridHeader: {
    marginBottom: 12,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: theme.colors.textPrimary,
    letterSpacing: -0.2,
  },
  categoryGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    justifyContent: 'space-between',
  },
  categoryGridCard: {
    width: '48.5%',
    height: 112,
    borderRadius: theme.radius.lg,
    overflow: 'hidden',
    backgroundColor: '#1e293b',
    position: 'relative',
  },
  categoryGridImage: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    width: '100%',
    height: '100%',
  },
  categoryGridOverlay: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: 12,
    paddingVertical: 10,
    backgroundColor: 'rgba(15, 23, 42, 0.52)',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  categoryGridText: {
    fontSize: 15,
    lineHeight: 20,
    fontWeight: '800',
    color: '#ffffff',
  },
  categoryGridArrow: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: '#ffffff',
    alignItems: 'center',
    justifyContent: 'center',
  },

  // Category Pills
  categoryPillsSection: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    backgroundColor: theme.colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.border,
  },
  categoryPillsScroll: { gap: 8 },
  categoryPill: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: theme.radius.full,
    backgroundColor: theme.colors.surface,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  categoryPillActive: { backgroundColor: theme.colors.primary, borderColor: theme.colors.primary },
  categoryPillText: { fontSize: 13, fontWeight: theme.typography.weight.semiBold, color: theme.colors.textSecondary, letterSpacing: 0.1 },
  categoryPillTextActive: { color: theme.colors.textOnPrimary },

  // Craving Row + Filters
  cravingRow: {
    backgroundColor: theme.colors.surface,
    paddingBottom: 10,
    paddingHorizontal: 16,
    gap: 8,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.border,
  },
  filterBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: theme.colors.surface,
    borderWidth: 1,
    borderColor: theme.colors.border,
    paddingHorizontal: 14,
    height: 40,
    borderRadius: theme.radius.md,
  },
  filterBtnText: { color: theme.colors.textPrimary, fontSize: 12, fontWeight: theme.typography.weight.semiBold },

  // Search Active Banner
  searchActiveBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: theme.colors.primaryLight,
    borderWidth: 1,
    borderColor: theme.colors.primary,
    paddingHorizontal: 16,
    paddingVertical: 10,
    marginHorizontal: 16,
    marginTop: 8,
    marginBottom: 8,
    borderRadius: theme.radius.md,
  },
  searchActiveText: { flex: 1 },
  searchActiveTitle: { fontSize: 12, color: theme.colors.textPrimary },
  searchActiveQuery: { fontWeight: theme.typography.weight.bold, color: theme.colors.primary },
  searchActiveSub: { fontSize: 11, color: theme.colors.textTertiary, marginTop: 1 },
  searchActiveClearBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: theme.colors.primary,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: theme.radius.sm,
  },
  searchActiveClearText: { color: theme.colors.textOnPrimary, fontSize: 11, fontWeight: theme.typography.weight.semiBold },

  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    marginTop: 8,
    marginBottom: 12,
  },
  productCount: { fontSize: 12, fontWeight: theme.typography.weight.medium, color: theme.colors.textTertiary },

  skeletonGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    paddingHorizontal: 16,
    gap: 12,
    marginBottom: 12,
  },
  skeletonCard: {
    width: '48.5%',
    backgroundColor: theme.colors.surface,
    borderRadius: theme.radius.lg,
    borderWidth: 1,
    borderColor: theme.colors.border,
    overflow: 'hidden',
  },
  skeletonImg: { width: '100%', aspectRatio: 1, backgroundColor: theme.colors.surfaceSubtle },
  skeletonBody: { padding: 14, gap: 8 },
  skeletonLine: { height: 12, borderRadius: 6, backgroundColor: theme.colors.surfaceSubtle },

  emptyState: {
    paddingVertical: 60,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  emptyIcon: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: theme.colors.surfaceSubtle,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  errorText: { fontSize: 14, color: theme.colors.error, textAlign: 'center', marginBottom: 12 },
  emptyTitle: { fontSize: 17, fontWeight: '700', color: theme.colors.textPrimary, marginBottom: 6, textAlign: 'center' },
  emptySubtitle: { fontSize: 13, color: theme.colors.textTertiary, textAlign: 'center', lineHeight: 20, marginBottom: 20, paddingHorizontal: 16 },
  viewAllBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: theme.colors.primary,
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: theme.radius.md,
  },
  viewAllBtnText: { color: theme.colors.textOnPrimary, fontSize: 13, fontWeight: theme.typography.weight.semiBold },
  retryBtn: { backgroundColor: theme.colors.primary, paddingHorizontal: 20, paddingVertical: 12, borderRadius: theme.radius.md },
  retryBtnText: { color: theme.colors.textOnPrimary, fontWeight: theme.typography.weight.bold, fontSize: 13 },

  aisleHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 16,
    marginTop: 4,
    marginBottom: 10,
  },
  aisleTitle: { fontSize: 16, fontWeight: '800', color: theme.colors.textPrimary },
  seeAll: { fontSize: 12, fontWeight: '700', color: theme.colors.primary, flexDirection: 'row', alignItems: 'center', gap: 4 },

  bestSellersSection: { marginBottom: 6 },
  bestSellersScroll: { paddingHorizontal: 16, gap: 12, paddingBottom: 4 },
  bestSellerItem: { width: 204 },
  flashItem1: { width: '100%', marginBottom: 12 },
  flashItem2: { flex: 1, paddingHorizontal: 5, marginBottom: 12 },
  flashListContent: { paddingHorizontal: 11, paddingBottom: 12 },

  // Filter Sheet
  sheetBackdrop: { flex: 1, backgroundColor: theme.colors.overlay, justifyContent: 'flex-end' },
  sheet: { maxHeight: '85%', backgroundColor: theme.colors.surface, borderTopLeftRadius: 24, borderTopRightRadius: 24 },
  sheetHeader: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    padding: 16, borderBottomWidth: 1, borderBottomColor: theme.colors.border,
  },
  sheetTitle: { fontSize: 18, fontWeight: '800', color: theme.colors.textPrimary, letterSpacing: -0.2 },
  sheetSection: { gap: 10 },
  sheetLabel: { fontSize: 11, fontWeight: '700', letterSpacing: 1, textTransform: 'uppercase', color: theme.colors.textTertiary },
  optionWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  option: {
    minHeight: 44, paddingHorizontal: 14, justifyContent: 'center', borderRadius: theme.radius.md,
    borderWidth: 1, borderColor: theme.colors.border, backgroundColor: theme.colors.surface,
  },
  optionActive: { backgroundColor: theme.colors.textPrimary, borderColor: theme.colors.textPrimary },
  optionText: { fontSize: 12, fontWeight: '700', color: theme.colors.textSecondary, letterSpacing: 0.2 },
  optionTextActive: { color: theme.colors.textOnPrimary },
  sheetFooter: { flexDirection: 'row', gap: 10, marginTop: 16, paddingTop: 16, borderTopWidth: 1, borderTopColor: theme.colors.border },
  sheetReset: { flex: 1, height: 48, alignItems: 'center', justifyContent: 'center', borderRadius: theme.radius.md, borderWidth: 1, borderColor: theme.colors.border },
  sheetResetText: { fontSize: 13, fontWeight: '700', color: theme.colors.textSecondary },
  sheetApply: { flex: 1, height: 48, alignItems: 'center', justifyContent: 'center', borderRadius: theme.radius.md, backgroundColor: theme.colors.primary },
  sheetApplyText: { color: theme.colors.textOnPrimary, fontSize: 13, fontWeight: '800' },
});