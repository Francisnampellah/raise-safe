import { Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MailArt, SignInHeaderArt, SplashArt } from '../components/art';
import { BackChip, FieldLabel, Input, KeyboardView, Logo, PillButton, Screen } from '../components/ui';
import { c, F } from '../theme';
import { useT } from '../i18n';
import type { RaiseSafe } from '../state/useRaiseSafe';

export function SplashScreen() {
  const tr = useT();
  return (
    <View style={{ flex: 1, backgroundColor: c.blue }}>
      <Screen background={c.blue}>
        <View style={{ gap: 18, paddingTop: 72, paddingHorizontal: 28 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <Logo size={64} />
            <Text style={{ fontFamily: F.fre6, fontSize: 24, color: c.yellowSoft }}>Raise Safe</Text>
          </View>
          <Text accessibilityRole="header" style={{ fontFamily: F.fre6, fontSize: 40, lineHeight: 43, color: c.white }}>{tr('splash.tagline')}</Text>
          <Text style={{ fontFamily: F.fig4, fontSize: 17, lineHeight: 25.5, color: c.skyPale }}>{tr('splash.sub')}</Text>
        </View>
        <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, bottom: 0 }}>
          <SplashArt />
        </View>
        <View accessibilityLiveRegion="polite" style={{ position: 'absolute', left: 0, right: 0, bottom: 36, alignItems: 'center', gap: 10 }}>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: c.white }} />
            <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: 'rgba(255,255,255,0.6)' }} />
            <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: 'rgba(255,255,255,0.3)' }} />
          </View>
          <Text style={{ fontFamily: F.fig6, fontSize: 15, color: c.navy }}>{tr('splash.restoring')}</Text>
        </View>
      </Screen>
    </View>
  );
}

export function SignInScreen({ s }: { s: RaiseSafe }) {
  return s.awaitingCode ? <CodeStep s={s} /> : <EmailStep s={s} />;
}

function EmailStep({ s }: { s: RaiseSafe }) {
  const tr = s.tr;
  const insets = useSafeAreaInsets();
  return (
    <View style={{ flex: 1, backgroundColor: c.cream }}>
      <KeyboardView>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ flexGrow: 1 }} bounces={false}>
          <View style={{ height: 250, backgroundColor: c.blue, borderBottomLeftRadius: 40, borderBottomRightRadius: 40, overflow: 'hidden' }}>
            <SignInHeaderArt style={{ position: 'absolute', left: 0, top: 0 }} />
            <View style={{ position: 'absolute', left: 24, top: insets.top + 20, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <Logo size={64} />
              <Text style={{ fontFamily: F.fre6, fontSize: 24, color: c.yellowSoft }}>Raise Safe</Text>
            </View>
          </View>
          <View style={{ gap: 18, paddingTop: 28, paddingHorizontal: 24 }}>
            {s.sessionExpired ? (
              <View accessibilityRole="alert" style={{ paddingVertical: 14, paddingHorizontal: 18, borderRadius: 20, backgroundColor: c.butter }}>
                <Text style={{ fontFamily: F.fig6, fontSize: 15, lineHeight: 21, color: c.navy }}>{tr('signin.expired')}</Text>
              </View>
            ) : null}
            <View style={{ gap: 6 }}>
              <Text accessibilityRole="header" style={{ fontFamily: F.fre6, fontSize: 32, color: c.navy }}>{tr('signin.welcome')}</Text>
              <Text style={{ fontFamily: F.fig4, fontSize: 16, lineHeight: 24, color: c.gray }}>{tr('signin.sub')}</Text>
            </View>
            <View style={{ gap: 14 }}>
              <FieldLabel>{tr('signin.email')}</FieldLabel>
              <Input accessibilityLabel={tr('signin.email')} autoCapitalize="none" autoComplete="email" autoCorrect={false} keyboardType="email-address" onChangeText={s.setEmail} placeholder="you@example.com" value={s.email} invalid={!!s.authError} />
              {s.authError ? <Text accessibilityRole="alert" style={{ fontFamily: F.fig6, fontSize: 15, color: c.red }}>{s.authError}</Text> : null}
              <PillButton label={s.authBusy ? tr('signin.connecting') : tr('signin.send')} kind={s.authBusy ? 'busy' : 'primary'} disabled={s.authBusy} onPress={s.sendCode} />
            </View>
          </View>
          <View style={{ flex: 1 }} />
          <Text style={{ paddingHorizontal: 28, paddingTop: 20, paddingBottom: 28, fontFamily: F.fig4, fontSize: 13, lineHeight: 19.5, color: c.gray, textAlign: 'center' }}>
            {tr('signin.termsPrefix')} <Text style={{ fontFamily: F.fig6, color: c.blue }}>{tr('signin.terms')}</Text> {tr('signin.and')} <Text style={{ fontFamily: F.fig6, color: c.blue }}>{tr('signin.privacy')}</Text>{tr('signin.termsSuffix')}
          </Text>
        </ScrollView>
      </KeyboardView>
    </View>
  );
}

