import React, { useMemo, useState } from 'react';
import { View, ScrollView } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons';
import { Text, TextInput } from '../components/ui/AppText';
import { useStore } from '../store';
import { colors, money, pct, radius, categoryById, BUCKETS, MONTHS, currentColorScheme, monthLower, decimalSep, euroFirst } from '../theme';
import { cleanAmountInput, dayLabel, dayOrdinal, amountText, parseAmount } from '../format';
import { goalProgress, monthlyNeeded, upcomingPayments, GOAL_ICONS, emergencyNeeds, emergencyTarget, emergencyCover, EMERGENCY_COVER, EMERGENCY_COVERS, wishHoursLeft, FUND_PRESETS } from '../plans';
import Appear from '../components/ui/Appear';
import GradientHero from '../components/ui/GradientHero';
import Card from '../components/ui/Card';
import IconBadge from '../components/ui/IconBadge';
import Pill from '../components/ui/Pill';
import Touch from '../components/ui/Touch';
import Sheet from '../components/ui/Sheet';
import Bar from '../components/Bar';
import Segmented from '../components/ui/Segmented';
import { themed } from '../themed';
import { t } from '../i18n';

function AmountField({ value, onChange, label, autoFocus }) {
  return (
    <View style={[s.amountRow, euroFirst() && { flexDirection: 'row-reverse' }]}>
      <TextInput
        value={value}
        onChangeText={(text) => onChange(cleanAmountInput(text))}
        placeholder="0"
        placeholderTextColor={colors.placeholder}
        keyboardType="decimal-pad"
        // The digits hug the euro sign instead of floating in the middle of the field
        style={[s.amountInput, { textAlign: euroFirst() ? 'left' : 'right' }]}
        maxLength={10}
        autoFocus={autoFocus}
        accessibilityLabel={label}
        maxFontSizeMultiplier={1.3}
      />
      <Text style={s.currency}>€</Text>
    </View>
  );
}

// Create or edit a goal: name, icon, amount and an optional month to reach it by
const KINDS = [
  { key: 'goal', get label() { return t('Цел'); } },
  { key: 'fund', get label() { return t('Касичка'); } },
  { key: 'emergency', get label() { return t('Авариен фонд'); } },
];

