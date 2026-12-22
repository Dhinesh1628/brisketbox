import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, Pressable, Image } from 'react-native';
import { Sparkles, ChevronRight } from 'lucide-react-native';
import { theme } from '../theme';
import { assetUrl } from '../config';
import { api } from '../services/api';
import type { Product } from '@brisketbox/shared';

interface CategoriesScreenProps {
  onSelectCategory: (category: string) => void;
}

const CATEGORY_CARDS = [
  { id: 'Chicken', label: 'Chicken', subtitle: 'Curry cuts, boneless, fillets', image: '/images/products/sc_chicken_curry_small.webp' },
  { id: 'Mutton', label: 'Mutton', subtitle: 'Rich goat curry & biryani cuts', image: '/images/products/sc_mutton_boneless.webp' },
  { id: 'Seafood', label: 'Seafood', subtitle: 'Coastal fish, prawns & steaks', image: '/images/products/sc_fish_rohu.webp' },
  { id: 'Eggs', label: 'Eggs', subtitle: 'Farm-fresh brown & white eggs', image: '/images/products/sc_eggs_classic_6.webp' },
  { id: 'Ready to Cook', label: 'Ready to Cook', subtitle: 'Marinated & grill-ready cuts', image: '/images/products/sc_chicken_lollipop.webp' },
  { id: 'Combos', label: 'Combos', subtitle: 'Value family & party boxes', image: '/images/products/sc_chicken_curry_family.webp' },
];

const OCCASIONS = [
  { label: 'Biryani', category: 'Mutton', tag: 'Bone-in & dum cuts' },
  { label: 'Curry night', category: 'Chicken', tag: 'Juicy curry pieces' },
  { label: 'Fry & grill', category: 'Seafood', tag: 'Steaks & prawns' },
  { label: 'Breakfast', category: 'Eggs', tag: 'High-protein start' },
];

export const CategoriesScreen: React.FC<CategoriesScreenProps> = ({ onSelectCategory }) => {
  const [counts, setCounts] = useState<Record<string, number>>({});

  useEffect(() => {
    api.getProducts()
      .then((items: Product[]) => {
        const next: Record<string, number> = {};
        for (const p of items || []) {
          next[p.category] = (next[p.category] || 0) + 1;
        }
        setCounts(next);
      })
      .catch(() => {});
  }, []);

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
      <View style={styles.header}>
        <Text style={styles.title}>All Categories</Text>
        <Text style={styles.subtitle}>Pick a category to jump straight to fresh, chilled cuts.</Text>
      </View>

      <View style={styles.grid}>
        {CATEGORY_CARDS.map((cat) => {
          const count = counts[cat.id];
          return (
            <Pressable
              key={cat.id}
              style={styles.card}
              onPress={() => onSelectCategory(cat.id)}
              accessibilityRole="button"
              accessibilityLabel={`Browse ${cat.label}`}
            >
              <Image source={{ uri: assetUrl(cat.image) }} style={styles.cardImage} resizeMode="cover" />
              <View style={styles.cardBody}>
                <View style={styles.cardTop}>
                  <Text style={styles.cardTitle}>{cat.label}</Text>
                  {typeof count === 'number' && (
                    <View style={styles.countPill}>
                      <Text style={styles.countText}>{count}</Text>
                    </View>
                  )}
                </View>
                <Text style={styles.cardSub} numberOfLines={2}>{cat.subtitle}</Text>
              </View>
            </Pressable>
          );
        })}
      </View>

      <View style={styles.section}>
        <View style={styles.sectionHeader}>
          <Sparkles size={16} color={theme.colors.primary} />
          <Text style={styles.sectionTitle}>Shop by Occasion</Text>
        </View>
        <View style={styles.occasionList}>
          {OCCASIONS.map((occ, idx) => (
            <Pressable
              key={occ.label}
              style={[styles.occasionRow, idx === OCCASIONS.length - 1 && styles.occasionRowLast]}
              onPress={() => onSelectCategory(occ.category)}
              accessibilityRole="button"
              accessibilityLabel={`${occ.label}, ${occ.tag}`}
            >
              <View style={styles.occasionInfo}>
                <Text style={styles.occasionTitle}>{occ.label}</Text>
                <Text style={styles.occasionTag}>{occ.tag}</Text>
              </View>
              <ChevronRight size={18} color={theme.colors.textTertiary} />
            </Pressable>
          ))}
        </View>
      </View>

      <Pressable style={styles.viewAllBtn} onPress={() => onSelectCategory('All')} accessibilityRole="button" accessibilityLabel="Browse All Fresh Cuts">
        <Text style={styles.viewAllText}>Browse All Fresh Cuts</Text>
        <ChevronRight size={18} color={theme.colors.textOnPrimary} />
      </Pressable>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.colors.bg },
  content: { padding: 16, paddingBottom: 32, gap: 20 },
  header: { gap: 4 },
  title: { fontSize: 22, fontWeight: '800', color: theme.colors.textPrimary, letterSpacing: -0.3 },
  subtitle: { fontSize: 13, color: theme.colors.textSecondary },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  card: {
    width: '48%',
    backgroundColor: theme.colors.surface,
    borderRadius: theme.radius.lg,
    borderWidth: 1,
    borderColor: theme.colors.border,
    overflow: 'hidden',
    ...theme.shadow.card,
  },
  cardImage: { width: '100%', height: 112, backgroundColor: theme.colors.surfaceSubtle },
  cardBody: { padding: 12, gap: 4 },
  cardTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 6 },
  cardTitle: { fontSize: 15, fontWeight: '700', color: theme.colors.textPrimary },
  countPill: {
    backgroundColor: theme.colors.primaryLight,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: theme.radius.full,
  },
  countText: { fontSize: 12, fontWeight: '700', color: theme.colors.primary },
  cardSub: { fontSize: 12, color: theme.colors.textSecondary, lineHeight: 16 },
  section: { gap: 10 },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  sectionTitle: { fontSize: 16, fontWeight: '700', color: theme.colors.textPrimary },
  occasionList: {
    backgroundColor: theme.colors.surface,
    borderRadius: theme.radius.lg,
    borderWidth: 1,
    borderColor: theme.colors.border,
    overflow: 'hidden',
  },
  occasionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 56,
    paddingHorizontal: 14,
    paddingVertical: 13,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.border,
  },
  occasionRowLast: { borderBottomWidth: 0 },
  occasionInfo: { flex: 1, paddingRight: 8 },
  occasionTitle: { fontSize: 14, fontWeight: '700', color: theme.colors.textPrimary },
  occasionTag: { fontSize: 12, color: theme.colors.textSecondary, marginTop: 2 },
  viewAllBtn: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: theme.colors.primary,
    paddingVertical: 14,
    borderRadius: theme.radius.full,
  },
  viewAllText: { fontSize: 14, fontWeight: '700', color: theme.colors.textOnPrimary },
});
