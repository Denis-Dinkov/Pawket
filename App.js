import React, { Activity, memo, startTransition, useCallback, useEffect, useRef, useState } from 'react';
import { View, Modal, ActivityIndicator, Alert, Animated, Appearance, AppState, Platform, StatusBar as RNStatusBar, StyleSheet, useColorScheme } from 'react-native';
import { Text } from './src/components/ui/AppText';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useFonts } from 'expo-font';
import { Onest_400Regular, Onest_500Medium, Onest_600SemiBold, Onest_700Bold, Onest_800ExtraBold } from '@expo-google-fonts/onest';
import { StoreProvider, useStore, useToast } from './src/store';
import { colors, shadow, radius, applyScheme, money } from './src/theme';
import { stageFor, dayKey } from './src/pet/logic';
import { sameDay } from './src/format';
import HomeScreen from './src/screens/HomeScreen';
import StatsScreen from './src/screens/StatsScreen';
import PlansScreen from './src/screens/PlansScreen';
import PetScreen from './src/screens/PetScreen';
import AddScreen from './src/screens/AddScreen';
import SettingsScreen from './src/screens/SettingsScreen';
import ChatScreen from './src/screens/ChatScreen';
import OnboardingScreen from './src/screens/OnboardingScreen';
import PetEventModal from './src/components/PetEventModal';
import Toast from './src/components/Toast';
import FlyingAmount from './src/components/FlyingAmount';
import PawBurst from './src/components/PawBurst';
import { motionReduced, SPRING } from './src/motion';
import useIncomingAdd from './src/hooks/useIncomingAdd';
import useWidgetSync from './src/widget/useWidgetSync';
import PetSnapshots from './src/widget/PetSnapshots';
import { outfitOf } from './src/pet/outfit';
import { speciesOf } from './src/pet/species';
import Touch from './src/components/ui/Touch';
import { useOnTop } from './src/components/ui/Sheet';
import { syncReminders, listenToReminders, notifySavingsEaten, ACTION_NO_SPEND } from './src/reminders';
import { monthOverview, dailyLimit } from './src/budget';
import { pendingSpend } from './src/plans';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { syncLiveActivity } from './src/widget/liveActivity';
import { themed } from './src/themed';
import { t, getLang } from './src/i18n';
import useTopColor from './src/hooks/useTopColor';

// Widget and Dynamic Island updates wait until the flying amount after saving (~1.3 s) is done
const SYNC_DELAY = 1500;
// The day the "eating your savings" alert was last shown
const SAVINGS_ALERT_KEY = 'pawket:savingsAlert';

// Memoized: switching tabs re-renders Main, and without memo every opened screen re-rendered with it
// (all their budget and pet calculations), which stalled the switch for 3-6 frames
const SCREENS = { home: memo(HomeScreen), stats: memo(StatsScreen), plans: memo(PlansScreen), pet: memo(PetScreen) };
const TAB_KEYS = Object.keys(SCREENS);
// The other tabs are built in the background this long after start, so a first visit only reveals them
const PREWARM_DELAY = 1200;

const TABS = [
  { key: 'home', icon: 'home', get label() { return t('Начало'); } },
  { key: 'stats', icon: 'stats-chart', get label() { return t('Отчети'); } },
  null, // the "+" button sits in the middle
  { key: 'plans', icon: 'flag', get label() { return t('Планове'); } },
  { key: 'pet', icon: 'paw', get label() { return t('Чарли'); } },
];

// iOS shows these pages as sheets that start below the status bar; on Android and in the installed web app
// a modal covers the whole screen, so its content is pushed below the status bar here
function ModalFrame({ children }) {
  const insets = useSafeAreaInsets();
  useTopColor(colors.bg);
  if (Platform.OS === 'ios') return children;
  const top = Platform.OS === 'android' ? RNStatusBar.currentHeight || 24 : insets.top;
  return <View style={{ flex: 1, paddingTop: top, backgroundColor: colors.bg }}>{children}</View>;
}

