import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Mic, Search, TrendingUp, X } from 'lucide-react-native';
import { searchProductsWithTypoTolerance } from '@brisketbox/shared';
import type { Product } from '@brisketbox/shared';
import { api } from '../services/api';
import { ProductCard } from '../components/ProductCard';
import { FloatingCartBar } from '../components/FloatingCartBar';
import { ChefSpotlightCarousel } from '../components/ChefSpotlightCarousel';
import { HomeFooter } from '../components/HomeFooter';
import { CategoryGrid, ChipRow, Hero, ProductRow, Toolbar } from '../components/home/parts';
import { FilterSheet, SortSheet, SORTS, type SortValue } from '../components/home/FilterSheets';
import { IntroContext, Reveal } from '../components/Motion';
import { Shimmer } from '../components/PremiumMotion';
import { rupees } from '../components/cart/ui';
import {
  applyFilters, BEST_SELLER_IDS, CATEGORIES, countFilters, type Filters, inCategory, matchesSubcategory,
  NO_FILTERS, subcategoriesFor,
} from '../config/catalog';
import { font, ob } from '../config/onboardingTheme';
import { haptics } from '../hooks';
import { useVoiceSearch } from '../hooks/useVoiceSearch';
import { useSearchHistory } from '../hooks/useSearchHistory';

