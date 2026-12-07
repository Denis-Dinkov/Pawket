import React, { useState } from 'react';
import { View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Text, TextInput } from './ui/AppText';
import Sheet from './ui/Sheet';
import Money from './ui/Money';
import Pill from './ui/Pill';
import { useStore } from '../store';
import { colors, money, monthLower, radius, euroFirst } from '../theme';
import { cleanAmountInput, amountText, parseAmount } from '../format';
import { savingsAmountSet } from '../split';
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
 * Below it the user sets how much to save this month and sees right away what that leaves per day.
 */
export default function LimitSheet({ visible, onClose, daily, now }) {
  const { setSettings } = useStore();
  const [draft, setDraft] = useState(null); // the savings amount being typed, until it's saved
  if (!daily) return null;
  // Put into savings this month already, and the savings goal now (the user's amount or the split's share)
  const deposited = daily.savings - daily.reserve;
  const goal = daily.savings;
  const ruleGoal = Math.round(daily.income * daily.savingsShare);
  const custom = savingsAmountSet();
  const tryGoal = draft != null ? parseAmount(draft) : goal;
  // The most that can still be saved this month: what's put aside plus everything still free
  const maxSave = Math.max(0, deposited + daily.morningRoom);
  const perDayFor = (x) => Math.max(0, daily.morningRoom - Math.max(0, x - deposited)) / daily.days;
  const saveGoal = (amount) => {
    setSettings({ savingsAmount: amount > 0 ? Math.round(amount * 100) / 100 : null });
    setDraft(null);
  };
  const month = monthLower(now.getMonth());
  const lastDay = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  const over = daily.overToday > 0;
  // Spent before today: what makes the sum below add up to this morning's free money
  const spentBefore = daily.morningFree > 0 ? daily.income - daily.savings - daily.pending - daily.morningFree : daily.spent;

  return (
    <Sheet
      visible={visible}
      onClose={() => {
        setDraft(null);
        onClose();
      }}
    >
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
        {daily.pending > 0 && <Row label={t('− Сметки, които още предстоят')} value={exact(daily.pending)} />}
        <Row label={t('− За спестяване')} value={exact(daily.savings)} />
        <View style={s.sep} />
        <Row label={t('= Остават за харчене')} value={exact(daily.morningFree)} strong />
        <Row label={t('÷ {0} дни до {1} {2}', { 0: daily.days, 1: lastDay, 2: month })} value={t('{0} на ден', { 0: exact(daily.todayLimit) })} strong />
      </View>

      {daily.spentToday > 0 && (
        <Text style={s.tomorrow}>
          {t('Днес: похарчени {0} от {1}.', { 0: exact(daily.spentToday), 1: exact(daily.todayLimit) })}
        </Text>
      )}

      <Text style={s.section}>{t('Колко искаш да спестиш този месец?')}</Text>
      <View style={[s.card, { marginTop: 0 }]}>
        <View style={[s.amountRow, euroFirst() && { flexDirection: 'row-reverse' }]}>
          <TextInput
            value={draft ?? amountText(Math.round(goal * 100) / 100)}
            onChangeText={(text) => setDraft(cleanAmountInput(text))}
            keyboardType="decimal-pad"
            selectTextOnFocus
            style={s.amountInput}
            accessibilityLabel={t('Сума за спестяване в евро')}
          />
          <Text style={s.currency}>€</Text>
        </View>
        <Text style={s.answer}>
          {tryGoal > maxSave
            ? t('Толкова не стига: този месец можеш да спестиш най-много {0}.', { 0: exact(maxSave) })
            : t('За да спестиш {0}, харчи до {1} на ден.', { 0: exact(tryGoal), 1: exact(perDayFor(tryGoal)) })}
        </Text>
        {deposited > 0 && <Text style={s.note}>{t('Вече отделени в спестявания: {0} от {1}.', { 0: exact(deposited), 1: exact(tryGoal) })}</Text>}
        <View style={s.chipRow}>
          {draft != null && parseAmount(draft) !== goal && (
            <Pill small variant="ink" icon="checkmark" label={t('Запази')} haptic="success" onPress={() => saveGoal(parseAmount(draft))} />
          )}
          {(custom || draft != null) && (
            <Pill small variant="outline" label={t('{0}% от дохода ({1})', { 0: Math.round(daily.savingsShare * 100), 1: money(ruleGoal) })} onPress={() => saveGoal(0)} />
          )}
        </View>
      </View>

      <Text style={s.section}>{t('Как се смята лимитът')}</Text>
      <View style={s.notes}>
        <Text style={s.note}>• {t('Взимаме дохода ти за месеца и махаме три неща: каквото вече си похарчил, сметките, които още предстоят, и сумата, която искаш да спестиш.')}</Text>
        <Text style={s.note}>• {t('Каквото остане, делим на дните до края на месеца, днешният включен. Това е лимитът за днес.')}</Text>
        <Text style={s.note}>• {t('Похарчиш ли по-малко днес, утре можеш повече. Похарчиш ли повече, утре — по-малко.')}</Text>
        <Text style={s.note}>• {t('Наемът и сметките не се броят за харчене над лимита: те са планирани и вече са извадени.')}</Text>
        <Text style={s.note}>• {t('Каквото не похарчиш до края на месеца, остава спестено отгоре.')}</Text>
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
  notes: { gap: 8 },
  amountRow: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'center', gap: 4 },
  amountInput: { fontSize: 32, fontWeight: '800', color: c.text, minWidth: 80, textAlign: 'center', padding: 0 },
  currency: { fontSize: 20, color: c.muted, fontWeight: '700' },
  answer: { color: c.text, fontSize: 15, fontWeight: '700', textAlign: 'center' },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'center' },
  note: { color: c.muted, fontSize: 14, lineHeight: 20 },
}));
