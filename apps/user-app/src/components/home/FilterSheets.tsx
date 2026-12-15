import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { CRAVINGS } from '@brisketbox/shared';
import type { Product } from '@brisketbox/shared';
import { applyFilters, CATEGORIES, type Filters, NO_FILTERS } from '../../config/catalog';
import { font, ob } from '../../config/onboardingTheme';
import { BottomSheet } from '../BottomSheet';
import { Chip, PrimaryButton } from '../cart/ui';

const CUTS = ['All', 'Curry Cut', 'Steaks', 'Boneless Fillet', 'Whole Cleaned', 'Assorted Cuts'];

export const SORTS = [
  { value: 'featured', label: 'Featured' },
  { value: 'price-asc', label: 'Price: Low to High' },
  { value: 'price-desc', label: 'Price: High to Low' },
] as const;
export type SortValue = (typeof SORTS)[number]['value'];

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={{ gap: 8 }}>
      <Text style={styles.label}>{title}</Text>
      <View style={styles.wrap}>{children}</View>
    </View>
  );
}

/** Changes are only used once "Apply Filters" is pressed. `base` is what the filters act on. */
export function FilterSheet({ filters, base, onApply, onClose }: { filters: Filters; base: Product[]; onApply: (f: Filters) => void; onClose: () => void }) {
  const [draft, setDraft] = useState(filters);
  const set = (patch: Partial<Filters>) => setDraft((d) => ({ ...d, ...patch }));
  const count = applyFilters(base, draft).length;

  return (
    <BottomSheet title="Filters" onClose={onClose}>
      <Group title="Price">
        {([['all', 'Any price'], ['under300', 'Under ₹300'], ['300to600', '₹300 – ₹600'], ['above600', 'Above ₹600']] as const).map(([value, label]) => (
          <Chip key={value} label={label} active={draft.price === value} onPress={() => set({ price: value })} />
        ))}
      </Group>
      <Group title="Category">
        {CATEGORIES.map((c) => <Chip key={c} label={c} active={draft.category === c} onPress={() => set({ category: c })} />)}
      </Group>
      <Group title="Cut type">
        {CUTS.map((c) => <Chip key={c} label={c} active={draft.cut === c} onPress={() => set({ cut: c })} />)}
      </Group>
      <Group title="Bone">
        {([['all', 'Either'], ['boneless', 'Boneless'], ['bone', 'Bone-in']] as const).map(([value, label]) => (
          <Chip key={value} label={label} active={draft.bone === value} onPress={() => set({ bone: value })} />
        ))}
      </Group>
      <Group title="Availability and offers">
        <Chip label="In stock only" active={draft.inStock} onPress={() => set({ inStock: !draft.inStock })} />
        <Chip label="Discounted only" active={draft.discounted} onPress={() => set({ discounted: !draft.discounted })} />
      </Group>
      <Group title="Cravings">
        {CRAVINGS.map((c) => <Chip key={c.id} label={c.label} active={draft.craving === c.id} onPress={() => set({ craving: draft.craving === c.id ? null : c.id })} />)}
      </Group>
      <View style={styles.footer}>
        <Chip label="Reset" active={false} onPress={() => setDraft(NO_FILTERS)} style={{ minHeight: 52 }} />
        <PrimaryButton label={`Apply Filters (${count})`} onPress={() => onApply(draft)} style={{ flex: 1 }} />
      </View>
    </BottomSheet>
  );
}

export function SortSheet({ value, onSelect, onClose }: { value: SortValue; onSelect: (v: SortValue) => void; onClose: () => void }) {
  return (
    <BottomSheet title="Sort by" onClose={onClose}>
      {SORTS.map((s) => <Chip key={s.value} label={s.label} active={s.value === value} onPress={() => onSelect(s.value)} />)}
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  label: { fontFamily: font.bold, fontSize: 13, color: ob.text },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  footer: { flexDirection: 'row', gap: 10, marginTop: 4 },
});