// Only this re-renders when a toast comes and goes, not the whole screen behind it
function ToastLayer() {
  const { toast, dismissToast } = useToast();
  return (
    <>
      {/* Goals and missions done: paws burst out */}
      <PawBurst id={toast?.celebrate ? toast.id : null} />
      <Toast toast={toast} onDismiss={dismissToast} />
    </>
  );
}

// The tab icon gives a small hop when its tab becomes active
function TabIcon({ name, active }) {
  const hop = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    if (!active || motionReduced()) return;
    hop.setValue(0.88);
    Animated.spring(hop, { toValue: 1, useNativeDriver: true, ...SPRING.snappy }).start();
  }, [active, hop]);
  return (
    <Animated.View style={{ transform: [{ scale: hop }] }}>
      <Ionicons name={active ? name : `${name}-outline`} size={23} color={active ? colors.primary : colors.muted} />
    </Animated.View>
  );
}

function TabBar({ tab, onTab, onAdd, petName }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[s.tabBar, { paddingBottom: Math.max(insets.bottom, 10) }]} accessibilityRole="tablist">
      {TABS.map((item) =>
        !item ? (
          <Touch key="add" haptic="medium" onPress={onAdd} style={s.fab} accessibilityLabel={t('Нов разход или доход')}>
            <Ionicons name="add" size={30} color={colors.onAccent} />
          </Touch>
        ) : (
          <Touch
            key={item.key}
            haptic="select"
            style={s.tab}
            onPress={() => onTab(item.key)}
            accessibilityRole="tab"
            accessibilityState={{ selected: tab === item.key }}
          >
            <TabIcon name={item.icon} active={tab === item.key} />
            <Text style={[s.tabText, tab === item.key && s.tabActive]} numberOfLines={1} maxFontSizeMultiplier={1.2}>
              {item.key === 'pet' ? petName : item.label}
            </Text>
          </Touch>
        )
      )}
    </View>
  );
}