function GoalSheet({ goal, visible, onClose, onSave, onDelete, needs = 0, preset, saved = 0 }) {
  const [kind, setKind] = useState(goal?.kind || preset?.kind || 'goal');
  const [name, setName] = useState(goal?.name || preset?.name || '');
  const [icon, setIcon] = useState(goal?.icon || preset?.icon || GOAL_ICONS[0]);
  const [target, setTarget] = useState(amountText(goal?.target || preset?.target));
  const [cover, setCover] = useState(() => (goal?.kind === 'emergency' ? emergencyCover(goal, needs) : EMERGENCY_COVER)); // months of needs
  const pickKind = (k) => {
    setKind(k);
    if (k === 'emergency') {
      setName(t('Авариен фонд'));
      setIcon('umbrella');
      setTarget(amountText(emergencyTarget(needs, cover)));
    }
    if (k === 'fund' && months === 0) setMonths(12);
  };
  const [months, setMonthsState] = useState(() => {
    if (!goal?.deadline) return 0;
    const d = new Date(goal.deadline);
    const now = new Date();
    return Math.max(0, (d.getFullYear() - now.getFullYear()) * 12 + d.getMonth() - now.getMonth());
  });
  // An edit keeps the goal's own deadline unless a deadline was picked: one already past counts as 0 months
  // here, and saving it as "no deadline" would drop it unasked
  const [monthsPicked, setMonthsPicked] = useState(false);
  const setMonths = (m) => {
    setMonthsState(m);
    setMonthsPicked(true);
  };
  const valid = name.trim() && parseAmount(target) > 0;
  const kindHint = {
    goal: t('Нещо, за което спестяваш: ваканция, телефон, курс.'),
    fund: t('Годишен разход, който винаги изненадва. Делиш го на месеци и плащаш от касичката, когато дойде.'),
    emergency: needs > 0 ? t('Резерв за {0} месеца нужди. Средно харчиш {1} на месец за нужди, затова целта е {2} и се обновява сама.', { 0: cover, 1: money(Math.round(needs)), 2: money(emergencyTarget(needs, cover)) }) : t('Резерв за 3 до 6 месеца нужди.'),
  }[kind];
  const deadline = months ? new Date(new Date().getFullYear(), new Date().getMonth() + months, 1) : null;

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      footer={
        <Touch
          haptic="success"
          disabled={!valid}
          style={[s.primaryBtn, !valid && { opacity: 0.4 }]}
          onPress={() => onSave({ name, icon, kind: kind === 'goal' ? null : kind, cover: kind === 'emergency' ? cover : undefined, target: parseAmount(target), deadline: goal && !monthsPicked ? goal.deadline || null : deadline?.toISOString() || null })}
        >
          <Text style={s.primaryBtnText}>{goal ? t('Запази') : t('Създай цел')}</Text>
        </Touch>
      }
    >
      <Text style={s.sheetTitle}>{goal ? t('Редакция') : t('Ново спестяване')}</Text>
      {!goal && <Segmented options={KINDS} value={kind} onChange={pickKind} />}
      <Text style={[s.hint, { marginTop: 8 }]}>{kindHint}</Text>
      {kind === 'emergency' && needs > 0 && (
        <View style={[s.chipRow, { marginTop: 8 }]}>
          {EMERGENCY_COVERS.map((m) => (
            <Pill
              key={m}
              small
              haptic="select"
              label={t('{0} месеца', { 0: m })}
              variant={cover === m ? 'active' : 'outline'}
              onPress={() => {
                setCover(m);
                setTarget(amountText(emergencyTarget(needs, m)));
              }}
            />
          ))}
        </View>
      )}
      {kind === 'fund' && !goal && (
        <View style={[s.chipRow, { marginTop: 8 }]}>
          {FUND_PRESETS.map((f) => (
            <Pill
              key={f.name}
              small
              haptic="select"
              icon={f.icon}
              label={f.name}
              variant={name === f.name ? 'active' : 'outline'}
              onPress={() => {
                setName(f.name);
                setIcon(f.icon);
              }}
            />
          ))}
        </View>
      )}
      <Text style={s.label}>{kind === 'fund' ? t('За какво е касичката?') : t('За какво спестяваш?')}</Text>
      <TextInput value={name} onChangeText={setName} placeholder={t('напр. Ваканция')} placeholderTextColor={colors.muted} style={s.textInput} maxLength={30} />
      {/* The emergency fund's amount comes from the months picked above and follows the spending */}
      {!(kind === 'emergency' && needs > 0) && (
        <>
          <Text style={s.label}>{kind === 'fund' ? t('Колко струва годишно?') : t('Сума')}</Text>
          <AmountField value={target} onChange={setTarget} label={t('Целева сума в евро')} />
        </>
      )}
      <Text style={s.label}>{t('Срок')}</Text>
      <View style={s.chipRow}>
        {(kind === 'fund' ? [3, 6, 9, 12] : [0, 3, 6, 12]).map((m) => (
          <Pill key={m} small haptic="select" label={m ? t('{0} месеца', { 0: m }) : t('Без срок')} variant={months === m ? 'active' : 'outline'} onPress={() => setMonths(m)} />
        ))}
      </View>
      {deadline && (
        <Text style={s.hint}>
          {t('До {0} {1} {2}', { 0: monthLower(deadline.getMonth()), 1: deadline.getFullYear(), 2: parseAmount(target) > 0 ? t(' · ≈ {0} на месец', { 0: money(Math.ceil(monthlyNeeded({ target: parseAmount(target), deadline: deadline.toISOString() }, saved) || 0)) }) : '' })}
        </Text>
      )}
      <Text style={s.label}>{t('Икона')}</Text>
      <View style={s.iconGrid}>
        {GOAL_ICONS.map((ic) => (
          <Touch
            key={ic}
            haptic="select"
            onPress={() => setIcon(ic)}
            style={[s.iconCell, ic === icon && { borderColor: colors.savings, backgroundColor: colors.savingsSoft }]}
            accessibilityLabel={ic}
            accessibilityState={{ selected: ic === icon }}
          >
            <Ionicons name={ic} size={22} color={ic === icon ? colors.savings : colors.muted} />
          </Touch>
        ))}
      </View>
      {goal && (
        <Pill icon="trash-outline" label={t('Изтрий целта')} variant="outline" textStyle={{ color: colors.danger }} style={s.deleteBtn} onPress={onDelete} />
      )}
    </Sheet>
  );
}

