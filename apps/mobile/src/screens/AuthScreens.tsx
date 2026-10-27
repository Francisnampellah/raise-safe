import { Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MailArt, SignInHeaderArt, SplashArt } from '../components/art';
import { BackChip, FieldLabel, Input, KeyboardView, Logo, PillButton, Screen } from '../components/ui';
import { c, F } from '../theme';
import type { RaiseSafe } from '../state/useRaiseSafe';

export function SplashScreen() {
  return (
    <View style={{ flex: 1, backgroundColor: c.blue }}>
      <Screen background={c.blue}>
        <View style={{ gap: 18, paddingTop: 72, paddingHorizontal: 28 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <Logo size={64} />
            <Text style={{ fontFamily: F.fre6, fontSize: 24, color: c.yellowSoft }}>Raise Safe</Text>
          </View>
          <Text accessibilityRole="header" style={{ fontFamily: F.fre6, fontSize: 40, lineHeight: 43, color: c.white }}>Parenting support that remembers your child.</Text>
          <Text style={{ fontFamily: F.fig4, fontSize: 17, lineHeight: 25.5, color: c.skyPale }}>A gentle coach for everyday moments. Not a diagnostic or monitoring tool.</Text>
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
          <Text style={{ fontFamily: F.fig6, fontSize: 15, color: c.navy }}>Restoring your secure session…</Text>
        </View>
      </Screen>
    </View>
  );
}

export function SignInScreen({ s }: { s: RaiseSafe }) {
  return s.awaitingCode ? <CodeStep s={s} /> : <EmailStep s={s} />;
}

function EmailStep({ s }: { s: RaiseSafe }) {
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
                <Text style={{ fontFamily: F.fig6, fontSize: 15, lineHeight: 21, color: c.navy }}>Your session has expired. Please sign in again.</Text>
              </View>
            ) : null}
            <View style={{ gap: 6 }}>
              <Text accessibilityRole="header" style={{ fontFamily: F.fre6, fontSize: 32, color: c.navy }}>Welcome back</Text>
              <Text style={{ fontFamily: F.fig4, fontSize: 16, lineHeight: 24, color: c.gray }}>No password needed — we’ll email you a six-digit code.</Text>
            </View>
            <View style={{ gap: 14 }}>
              <FieldLabel>Email address</FieldLabel>
              <Input accessibilityLabel="Email address" autoCapitalize="none" autoComplete="email" autoCorrect={false} keyboardType="email-address" onChangeText={s.setEmail} placeholder="you@example.com" value={s.email} invalid={!!s.authError} />
              {s.authError ? <Text accessibilityRole="alert" style={{ fontFamily: F.fig6, fontSize: 15, color: c.red }}>{s.authError}</Text> : null}
              <PillButton label={s.authBusy ? 'Connecting…' : 'Email me a sign-in code'} kind={s.authBusy ? 'busy' : 'primary'} disabled={s.authBusy} onPress={s.sendCode} />
            </View>
          </View>
          <View style={{ flex: 1 }} />
          <Text style={{ paddingHorizontal: 28, paddingTop: 20, paddingBottom: 28, fontFamily: F.fig4, fontSize: 13, lineHeight: 19.5, color: c.gray, textAlign: 'center' }}>
            By continuing you agree to the <Text style={{ fontFamily: F.fig6, color: c.blue }}>Terms</Text> and <Text style={{ fontFamily: F.fig6, color: c.blue }}>Privacy Policy</Text>. Coaching only — not diagnosis, monitoring or crisis care.
          </Text>
        </ScrollView>
      </KeyboardView>
    </View>
  );
}

function CodeStep({ s }: { s: RaiseSafe }) {
  const canResend = s.resendIn === 0 && !s.authBusy;
  return (
    <Screen>
      <KeyboardView>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ flexGrow: 1, gap: 24, paddingTop: 16, paddingHorizontal: 24, paddingBottom: 32 }}>
          <View style={{ alignSelf: 'flex-start' }}>
            <BackChip label="Different email" onPress={s.useDifferentEmail} />
          </View>
          <MailArt />
          <View style={{ gap: 6 }}>
            <Text accessibilityRole="header" style={{ fontFamily: F.fre6, fontSize: 32, color: c.navy }}>Check your email</Text>
            <Text style={{ fontFamily: F.fig4, fontSize: 16, lineHeight: 24, color: c.gray }}>
              We sent a code to <Text style={{ fontFamily: F.fig7, color: c.navy }}>{s.email.trim()}</Text>. It expires in 10 minutes.
            </Text>
          </View>
          <View style={{ gap: 12 }}>
            <FieldLabel>Six-digit code</FieldLabel>
            <Input
              accessibilityLabel="Six-digit sign-in code"
              autoComplete="one-time-code"
              keyboardType="number-pad"
              maxLength={6}
              onChangeText={(v) => s.setCode(v.replace(/\D/g, ''))}
              value={s.code}
              invalid={!!s.authError}
              style={{ minHeight: 64, borderRadius: 20, fontFamily: F.fig7, fontSize: 30, letterSpacing: 13.5, textAlign: 'center', paddingHorizontal: 20 }}
            />
            {s.authError ? <Text accessibilityRole="alert" style={{ fontFamily: F.fig6, fontSize: 15, color: c.red }}>{s.authError}</Text> : null}
            <PillButton label={s.authBusy ? 'Connecting…' : 'Verify code'} kind={s.authBusy ? 'busy' : 'primary'} disabled={s.authBusy || s.code.length < 6} onPress={s.verifyCode} style={{ marginTop: 6 }} />
          </View>
          <View style={{ flex: 1 }} />
          <View style={{ flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 6 }}>
            <Text style={{ fontFamily: F.fig4, fontSize: 15, color: c.gray }}>Didn’t get it?</Text>
            <Pressable accessibilityRole="button" disabled={!canResend} onPress={s.sendCode} style={{ height: 44, paddingHorizontal: 4, justifyContent: 'center' }}>
              <Text style={{ fontFamily: F.fig7, fontSize: 15, color: canResend ? c.blue : c.gray }}>
                {canResend ? 'Resend code' : `Resend in 0:${String(s.resendIn).padStart(2, '0')}`}
              </Text>
            </Pressable>
          </View>
        </ScrollView>
      </KeyboardView>
    </Screen>
  );
}