function Main() {
  const { ready, loadFailed, retryLoad, startFresh, pet, expenses, incomes, incomeEntries, recurring, categories, settings, session, pendingEvent, dismissEvent, checkInNoSpend, endSession, showToast } =
    useStore();
  // The font ships in the bundle; if loading fails, the app falls back to the system font
  const [fontsLoaded, fontError] = useFonts({ Onest_400Regular, Onest_500Medium, Onest_600SemiBold, Onest_700Bold, Onest_800ExtraBold });
  const now = new Date();
  // Every tab starts with the room header; onboarding with the chestnut one
  useTopColor(pet ? colors.roomFrom : colors.heroFrom);
  const [tab, setTabState] = useState('home');
  // Tabs opened once stay mounted (hidden), so switching back is instant and keeps the scroll position
  const [visited, setVisited] = useState(['home']);
  const setTab = useCallback((key) => {
    setTabState(key);
    setVisited((v) => (v.includes(key) ? v : [...v, key]));
  }, []);
  // Builds the tabs not opened yet while hidden, at low priority, once the start has settled:
  // building a whole screen at the moment of the tap was what made a first visit stutter
  useEffect(() => {
    if (!ready || !pet) return undefined;
    const timer = setTimeout(() => startTransition(() => setVisited(TAB_KEYS)), PREWARM_DELAY);
    return () => clearTimeout(timer);
  }, [ready, !!pet]); // eslint-disable-line react-hooks/exhaustive-deps
  // null = closed; otherwise the prefill for "New expense" ({ edit } edits an expense)
  const [adding, setAdding] = useState(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  // What to open after Settings has closed (see onDismiss below)
  const afterSettings = useRef(null);
  // The amount that flies up after saving
  const [flying, setFlying] = useState(null);
  const clearFlying = useCallback(() => setFlying(null), []);
  const [period, setPeriod] = useState({ year: now.getFullYear(), month: now.getMonth() });
  const onMonthChange = useCallback((year, month) => setPeriod({ year, month }), []);
  const openSettings = useCallback(() => setSettingsOpen(true), []);
  // "Advice with <the dog>": the chat about the user's budget
  const [chatOpen, setChatOpen] = useState(false);
  const openChat = useCallback(() => setChatOpen(true), []);

  // The Apple Pay automation, the widget "+" and the quick action all open "New expense"
  // The Dynamic Island's "Stop": a no-spend day is a whole day's effort, so it asks first
  // A cold start from the link can arrive before the saved data is loaded, so it waits for it
  const sessionRef = useRef(session);
  sessionRef.current = session;
  const endWaiting = useRef(false);
  const onSessionEnd = useCallback(() => {
    if (!sessionRef.current) {
      endWaiting.current = true;
      return;
    }
    endWaiting.current = false;
    Alert.alert(t('Да спра ли деня без разходи?'), t('Ще загубиш наградата за днес.'), [
      { text: t('Продължавам'), style: 'cancel' },
      { text: t('Спри'), style: 'destructive', onPress: endSession },
    ]);
  }, [endSession]);
  // The "pick a category" Live Activity opens that payment for editing. The payment may still be waiting in the
  // App Group (the store imports it when the app comes to the front), so the id waits until the expense is there
  const [reviewId, setReviewId] = useState(null);
  useIncomingAdd(setAdding, onSessionEnd, setReviewId);
  useEffect(() => {
    if (!ready || !reviewId) return;
    const expense = expenses.find((e) => e.paymentId === reviewId || e.id === reviewId);
    if (!expense) return;
    setReviewId(null);
    setAdding({ edit: expense });
  }, [ready, reviewId, expenses]);
  useEffect(() => {
    if (ready && endWaiting.current) {
      endWaiting.current = false;
      if (session) onSessionEnd();
    }
  }, [ready, session, onSessionEnd]);
  const refreshWidget = useWidgetSync({ ready, expenses, incomes, incomeEntries, recurring, categories, pet, savingsAmount: settings.savingsAmount });
  // New dog pictures (stage or outfit changed): refresh the widget and the Dynamic Island with them
  const [snapshotTick, setSnapshotTick] = useState(0);
  const onSnapshots = useCallback(() => {
    refreshWidget();
    setSnapshotTick((n) => n + 1);
  }, [refreshWidget]);
  const outfit = outfitOf(pet);

  // The evening reminder: rescheduled after every entry, skipping today once something is recorded
  const activeToday = !!pet && (pet.lastActiveDay === dayKey(new Date()) || expenses.some((e) => e.source !== 'recurring' && sameDay(e.date, new Date())));
  useEffect(() => {
    if (!ready || !pet) return;
    syncReminders({ ...settings.reminder, petName: pet.name, activeToday });
  }, [ready, pet?.name, pet?.lastFedAt, activeToday, settings.reminder]);
  // Coming back to the app counts too: a payment day or the last days of the month may have begun,
  // so returning (even with nothing changed) starts the activity they need
  const [activeTick, setActiveTick] = useState(0);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (st) => st === 'active' && setActiveTick((n) => n + 1));
    return () => sub.remove();
  }, []);
  // Dynamic Island: only while something is happening (a session, a payment due, the month's last days).
  // Refreshed (with a short delay) after every change and when the app comes back
  useEffect(() => {
    if (!ready || !pet) return undefined;
    const timer = setTimeout(
      () => syncLiveActivity({ enabled: settings.liveActivity !== false, data: { expenses, incomes, incomeEntries, recurring, pet, session } }),
      SYNC_DELAY
    );
    return () => clearTimeout(timer);
  }, [ready, pet, expenses, incomes, incomeEntries, recurring, session, settings.liveActivity, settings.savingsAmount, snapshotTick, activeTick]);

  // The first time a day's spending eats into the savings (the 20% the daily limit keeps), say so right away:
  // a notification, or a toast when notifications aren't allowed. Once a day; the Dynamic Island keeps the amount current.
  useEffect(() => {
    if (!ready || !pet || settings.savingsAlert === false) return undefined;
    const timer = setTimeout(async () => {
      const at = new Date();
      const ov = monthOverview({ expenses, incomes, incomeEntries, year: at.getFullYear(), month: at.getMonth(), now: at });
      const daily = dailyLimit(ov, at, pendingSpend(recurring, at));
      if (!daily || daily.eatenToday <= 0) return;
      const today = at.toDateString();
      try {
        if ((await AsyncStorage.getItem(SAVINGS_ALERT_KEY)) === today) return;
        await AsyncStorage.setItem(SAVINGS_ALERT_KEY, today);
      } catch {
        // without storage it may repeat, which is better than staying silent
      }
      const shown = await notifySavingsEaten({ petName: pet.name, eaten: daily.eatenSavings, reserve: daily.reserve });
      if (!shown) {
        showToast({ text: t('Ядеш от спестяванията: {0} от {1}', { 0: money(daily.eatenSavings), 1: money(daily.reserve) }), icon: 'alert-circle' });
      }
    }, SYNC_DELAY);
    return () => clearTimeout(timer);
  }, [ready, expenses, incomes, incomeEntries, recurring, settings.savingsAlert, settings.savingsAmount]); // eslint-disable-line react-hooks/exhaustive-deps

  const onReminder = useCallback(
    (action) => (action === ACTION_NO_SPEND ? checkInNoSpend() : setAdding({ source: 'manual' })),
    [checkInNoSpend]
  );
  useEffect(() => (ready && pet ? listenToReminders(onReminder) : undefined), [ready, !!pet]);

  // Opened from a sheet ("Edit"), the Add page slides up on top of it, as from the "+"; the sheet waits underneath
  const addOnTop = useOnTop(!!adding, (on) => (
    <Modal visible={!!adding} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setAdding(null)} onDismiss={on.onDismiss}>
      <ModalFrame>
      <AddScreen
        prefill={adding || {}}
        onDone={(expense) => {
          setAdding(null);
          // Show the month of the new expense
          if (expense) {
            const d = new Date(expense.date);
            setPeriod({ year: d.getFullYear(), month: d.getMonth() });
            const income = expense.type === 'income';
            setFlying({ id: Date.now(), income, text: `${income ? '+' : '−'}${money(expense.amount)}` });
          }
        }}
      />
      </ModalFrame>
    </Modal>
  ));

  const loading = (
    <View style={[s.root, { justifyContent: 'center' }]}>
      <ActivityIndicator color={colors.primary} />
    </View>
  );
  if (!fontsLoaded && !fontError) return loading;
  // The saved data couldn't be read: say so instead of showing an empty app that would overwrite it
  if (loadFailed) {
    const confirmFresh = () =>
      Alert.alert(t('Да започна ли отначало?'), t('Записаните досега данни няма да се виждат в приложението.'), [
        { text: t('Отказ'), style: 'cancel' },
        { text: t('Започни отначало'), style: 'destructive', onPress: startFresh },
      ]);
    return (
      <View style={[s.root, s.failed]}>
        <Ionicons name="cloud-offline-outline" size={40} color={colors.muted} />
        <Text style={s.failedTitle}>{t('Данните не се заредиха')}</Text>
        <Text style={s.failedText}>{t('Нищо не е изтрито. Опитай пак или затвори и отвори Pawket.')}</Text>
        <Touch style={s.failedBtn} onPress={retryLoad}>
          <Text style={s.failedBtnText}>{t('Опитай пак')}</Text>
        </Touch>
        <Touch onPress={confirmFresh} hitSlop={10} style={{ minHeight: 44, justifyContent: 'center' }}>
          <Text style={s.failedLink}>{t('Започни отначало')}</Text>
        </Touch>
      </View>
    );
  }

  if (!ready) return loading;

  if (!pet) return <OnboardingScreen />;

  return (
    <View style={s.root}>
      {/* Hidden tabs keep their state but run no effects (timers, animations) and render at low priority */}
      {visited.map((key) => {
        const Screen = SCREENS[key];
        return (
          <Activity key={key} mode={key === tab ? 'visible' : 'hidden'}>
            <View style={StyleSheet.absoluteFill}>
              <Screen
                {...period}
                onMonthChange={onMonthChange}
                onOpenSettings={openSettings}
                onOpenChat={openChat}
                onAdd={setAdding}
                onTab={setTab}
              />
            </View>
          </Activity>
        );
      })}
      <TabBar tab={tab} onTab={setTab} onAdd={() => setAdding({})} petName={pet.name} />
      <FlyingAmount item={flying} onDone={clearFlying} />
      <ToastLayer />

      {addOnTop.atRoot && addOnTop.element}

      <Modal
        visible={settingsOpen}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => setSettingsOpen(false)}
        // "Try it" opens Add only once Settings has really gone (iOS can't present two at once)
        onDismiss={() => {
          const next = afterSettings.current;
          afterSettings.current = null;
          if (next) setAdding(next);
        }}
      >
        <ModalFrame>
        <SettingsScreen
          onClose={() => setSettingsOpen(false)}
          onTryApplePay={(prefill) => {
            afterSettings.current = prefill;
            setSettingsOpen(false);
          }}
        />
        </ModalFrame>
      </Modal>

      <Modal visible={chatOpen} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setChatOpen(false)}>
        <ModalFrame>
        <ChatScreen onClose={() => setChatOpen(false)} />
        </ModalFrame>
      </Modal>

      <PetEventModal event={pendingEvent} pet={pet} stage={stageFor(pet.xp).stage} onClose={dismissEvent} />
      <PetSnapshots species={speciesOf(pet)} stageKey={stageFor(pet.xp).stage.key} head={outfit.head} neck={outfit.neck} onDone={onSnapshots} />
    </View>
  );
}