// New wish: it waits 48 hours before it can be bought
function WishSheet({ visible, onClose, onSave }) {
  const [name, setName] = useState('');
  const [amount, setAmount] = useState('');
  const v = parseAmount(amount);
  const valid = name.trim() && v > 0;
  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      footer={
        <Touch haptic="success" disabled={!valid} style={[s.primaryBtn, !valid && { opacity: 0.4 }]} onPress={() => onSave({ name, amount: v })}>
          <Text style={s.primaryBtnText}>{t('Изчакай 48 часа')}</Text>
        </Touch>
      }
    >
      <Text style={s.sheetTitle}>{t('Ново желание')}</Text>
      <Text style={[s.hint, { textAlign: 'center' }]}>{t('Записваш го сега, решаваш след 2 дни.')}</Text>
      <Text style={s.label}>{t('Какво искаш?')}</Text>
      <TextInput value={name} onChangeText={setName} placeholder={t('напр. Слушалки')} placeholderTextColor={colors.muted} style={s.textInput} maxLength={40} />
      <Text style={s.label}>{t('Цена')}</Text>
      <AmountField value={amount} onChange={setAmount} label={t('Цена в евро')} />
    </Sheet>
  );
}

// Put money aside: it's booked as an expense in "Savings", so it counts towards the 20%.
// Money the user already had (another account, old savings) fills the goal without touching this month.
function DepositSheet({ goal, visible, onClose, onSave, saved }) {
  const [amount, setAmount] = useState('');
  const [from, setFrom] = useState('new');
  const left = goal ? Math.max(0, goal.target - saved) : 0;
  const v = parseAmount(amount);
  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      footer={
        <Touch haptic="success" disabled={!(v > 0)} style={[s.primaryBtn, s.savingsBtn, !(v > 0) && { opacity: 0.4 }]} onPress={() => onSave(v, { existing: from === 'existing' })}>
          <Text style={s.primaryBtnText}>{v > 0 ? t('Задели {0}', { 0: money(v) }) : t('Въведи сума')}</Text>
        </Touch>
      }
    >
      <Text style={s.sheetTitle}>{t('Към „{0}“', { 0: goal?.name })}</Text>
      <Segmented
        options={[
          { key: 'new', label: t('От този месец') },
          { key: 'existing', label: t('Вече ги имам') },
        ]}
        value={from}
        onChange={setFrom}
        style={{ marginTop: 8, marginBottom: 12 }}
      />
      <Text style={[s.hint, { textAlign: 'center' }]}>
        {t('Остават {0}. {1}', { 0: money(left), 1: from === 'existing'
          ? t('Пълнят целта, без да намаляват бюджета за месеца.')
          : t('Брои се към спестяванията за месеца.') })}
      </Text>
      <AmountField value={amount} onChange={setAmount} label={t('Сума в евро')} autoFocus />
      <View style={[s.chipRow, { justifyContent: 'center' }]}>
        {[20, 50, 100].map((n) => (
          <Pill key={n} small haptic="select" label={money(n)} variant="outline" onPress={() => setAmount(String(n))} />
        ))}
        {left > 0 && <Pill small haptic="select" label={t('Всичко {0}', { 0: money(left) })} variant="outline" onPress={() => setAmount(amountText(Math.round(left * 100) / 100))} />}
      </View>
    </Sheet>
  );
}

