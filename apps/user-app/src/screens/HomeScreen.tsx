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
  Platform,
} from 'react-native';
import { FlashList } from '@shopify/flash-list';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withSpring,
  withTiming,
  interpolate,
  runOnJS,
} from 'react-native-reanimated';
import { Search, X, Sparkles, Filter, RotateCcw, Mic } from 'lucide-react-native';
import { theme } from '../theme';
import { assetUrl } from '../config';
import { api } from '../services/api';
import { ProductCard } from '../components/ProductCard';
import { FloatingCartBar } from '../components/FloatingCartBar';
import { HomeFooter } from '../components/HomeFooter';
import { CRAVINGS, groupIntoAisles, searchProductsWithTypoTolerance } from '@brisketbox/shared';
import type { Product } from '@brisketbox/shared';
import { haptics } from '../hooks';
import { useVoiceSearch } from '../hooks/useVoiceSearch';
import { useSearchHistory } from '../hooks/useSearchHistory';

// Same lists as the website catalogue
const CATEGORIES = ['All', 'Chicken', 'Mutton', 'Seafood', 'Eggs', 'Ready to Cook', 'Combos'];
const CUT_STYLES = ['All', 'Curry Cut', 'Steaks', 'Boneless Fillet', 'Whole Cleaned', 'Assorted Cuts'];
const PRICE_FILTERS = [
  { label: 'All Prices', value: 'all' },
  { label: 'Under ₹300', value: 'under300' },
  { label: '₹300 - ₹600', value: '300to600' },
  { label: 'Above ₹600', value: 'above600' },
];
// Aisle -> catalogue category for "See all"
const AISLE_TO_CATEGORY: Record<string, string> = {
  'Fresh Chicken': 'Chicken',
  'Tender Mutton': 'Mutton',
  'Fish & Seafood': 'Seafood',
  Eggs: 'Eggs',
  All: 'Ready to Cook',
};
const SORTS = [
  { label: 'Featured', value: 'featured' },
  { label: 'Price: Low to High', value: 'price-asc' },
  { label: 'Price: High to Low', value: 'price-desc' },
] as const;

const POPULAR_SEARCHES = [
  'Curry Cut',
  'Biryani Cut',
  'Surmai Fish',
  'Boneless',
  'Jumbo Prawns',
  'Pomfret',
  'Fish Tikka',
  'Feast Combo',
];

const HERO_CATEGORIES = [
  { label: 'Chicken', category: 'Chicken', photo: '/images/products/sc_chicken_curry_small.webp' },
  { label: 'Mutton', category: 'Mutton', photo: '/images/products/sc_mutton_boneless.webp' },
  { label: 'Fish', category: 'Seafood', photo: '/images/products/sc_fish_rohu.webp' },
  { label: 'Eggs', category: 'Eggs', photo: '/images/products/sc_eggs_classic_6.webp' },
];

interface HomeScreenProps {
  onNavigateToCart: () => void;
  onOpenProduct?: (product: Product) => void;
  /** Set by the menu: show this category (ts changes on every request) */
  categoryRequest?: { name: string; ts: number } | null;
  onOpenGroups?: () => void;
  onOpenChat?: () => void;
}