/**
 * Light / dark: follows the system unless Settings pick one. The palette is swapped before the
 * children render, and Main is remounted so every screen picks up the new colors.
 */
function Themed() {
  const { settings } = useStore();
  const system = useColorScheme();
  const pref = settings?.theme || 'system';
  const scheme = pref === 'system' ? (system === 'dark' ? 'dark' : 'light') : pref;
  applyScheme(scheme);
  // The language is set by the store (before any text is made); a change remounts Main like the palette
  const lang = getLang();

  // Native parts (alerts, keyboard, page sheets) follow the same choice
  useEffect(() => {
    try {
      Appearance.setColorScheme?.(pref === 'system' ? 'unspecified' : pref);
    } catch {
      // older platforms: native parts follow the system
    }
  }, [pref]);

  return <Main key={`${scheme}-${lang}`} />;
}

export default function App() {
  return (
    <SafeAreaProvider>
      <StoreProvider>
        <Themed />
      </StoreProvider>
    </SafeAreaProvider>
  );
}

const s = themed((c) => ({
  root: { flex: 1, backgroundColor: c.bg },
  failed: { alignItems: 'center', justifyContent: 'center', padding: 32, gap: 12 },
  failedTitle: { color: c.text, fontSize: 20, fontWeight: '800', textAlign: 'center' },
  failedText: { color: c.muted, fontSize: 15, lineHeight: 21, textAlign: 'center' },
  failedBtn: { backgroundColor: c.ink, borderRadius: radius.pill, minHeight: 52, paddingHorizontal: 28, alignItems: 'center', justifyContent: 'center', marginTop: 8 },
  failedBtnText: { color: c.onAccent, fontSize: 16, fontWeight: '700' },
  failedLink: { color: c.muted, fontSize: 14, fontWeight: '600' },
  tabBar: {
    position: 'absolute', left: 0, right: 0, bottom: 0,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-around',
    backgroundColor: c.card, borderTopLeftRadius: 28, borderTopRightRadius: 28, paddingTop: 8,
    ...shadow, shadowOffset: { width: 0, height: -6 },
  },
  tab: { flex: 1, alignItems: 'center', gap: 3, paddingVertical: 4, minHeight: 48, justifyContent: 'center' },
  tabText: { color: c.muted, fontSize: 11, fontWeight: '600' },
  tabActive: { color: c.primary, fontWeight: '700' },
  fab: {
    width: 58, height: 58, borderRadius: radius.tile, marginTop: -28, alignItems: 'center', justifyContent: 'center',
    backgroundColor: c.primary, borderWidth: 4, borderColor: c.card,
    shadowColor: c.primary, shadowOpacity: 0.4, shadowRadius: 12, shadowOffset: { width: 0, height: 6 }, elevation: 8,
  },
}));
