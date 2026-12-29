import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { categoryList, WORDS, INCOME } from '../../../js/modules/expense-labels.mjs';
import { haptics } from '../haptics';
import { GlassCard } from './GlassCard';
import { CollapsibleSection, PillButton, SegmentedControl } from './DesignSystem';
import { CategoryBadge } from './Icons';
import { Field } from './NativeForm';
import { newId, prepareCategory } from '../expenses.mjs';
import { RADIUS } from '../theme';

export function CategorySettings({ theme, lang, profile, categories, busy, runMutation, requestHold }) {
  const w = WORDS[lang];
  const t = INCOME[lang];
  const [name, setName] = useState('');
  const [direction, setDirection] = useState('expense');
  const [expanded, setExpanded] = useState(false);
  const [notice, setNotice] = useState('');
  const names = categoryList(profile, categories ?? [], lang);

  function mutate(work, message) {
    return runMutation((db) => {
      const next = db.state;
      if (next.activeProfileId !== profile.id) throw new Error('Profile changed');
      return work(db, next, next.profiles.find((row) => row.id === profile.id));
    }, message);
  }

  async function add() {
    const item = {
      id: newId(direction === 'income' ? 'income-cat-' : 'cat-'),
      profileId: profile.id,
      name: name.trim(),
      createdAt: new Date().toISOString(),
    };
    if (!item.name) return;
    setNotice('');
    let duplicate = false;
    const saved = await mutate(async (db, next, active) => {
      if (!prepareCategory(active, categories, lang, item)) {
        duplicate = true;
        return;
      }
      await db.saveCategory(item, next);
    });
    if (duplicate) {
      haptics.warning();
      setNotice(w.catExists);
    } else if (saved) {
      setName('');
      setNotice(w.catAdded);
    }
  }

  function toggle(id, label) {
    function change() {
      mutate((db, next, active) => {
        const archived = { ...active.archivedCategories };
        if (Object.hasOwn(archived, id)) delete archived[id];
        else Object.defineProperty(archived, id, { value: label, enumerable: true });
        active.archivedCategories = archived;
        return db.save(next);
      }, w.categorySaved);
    }
    if (Object.hasOwn(profile.archivedCategories ?? {}, id)) change();
    else requestHold(w.archiveCategory, change, w.archive);
  }

  return (
    <GlassCard theme={theme}>
      <CollapsibleSection
        theme={theme}
        title={w.categories}
        badge={names.size}
        icon="expenses"
        expanded={expanded}
        onToggle={setExpanded}
      >
        {!categories ? (
          <Text style={{ color: theme.danger, fontSize: 13, fontWeight: '600' }}>{w.readError}</Text>
        ) : (
          <View style={styles.stack}>
            <SegmentedControl
              theme={theme}
              compact
              options={[['expense', t.expense], ['income', t.income]]}
              value={direction}
              onChange={setDirection}
            />
            <Field theme={theme} label={w.catName} maxLength={120} value={name} onChangeText={setName} />
            <PillButton
              theme={theme}
              variant="primary"
              icon="plus"
              label={w.catSave}
              disabled={busy || !name.trim()}
              onPress={add}
            />
            {notice ? (
              <Text style={[styles.notice, { color: theme.accent }]}>{notice}</Text>
            ) : null}
            <View style={styles.list}>
              {[...names].map(([id, label], idx) => {
                const archived = Object.hasOwn(profile.archivedCategories ?? {}, id);
                return (
                  <View
                    key={id}
                    style={[
                      styles.row,
                      idx > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.line },
                    ]}
                  >
                    <CategoryBadge categoryId={id} theme={theme} size={32} />
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.label, { color: archived ? theme.muted : theme.ink }]} numberOfLines={1}>
                        {label}
                      </Text>
                      {archived ? (
                        <Text style={[styles.archivedTag, { color: theme.amber }]}>{w.archived}</Text>
                      ) : null}
                    </View>
                    <PillButton
                      theme={theme}
                      compact
                      variant={archived ? 'tinted' : 'secondary'}
                      label={archived ? w.restore : w.archive}
                      disabled={busy}
                      onPress={() => toggle(id, label)}
                    />
                  </View>
                );
              })}
            </View>
          </View>
        )}
      </CollapsibleSection>
    </GlassCard>
  );
}

const styles = StyleSheet.create({
  stack: { gap: 10 },
  notice: { fontSize: 13, fontWeight: '600' },
  list: { marginTop: 4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8 },
  label: { fontSize: 14, fontWeight: '600' },
  archivedTag: { fontSize: 11, fontWeight: '700', marginTop: 1 },
});