function CodeStep({ s }: { s: RaiseSafe }) {
  const tr = s.tr;
  const canResend = s.resendIn === 0 && !s.authBusy;
  return (
    <Screen>
      <KeyboardView>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ flexGrow: 1, gap: 24, paddingTop: 16, paddingHorizontal: 24, paddingBottom: 32 }}>
          <View style={{ alignSelf: 'flex-start' }}>
            <BackChip label={tr('signin.differentEmail')} onPress={s.useDifferentEmail} />
          </View>
          <MailArt />
          <View style={{ gap: 6 }}>
            <Text accessibilityRole="header" style={{ fontFamily: F.fre6, fontSize: 32, color: c.navy }}>{tr('signin.checkEmail')}</Text>
            <Text style={{ fontFamily: F.fig4, fontSize: 16, lineHeight: 24, color: c.gray }}>
              {tr('signin.sentTo', { email: s.email.trim() })}
            </Text>
          </View>
          <View style={{ gap: 12 }}>
            <FieldLabel>{tr('signin.code')}</FieldLabel>
            <Input
              accessibilityLabel={tr('signin.codeLabel')}
              autoComplete="one-time-code"
              keyboardType="number-pad"
              maxLength={6}
              onChangeText={(v) => s.setCode(v.replace(/\D/g, ''))}
              value={s.code}
              invalid={!!s.authError}
              style={{ minHeight: 64, borderRadius: 20, fontFamily: F.fig7, fontSize: 30, letterSpacing: 13.5, textAlign: 'center', paddingHorizontal: 20 }}
            />
            {s.authError ? <Text accessibilityRole="alert" style={{ fontFamily: F.fig6, fontSize: 15, color: c.red }}>{s.authError}</Text> : null}
            <PillButton label={s.authBusy ? tr('signin.connecting') : tr('signin.verify')} kind={s.authBusy ? 'busy' : 'primary'} disabled={s.authBusy || s.code.length < 6} onPress={s.verifyCode} style={{ marginTop: 6 }} />
          </View>
          <View style={{ flex: 1 }} />
          <View style={{ flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 6 }}>
            <Text style={{ fontFamily: F.fig4, fontSize: 15, color: c.gray }}>{tr('signin.didntGet')}</Text>
            <Pressable accessibilityRole="button" disabled={!canResend} onPress={s.sendCode} style={{ height: 44, paddingHorizontal: 4, justifyContent: 'center' }}>
              <Text style={{ fontFamily: F.fig7, fontSize: 15, color: canResend ? c.blue : c.gray }}>
                {canResend ? tr('signin.resend') : tr('signin.resendIn', { time: `0:${String(s.resendIn).padStart(2, '0')}` })}
              </Text>
            </Pressable>
          </View>
        </ScrollView>
      </KeyboardView>
    </Screen>
  );
}