import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, Pressable, ActivityIndicator } from 'react-native';
import { ChefHat } from 'lucide-react-native';
import type { Product } from '@brisketbox/shared';
import { theme } from '../theme';
import { api, type RecipePlan } from '../services/api';
import { useCart } from '../context/CartContext';

const PEOPLE = [2, 4, 6, 8, 10];

// "Cooking for a crowd?": the server picks the cheapest mix of packs for a recipe; one tap adds them all.
export const RecipePlanner: React.FC<{ product: Product; onAdded?: () => void }> = ({ product, onAdded }) => {
  const { addItem } = useCart();
  const [recipes, setRecipes] = useState<{ id: string; title: string }[]>([]);
  const [recipeId, setRecipeId] = useState('');
  const [people, setPeople] = useState(4);
  // Each answer remembers which recipe and party size it is for, so a stale one is never shown
  const [result, setResult] = useState<{ key: string; plan: RecipePlan | null; error: string | null } | null>(null);
  const [addedKey, setAddedKey] = useState<string | null>(null);
  const key = `${recipeId}:${people}`;
  const loading = !!recipeId && result?.key !== key;
  const plan = result?.key === key ? result.plan : null;
  const error = result?.key === key ? result.error : null;
  const added = addedKey === key;

  useEffect(() => {
    let cancelled = false;
    api.getRecipes(product.id)
      .then((list) => { if (!cancelled && Array.isArray(list)) { setRecipes(list); setRecipeId(list[0]?.id || ''); } })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [product.id]);

  useEffect(() => {
    if (!recipeId) return;
    let cancelled = false;
    const k = `${recipeId}:${people}`;
    api.getRecipePlan(recipeId, people)
      .then((p) => { if (!cancelled) setResult({ key: k, plan: p, error: null }); })
      .catch((e) => { if (!cancelled) setResult({ key: k, plan: null, error: e?.message || 'Could not work out the packs.' }); });
    return () => { cancelled = true; };
  }, [recipeId, people]);

  if (recipes.length === 0) return null;

  const addAll = () => {
    if (!plan) return;
    for (const it of plan.items) addItem(product, it.selectedWeight, product.cutStyle, it.quantity, it.unitPrice);
    setAddedKey(key);
    onAdded?.();
  };

  return (
    <View style={styles.card}>
      <View style={styles.head}>
        <ChefHat size={16} color={theme.colors.navy} />
        <Text style={styles.title}>Cooking for a crowd?</Text>
      </View>
      {recipes.length > 1 ? (
        <View style={styles.wrap}>
          {recipes.map((r) => (
            <Pressable
              key={r.id}
              onPress={() => setRecipeId(r.id)}
              style={[styles.chip, recipeId === r.id && styles.chipOn]}
              accessibilityRole="button"
              accessibilityLabel={r.title}
              accessibilityState={{ selected: recipeId === r.id }}
            >
              <Text style={[styles.chipText, recipeId === r.id && styles.chipTextOn]}>{r.title}</Text>
            </Pressable>
          ))}
        </View>
      ) : (
        <Text style={styles.sub}>{recipes[0].title}</Text>
      )}
      <View style={styles.peopleRow}>
        <Text style={styles.sub}>People:</Text>
        {PEOPLE.map((n) => (
          <Pressable
            key={n}
            onPress={() => setPeople(n)}
            style={[styles.num, people === n && styles.chipOn]}
            accessibilityRole="radio"
            accessibilityLabel={`${n} people`}
            accessibilityState={{ checked: people === n }}
          >
            <Text style={[styles.chipText, people === n && styles.chipTextOn]}>{n}</Text>
          </Pressable>
        ))}
      </View>
      {loading && <ActivityIndicator color={theme.colors.primary} />}
      {!!error && !loading && <Text style={styles.sub}>{error}</Text>}
      {plan && !loading && (
        <>
          <Text style={styles.sub}>About {plan.recipe.gramsPerPerson}g per person, so {plan.gramsNeeded}g in all. Best-value packs ({plan.gramsPacked}g):</Text>
          {plan.items.map((it) => (
            <View key={it.selectedWeight} style={styles.line}>
              <Text style={styles.lineText}>{it.quantity} × {it.selectedWeight}</Text>
              <Text style={styles.lineAmt}>₹{it.lineTotal}</Text>
            </View>
          ))}
          <Pressable
            style={styles.btn}
            onPress={addAll}
            accessibilityRole="button"
            accessibilityLabel={added ? 'Added to cart' : `Add all to cart for ₹${plan.total}`}
          >
            <Text style={styles.btnText}>{added ? 'Added to cart' : `Add all to cart (₹${plan.total})`}</Text>
          </Pressable>
        </>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  card: { backgroundColor: theme.colors.surface, borderRadius: 16, borderWidth: 1, borderColor: theme.colors.border, padding: 16, gap: 10 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  title: { fontSize: 15, fontWeight: '900', color: theme.colors.navy },
  sub: { fontSize: 12, color: theme.colors.textSecondary, lineHeight: 17 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 12, paddingVertical: 8, borderRadius: 10, borderWidth: 1, borderColor: theme.colors.border },
  chipOn: { backgroundColor: theme.colors.navy, borderColor: theme.colors.navy },
  chipText: { fontSize: 12, fontWeight: '700', color: theme.colors.navy },
  chipTextOn: { color: '#ffffff' },
  peopleRow: { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
  num: { width: 44, height: 44, borderRadius: 10, borderWidth: 1, borderColor: theme.colors.border, alignItems: 'center', justifyContent: 'center' },
  line: { flexDirection: 'row', justifyContent: 'space-between' },
  lineText: { fontSize: 14, color: theme.colors.navy },
  lineAmt: { fontSize: 14, fontWeight: '800', color: theme.colors.navy },
  btn: { height: 48, borderRadius: 12, backgroundColor: theme.colors.primary, alignItems: 'center', justifyContent: 'center', marginTop: 4 },
  btnText: { color: '#ffffff', fontWeight: '900', fontSize: 14 },
});
