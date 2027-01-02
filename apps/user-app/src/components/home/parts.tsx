// The pieces the homepage is built from.
import React, { useState } from 'react';
import { Image as Photo, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { ArrowUpDown, ChevronRight, SlidersHorizontal, Snowflake } from 'lucide-react-native';
import type { Product } from '@brisketbox/shared';
import { assetUrl } from '../../config';
import { font, ob } from '../../config/onboardingTheme';
import { haptics } from '../../hooks';
import { Reveal } from '../Motion';
import { ProductCard } from '../ProductCard';

/** A dark fade laid over a photo so white text stays readable. */
function Shade({ sideways }: { sideways?: boolean }) {
  const id = sideways ? 'shade-side' : 'shade-up';
  return (
    <Svg style={StyleSheet.absoluteFill} width="100%" height="100%" pointerEvents="none">
      <Defs>
        <LinearGradient id={id} x1="0" y1="0" x2={sideways ? '1' : '0'} y2={sideways ? '0' : '1'}>
          <Stop offset={sideways ? '0.25' : '0.45'} stopColor="#151515" stopOpacity={sideways ? '0.97' : '0'} />
          <Stop offset="1" stopColor="#151515" stopOpacity={sideways ? '0.1' : '0.85'} />
        </LinearGradient>
      </Defs>
      <Rect width="100%" height="100%" fill={`url(#${id})`} />
    </Svg>
  );
}

export function Hero({ onExplore, delay = 0 }: { onExplore: () => void; delay?: number }) {
  return (
    <Reveal delay={delay} rise={10} duration={300}>
      <View style={styles.hero}>
        <Photo source={require('../../../assets/onboarding/splash-meat.webp')} style={styles.heroPhoto} resizeMode="cover" accessible={false} />
        <Shade sideways />
        <View style={styles.heroBody}>
          <View style={styles.indicator}>
            <Snowflake size={11} color="#BAE6FD" />
            <Text style={styles.indicatorText}>Chilled 0–4°C</Text>
          </View>
          <Text style={styles.heroTitle} accessibilityRole="header">{'Fresh cuts.\nChilled delivery.'}</Text>
          <Text style={styles.heroText}>Premium-quality meat and seafood, prepared fresh and delivered chilled.</Text>
          <Pressable onPress={onExplore} style={({ pressed }) => [styles.heroCta, pressed && styles.pressed]} accessibilityRole="button" accessibilityLabel="Explore Fresh Cuts">
            <Text style={styles.heroCtaText}>Explore Fresh Cuts →</Text>
          </Pressable>
        </View>
      </View>
    </Reveal>
  );
}

const TILES = [
  ['Chicken', '/images/products/sc_chicken_curry_small.webp'],
  ['Mutton', '/images/products/prod_4.webp'],
  ['Seafood', '/images/products/prod_1.webp'],
  ['Eggs', '/images/products/sc_eggs_classic_6.webp'],
  ['Ready to Cook', '/images/products/prod_7.webp'],
  ['Combos', '/images/products/prod_8.webp'],
] as const;

export function CategoryGrid({ width, available, onSelect }: { width: number; available: (category: string) => boolean; onSelect: (category: string) => void }) {
  const tile = (width - 10) / 2;
  return (
    <View style={styles.section}>
      <Text style={styles.title} accessibilityRole="header">Shop by Category</Text>
      <View style={styles.grid}>
        {TILES.filter(([name]) => available(name)).map(([name, path]) => (
          <Pressable key={name} onPress={() => onSelect(name)} style={({ pressed }) => [styles.tile, { width: tile }, pressed && styles.pressed]} accessibilityRole="button" accessibilityLabel={`Shop ${name}`}>
            <Image source={assetUrl(path)} style={StyleSheet.absoluteFill} contentFit="cover" transition={200} />
            <Shade />
            <Text style={styles.tileText}>{name}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

/** One scrolling line of chips. */
export function ChipRow({ options, selected, onSelect, small }: { options: string[]; selected: string | null; onSelect: (value: string) => void; small?: boolean }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips} keyboardShouldPersistTaps="handled">
      {options.map((o) => {
        const on = o === selected;
        return (
          <Pressable key={o} onPress={() => { haptics.buttonPress(); onSelect(o); }} hitSlop={small ? { top: 6, bottom: 6, left: 2, right: 2 } : undefined} style={({ pressed }) => [styles.chip, small && styles.chipSmall, on && styles.chipOn, pressed && styles.pressed]} accessibilityRole="button" accessibilityLabel={o} accessibilityState={{ selected: on }}>
            <Text style={[styles.chipText, on && styles.chipTextOn]}>{o}</Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

export function Toolbar({ label, sortLabel, filterCount, onSort, onFilters }: { label: string; sortLabel: string; filterCount: number; onSort: () => void; onFilters: () => void }) {
  return (
    <View style={styles.toolbar}>
      <Text style={styles.toolbarLabel} numberOfLines={2} accessibilityLiveRegion="polite">{label}</Text>
      <Pressable onPress={onSort} style={styles.tool} accessibilityRole="button" accessibilityLabel={`Sort: ${sortLabel}`}>
        <ArrowUpDown size={14} color={ob.text} />
        <Text style={styles.toolText}>Sort</Text>
      </Pressable>
      <Pressable onPress={onFilters} style={[styles.tool, filterCount > 0 && styles.chipOn]} accessibilityRole="button" accessibilityLabel={`Filters, ${filterCount} active`}>
        <SlidersHorizontal size={14} color={ob.text} />
        <Text style={styles.toolText}>Filters{filterCount ? ` (${filterCount})` : ''}</Text>
      </Pressable>
    </View>
  );
}

/** A titled row of products that scrolls sideways. Shows nothing when it has no products. */
export function ProductRow({ title, subtitle, products, onSeeAll, onOpen }: {
  title: string; subtitle: string; products: Product[]; onSeeAll: () => void; onOpen: (p: Product) => void;
}) {
  // Only the first few are built until the customer scrolls sideways.
  const [shown, setShown] = useState(6);
  if (!products.length) return null;
  return (
    <View style={styles.section}>
      <View style={styles.rowHead}>
        <View style={{ flex: 1 }}>
          <Text style={styles.title} accessibilityRole="header">{title}</Text>
          <Text style={styles.subtitle}>{subtitle}</Text>
        </View>
        <Pressable onPress={onSeeAll} style={styles.seeAll} accessibilityRole="button" accessibilityLabel={`See all ${title}`}>
          <Text style={styles.seeAllText}>See All</Text>
          <ChevronRight size={14} color={ob.redText} />
        </Pressable>
      </View>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.rowContent}
        scrollEventThrottle={100}
        onScroll={() => { if (shown < products.length) setShown(products.length); }}
      >
        {products.slice(0, shown).map((p) => <ProductCard key={p.id} product={p} onOpen={onOpen} style={styles.rowCard} />)}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  pressed: { opacity: 0.9, transform: [{ scale: 0.97 }] },
  hero: { borderRadius: 20, overflow: 'hidden', backgroundColor: '#151515', minHeight: 208 },
  heroPhoto: { position: 'absolute', right: 0, top: 0, width: '72%', height: '100%' },
  heroBody: { padding: 18, gap: 8, width: '78%', alignItems: 'flex-start' },
  indicator: { flexDirection: 'row', alignItems: 'center', gap: 4, borderWidth: 1, borderColor: 'rgba(255,255,255,0.3)', borderRadius: 999, paddingHorizontal: 8, paddingVertical: 3 },
  indicatorText: { fontFamily: font.semibold, fontSize: 12, color: '#FFFFFF' },
  heroTitle: { fontFamily: font.extrabold, fontSize: 25, lineHeight: 30, color: '#FFFFFF' },
  heroText: { fontFamily: font.regular, fontSize: 12, lineHeight: 17, color: '#D9DCE3' },
  heroCta: { marginTop: 4, minHeight: 44, justifyContent: 'center', paddingHorizontal: 16, borderRadius: 12, backgroundColor: ob.red },
  heroCtaText: { fontFamily: font.bold, fontSize: 13, color: '#FFFFFF' },
  section: { gap: 10 },
  title: { fontFamily: font.extrabold, fontSize: 18, color: ob.text },
  subtitle: { fontFamily: font.regular, fontSize: 12, color: ob.muted },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  tile: { aspectRatio: 4 / 3, borderRadius: 16, overflow: 'hidden', backgroundColor: ob.surface, justifyContent: 'flex-end' },
  tileText: { padding: 10, fontFamily: font.bold, fontSize: 15, color: '#FFFFFF' },
  chips: { gap: 8, paddingRight: 4 },
  chip: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 14, borderRadius: 999, borderWidth: 1, borderColor: ob.border, backgroundColor: ob.bg },
  chipSmall: { minHeight: 34, paddingHorizontal: 12, backgroundColor: ob.surface },
  chipOn: { borderColor: ob.red, backgroundColor: '#FDECF0' },
  chipText: { fontFamily: font.medium, fontSize: 13, color: ob.text },
  chipTextOn: { fontFamily: font.bold, color: ob.redText },
  toolbar: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  toolbarLabel: { flex: 1, fontFamily: font.semibold, fontSize: 13, color: ob.muted },
  tool: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 12, borderRadius: 10, borderWidth: 1, borderColor: ob.border },
  toolText: { fontFamily: font.semibold, fontSize: 12, color: ob.text },
  rowHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  seeAll: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 2 },
  seeAllText: { fontFamily: font.bold, fontSize: 13, color: ob.redText },
  rowContent: { gap: 10, paddingRight: 4 },
  rowCard: { width: 166 },
});
