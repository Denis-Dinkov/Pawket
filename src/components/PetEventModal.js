import React, { useEffect } from 'react';
import { Modal, View } from 'react-native';
import { Text } from './ui/AppText';
import Pet from '../pet/Pet';
import { speciesOf } from '../pet/species';
import Pill from './ui/Pill';
import { colors, MONTHS, shadow, radius } from '../theme';
import { expressionFor } from '../pet/logic';
import { outfitOf } from '../pet/outfit';
import { successFeedback } from '../haptics';
import { themed } from '../themed';
import { t } from '../i18n';

// Monthly report (+XP) and a celebration on reaching a new growth stage
export default function PetEventModal({ event, pet, stage, onClose }) {
  useEffect(() => {
    if (event) successFeedback();
  }, [event]);
  if (!event || !pet) return null;
  const { reports = [], levelUp } = event;
  const best = reports.reduce((m, r) => Math.max(m, r.score ?? 0), 0);

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <View style={s.backdrop}>
        <View style={s.card}>
          <Pet species={speciesOf(pet)} expression={levelUp ? 'ecstatic' : expressionFor(best)} stage={(levelUp || stage).key} {...outfitOf(pet)} size={140} />
          {levelUp && (
            <>
              <Text style={s.h1}>{t('{0} порасна', { 0: pet.name })}</Text>
              <Text style={s.text}>{t('Вече е „{0}“. Благодарение на добрите ти навици.', { 0: levelUp.name })}</Text>
            </>
          )}
          {reports.length > 0 && (
            <View style={{ alignSelf: 'stretch', marginTop: 16, gap: 8 }}>
              <Text style={s.h2}>{t('Месечен отчет')}</Text>
              {reports.map((r) => (
                <View key={r.key} style={s.row}>
                  <Text style={s.month}>
                    {MONTHS[r.month]} {r.year}
                  </Text>
                  <Text style={s.score}>{r.score}/100</Text>
                  <Text style={[s.xp, { color: r.bonus ? colors.savings : colors.muted }]}>+{r.bonus} XP</Text>
                </View>
              ))}
            </View>
          )}
          <Pill label={t('Готово')} variant="ink" onPress={onClose} style={s.btn} />
        </View>
      </View>
    </Modal>
  );
}

const s = themed((colors) => ({
  backdrop: { flex: 1, backgroundColor: colors.backdrop, alignItems: 'center', justifyContent: 'center', padding: 24 },
  card: { width: '100%', maxWidth: 380, backgroundColor: colors.bg, borderRadius: 32, padding: 24, alignItems: 'center', ...shadow },
  h1: { color: colors.text, fontSize: 22, fontWeight: '800', marginTop: 8 },
  h2: { color: colors.text, fontSize: 16, fontWeight: '700' },
  text: { color: colors.muted, fontSize: 14, textAlign: 'center', marginTop: 8 },
  row: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.card, borderRadius: radius.badge, padding: 12 },
  month: { flex: 1, color: colors.text, fontSize: 14, fontWeight: '600' },
  score: { color: colors.text, fontSize: 14, fontWeight: '700', marginRight: 12 },
  xp: { fontSize: 14, fontWeight: '800' },
  btn: { alignSelf: 'stretch', justifyContent: 'center', marginTop: 20, paddingVertical: 16 },
}));
