import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { View } from 'react-native';
import { useFonts } from 'expo-font';
import * as SplashScreenNative from 'expo-splash-screen';
import { useEffect } from 'react';
import { Figtree_400Regular, Figtree_500Medium, Figtree_600SemiBold, Figtree_700Bold } from '@expo-google-fonts/figtree';
import { Fredoka_500Medium, Fredoka_600SemiBold } from '@expo-google-fonts/fredoka';
import { AddChildChip, BackChip, ChildChip, CoachButton, Screen, TabBar, Toast, TopBar } from './src/components/ui';
import { SignInScreen, SplashScreen } from './src/screens/AuthScreens';
import { CoachModal } from './src/screens/CoachScreen';
import { ReflectScreen } from './src/screens/ReflectScreen';
import { Sheets } from './src/screens/Sheets';
import { TodayScreen } from './src/screens/TodayScreen';
import { WizardScreen } from './src/screens/WizardScreen';
import { YouScreen } from './src/screens/YouScreen';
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

  const supportOpen = s.tab === 'you' && s.youView === 'support';
  const left = supportOpen
    ? <BackChip label={tr('you.title')} onPress={() => s.setYouView('profile')} />
    : s.activeChild
      ? <ChildChip name={s.activeChild.name} onPress={() => s.setSheet('switcher')} />
      : <AddChildChip onPress={() => s.openWizard('create')} />;

  return (
    <>
      <Screen edges={['left', 'right']}>
        <TopBar left={left} right={<CoachButton onPress={s.openCoach} />} />
        <View style={{ flex: 1 }}>
          {s.tab === 'today' ? <TodayScreen s={s} /> : null}
          {s.tab === 'reflect' ? <ReflectScreen s={s} /> : null}
          {s.tab === 'you' ? <YouScreen s={s} /> : null}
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
