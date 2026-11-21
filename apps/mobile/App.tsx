import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { BackHandler, Platform, View } from 'react-native';
import { useFonts } from 'expo-font';
import * as SplashScreenNative from 'expo-splash-screen';
import { useEffect } from 'react';
import { Figtree_400Regular, Figtree_500Medium, Figtree_600SemiBold, Figtree_700Bold } from '@expo-google-fonts/figtree';
import { Fredoka_500Medium, Fredoka_600SemiBold } from '@expo-google-fonts/fredoka';
import { AddChildChip, BackChip, ChildChip, CoachButton, Screen, TabBar, Toast, TopBar } from './src/components/ui';
import { SignInScreen, SplashScreen } from './src/screens/AuthScreens';
import { CoachModal } from './src/screens/CoachScreen';
import { GrowthScreen, PlanScreen } from './src/screens/PlanScreen';
import { ProfileScreen } from './src/screens/ProfileScreen';
import { Sheets } from './src/screens/Sheets';
import { StudyScreen } from './src/screens/StudyScreen';
import { TodayScreen } from './src/screens/TodayScreen';
import { WizardScreen } from './src/screens/WizardScreen';
import { c } from './src/theme';
import { LanguageProvider } from './src/i18n';
import { useRaiseSafe, type RaiseSafe } from './src/state/useRaiseSafe';

// Keep the native splash (the Raise Safe logo on blue) up until fonts are ready, then hand over to the in-app splash.
void SplashScreenNative.preventAutoHideAsync();

function AppFrame({ s }: { s: RaiseSafe }) {
  const tr = s.tr;

  if (s.restoring) {
    return (<><SplashScreen /><StatusBar style="light" /></>);
  }

  if (!s.token) {
    return (<><SignInScreen s={s} /><StatusBar style={s.awaitingCode ? 'dark' : 'light'} /></>);
  }

  if (s.wizardMode) {
    return (<><WizardScreen s={s} /><Sheets s={s} /><StatusBar style="light" /></>);
  }

  // One back pattern everywhere: a chip in the top bar that names where it goes.
  const planDetailOpen = s.tab === 'plan' && s.planView === 'plan' && !!s.planDetailKey && s.planHistory.some((entry) => entry.dateKey === s.planDetailKey);
  const back = s.tab === 'profile' && s.youView === 'support'
    ? { label: tr('profile.title'), onPress: () => s.setYouView('profile') }
    : s.tab === 'profile' && s.kidsDetailOpen
      ? { label: tr('profile.title'), onPress: s.closeKidsDetail }
      : planDetailOpen
        ? { label: tr('plan.list'), onPress: s.closePlanDetail }
        : null;
  const left = back
    ? <BackChip label={back.label} onPress={back.onPress} />
    : s.activeChild
      ? <ChildChip name={s.activeChild.name} onPress={() => s.setSheet('switcher')} />
      : <AddChildChip onPress={() => s.openWizard('create')} />;

  return (
    <>
      <Screen edges={['left', 'right']}>
        <TopBar left={left} right={<CoachButton onPress={s.openCoach} />} />
        <View style={{ flex: 1 }}>
          {s.tab === 'today' ? <TodayScreen s={s} /> : null}
          {s.tab === 'plan' ? <PlanScreen s={s} /> : null}
          {s.tab === 'growth' ? <GrowthScreen s={s} /> : null}
          {s.tab === 'study' ? <StudyScreen s={s} /> : null}
          {s.tab === 'profile' ? <ProfileScreen s={s} /> : null}
        </View>
        <TabBar tab={s.tab} onChange={s.goTab} />
        <Toast message={s.toast} onDone={s.dismissToast} />
      </Screen>
      {s.coachOpen ? <CoachModal s={s} /> : <Sheets s={s} />}
      <StatusBar style="light" />
    </>
  );
}

function Root() {
  const [fontsLoaded, fontError] = useFonts({
    Figtree_400Regular, Figtree_500Medium, Figtree_600SemiBold, Figtree_700Bold,
    Fredoka_500Medium, Fredoka_600SemiBold,
  });
  const s = useRaiseSafe();

  // Android hardware back: step out of the current sub-view first, and only leave the app from Today.
  const goBack = s.goBack;
  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => (s.token ? goBack() : false));
    return () => sub.remove();
  });

  useEffect(() => {
    if (fontsLoaded || fontError) SplashScreenNative.hide();
  }, [fontsLoaded, fontError]);

  if (!fontsLoaded && !fontError) return <View style={{ flex: 1, backgroundColor: c.blue }} />;

  return (
    <LanguageProvider language={s.language}>
      <AppFrame s={s} />
    </LanguageProvider>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <Root />
    </SafeAreaProvider>
  );
}
