import React from 'react';
import { View } from 'react-native';
import { Text } from './ui/AppText';
import Sheet from './ui/Sheet';
import IconBadge from './ui/IconBadge';
import Pill from './ui/Pill';
import Pet from '../pet/Pet';
import { colors, money, radius } from '../theme';
import { TONE_COLORS } from '../pet/advice';
import { themed } from '../themed';
import { t } from '../i18n';

export function AdviceCard({ tip }) {
  return (
    <View style={s.card}>
      <IconBadge icon={tip.icon} color={TONE_COLORS[tip.tone]} size={40} />
      <View style={{ flex: 1 }}>
        <Text style={s.title}>{tip.title}</Text>
        <Text style={s.text}>{tip.text}</Text>
        {tip.saving > 1 && (
          <Pill small variant="soft" icon="wallet-outline" label={t('до {0} спестени', { 0: money(tip.saving) })} style={{ marginTop: 12 }} textStyle={{ color: colors.savings }} />
        )}
      </View>
    </View>
  );
}

// "What to improve": all of the dog's advice
export default function AdviceSheet({ visible, onClose, advice, petName, species, expression, stage }) {
  return (
    <Sheet visible={visible} onClose={onClose}>
      <View style={s.head}>
        <Pet species={species} expression={expression} stage={stage} size={110} />
        <Text style={s.h1}>{t('Съветите на {0}', { 0: petName })}</Text>
        <Text style={s.sub}>{t('Какво можеш да подобриш в бюджета си')}</Text>
      </View>
      <View style={{ gap: 12 }}>
        {advice.map((tip) => (
          <AdviceCard key={tip.id} tip={tip} />
        ))}
        {advice.length === 0 && <Text style={s.sub}>{t('Всичко е наред — нямам забележки! 🐶')}</Text>}
      </View>
    </Sheet>
  );
}

const s = themed((colors) => ({
  head: { alignItems: 'center', marginBottom: 16 },
  h1: { color: colors.text, fontSize: 20, fontWeight: '800', marginTop: 4 },
  sub: { color: colors.muted, fontSize: 14, marginTop: 4, textAlign: 'center' },
  card: { flexDirection: 'row', gap: 12, backgroundColor: colors.card, borderRadius: radius.tile, padding: 16 },
  title: { color: colors.text, fontSize: 15, fontWeight: '700' },
  text: { color: colors.muted, fontSize: 14, lineHeight: 19, marginTop: 4 },
}));