function RecurringSheet({ rule, visible, onClose, onSave, onDelete }) {
  const [amount, setAmount] = useState(amountText(rule?.amount));
  const [day, setDay] = useState(rule?.day || 1);
  const cat = rule && categoryById(rule.categoryId);
  if (!rule) return null;
  const v = parseAmount(amount);
  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      footer={
        <Touch haptic="success" disabled={!(v > 0)} style={[s.primaryBtn, !(v > 0) && { opacity: 0.4 }]} onPress={() => onSave({ amount: v, day })}>
          <Text style={s.primaryBtnText}>{t('Запази')}</Text>
        </Touch>
      }
    >
      <View style={s.ruleHead}>
        <IconBadge icon={cat?.icon || 'repeat'} color={BUCKETS[cat?.bucket]?.color || colors.muted} size={52} />
        <View style={{ flex: 1 }}>
          <Text style={s.sheetTitle}>{rule.merchant || rule.note || cat?.name}</Text>
          <Text style={s.hint}>{t('{0} · всеки месец', { 0: cat?.name })}</Text>
        </View>
      </View>
      <Text style={s.label}>{t('Сума')}</Text>
      <AmountField value={amount} onChange={setAmount} label={t('Сума в евро')} />
      <Text style={s.label}>{t('Число от месеца')}</Text>
      <View style={s.dayRow}>
        <Touch style={s.stepBtn} onPress={() => setDay((d) => Math.max(1, d - 1))} accessibilityLabel={t('По-рано')}>
          <Ionicons name="remove" size={20} color={colors.text} />
        </Touch>
        <Text style={s.dayText} accessibilityLiveRegion="polite">{t('{0} число', { 0: dayOrdinal(day) })}</Text>
        <Touch style={s.stepBtn} onPress={() => setDay((d) => Math.min(31, d + 1))} accessibilityLabel={t('По-късно')}>
          <Ionicons name="add" size={20} color={colors.text} />
        </Touch>
      </View>
      <Text style={s.hint}>{t('При по-кратък месец се записва на последния ден.')}</Text>
      <View style={[s.chipRow, { justifyContent: 'center', marginTop: 20 }]}>
        <Pill
          icon={rule.paused ? 'play' : 'pause'}
          label={rule.paused ? t('Продължи') : t('Спри временно')}
          variant="outline"
          onPress={() => onSave({ paused: !rule.paused })}
        />
        <Pill icon="trash-outline" label={t('Премахни')} variant="outline" textStyle={{ color: colors.danger }} onPress={onDelete} />
      </View>
      <Text style={[s.hint, { textAlign: 'center' }]}>{t('Записаните вече плащания остават.')}</Text>
    </Sheet>
  );
}

// "март", or "март 2027" when the deadline isn't this year
const deadlineLabel = (iso) => {
  const d = new Date(iso);
  const name = monthLower(d.getMonth());
  return d.getFullYear() === new Date().getFullYear() ? name : `${name} ${d.getFullYear()}`;
};

