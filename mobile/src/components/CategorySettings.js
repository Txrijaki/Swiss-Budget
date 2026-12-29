import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { categoryList, WORDS, INCOME } from '../../../js/modules/expense-labels.mjs';
import { GlassCard } from './GlassCard';
import { Action, Choices, Field } from './NativeForm';
import { newId, prepareCategory } from '../expenses.mjs';

export function CategorySettings({ theme, lang, profile, categories, busy, runMutation, requestHold }) {
  const w = WORDS[lang], t = INCOME[lang];
  const [name, setName] = useState('');
  const [direction, setDirection] = useState('expense');
  const [expanded, setExpanded] = useState(false);
  const [notice, setNotice] = useState('');
  const names = categoryList(profile, categories ?? [], lang);
  function mutate(work, message) {
    return runMutation(db => {
      const next = db.state;
      if (next.activeProfileId !== profile.id) throw new Error('Profile changed');
      return work(db, next, next.profiles.find(row => row.id === profile.id));
    }, message);
  }
  async function add() {
    const item = { id: newId(direction === 'income' ? 'income-cat-' : 'cat-'),
      profileId: profile.id, name: name.trim(), createdAt: new Date().toISOString() };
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
    if (duplicate) setNotice(w.catExists);
    else if (saved) {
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
      <View style={{ gap: 10 }}>
        <Action theme={theme} label={w.categories + (expanded ? ' −' : ' ＋')} onPress={() => setExpanded(!expanded)} />
        {expanded && (!categories ? <Text style={{ color: theme.danger }}>{w.readError}</Text> : <>
          <Choices theme={theme} label={t.direction} options={[['expense',t.expense],['income',t.income]]}
            value={direction} onChange={setDirection} />
          <Field theme={theme} label={w.catName} maxLength={120} value={name} onChangeText={setName} />
          <Action theme={theme} label={w.catSave} selected disabled={busy || !name.trim()} onPress={add} />
          {!!notice && <Text style={{ color: theme.ink }}>{notice}</Text>}
          {[...names].map(([id,label]) => {
            const archived = Object.hasOwn(profile.archivedCategories ?? {}, id);
            return <View key={id} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Text style={{ flex: 1, color: theme.ink }}>{label}{archived ? ' · ' + w.archived : ''}</Text>
              <Action theme={theme} label={archived ? w.restore : w.archive} disabled={busy} onPress={() => toggle(id, label)} />
            </View>;
          })}
        </>)}
      </View>
    </GlassCard>
  );
}
