import React from 'react';
import { View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Text } from './ui/AppText';
import Sheet from './ui/Sheet';
import Money from './ui/Money';
import { colors, money, monthLower, radius } from '../theme';
import { themed } from '../themed';
import { t } from '../i18n';

const exact = (n) => money(Math.round(n * 100) / 100);

function Row({ label, value, strong }) {
  return (
    <View style={s.row}>
      <Text style={[s.rowLabel, strong && s.strong]}>{label}</Text>
      <Text style={[s.rowValue, strong && s.strong]}>{value}</Text>
    </View>
  );
}

/**
 * "How much can I spend today?" in one sum: income minus what's spent, set aside for savings and still due
 * is what's left; split over the days left, that's today's recommendation. Opened from Home (see dailyLimit in budget.js).
 */
export default function LimitSheet({ visible, onClose, daily, now }) {
  if (!daily) return null;
  const month = monthLower(now.getMonth());
  const lastDay = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  const over = daily.overToday > 0;
  // Spent before today: what makes the sum below add up to this morning's free money
  const spentBefore = daily.morningFree > 0 ? daily.income - daily.savings - daily.pending - daily.morningFree : daily.spent;

  return (
    <Sheet visible={visible} onClose={onClose}>
      <Text style={s.title}>{over ? t('Днес си над препоръката с') : t('Днес можеш да похарчиш още')}</Text>
      <Money
        value={over ? daily.overToday : daily.leftToday}
        size={40}
        color={over || daily.eatenSavings > 0 ? colors.danger : colors.savings}
        style={{ textAlign: 'center', marginTop: 8 }}
      />
      <Text style={s.sub}>
        {t('Харчи до {0} на ден и в края на месеца ще имаш {1} спестени.', { 0: exact(daily.todayLimit), 1: exact(daily.savings) })}
      </Text>

      {daily.eatenSavings > 0 && (
        <View style={s.alert}>
          <Ionicons name="alert-circle" size={18} color={colors.danger} />
          <Text style={s.alertText}>{t('Свободните пари свършиха. Вече харчиш от спестяванията: {0}.', { 0: exact(daily.eatenSavings) })}</Text>
        </View>
      )}

      <Text style={s.section}>{t('Сметката')}</Text>
      <View style={[s.card, { marginTop: 0 }]}>
        <Row label={t('Доход')} value={exact(daily.income)} />
        <Row label={t('− Вече похарчени')} value={exact(Math.max(0, spentBefore))} />
        <Row label={t('− За спестяване')} value={exact(daily.savings)} />
        {daily.pending > 0 && <Row label={t('− Предстоящи плащания')} value={exact(daily.pending)} />}
        <View style={s.sep} />
        <Row label={t('= Остават за харчене')} value={exact(daily.morningFree)} strong />
        <Row label={t('÷ {0} дни до {1} {2}', { 0: daily.days, 1: lastDay, 2: month })} value={t('{0} на ден', { 0: exact(daily.todayLimit) })} strong />
      </View>

      {daily.spentToday > 0 && (
        <Text style={s.tomorrow}>
          {t('Днес: похарчени {0} от {1}.', { 0: exact(daily.spentToday), 1: exact(daily.todayLimit) })}
        </Text>
      )}

      <View style={s.notes}>
        <Text style={s.note}>• {t('Похарчиш ли по-малко днес, утре можеш повече. Похарчиш ли повече, утре — по-малко.')}</Text>
        <Text style={s.note}>• {t('Наемът и сметките вече са извадени, затова не се броят за харчене над препоръката.')}</Text>
      </View>
    </Sheet>
  );
}

const s = themed((c) => ({
  title: { color: c.text, fontSize: 20, fontWeight: '800', textAlign: 'center' },
  sub: { color: c.muted, fontSize: 14, textAlign: 'center' },
  alert: { flexDirection: 'row', gap: 12, alignItems: 'flex-start', borderRadius: radius.field, padding: 12, marginTop: 16, backgroundColor: c.dangerSoft },
  alertText: { flex: 1, color: c.text, fontSize: 14, lineHeight: 20, fontWeight: '600' },
  section: { color: c.muted, fontSize: 13, fontWeight: '700', marginTop: 20, marginBottom: 8 },
  card: { backgroundColor: c.card, borderRadius: radius.tile, padding: 16, gap: 12, marginTop: 16 },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: 12 },
  rowLabel: { flex: 1, color: c.text, fontSize: 15 },
  rowValue: { color: c.text, fontSize: 15, fontVariant: ['tabular-nums'] },
  strong: { fontWeight: '800' },
  sep: { height: 1, backgroundColor: c.faint },
  tomorrow: { color: c.text, fontSize: 15, fontWeight: '700', textAlign: 'center', marginTop: 16 },
  notes: { gap: 8, marginTop: 16 },
  note: { color: c.muted, fontSize: 14, lineHeight: 20 },
}));