export default function PlansScreen({ onAdd }) {
  const { goals, recurring, expenses, incomes, incomeEntries, wishes, addGoal, updateGoal, removeGoal, contributeGoal, updateRecurring, removeRecurring, showToast, addWish, resolveWish, removeWish } =
    useStore();
  const [wishOpen, setWishOpen] = useState(false);
  const now = new Date();
  // Without earlier months the planned needs budget is the base, not the few expenses logged so far
  const needs = useMemo(() => emergencyNeeds({ expenses, incomes, incomeEntries }), [expenses, incomes, incomeEntries]);
  const openWishes = useMemo(() => wishes.filter((w) => !w.decision), [wishes]);
  const hasEmergency = goals.some((g) => g.kind === 'emergency');
  const [goalEdit, setGoalEdit] = useState(null); // goal | 'new' | null
  const [deposit, setDeposit] = useState(null);
  const [ruleEdit, setRuleEdit] = useState(null);

  const list = useMemo(() => goals.map((g) => ({ g, ...goalProgress(g, expenses) })), [goals, expenses]);
  const firstGoal = list.find((x) => !x.done)?.g;
  const today = now.toDateString();
  const { upcoming, paused, monthlyTotal } = useMemo(
    () => ({
      upcoming: upcomingPayments(recurring, new Date()),
      paused: recurring.filter((r) => r.paused),
      monthlyTotal: recurring.filter((r) => !r.paused).reduce((a, r) => a + r.amount, 0),
    }),
    [recurring, today] // eslint-disable-line react-hooks/exhaustive-deps
  );

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <StatusBar style={currentColorScheme() === 'dark' ? 'light' : 'dark'} />
      <ScrollView contentContainerStyle={{ paddingBottom: 140 }} showsVerticalScrollIndicator={false}>
        {/* The same header as Reports and Charlie's tab: the room gradient with the sheet rising over it */}
        <View style={s.overscroll} />
        <GradientHero tone="room" bottomSpace={52}>
          <Text style={s.title} accessibilityRole="header">{t('Планове')}</Text>
        </GradientHero>
        <View style={s.container}>

        {/* Recurring payments first: they shape every month */}
        <View style={s.sectionHead}>
          <Text style={s.section} accessibilityRole="header">{t('Повтарящи се плащания')}</Text>
          {/* A new expense with "Всеки месец" already on: its first payment and the rule in one step */}
          <Pill small icon="add" label={t('Ново')} variant="soft" onPress={() => onAdd({ repeat: true })} style={{ alignSelf: 'center' }} accessibilityLabel={t('Ново повтарящо се плащане')} />
        </View>
        {monthlyTotal > 0 && <Text style={[s.hint, { marginTop: -8 }]}>{t('Общо {0} на месец', { 0: money(monthlyTotal) })}</Text>}
        {recurring.length === 0 ? (
          <Card style={s.emptyCard}>
            <Ionicons name="repeat" size={30} color={colors.primary} />
            <Text style={s.emptyTitle}>{t('Наем, сметки, абонаменти')}</Text>
            <Text style={s.hintCenter}>{t('Записват се сами всеки месец и влизат в дневния лимит предварително.')}</Text>
            <Pill icon="add" label={t('Добави плащане')} variant="ink" onPress={() => onAdd({ repeat: true })} style={{ alignSelf: 'center' }} />
          </Card>
        ) : (
          <Card style={{ paddingVertical: 4 }}>
            {[...upcoming.map((u) => ({ rule: u.rule, date: u.date })), ...paused.map((r) => ({ rule: r, date: null }))].map(({ rule, date }, i) => {
              const cat = categoryById(rule.categoryId);
              return (
                <Touch key={rule.id} style={[s.ruleRow, i > 0 && s.sep]} onPress={() => setRuleEdit(rule)}>
                  <IconBadge icon={cat?.icon || 'repeat'} color={BUCKETS[cat?.bucket]?.color || colors.muted} size={40} />
                  <View style={{ flex: 1 }}>
                    <Text style={[s.ruleName, rule.paused && { color: colors.muted }]} numberOfLines={1}>
                      {rule.merchant || rule.note || cat?.name}
                    </Text>
                    <Text style={s.hint}>{rule.paused ? t('Спряно') : t('Следващо: {0}', { 0: dayLabel(date.toISOString(), now) })}</Text>
                  </View>
                  <Text style={s.ruleAmount}>{money(rule.amount)}</Text>
                </Touch>
              );
            })}
          </Card>
        )}

        <View style={s.sectionHead}>
          <Text style={s.section} accessibilityRole="header">{t('Цели и касички')}</Text>
          <Pill small icon="add" label={t('Нова')} variant="soft" onPress={() => setGoalEdit('new')} style={{ alignSelf: 'center' }} />
        </View>
        {!hasEmergency && needs > 0 && (
          <Touch onPress={() => setGoalEdit({ preset: { kind: 'emergency' } })}>
            <Card style={s.goalHead}>
              <IconBadge icon="umbrella" color={colors.needs} size={44} />
              <View style={{ flex: 1 }}>
                <Text style={s.goalName}>{t('Създай авариен фонд')}</Text>
                <Text style={s.hint}>{t('{0} месеца нужди ≈ {1}', { 0: EMERGENCY_COVER, 1: money(emergencyTarget(needs)) })}</Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={colors.muted} />
            </Card>
          </Touch>
        )}
        {list.length === 0 ? (
          // A compact row, like the emergency fund above: one big empty state per screen is enough
          <Touch onPress={() => setGoalEdit('new')} accessibilityLabel={t('Създай цел')}>
            <Card style={s.goalHead}>
              <IconBadge icon="flag-outline" color={colors.savings} size={44} />
              <View style={{ flex: 1 }}>
                <Text style={s.goalName}>{t('Спестявай за нещо конкретно')}</Text>
                <Text style={s.hint}>{t('Ваканция, нов телефон, резерв. Заделеното се брои към спестяванията.')}</Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={colors.muted} />
            </Card>
          </Touch>
        ) : (
          list.map(({ g, saved, left, progress, done }) => {
            const perMonth = monthlyNeeded(g, saved, now);
            return (
              <Card key={g.id} style={s.goal}>
                <Touch style={s.goalHead} onPress={() => setGoalEdit(g)} accessibilityHint={t('Редактира целта')}>
                  <IconBadge icon={done ? 'trophy' : g.icon} color={colors.savings} size={44} solid={done} />
                  <View style={{ flex: 1 }}>
                    <Text style={s.goalName}>
                      {g.name}
                      {g.kind === 'fund' ? t('  · касичка') : g.kind === 'emergency' ? `  · ${needs > 0 ? t('{0} мес.', { 0: (saved / needs).toFixed(1).replace('.', decimalSep()) }) : t('резерв')}` : ''}
                    </Text>
                    <Text style={s.hint}>
                      {t('{0} от {1} {2}', { 0: money(saved), 1: money(g.target), 2: g.deadline ? t(' · до {0}', { 0: deadlineLabel(g.deadline) }) : '' })}
                    </Text>
                  </View>
                  <Text style={[s.goalPct, done && { color: colors.savings }]}>{pct(progress)}</Text>
                </Touch>
                <Bar value={progress} color={colors.savings} height={8} label={`${g.name}: ${pct(progress)}`} />
                <Text style={s.hint}>
                    {done ? t('Постигната') : perMonth ? t('≈ {0} на месец до срока', { 0: money(Math.ceil(perMonth)) }) : t('Остават {0}', { 0: money(left) })}
                </Text>
                <View style={s.goalFoot}>
                  {/* Paying the cost out of the goal doesn't count as spending again */}
                  {saved > 0 && (
                    <Pill
                      small
                      icon="card-outline"
                      label={t('Плати от целта')}
                      variant="outline"
                      onPress={() => onAdd({ fromGoalId: g.id, note: g.name })}
                      accessibilityLabel={t('Плати от „{0}“', { 0: g.name })}
                    />
                  )}
                  {!done && <Pill small icon="add" label={t('Задели')} variant="ink" onPress={() => setDeposit(g)} />}
                </View>
              </Card>
            );
          })
        )}

        {/* The 48-hour wishlist */}
        <View style={s.sectionHead}>
          <Text style={s.section} accessibilityRole="header">{t('Желания · 48 часа')}</Text>
          <Pill small icon="add" label={t('Желание')} variant="soft" onPress={() => setWishOpen(true)} style={{ alignSelf: 'center' }} />
        </View>
        {openWishes.length === 0 ? (
          <Appear index={1}>
            <Touch onPress={() => setWishOpen(true)} accessibilityLabel={t('Желание')}>
              <Card style={s.goalHead}>
                <IconBadge icon="hourglass-outline" color={colors.wants} size={44} />
                <View style={{ flex: 1 }}>
                  <Text style={s.goalName}>{t('Искаш нещо скъпо?')}</Text>
                  <Text style={s.hint}>{t('Запиши го и изчакай 2 дни. Ако още го искаш, купуваш.')}</Text>
                </View>
                <Ionicons name="chevron-forward" size={18} color={colors.muted} />
              </Card>
            </Touch>
          </Appear>
        ) : (
          openWishes.map((w, i) => {
            const left = wishHoursLeft(w, now);
            return (
              <Appear key={w.id} index={i + 1}>
                <Card style={{ gap: 12 }}>
                  <View style={s.goalHead}>
                    <IconBadge icon={left ? 'hourglass' : 'checkmark-done'} color={colors.wants} size={44} />
                    <View style={{ flex: 1 }}>
                      <Text style={s.goalName}>{w.name}</Text>
                      <Text style={s.hint}>{left ? t('Още {0} ч. до решението', { 0: left }) : t('Мина 48 часа. Още ли го искаш?')}</Text>
                    </View>
                    <Text style={s.goalPct}>{money(w.amount)}</Text>
                  </View>
                  {left > 0 ? (
                    <Bar value={1 - left / 48} color={colors.wants} height={6} label={t('Изчакани {0} от 48 часа', { 0: 48 - left })} />
                  ) : (
                    <View style={s.chipRow}>
                      <Pill
                        icon="heart-dislike-outline"
                        label={firstGoal ? t('Отказвам се · към „{0}“', { 0: firstGoal.name }) : t('Отказвам се')}
                        variant="ink"
                        onPress={() => resolveWish(w.id, 'skipped', firstGoal)}
                      />
                      <Pill
                        icon="bag-check-outline"
                        label={t('Купувам')}
                        variant="outline"
                        // The wish is marked as bought only when the expense is saved, so "Отказ" keeps it
                        onPress={() => onAdd({ amount: w.amount, merchant: '', note: w.name, categoryId: w.categoryId, wishId: w.id })}
                      />
                    </View>
                  )}
                  {left > 0 && (
                    <Touch hitSlop={8} onPress={() => removeWish(w.id)} style={{ alignSelf: 'flex-start' }}>
                      <Text style={[s.hint, { color: colors.primary, fontWeight: '700' }]}>{t('Премахни')}</Text>
                    </Touch>
                  )}
                </Card>
              </Appear>
            );
          })
        )}
        </View>
      </ScrollView>

      <GoalSheet
        key={`goal-${goalEdit === 'new' ? 'new' : goalEdit?.preset ? 'preset' : goalEdit?.id || 'closed'}`}
        goal={goalEdit && goalEdit !== 'new' && !goalEdit.preset ? goalEdit : null}
        preset={goalEdit?.preset ? { ...goalEdit.preset, name: t('Авариен фонд'), icon: 'umbrella', target: emergencyTarget(needs) } : null}
        needs={needs}
        saved={goalEdit && goalEdit !== 'new' && !goalEdit.preset ? goalProgress(goalEdit, expenses).saved : 0}
        visible={!!goalEdit}
        onClose={() => setGoalEdit(null)}
        onSave={(g) => {
          if (goalEdit === 'new' || goalEdit.preset) addGoal(g);
          else updateGoal(goalEdit.id, g);
          setGoalEdit(null);
        }}
        onDelete={() => {
          removeGoal(goalEdit.id);
          setGoalEdit(null);
          showToast({ text: t('Целта е изтрита. Спестените пари остават в „Спестявания“.'), icon: 'trash-outline' });
        }}
      />
      <WishSheet
        key={`wish-${wishOpen ? 'open' : 'closed'}`}
        visible={wishOpen}
        onClose={() => setWishOpen(false)}
        onSave={(w) => {
          addWish(w);
          setWishOpen(false);
        }}
      />
      <DepositSheet
        key={`deposit-${deposit?.id || 'closed'}`}
        goal={deposit}
        visible={!!deposit}
        saved={deposit ? goalProgress(deposit, expenses).saved : 0}
        onClose={() => setDeposit(null)}
        onSave={(v, opts) => {
          contributeGoal(deposit, v, opts);
          setDeposit(null);
        }}
      />
      <RecurringSheet
        key={`rule-${ruleEdit?.id || 'closed'}`}
        rule={ruleEdit}
        visible={!!ruleEdit}
        onClose={() => setRuleEdit(null)}
        onSave={(patch) => {
          updateRecurring(ruleEdit.id, patch);
          setRuleEdit(null);
        }}
        onDelete={() => {
          removeRecurring(ruleEdit.id);
          setRuleEdit(null);
          showToast({ text: t('Повтарящото се плащане е премахнато. Вече записаните разходи остават.'), icon: 'trash-outline' });
        }}
      />
    </View>
  );
}

