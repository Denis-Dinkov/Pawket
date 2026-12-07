import React from 'react';
import { View, StyleSheet } from 'react-native';
import { Text } from './ui/AppText';
import { Ionicons } from '@expo/vector-icons';
import Sheet from './ui/Sheet';
import IconBadge from './ui/IconBadge';
import Money from './ui/Money';
import Touch from './ui/Touch';
import { confirmDelete } from './ExpenseDetailSheet';
import { colors, radius, MONTHS, money, incomeKindById } from '../theme';
import { sortByDateDesc } from '../budget';
import { dayLabel } from '../format';
import { themed } from '../themed';
import { t } from '../i18n';

// Income for the month: the monthly income setting + recorded income entries
export default function IncomeSheet({ visible, onClose, info, year, month, onAdd, onEdit, onDelete }) {
  if (!info) return null;
  // A recorded salary replaces the setting whatever its size (see monthIncome)
  const replaced = info.salary > 0;
  return (
    <Sheet visible={visible} onClose={onClose}>
      <Text style={s.title}>
        {t('Доходи · {0} {1}', { 0: MONTHS[month], 1: year })}
      </Text>
      <Money value={info.total} size={36} color={colors.savings} prefix="+" style={{ textAlign: 'center', marginTop: 8 }} />

      <View style={s.card}>
        <View style={s.row}>
          <IconBadge icon="calendar-outline" color={colors.needs} size={42} />
          <View style={{ flex: 1 }}>
            <Text style={s.name}>{t('Месечен доход')}</Text>
            <Text style={s.sub}>{replaced ? t('заменен от записаната заплата') : t('от настройките')}</Text>
          </View>
          <Text style={[s.amount, replaced && s.struck]}>+{money(info.base)}</Text>
        </View>
        {sortByDateDesc(info.list).map((e) => {
          const k = incomeKindById(e.kind);
          return (
            <Touch
              key={e.id}
              style={[s.row, s.sep]}
              onLongPress={() => confirmDelete(e, () => onDelete(e.id))}
              onPress={() => onEdit(e)}
              accessibilityHint={t('Отваря дохода за промяна. Задръж, за да го изтриеш.')}
            >
              <IconBadge icon={k.icon} color={colors.savings} size={42} />
              <View style={{ flex: 1 }}>
                <Text style={s.name}>{k.name}</Text>
                <Text style={s.sub} numberOfLines={1}>
                  {[e.note, dayLabel(e.date)].filter(Boolean).join(' · ')}
                </Text>
              </View>
              <Text style={[s.amount, { color: colors.savings }]}>+{money(e.amount)}</Text>
            </Touch>
          );
        })}
      </View>
      {info.list.length > 0 && <Text style={s.hint}>{t('Натисни доход, за да го промениш. Задръж, за да го изтриеш.')}</Text>}

      <Touch style={s.add} onPress={onAdd}>
        <Ionicons name="add" size={20} color={colors.onAccent} />
        <Text style={s.addText}>{t('Добави доход')}</Text>
      </Touch>
    </Sheet>
  );
}

const s = themed((colors) => ({
  title: { color: colors.text, fontSize: 18, fontWeight: '800', textAlign: 'center' },
  card: { backgroundColor: colors.card, borderRadius: radius.tile, paddingHorizontal: 16, paddingVertical: 4, marginTop: 16 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 },
  sep: { borderTopWidth: StyleSheet.hairlineWidth, borderColor: colors.faint },
  name: { color: colors.text, fontSize: 15, fontWeight: '600' },
  sub: { color: colors.muted, fontSize: 13, marginTop: 2 },
  amount: { color: colors.text, fontSize: 15, fontWeight: '700' },
  struck: { textDecorationLine: 'line-through', color: colors.muted },
  hint: { color: colors.muted, fontSize: 12, textAlign: 'center', marginTop: 8 },
  add: {
    flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center',
    backgroundColor: colors.ink, borderRadius: radius.pill, paddingVertical: 16, marginTop: 20,
  },
  addText: { color: colors.onAccent, fontSize: 15, fontWeight: '700' },
}));