const POPULAR_SEARCHES = ['Curry Cut', 'Biryani Cut', 'Surmai Fish', 'Boneless', 'Jumbo Prawns', 'Pomfret', 'Fish Tikka', 'Feast Combo'];
const RECENT_KEY = 'brisketbox_recently_viewed';
// The homepage fades its top sections in the first time it opens in a session, and not on every return to it.
let enteredThisSession = false;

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
  const content = Math.min(width, ob.maxWidth) - 32;

  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [category, setCategory] = useState(categoryRequest?.name ?? 'All');
  const [sub, setSub] = useState<string | null>(null);
  const [filters, setFilters] = useState<Filters>(NO_FILTERS);
  const [sort, setSort] = useState<SortValue>('featured');
  // A "See All" list that is not a category (best sellers, recently viewed, ...)
  const [collection, setCollection] = useState<{ title: string; ids: string[] } | null>(null);
  const [sheet, setSheet] = useState<'filters' | 'sort' | null>(null);
  const [query, setQuery] = useState('');
  const [debounced, setDebounced] = useState('');
  const [focused, setFocused] = useState(false);
  const [recent, setRecent] = useState<string[]>([]);
  const [firstVisit] = useState(() => !enteredThisSession);
  useEffect(() => { enteredThisSession = true; }, []);
  const scroll = useRef<{ scrollTo: (o: { y: number; animated?: boolean }) => void } | null>(null);
  const toTop = () => scroll.current?.scrollTo({ y: 0, animated: true });

  useEffect(() => { onCategoryChange?.(category); }, [category, onCategoryChange]);

  // --- Search ---
  const history = useSearchHistory();
  const handleVoiceResult = useCallback((text: string, final = true) => {
    setQuery(text);
    // Partial phrases fill the box as they are spoken; only the finished one is kept in history.
    if (final) history.addToHistory(text);
  }, [history]);
  const { isListening, isWorking, error: voiceError, startListening, stopListening } = useVoiceSearch(handleVoiceResult);
  const toggleVoice = () => {
    if (isListening) return stopListening();
    if (!isWorking) return startListening();
  };

  useEffect(() => {
    const t = setTimeout(() => setDebounced(query.trim()), 250);
    return () => clearTimeout(t);
  }, [query]);

  const search = (term: string) => {
    setQuery(term);
    history.addToHistory(term);
    setFocused(false);
    haptics.buttonPress();
  };
  const clearSearch = () => { setQuery(''); setDebounced(''); };

  // --- A category chosen in the side menu ---
  useEffect(() => {
    if (!categoryRequest) return;
    setCategory(categoryRequest.name);
    setSub(null); setCollection(null); setFilters(NO_FILTERS); setSort('featured'); setQuery(''); setDebounced('');
    toTop();
  }, [categoryRequest]);

  const selectCategory = (name: string) => {
    setCategory(name);
    setSub(null);
    setCollection(null);
    setFilters((f) => ({ ...f, category: 'All' }));
    haptics.buttonPress();
    toTop();
  };
  const reset = () => { selectCategory('All'); setFilters(NO_FILTERS); setSort('featured'); clearSearch(); };
  const showCollection = (title: string, list: Product[]) => {
    setCollection({ title, ids: list.map((p) => p.id) });
    toTop();
  };

  // --- Catalogue ---
  const load = useCallback(() => api.getProducts()
    .then((data) => { setProducts(data || []); setError(null); })
    .catch(() => setError('Unable to load the catalogue. Pull down to retry.'))
    .finally(() => { setLoading(false); setRefreshing(false); }), []);
  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    AsyncStorage.getItem(RECENT_KEY).then((raw) => { if (raw) setRecent(JSON.parse(raw)); }).catch(() => {});
  }, []);
  const openProduct = (p: Product) => {
    const next = [p.id, ...recent.filter((id) => id !== p.id)].slice(0, 8);
    setRecent(next);
    AsyncStorage.setItem(RECENT_KEY, JSON.stringify(next)).catch(() => {});
    onOpenProduct?.(p);
  };

  const matches = useMemo(
    () => (debounced ? searchProductsWithTypoTolerance(debounced, products, 100).products as Product[] : null),
    [debounced, products],
  );
  // What the filters act on: the search, "See All" list or category the customer is looking at.
  const preCategory = useMemo(() => {
    const byId = new Map(products.map((p) => [p.id, p]));
    return matches ?? (collection ? collection.ids.flatMap((id) => byId.get(id) ?? []) : products);
  }, [products, matches, collection]);
  const base = useMemo(
    () => preCategory.filter((p) => inCategory(p, category) && (!sub || matchesSubcategory(p, category, sub))),
    [preCategory, category, sub],
  );

  const visible = useMemo(() => {
    const list = applyFilters(base, filters);
    if (sort === 'featured') return list;
    return [...list].sort((a, b) => (sort === 'price-asc' ? a.price - b.price : b.price - a.price));
  }, [base, filters, sort]);

  const filterCount = countFilters(filters);
  const browsing = !debounced && !collection && category === 'All' && filterCount === 0 && sort === 'featured';

  const pick = (ids: string[]) => ids.flatMap((id) => products.find((p) => p.id === id) ?? []);
  const inStock = products.filter((p) => p.inStock !== false && (p.stock ?? 1) > 0);
  const best = pick(BEST_SELLER_IDS);
  const fresh = inStock.filter((p) => (inCategory(p, 'Chicken') || inCategory(p, 'Mutton')) && !BEST_SELLER_IDS.includes(p.id));
  const seafood = inStock.filter((p) => inCategory(p, 'Seafood') && !BEST_SELLER_IDS.includes(p.id));
  const viewed = pick(recent);

  const suggestions = focused && debounced ? (matches ?? []).slice(0, 4) : [];
  const subs = subcategoriesFor(category, products);
  const heading = debounced ? `Results for “${debounced}”` : collection ? collection.title : category === 'All' ? 'All cuts' : category;

  return (
    <SafeAreaView style={styles.screen} edges={[]}>
      <ScrollView
        ref={scroll as React.Ref<any>}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); haptics.refresh(); load(); }} colors={[ob.red]} />}
      >
        <IntroContext.Provider value={firstVisit}>
        <Reveal delay={90} rise={10} duration={260}>
        <View style={styles.searchBox}>
          <Search size={19} color={ob.red} />
          <TextInput
            style={styles.input}
            value={query}
            onChangeText={(v) => { setQuery(v); setFocused(true); }}
            onFocus={() => setFocused(true)}
            // Delayed so a tap on a suggestion lands before the list is taken away.
            onBlur={() => setTimeout(() => setFocused(false), 250)}
            onSubmitEditing={() => { history.addToHistory(query); setFocused(false); }}
            placeholder={'Search "boneless chicken fillets"...'}
            placeholderTextColor={ob.muted}
            returnKeyType="search"
            autoCorrect={false}
            accessibilityLabel="Search products"
          />
          {query.length > 0 && !isListening && !isWorking ? (
            <Pressable style={styles.iconBtn} onPress={clearSearch} accessibilityRole="button" accessibilityLabel="Clear search">
              <X size={18} color={ob.muted} />
            </Pressable>
          ) : (
            <Pressable style={styles.iconBtn} onPress={toggleVoice} accessibilityRole="button" accessibilityLabel={isListening ? 'Stop voice search' : 'Start voice search'}>
              <Mic size={20} color={isListening ? ob.red : ob.muted} />
            </Pressable>
          )}
        </View>
        </Reveal>
        </IntroContext.Provider>

        {(isListening || isWorking || !!voiceError) && (
          <Text style={styles.note} accessibilityLiveRegion="polite">{isListening ? 'Listening… tap the mic to stop.' : isWorking ? 'Writing it down…' : voiceError}</Text>
        )}

        {suggestions.length > 0 && (
          <Reveal delay={0} rise={-6} duration={160}>
            <View style={styles.panel}>
              {suggestions.map((p) => (
                <Pressable key={p.id} style={styles.panelRow} onPress={() => { history.addToHistory(query); setFocused(false); openProduct(p); }} accessibilityRole="button" accessibilityLabel={`${p.name}, ${rupees(p.price)}`}>
                  <Search size={14} color={ob.muted} />
                  <Text style={styles.panelText} numberOfLines={1}>{p.name}</Text>
                  <Text style={styles.panelPrice}>{rupees(p.price)}</Text>
                </Pressable>
              ))}
            </View>
          </Reveal>
        )}

        {focused && !query && history.history.length > 0 && (
          <Reveal delay={0} rise={-6} duration={160}>
            <View style={styles.panel}>
              <View style={styles.panelHead}>
                <Text style={styles.panelTitle}>Recent searches</Text>
                <Pressable onPress={history.clearHistory} style={styles.textBtn} hitSlop={6} accessibilityRole="button" accessibilityLabel="Clear all recent searches">
                  <Text style={styles.textBtnText}>Clear all</Text>
                </Pressable>
              </View>
              {history.history.slice(0, 5).map((item) => (
                <View key={item} style={styles.panelRow}>
                  <Pressable style={styles.recentSearchBtn} onPress={() => search(item)} accessibilityRole="button" accessibilityLabel={`Search ${item}`}>
                    <Text style={styles.panelText} numberOfLines={1}>{item}</Text>
                  </Pressable>
                  <Pressable style={styles.iconBtn} onPress={() => history.removeFromHistory(item)} accessibilityRole="button" accessibilityLabel={`Remove ${item}`}>
                    <X size={14} color={ob.muted} />
                  </Pressable>
                </View>
              ))}
            </View>
          </Reveal>
        )}

        {!query && (
          <View style={styles.trending}>
            <TrendingUp size={16} color={ob.redText} accessibilityLabel="Trending searches" />
            <View style={{ flex: 1 }}>
              <ChipRow small options={POPULAR_SEARCHES} selected={null} onSelect={search} />
            </View>
          </View>
        )}

        {browsing && (
          <>
            <IntroContext.Provider value={firstVisit}>
              <Hero delay={190} onExplore={() => showCollection('All cuts', products)} />
              <Reveal delay={300} rise={10} duration={260}>
                <CategoryGrid width={content} available={(c) => products.some((p) => inCategory(p, c))} onSelect={selectCategory} />
              </Reveal>
            </IntroContext.Provider>
          </>
        )}

        <ChipRow options={CATEGORIES} selected={category} onSelect={selectCategory} />
        {subs.length > 0 && (
          <Reveal key={category} delay={0} rise={6} duration={180}>
            <ChipRow small options={subs} selected={sub} onSelect={(s) => setSub(s === sub ? null : s)} />
          </Reveal>
        )}

        <Toolbar
          label={browsing ? `Showing ${products.length} products` : `${heading} · ${visible.length}`}
          sortLabel={SORTS.find((s) => s.value === sort)!.label}
          filterCount={filterCount}
          onSort={() => setSheet('sort')}
          onFilters={() => setSheet('filters')}
        />

        {loading ? (
          <View style={styles.grid}>
            {[0, 1, 2, 3].map((i) => <Shimmer key={i} style={[styles.skeleton, { width: (content - 10) / 2 }]} />)}
          </View>
        ) : error ? (
          <View style={styles.empty}>
            <Text style={styles.note}>{error}</Text>
            <Pressable style={styles.textBtn} onPress={() => { setLoading(true); load(); }} accessibilityRole="button" accessibilityLabel="Retry loading catalogue">
              <Text style={styles.textBtnText}>Retry</Text>
            </Pressable>
          </View>
        ) : browsing ? (
          <>
            <ProductRow title="Best Sellers" subtitle="Customer favourites, freshly prepared." products={best} onOpen={openProduct} onSeeAll={() => showCollection('Best Sellers', best)} />
            <ChefSpotlightCarousel products={products} onOpenProduct={openProduct} />
            <ProductRow title="Freshly Prepared" subtitle="Chicken and mutton cuts." products={fresh} onOpen={openProduct} onSeeAll={() => showCollection('Freshly Prepared', fresh)} />
            <ProductRow title="Seafood Specials" subtitle="Fish, prawns, crab and squid." products={seafood} onOpen={openProduct} onSeeAll={() => selectCategory('Seafood')} />
            <ProductRow title="Ready to Cook" subtitle="Marinated and ready for the pan." products={inStock.filter((p) => inCategory(p, 'Ready to Cook'))} onOpen={openProduct} onSeeAll={() => selectCategory('Ready to Cook')} />
            <ProductRow title="Combos & Feast" subtitle="Boxes to share." products={inStock.filter((p) => inCategory(p, 'Combos'))} onOpen={openProduct} onSeeAll={() => selectCategory('Combos')} />
            <ProductRow title="Recently Viewed" subtitle="Pick up where you left off." products={viewed} onOpen={openProduct} onSeeAll={() => showCollection('Recently Viewed', viewed)} />
          </>
        ) : visible.length === 0 ? (
          <View style={styles.empty}>
            <Text style={styles.panelTitle}>{debounced ? `No cuts found for “${debounced}”` : 'No cuts match these filters'}</Text>
            <Pressable style={styles.textBtn} onPress={reset} accessibilityRole="button" accessibilityLabel="Reset filters and show everything">
              <Text style={styles.textBtnText}>Reset and show everything</Text>
            </Pressable>
          </View>
        ) : (
          <>
            <View style={styles.grid}>
              {visible.map((p) => <ProductCard key={p.id} product={p} onOpen={openProduct} style={{ width: (content - 10) / 2 }} />)}
            </View>
            <Pressable style={[styles.textBtn, styles.centre]} onPress={reset} accessibilityRole="button" accessibilityLabel="Back to home">
              <Text style={styles.textBtnText}>Back to home</Text>
            </Pressable>
          </>
        )}

        <HomeFooter onOpenGroups={() => onOpenGroups?.()} onOpenChat={() => onOpenChat?.()} />
      </ScrollView>

      {sheet === 'filters' && (
        <FilterSheet
          filters={{ ...filters, category }}
          base={preCategory}
          onClose={() => setSheet(null)}
          onApply={(f) => {
            if (f.category !== category) {
              setCategory(f.category);
              setSub(null);
              setCollection(null);
            }
            setFilters({ ...f, category: 'All' });
            setSheet(null);
          }}
        />
      )}
      {sheet === 'sort' && <SortSheet value={sort} onClose={() => setSheet(null)} onSelect={(v) => { setSort(v); setSheet(null); }} />}
      <FloatingCartBar onPress={onNavigateToCart} />
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: ob.bg },
  content: { width: '100%', maxWidth: ob.maxWidth, alignSelf: 'center', paddingHorizontal: 16, paddingTop: 10, paddingBottom: 90, gap: 14 },
  searchBox: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 50, borderRadius: 14, borderWidth: 1, borderColor: ob.border, backgroundColor: ob.surface, paddingLeft: 12, paddingRight: 4 },
  input: { flex: 1, minWidth: 0, minHeight: 46, fontFamily: font.medium, fontSize: 15, color: ob.text },
  iconBtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  note: { fontFamily: font.regular, fontSize: 13, lineHeight: 18, color: ob.muted },
  panel: { borderRadius: 14, borderWidth: 1, borderColor: ob.border, paddingHorizontal: 12 },
  panelHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  panelTitle: { fontFamily: font.bold, fontSize: 14, color: ob.text },
  panelRow: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44 },
  recentSearchBtn: { flex: 1, minHeight: 44, justifyContent: 'center' },
  panelText: { flex: 1, fontFamily: font.medium, fontSize: 14, color: ob.text },
  panelPrice: { fontFamily: font.bold, fontSize: 13, color: ob.text },
  trending: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: -4 },
  textBtn: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 8 },
  textBtnText: { fontFamily: font.bold, fontSize: 13, color: ob.redText },
  centre: { alignSelf: 'center' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  skeleton: { height: 250, borderRadius: 16 },
  empty: { alignItems: 'center', gap: 8, paddingVertical: 32 },
});
