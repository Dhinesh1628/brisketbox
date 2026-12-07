import test from 'node:test';
import assert from 'node:assert/strict';
import { catalogTidyOperations } from '../services/catalogTidy.js';

// Applies the update operations to plain objects the way MongoDB matches an equality filter.
const apply = (rows) => {
  for (const { updateOne: { filter, update } } of catalogTidyOperations()) {
    const row = rows.find(r => Object.entries(filter).every(([k, v]) => r[k] === v));
    if (row) Object.assign(row, update.$set);
  }
  return rows;
};

test('short names and full net weights apply once and keep admin edits', () => {
  const rows = apply([
    { id: 'prod_1', name: 'Mangalore Surmai Tawa Fry (Large Steaks)', unit: '500g', netWeight: '450g' },
    { id: 'prod_4', name: 'Edited by admin', unit: '500g', netWeight: '480g' },
    { id: 'prod_2', name: 'Crispy Rechado White Pomfret (Whole Cleaned)', unit: '400g', netWeight: '380g' }
  ]);
  assert.deepEqual(rows.map(r => [r.name, r.netWeight]), [['Surmai Steaks', '500g'], ['Edited by admin', '480g'], ['White Pomfret', '400g']]);
  assert.deepEqual(apply(structuredClone(rows)), rows);
});

test('egg descriptions are rewritten once, without the unconfirmed "farm-fresh" claim, and admin edits are kept', () => {
  const rows = apply([
    { id: 'sc_eggs_classic_6', description: 'Farm-fresh white eggs.' },
    { id: 'sc_eggs_classic_12', description: 'Farm-fresh white eggs, family pack.' },
    { id: 'sc_eggs_classic_30', description: 'A full tray of farm-fresh white eggs.' },
    { id: 'sc_eggs_brown_6', description: 'Edited by admin' }
  ]);
  assert.equal(rows[3].description, 'Edited by admin');
  for (const r of rows.slice(0, 3)) {
    assert.ok(r.description.length > 40, r.id);
    assert.ok(!/farm/i.test(r.description), r.id);
  }
  assert.deepEqual(apply(structuredClone(rows)), rows);
});