export const HomeScreen: React.FC<HomeScreenProps> = ({ onNavigateToCart, onOpenProduct, categoryRequest, onOpenGroups, onOpenChat }) => {
  const { width } = useWindowDimensions();
  const numCols = width >= 520 ? 2 : 1;
  const [products, setProducts] = useState<Product[]>([]);
  const [selectedCategory, setSelectedCategory] = useState('All');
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
  // Only scrollTo is used, so the ref is typed for just that (RN 0.88 does not export the ScrollView instance type)
  const scrollRef = React.useRef<{ scrollTo: (o: { y: number; animated?: boolean }) => void } | null>(null);
  const flashListRef = React.useRef<any>(null);

  // Reanimated shared values for animations
  const filterSheetTranslate = useSharedValue(0);
  const searchBarScale = useSharedValue(1);
  const heroCategoriesOpacity = useSharedValue(1);
  const heroCategoriesTranslate = useSharedValue(0);
  
  // Search history hook
  const searchHistory = useSearchHistory();

  // Voice search hook
  const handleVoiceResult = useCallback((text: string) => {
    setSearchQuery(text);
    searchHistory.addToHistory(text);
    haptics.buttonPress();
  }, [searchHistory]);
  
  const { isListening: voiceListening, startListening, stopListening, cancelListening } = useVoiceSearch(handleVoiceResult);

  // A category chosen from the menu: applied while rendering (React's pattern for reacting to a new prop)
  const [seenRequest, setSeenRequest] = useState(categoryRequest);
  if (categoryRequest && categoryRequest !== seenRequest) {
    setSeenRequest(categoryRequest);
    setSelectedCategory(categoryRequest.name);
    setCutStyle('All'); setPriceBudget('all'); setInStockOnly(false); setSortBy('featured'); setCravingId(null);
    setSearchQuery(''); setDebouncedQuery('');
  }
  useEffect(() => {
    if (categoryRequest) scrollRef.current?.scrollTo({ y: 0, animated: true });
  }, [categoryRequest]);

  const placeholders = useMemo(() => [
    'Search chicken, mutton, prawns, fish...',
    'Search "mutton biryani cut"...',
    'Search "surmai fish steaks"...',
    'Search "chicken curry cut"...',
    'Search "jumbo sea prawns"...',
    'Search "boneless chicken fillets"...',
  ], []);

  // Cycling placeholder text (Swiggy mobile pattern)
  useEffect(() => {
    if (searchQuery.trim()) return;
    const id = setInterval(() => {
      setPlaceholderIdx(prev => (prev + 1) % placeholders.length);
    }, 2800);
    return () => clearInterval(id);
  }, [searchQuery, placeholders.length]);

  // Debounce search query to prevent excessive queries while typing
  useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedQuery(searchQuery.trim());
    }, 250);
    return () => clearTimeout(handler);
  }, [searchQuery]);

  // Animate filter sheet
  useEffect(() => {
    filterSheetTranslate.value = withSpring(filtersOpen ? 0 : 1, { damping: 25, stiffness: 300 });
  }, [filtersOpen]);

  // Animate search bar on focus
  const onSearchFocus = () => {
    searchBarScale.value = withSpring(1.02, { damping: 20, stiffness: 200 });
    heroCategoriesOpacity.value = withTiming(0, { duration: 200 });
    heroCategoriesTranslate.value = withTiming(-20, { duration: 200 });
    setShowHistory(true);
  };

  const onSearchBlur = () => {
    searchBarScale.value = withSpring(1, { damping: 20, stiffness: 200 });
    heroCategoriesOpacity.value = withTiming(1, { duration: 300 });
    heroCategoriesTranslate.value = withTiming(0, { duration: 300 });
    setTimeout(() => setShowHistory(false), 300);
  };

  const fetchProducts = useCallback(async () => {
    try {
      // Load the whole catalogue once; category, search and filters run on the phone, same as the website.
      const data = await api.getProducts();
      setProducts(data || []);
      setError(null);
    } catch (err: any) {
      console.log('Error fetching products:', err);
      setError('Unable to load catalog. Pull down to retry.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  // First load (pull-to-refresh and Retry use fetchProducts)
  useEffect(() => {
    let live = true;
    api.getProducts()
      .then((data) => { if (live) { setProducts(data || []); setError(null); } })
      .catch((err) => { console.log('Error fetching products:', err); if (live) setError('Unable to load catalog. Pull down to retry.'); })
      .finally(() => { if (live) setLoading(false); });
    return () => { live = false; };
  }, []);

  const visible = useMemo(() => {
    const typoIds = debouncedQuery
      ? new Set(searchProductsWithTypoTolerance(debouncedQuery, products, 100).products.map((p: Product) => p.id))
      : null;
    const craving = CRAVINGS.find(c => c.id === cravingId);
    const list = products.filter((p) => {
      if (typoIds && !typoIds.has(p.id)) return false;
      if (selectedCategory !== 'All') {
        const pCat = (p.category || '').toLowerCase();
        const sCat = selectedCategory.toLowerCase();
        if (sCat === 'combos' ? !pCat.includes('combo') : !pCat.includes(sCat)) return false;
      }
      if (cutStyle !== 'All' && !(p.cutStyle || '').toLowerCase().includes(cutStyle.toLowerCase())) return false;
      if (priceBudget === 'under300' && p.price >= 300) return false;
      if (priceBudget === '300to600' && (p.price < 300 || p.price > 600)) return false;
      if (priceBudget === 'above600' && p.price <= 600) return false;
      if (craving && !craving.matches(p)) return false;
      if (inStockOnly && typeof p.stock === 'number' && p.stock <= 0) return false;
      return true;
    });
    return [...list].sort((a, b) =>
      sortBy === 'price-asc' ? a.price - b.price : sortBy === 'price-desc' ? b.price - a.price : 0);
  }, [products, debouncedQuery, selectedCategory, cutStyle, priceBudget, cravingId, inStockOnly, sortBy]);

  // With nothing narrowed down the catalogue reads as aisles, same as the website
  const showAisles = selectedCategory === 'All' && !cravingId && !debouncedQuery && sortBy === 'featured';
  const aisles = useMemo(
    () => (showAisles
      ? groupIntoAisles(visible)
      : [{ category: 'results', title: '', emoji: '', products: visible }]),
    [showAisles, visible],
  );

  const activeFilterCount =
    (cutStyle !== 'All' ? 1 : 0) + (priceBudget !== 'all' ? 1 : 0) + (inStockOnly ? 1 : 0) + (sortBy !== 'featured' ? 1 : 0);

  const resetFilters = () => {
    setSelectedCategory('All');
    setCutStyle('All');
    setPriceBudget('all');
    setInStockOnly(false);
    setSortBy('featured');
    setCravingId(null);
    setSearchQuery('');
    setDebouncedQuery('');
    haptics.buttonPress();
  };

  const onRefresh = () => {
    setRefreshing(true);
    fetchProducts();
    haptics.refresh();
  };

  const handleQuickSearch = (term: string) => {
    // Strip leading emoji if present
    const cleanTerm = term.replace(/^[^\w]+/, '').trim();
    setSearchQuery(cleanTerm);
    searchHistory.addToHistory(cleanTerm);
    haptics.buttonPress();
  };

  const handleClearSearch = () => {
    setSearchQuery('');
    setDebouncedQuery('');
    haptics.buttonPress();
  };

  const handleCategoryPress = (category: string) => {
    setSelectedCategory(category);
    haptics.buttonPress();
  };

  const handleCravingPress = (id: string) => {
    setCravingId(prev => prev === id ? null : id);
    haptics.buttonPress();
  };

  const handleFilterPress = () => {
    setFiltersOpen(true);
    haptics.buttonPress();
  };

  const handleSortChange = (value: 'featured' | 'price-asc' | 'price-desc') => {
    setSortBy(value);
    haptics.buttonPress();
  };

  const handleCutStyleChange = (value: string) => {
    setCutStyle(value);
    haptics.buttonPress();
  };

  const handlePriceChange = (value: string) => {
    setPriceBudget(value);
    haptics.buttonPress();
  };

  const handleInStockToggle = () => {
    setInStockOnly(prev => !prev);
    haptics.toggleOn();
  };

  const renderProductCard = useCallback(({ item }: { item: Product }) => (
    <View key={item.id} style={numCols === 2 ? styles.flashItem2 : styles.flashItem1}>
      <ProductCard product={item} onOpen={onOpenProduct} inGrid />
    </View>
  ), [numCols, onOpenProduct]);

  const filterSheetStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: interpolate(filterSheetTranslate.value, [0, 1], [0, 300]) }],
  }));

  const searchBarAnimatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: searchBarScale.value }],
  }));

  const heroCategoriesAnimatedStyle = useAnimatedStyle(() => ({
    opacity: heroCategoriesOpacity.value,
    maxHeight: interpolate(heroCategoriesOpacity.value, [0, 1], [0, 360]),
    overflow: 'hidden' as const,
    transform: [{ translateY: heroCategoriesTranslate.value }],
  }));

  return (
    <View style={styles.container}>
      <Animated.ScrollView
        ref={scrollRef as React.Ref<any>}
        contentContainerStyle={styles.scrollContent}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[theme.colors.primary]} />}
        showsVerticalScrollIndicator={false}
        scrollEventThrottle={16}
      >
        {/* INTERACTIVE SEARCH BAR (SWIGGY/ZEPTO GRADE) */}
        <Animated.View style={[styles.searchSection, searchBarAnimatedStyle]}>
          <View style={styles.searchBarWrapper}>
            <Search size={18} color={theme.colors.primary} />
            <TextInput
              style={styles.searchInput}
              placeholder={placeholders[placeholderIdx]}
              placeholderTextColor={theme.colors.textMuted}
              value={searchQuery}
              onChangeText={setSearchQuery}
              onFocus={onSearchFocus}
              onBlur={onSearchBlur}
              returnKeyType="search"
              autoCorrect={false}
            />
            {searchQuery.length > 0 ? (
              <Pressable style={styles.clearBtn} onPress={handleClearSearch}>
                <X size={15} color={theme.colors.textMuted} />
              </Pressable>
            ) : (
              <Pressable
                style={styles.micBtn}
                onPressIn={voiceListening ? cancelListening : startListening}
                onPressOut={voiceListening ? stopListening : undefined}
                accessibilityLabel={voiceListening ? 'Stop voice search' : 'Start voice search'}
              >
                <Mic size={18} color={voiceListening ? theme.colors.primary : theme.colors.textMuted} />
              </Pressable>
            )}
          </View>

          {/* Search History Dropdown */}
          {showHistory && searchHistory.history.length > 0 && !searchQuery && (
            <View style={styles.historyDropdown}>
              <View style={styles.historyHeader}>
                <Text style={styles.historyTitle}>Recent searches</Text>
                <Pressable onPress={searchHistory.clearHistory}>
                  <Text style={styles.historyClear}>Clear all</Text>
                </Pressable>
              </View>
              {searchHistory.history.map((item, idx) => (
                <Pressable
                  key={idx}
                  style={styles.historyItem}
                  onPress={() => {
                    setSearchQuery(item);
                    searchHistory.addToHistory(item);
                    haptics.buttonPress();
                  }}
                >
                  <Text style={styles.historyItemText}>{item}</Text>
                  <Pressable
                    style={styles.historyDeleteBtn}
                    onPress={(e) => {
                      e.stopPropagation();
                      searchHistory.removeFromHistory(item);
                    }}
                  >
                    <X size={14} color={theme.colors.textMuted} />
                  </Pressable>
                </Pressable>
              ))}
            </View>
          )}

          {/* Quick Search Keyword Chips */}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.quickSearchScroll}
          >
            <View style={styles.trendingTag}>
              <Sparkles size={11} color={theme.colors.primary} />
              <Text style={styles.trendingText}>Trending:</Text>
            </View>
            {POPULAR_SEARCHES.map((chip, idx) => (
              <Pressable
                key={idx}
                style={[
                  styles.quickChip,
                  searchQuery.toLowerCase() === chip.replace(/^[^\w]+/, '').trim().toLowerCase() && styles.quickChipActive,
                ]}
                onPress={() => handleQuickSearch(chip)}
              >
                <Text
                  style={[
                    styles.quickChipText,
                    searchQuery.toLowerCase() === chip.replace(/^[^\w]+/, '').trim().toLowerCase() && styles.quickChipTextActive,
                  ]}
                >
                  {chip}
                </Text>
              </Pressable>
            ))}
          </ScrollView>
        </Animated.View>


        {/* 4 Photo Category Cards + Promo Banner (matching dark showcase) */}
        <Animated.View style={[styles.showcaseSection, heroCategoriesAnimatedStyle]}>
          {!searchQuery && selectedCategory === 'All' && (
            <>
              <View style={styles.heroCatRow}>
                {HERO_CATEGORIES.map((hc) => (
                  <Pressable
                    key={hc.label}
                    style={styles.heroCatCard}
                    onPress={() => handleCategoryPress(hc.category)}
                    accessibilityRole="button"
                    accessibilityLabel={hc.label}
                  >
                    <Image
                      source={{ uri: assetUrl(hc.photo) }}
                      style={styles.heroCatImg}
                      resizeMode="cover"
                    />
                    <View style={styles.heroCatLabelBar}>
                      <Text style={styles.heroCatLabel}>{hc.label}</Text>
                    </View>
                  </Pressable>
                ))}
              </View>

              <Pressable
                style={styles.promoBanner}
                onPress={() => handleCategoryPress('Mutton')}
                accessibilityRole="button"
              >
                <View style={styles.promoCopy}>
                  <Text style={styles.promoTitle}>Premium Quality{'\n'}Freshly Delivered</Text>
                  <View style={styles.promoBtn}>
                    <Text style={styles.promoBtnText}>Shop Now</Text>
                  </View>
                </View>
                <Image
                  source={require('../../assets/onboarding/splash-meat.webp') as number}
                  style={styles.promoImg}
                  resizeMode="cover"
                />
              </Pressable>
            </>
          )}
        </Animated.View>

        {/* Category Horizontal Filter Pills */}
        <View style={styles.categoryContainer}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.categoryScroll}>
            {CATEGORIES.map((cat) => {
              const active = cat === selectedCategory;
              return (
                <Pressable
                  key={cat}
                  style={[styles.categoryPill, active && styles.categoryPillActive]}
                  onPress={() => handleCategoryPress(cat)}
                >
                  <Text style={[styles.categoryText, active && styles.categoryTextActive]}>{cat}</Text>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>

        {/* What are you cooking? + Filters (same picks as the website) */}
        <View style={styles.cravingRow}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.categoryScroll}>
            {CRAVINGS.map((c) => {
              const active = c.id === cravingId;
              return (
                <Pressable
                  key={c.id}
                  style={[styles.categoryPill, active && styles.categoryPillActive]}
                  onPress={() => handleCravingPress(c.id)}
                >
                  <Text style={[styles.categoryText, active && styles.categoryTextActive]}>{c.label}</Text>
                </Pressable>
              );
            })}
          </ScrollView>
          <Pressable style={styles.filterBtn} onPress={handleFilterPress}>
            <Filter size={14} color="#ffffff" />
            <Text style={styles.filterBtnText}>Filters{activeFilterCount > 0 ? ` (${activeFilterCount})` : ''}</Text>
          </Pressable>
        </View>

        {/* Active Search Results Indicator */}
        {debouncedQuery.length > 0 && (
          <View style={styles.searchActiveBanner}>
            <View style={styles.searchActiveTextRow}>
              <Text style={styles.searchActiveTitle}>
                Showing results for <Text style={styles.searchActiveQuery}>&ldquo;{debouncedQuery}&rdquo;</Text>
              </Text>
              <Text style={styles.searchActiveSub}>
                {visible.length} {visible.length === 1 ? 'cut' : 'cuts'} found
              </Text>
            </View>
            <Pressable style={styles.searchActiveClearBtn} onPress={handleClearSearch}>
              <Text style={styles.searchActiveClearText}>Clear ✕</Text>
            </Pressable>
          </View>
        )}

        {/* Section Header */}
        {debouncedQuery.length === 0 && !showAisles && (
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>
              {selectedCategory === 'All' ? 'All Cuts' : `${selectedCategory} Cuts`}
            </Text>
            <Text style={styles.productCount}>{visible.length} Items</Text>
          </View>
        )}

        {/* Loading / Error / Empty States */}
        {loading && !refreshing ? (
          <View style={styles.aisleGrid} accessibilityLabel="Loading fresh cuts">
            {[0, 1, 2, 3].map((idx) => (
              <View key={idx} style={[numCols === 2 ? styles.gridItem2 : styles.gridItem1, styles.skeletonCard]}>
                <View style={styles.skeletonImg} />
                <View style={styles.skeletonBody}>
                  <View style={[styles.skeletonLine, { width: '42%' }]} />
                  <View style={[styles.skeletonLine, { width: '78%', height: 14 }]} />
                  <View style={[styles.skeletonLine, { width: '55%' }]} />
                </View>
              </View>
            ))}
          </View>
        ) : error ? (
          <View style={styles.centerContainer}>
            <Text style={styles.errorText}>{error}</Text>
            <Pressable style={styles.retryBtn} onPress={fetchProducts}>
              <Text style={styles.retryBtnText}>Retry</Text>
            </Pressable>
          </View>
        ) : visible.length === 0 ? (
          /* NO RESULTS FOUND FOR SEARCH */
          <View style={styles.centerContainer}>
            <View style={styles.emptyIconCircle}>
              <Search size={32} color={theme.colors.textMuted} />
            </View>
            <Text style={styles.emptyTitle}>
              {debouncedQuery.length > 0
                ? `No cuts found for "${debouncedQuery}"`
                : 'No cuts available right now'}
            </Text>
            <Text style={styles.emptySubtitle}>
              {debouncedQuery.length > 0
                ? 'Try searching with simpler terms like "chicken", "biryani", "mutton", or "fish".'
                : 'Check back shortly for incoming fresh morning catch.'}
            </Text>

            {(debouncedQuery.length > 0 || activeFilterCount > 0 || cravingId || selectedCategory !== 'All') && (
              <Pressable style={styles.viewAllBtn} onPress={resetFilters}>
                <RotateCcw size={14} color="#ffffff" />
                <Text style={styles.viewAllBtnText}>Reset filters</Text>
              </Pressable>
            )}
          </View>
        ) : (
          /* Product Cards - FlashList for 60fps performance */
          aisles.map((aisle) => (
            <View key={aisle.category}>
              {!!aisle.title && (
                <View style={styles.aisleHeader}>
                  <Text style={styles.aisleTitle}>{aisle.title}</Text>
                  <Text style={styles.aisleCount}>{aisle.products.length}</Text>
                  <View style={{ flex: 1 }} />
                  <Text style={styles.seeAll} onPress={() => { setSelectedCategory(AISLE_TO_CATEGORY[aisle.category] || 'All'); scrollRef.current?.scrollTo({ y: 0, animated: true }); }}>See all</Text>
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
          ))
        )}
        <HomeFooter onOpenGroups={() => onOpenGroups?.()} onOpenChat={() => onOpenChat?.()} />
      </Animated.ScrollView>

      {/* Animated Filter Bottom Sheet */}
      <Modal
        visible={filtersOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setFiltersOpen(false)}
        presentationStyle="pageSheet"
      >
        <Animated.View style={[styles.sheetBackdrop, filterSheetStyle]}>
          <Pressable onPress={() => setFiltersOpen(false)} style={styles.sheetBackdrop} hitSlop={{ top: 100 }} />
          <Animated.View style={[styles.sheet, filterSheetStyle]}>
            <View style={styles.sheetHeader}>
              <Text style={styles.sheetTitle}>Filter & Sort Cuts</Text>
              <Pressable onPress={() => { haptics.buttonPress(); setFiltersOpen(false); }} hitSlop={12}><X size={20} color={theme.colors.textSecondary} /></Pressable>
            </View>
            <ScrollView contentContainerStyle={{ padding: theme.spacing.lg, gap: 14 }}>
              <Text style={styles.sheetLabel}>Cut style</Text>
              <View style={styles.optionWrap}>
                {CUT_STYLES.map(v => (
                  <Pressable key={v} style={[styles.option, cutStyle === v && styles.optionActive]} onPress={() => handleCutStyleChange(v)}>
                    <Text style={[styles.optionText, cutStyle === v && styles.optionTextActive]}>{v}</Text>
                  </Pressable>
                ))}
              </View>
              <Text style={styles.sheetLabel}>Price</Text>
              <View style={styles.optionWrap}>
                {PRICE_FILTERS.map(v => (
                  <Pressable key={v.value} style={[styles.option, priceBudget === v.value && styles.optionActive]} onPress={() => handlePriceChange(v.value)}>
                    <Text style={[styles.optionText, priceBudget === v.value && styles.optionTextActive]}>{v.label}</Text>
                  </Pressable>
                ))}
              </View>
              <Text style={styles.sheetLabel}>Sort by</Text>
              <View style={styles.optionWrap}>
                {SORTS.map(v => (
                  <Pressable key={v.value} style={[styles.option, sortBy === v.value && styles.optionActive]} onPress={() => handleSortChange(v.value)}>
                    <Text style={[styles.optionText, sortBy === v.value && styles.optionTextActive]}>{v.label}</Text>
                  </Pressable>
                ))}
              </View>
              <Pressable
                style={[styles.option, inStockOnly && styles.optionActive, { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', width: '100%' }]}
                onPress={handleInStockToggle}
                accessibilityRole="switch"
                accessibilityState={{ checked: inStockOnly }}
              >
                <Text style={[styles.optionText, inStockOnly && styles.optionTextActive]}>In stock only</Text>
                <View style={{ paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999, backgroundColor: inStockOnly ? theme.colors.primary : theme.colors.border }}>
                  <Text style={{ fontSize: 10, fontWeight: '800', color: inStockOnly ? '#ffffff' : theme.colors.textSecondary }}>
                    {inStockOnly ? 'ON' : 'OFF'}
                  </Text>
                </View>
              </Pressable>
            </ScrollView>
            <View style={styles.sheetFooter}>
              <Pressable style={styles.sheetReset} onPress={resetFilters}><Text style={styles.sheetResetText}>Reset</Text></Pressable>
              <Pressable style={styles.sheetApply} onPress={() => { haptics.buttonPress(); setFiltersOpen(false); }}>
                <Text style={styles.sheetApplyText}>Show {visible.length} items</Text>
              </Pressable>
            </View>
          </Animated.View>
        </Animated.View>
      </Modal>

      {/* Floating Bottom Cart Bar */}
      <FloatingCartBar onPress={onNavigateToCart} />
    </View>
  );
};

const styles = StyleSheet.create({
  aisleHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: theme.spacing.lg, marginTop: 6, marginBottom: 10 },
  aisleTitle: { fontSize: 16, fontWeight: '900', color: theme.colors.navy },
  seeAll: { fontSize: 12, fontWeight: '800', color: theme.colors.primary },
  aisleCount: {
    fontSize: 11, fontWeight: '800', color: theme.colors.navyMuted, backgroundColor: theme.colors.surfaceSubtle,
    paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999, overflow: 'hidden',
  },
  cravingRow: { backgroundColor: theme.colors.surface, paddingBottom: 8, gap: 8 },
  filterBtn: {
    alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 6,
    marginLeft: theme.spacing.lg, backgroundColor: theme.colors.surfaceSubtle,
    borderWidth: 1, borderColor: theme.colors.borderStrong,
    paddingHorizontal: 14, height: 40, borderRadius: theme.radius.md,
  },
  filterBtnText: { color: '#ffffff', fontSize: 12, fontWeight: '700' },
  sheetBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'flex-end' },
  sheet: { maxHeight: '85%', backgroundColor: theme.colors.surface, borderTopLeftRadius: 24, borderTopRightRadius: 24 },
  sheetHeader: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    padding: theme.spacing.lg, borderBottomWidth: 1, borderBottomColor: theme.colors.border,
  },
  sheetTitle: { fontSize: 16, fontWeight: '900', color: theme.colors.navy },
  sheetLabel: { fontSize: 11, fontWeight: '700', letterSpacing: 0.8, textTransform: 'uppercase', color: theme.colors.navyMuted },
  optionWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  option: {
    minHeight: 44, paddingHorizontal: 14, justifyContent: 'center', borderRadius: theme.radius.md,
    borderWidth: 1, borderColor: theme.colors.border, backgroundColor: theme.colors.surface,
  },
  optionActive: { backgroundColor: theme.colors.navy, borderColor: theme.colors.navy },
  optionText: { fontSize: 12, fontWeight: '700', color: theme.colors.navyMuted },
  optionTextActive: { color: '#ffffff' },
  sheetFooter: { flexDirection: 'row', gap: 10, padding: theme.spacing.lg, borderTopWidth: 1, borderTopColor: theme.colors.border },
  sheetReset: {
    height: 48, paddingHorizontal: 18, justifyContent: 'center', borderRadius: theme.radius.md,
    borderWidth: 1, borderColor: theme.colors.border,
  },
  sheetResetText: { fontSize: 13, fontWeight: '700', color: theme.colors.navyMuted },
  sheetApply: { flex: 1, height: 48, alignItems: 'center', justifyContent: 'center', borderRadius: theme.radius.md, backgroundColor: theme.colors.primary },
  sheetApplyText: { color: '#ffffff', fontSize: 13, fontWeight: '800' },
  container: {
    flex: 1,
    backgroundColor: theme.colors.bg,
  },
  scrollContent: {
    paddingBottom: 90, // room for floating cart bar
  },
  searchSection: {
    backgroundColor: theme.colors.surface,
    paddingHorizontal: theme.spacing.lg,
    paddingTop: theme.spacing.sm,
    paddingBottom: theme.spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.border,
    gap: 8,
  },
  searchBarWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.colors.surfaceSubtle,
    borderRadius: theme.radius.md,
    paddingHorizontal: 12,
    height: 44,
    borderWidth: 1,
    borderColor: theme.colors.borderStrong,
    gap: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: 13,
    color: theme.colors.navy,
    paddingVertical: 0,
  },
  aisleGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    paddingHorizontal: theme.spacing.lg,
    gap: 12,
    marginBottom: theme.spacing.md,
  },
  gridItem1: {
    width: '100%',
  },
  gridItem2: {
    width: '48.5%',
  },
  skeletonCard: {
    backgroundColor: theme.colors.surface,
    borderRadius: theme.radius.lg,
    borderWidth: 1,
    borderColor: theme.colors.border,
    overflow: 'hidden',
  },
  skeletonImg: {
    width: '100%',
    aspectRatio: 1.4,
    backgroundColor: theme.colors.surfaceSubtle,
  },
  skeletonBody: {
    padding: theme.spacing.md,
    gap: 8,
  },
  skeletonLine: {
    height: 10,
    borderRadius: 6,
    backgroundColor: theme.colors.surfaceSubtle,
  },
  clearBtn: {
    padding: 6,
    borderRadius: 12,
    backgroundColor: theme.colors.surfaceSubtle,
  },
  quickSearchScroll: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 2,
    paddingRight: 20,
  },
  trendingTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    marginRight: 2,
  },
  trendingText: {
    fontSize: 11,
    color: theme.colors.primary,
    fontWeight: theme.typography.weightBold,
  },
  showcaseSection: {
    paddingHorizontal: theme.spacing.lg,
    paddingTop: theme.spacing.md,
    gap: 12,
  },
  heroCatRow: {
    flexDirection: 'row',
    gap: 8,
  },
  heroCatCard: {
    flex: 1,
    borderRadius: 12,
    overflow: 'hidden',
    backgroundColor: theme.colors.surface,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  heroCatImg: {
    width: '100%',
    aspectRatio: 1.35,
    backgroundColor: theme.colors.surfaceSubtle,
    overflow: 'hidden',
  },
  heroCatLabelBar: {
    paddingVertical: 6,
    alignItems: 'center',
    backgroundColor: theme.colors.surface,
  },
  heroCatLabel: {
    fontSize: 11,
    fontWeight: theme.typography.weightBold,
    color: theme.colors.text,
  },
  promoBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: theme.colors.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: theme.colors.border,
    overflow: 'hidden',
    minHeight: 108,
  },
  promoCopy: {
    flex: 1,
    padding: 14,
    gap: 10,
    alignItems: 'flex-start',
  },
  promoTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: theme.colors.text,
    lineHeight: 20,
  },
  promoBtn: {
    backgroundColor: theme.colors.primary,
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 999,
  },
  promoBtnText: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: '700',
  },
  promoImg: {
    width: 132,
    height: 108,
  },
  quickChip: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: theme.radius.full,
    backgroundColor: theme.colors.surfaceSubtle,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  quickChipActive: {
    backgroundColor: theme.colors.primaryLight,
    borderColor: theme.colors.primary,
  },
  quickChipText: {
    fontSize: 11,
    color: theme.colors.textSecondary,
    fontWeight: theme.typography.weightMedium,
  },
  quickChipTextActive: {
    color: theme.colors.primary,
    fontWeight: theme.typography.weightBold,
  },
  categoryContainer: {
    marginVertical: theme.spacing.xs,
  },
  categoryScroll: {
    paddingHorizontal: theme.spacing.lg,
    gap: 8,
  },
  categoryPill: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: theme.radius.full,
    backgroundColor: theme.colors.surface,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  categoryPillActive: {
    backgroundColor: theme.colors.primary,
    borderColor: theme.colors.primary,
  },
  categoryText: {
    fontSize: 13,
    fontWeight: theme.typography.weightSemi,
    color: theme.colors.textSecondary,
  },
  categoryTextActive: {
    color: '#ffffff',
  },
  searchActiveBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: theme.colors.primaryLight,
    borderWidth: 1,
    borderColor: theme.colors.primary,
    paddingHorizontal: theme.spacing.lg,
    paddingVertical: 8,
    marginHorizontal: theme.spacing.lg,
    marginTop: theme.spacing.xs,
    marginBottom: theme.spacing.xs,
    borderRadius: theme.radius.md,
  },
  searchActiveTextRow: {
    flex: 1,
  },
  searchActiveTitle: {
    fontSize: 12,
    color: theme.colors.navy,
  },
  searchActiveQuery: {
    fontWeight: theme.typography.weightBold,
    color: theme.colors.primary,
  },
  searchActiveSub: {
    fontSize: 10,
    color: theme.colors.textMuted,
    marginTop: 1,
  },
  searchActiveClearBtn: {
    backgroundColor: theme.colors.primary,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: theme.radius.sm,
  },
  searchActiveClearText: {
    color: '#ffffff',
    fontSize: 11,
    fontWeight: theme.typography.weightBold,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: theme.spacing.lg,
    marginTop: theme.spacing.xs,
    marginBottom: theme.spacing.sm,
  },
  sectionTitle: {
    fontSize: 17,
    fontWeight: theme.typography.weightBold,
    color: theme.colors.navy,
  },
  productCount: {
    fontSize: 12,
    color: theme.colors.textMuted,
    fontWeight: theme.typography.weightMedium,
  },
  centerContainer: {
    paddingVertical: 40,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: theme.spacing.lg,
  },
  emptyIconCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: theme.colors.surfaceSubtle,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  loadingText: {
    marginTop: 12,
    fontSize: 13,
    color: theme.colors.textSecondary,
  },
  errorText: {
    fontSize: 14,
    color: theme.colors.danger,
    textAlign: 'center',
    marginBottom: 12,
  },
  retryBtn: {
    backgroundColor: theme.colors.primary,
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: theme.radius.md,
  },
  retryBtnText: {
    color: '#ffffff',
    fontWeight: theme.typography.weightBold,
    fontSize: 13,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: theme.typography.weightBold,
    color: theme.colors.navy,
    marginBottom: 4,
    textAlign: 'center',
  },
  emptySubtitle: {
    fontSize: 12,
    color: theme.colors.textMuted,
    textAlign: 'center',
    lineHeight: 18,
    marginBottom: 16,
    paddingHorizontal: 16,
  },
  viewAllBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: theme.colors.primary,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: theme.radius.md,
  },
  viewAllBtnText: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: theme.typography.weightBold,
  },
  micBtn: {
    padding: 6,
    borderRadius: 12,
    backgroundColor: theme.colors.surfaceSubtle,
  },
  historyDropdown: {
    backgroundColor: theme.colors.surface,
    borderRadius: theme.radius.md,
    marginTop: 8,
    borderWidth: 1,
    borderColor: theme.colors.border,
    overflow: 'hidden',
  },
  historyHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: theme.spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.border,
  },
  historyTitle: {
    fontSize: 13,
    fontWeight: theme.typography.weightBold,
    color: theme.colors.navy,
  },
  historyClear: {
    fontSize: 12,
    fontWeight: theme.typography.weightSemi,
    color: theme.colors.primary,
  },
  historyItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: theme.spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.border,
  },
  historyItemText: {
    fontSize: 13,
    color: theme.colors.navy,
    flex: 1,
  },
  historyDeleteBtn: {
    padding: 4,
  },
  flashItem1: {
    width: '100%',
    marginBottom: 12,
  },
  flashItem2: {
    flex: 1,
    paddingHorizontal: 5,
    marginBottom: 12,
  },
  flashListContent: {
    paddingHorizontal: theme.spacing.lg - 5,
    paddingBottom: theme.spacing.md,
  },
});