const s = themed((c) => ({
  overscroll: { position: 'absolute', top: -1000, left: 0, right: 0, height: 1000, backgroundColor: c.roomFrom },
  container: {
    backgroundColor: c.bg, borderTopLeftRadius: radius.sheet, borderTopRightRadius: radius.sheet,
    marginTop: -32, paddingHorizontal: 16, paddingTop: 12, gap: 12, minHeight: 600,
  },
  title: { color: c.text, fontSize: 26, fontWeight: '800' },
  sectionHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 12 },
  section: { color: c.text, fontSize: 18, fontWeight: '800' },
  emptyCard: { alignItems: 'center', gap: 12, paddingVertical: 24 },
  emptyTitle: { color: c.text, fontSize: 16, fontWeight: '700', textAlign: 'center' },
  hint: { color: c.muted, fontSize: 13, lineHeight: 18 },
  hintCenter: { color: c.muted, fontSize: 14, lineHeight: 19, textAlign: 'center', maxWidth: 320 },
  goal: { gap: 12 },
  goalHead: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  goalName: { color: c.text, fontSize: 16, fontWeight: '700' },
  goalPct: { color: c.text, fontSize: 18, fontWeight: '800' },
  goalFoot: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 8 },
  ruleRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, paddingHorizontal: 2, minHeight: 56 },
  sep: { borderTopWidth: 1, borderColor: c.faint },
  ruleName: { color: c.text, fontSize: 15, fontWeight: '600' },
  ruleAmount: { color: c.text, fontSize: 15, fontWeight: '700' },
  sheetTitle: { color: c.text, fontSize: 18, fontWeight: '800', textAlign: 'center', marginBottom: 8 },
  label: { color: c.muted, fontSize: 13, fontWeight: '700', marginTop: 16, marginBottom: 8 },
  textInput: { backgroundColor: c.card, borderRadius: radius.badge, paddingHorizontal: 16, paddingVertical: 12, fontSize: 16, color: c.text },
  amountRow: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'center', gap: 4, marginVertical: 8 },
  amountInput: { fontSize: 40, fontWeight: '800', color: c.text, minWidth: 80, textAlign: 'center', padding: 0 },
  currency: { fontSize: 24, color: c.muted, fontWeight: '700' },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 },
  iconGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  iconCell: { width: 48, height: 48, borderRadius: radius.field, borderWidth: 1.5, borderColor: 'transparent', backgroundColor: c.card, alignItems: 'center', justifyContent: 'center' },
  deleteBtn: { alignSelf: 'center', marginTop: 20, borderColor: c.faint },
  primaryBtn: { backgroundColor: c.ink, borderRadius: radius.pill, minHeight: 52, alignItems: 'center', justifyContent: 'center' },
  savingsBtn: { backgroundColor: c.savings },
  primaryBtnText: { color: c.onAccent, fontSize: 16, fontWeight: '700' },
  ruleHead: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  dayRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 16 },
  stepBtn: { width: 44, height: 44, borderRadius: 22, backgroundColor: c.card, alignItems: 'center', justifyContent: 'center' },
  dayText: { color: c.text, fontSize: 20, fontWeight: '800', minWidth: 100, textAlign: 'center' },
}));
