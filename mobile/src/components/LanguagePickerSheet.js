import React, { useMemo } from 'react';
import { LANGUAGE_META, SUPPORTED_LANGS, normalizeLang, tr } from '../i18n';
import { BottomSheet, RadioList } from './DesignSystem';

export function LanguagePickerSheet({
  visible,
  theme,
  lang,
  onSelect,
  onClose,
}) {
  const current = normalizeLang(lang);
  const w = tr(current);

  const options = useMemo(
    () =>
      SUPPORTED_LANGS.map((code) => {
        const meta = LANGUAGE_META[code];
        const localizedName = w.languages[code];
        return [
          code,
          meta.nativeName,
          localizedName && localizedName !== meta.nativeName ? localizedName : undefined,
        ];
      }),
    [w.languages],
  );

  return (
    <BottomSheet
      visible={visible}
      theme={theme}
      title={w.settings.chooseLanguage}
      onClose={onClose}
      closeLabel={w.close}
    >
      <RadioList
        theme={theme}
        options={options}
        value={current}
        onChange={(next) => {
          onClose?.();
          if (next !== current) onSelect?.(next);
        }}
      />
    </BottomSheet>
  );
}
