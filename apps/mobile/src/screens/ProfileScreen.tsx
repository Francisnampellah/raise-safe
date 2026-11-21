import { Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { HumanArt, LockArt } from '../components/art';
import { FieldLabel, KeyboardView, OptionPill, PillButton, UrgentLink } from '../components/ui';
import { c, F, shadow } from '../theme';
import type { RaiseSafe } from '../state/useRaiseSafe';
import { ChildDetail, FamilySection } from './KidsScreen';

const card = [{ borderRadius: 28, backgroundColor: c.white }, shadow.card];
const h2 = { fontFamily: F.fre6, fontSize: 20, color: c.navy } as const;

function Row({ label, danger, last, onPress }: { label: string; danger?: boolean; last?: boolean; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', minHeight: 56, borderBottomWidth: last ? 0 : 1, borderBottomColor: c.line }}>
      <Text style={{ fontFamily: danger ? F.fig7 : F.fig6, fontSize: 16, color: danger ? c.red : c.navy }}>{label}</Text>
      <Text style={{ color: danger ? c.red : c.gray, fontSize: 18 }}>›</Text>
    </Pressable>
  );
}

function Profile({ s }: { s: RaiseSafe }) {
  const tr = s.tr;
  return (
    <ScrollView contentContainerStyle={{ paddingBottom: 16 }}>
      <View style={{ gap: 2, paddingTop: 14, paddingHorizontal: 24, paddingBottom: 16 }}>
        <Text accessibilityRole="header" style={{ fontFamily: F.fre6, fontSize: 32, color: c.navy }}>{tr('profile.title')}</Text>
        <Text style={{ fontFamily: F.fig4, fontSize: 15, color: c.gray }}>{s.parentEmail}</Text>
      </View>
      <View style={{ gap: 16, paddingHorizontal: 16 }}>
        <FamilySection s={s} />
        <View style={[...card, { gap: 12, padding: 20 }]}>
          <Text accessibilityRole="header" style={h2}>{tr('notify.title')}</Text>
          <Text style={{ fontFamily: F.fig4, fontSize: 15, lineHeight: 22.5, color: c.navy }}>{tr('notify.sub')}</Text>
          {s.notify ? (
            <>
              <Text style={{ fontFamily: F.fig7, fontSize: 13, color: c.brown }}>{tr('notify.rhythm')}</Text>
              <View accessibilityLabel={tr('notify.rhythm')} style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                {(['normal', 'light', 'off'] as const).map((rhythm) => (
                  <OptionPill key={rhythm} role="radio" label={tr(`notify.${rhythm}`)} selected={s.notify!.rhythm === rhythm} disabled={s.notifyBusy} onPress={() => void s.saveRhythm(rhythm)} />
                ))}
              </View>
              {s.notify.pushRegistered
                ? <Text style={{ fontFamily: F.fig4, fontSize: 14, lineHeight: 20, color: c.gray }}>{tr('notify.isOn')}</Text>
                : <PillButton label={tr('notify.enable')} kind="navy" height={48} fontSize={15} align="flex-start" disabled={s.notifyBusy} onPress={() => void s.enablePush()} />}
            </>
          ) : null}
        </View>
        <Pressable accessibilityRole="button" onPress={s.openSupport} style={{ minHeight: 150, gap: 6, padding: 22, borderRadius: 32, backgroundColor: c.butter, overflow: 'hidden' }}>
          <HumanArt />
          <Text style={{ fontFamily: F.fre6, fontSize: 22, color: c.navy }}>{tr('you.talkHuman')}</Text>
          <Text style={{ maxWidth: 190, fontFamily: F.fig4, fontSize: 14, lineHeight: 19.6, color: c.body }}>{tr('you.talkHumanSub')}</Text>
          <View style={{ flex: 1, minHeight: 12 }} />
          <View style={{ alignSelf: 'flex-start', height: 44, paddingHorizontal: 18, borderRadius: 999, justifyContent: 'center', backgroundColor: c.navy }}>
            <Text style={{ fontFamily: F.fig7, fontSize: 14, color: c.white }}>{tr('you.writeSupport')}</Text>
          </View>
        </Pressable>

        <View style={[...card, { gap: 10, padding: 20 }]}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <LockArt />
            <Text accessibilityRole="header" style={h2}>{tr('you.privacy')}</Text>
          </View>
          <Text style={{ fontFamily: F.fig4, fontSize: 15, lineHeight: 22.5, color: c.navy }}><Text style={{ fontFamily: F.fig7 }}>{tr('you.keepTitle')}</Text> {tr('you.keep')}</Text>
          <Text style={{ fontFamily: F.fig4, fontSize: 15, lineHeight: 22.5, color: c.navy }}><Text style={{ fontFamily: F.fig7 }}>{tr('you.seesTitle')}</Text> {tr('you.sees')}</Text>
          <Text style={{ fontFamily: F.fig4, fontSize: 15, lineHeight: 22.5, color: c.navy }}><Text style={{ fontFamily: F.fig7 }}>{tr('you.isntTitle')}</Text> {tr('you.isnt')}</Text>
          <Text style={{ fontFamily: F.fig4, fontSize: 15, lineHeight: 22.5, color: c.navy }}><Text style={{ fontFamily: F.fig7 }}>{tr('you.controlTitle')}</Text> {tr('you.control')}</Text>
        </View>

        <View style={[{ paddingVertical: 4, paddingHorizontal: 20, borderRadius: 26, backgroundColor: c.white }, shadow.card]}>
          <Row label={tr('you.signOut')} onPress={() => void s.signOut()} />
          <Row label={tr('you.deleteAccount')} danger last onPress={() => s.setSheet('delete-account')} />
        </View>
        <UrgentLink onPress={() => s.setSheet('urgent')} />
      </View>
    </ScrollView>
  );
}

function Support({ s }: { s: RaiseSafe }) {
  const tr = s.tr;
  return (
    <KeyboardView>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 12, paddingTop: 14, paddingHorizontal: 16, paddingBottom: 16 }}>
        <View style={{ gap: 12, padding: 20, borderRadius: 28, backgroundColor: c.butter }}>
          <Text accessibilityRole="header" style={{ fontFamily: F.fre6, fontSize: 24, color: c.navy }}>{tr('you.talkHuman')}</Text>
          <FieldLabel>{tr('you.help')}</FieldLabel>
          <TextInput
            accessibilityLabel={tr('you.help')}
            maxLength={1000}
            multiline
            onChangeText={s.setSupportMessage}
            placeholder={tr('you.atLeast10')}
            placeholderTextColor="#8A8478"
            textAlignVertical="top"
            value={s.supportMessage}
            style={{ minHeight: 116, borderRadius: 20, paddingHorizontal: 18, paddingVertical: 14, fontFamily: F.fig4, fontSize: 16, color: c.navy, backgroundColor: c.white, borderWidth: s.supportError ? 2 : 0, borderColor: c.red }}
          />
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <Text accessibilityRole="alert" style={{ flex: 1, fontFamily: F.fig6, fontSize: 14, color: c.red }}>{s.supportError}</Text>
            <Text style={{ fontFamily: F.fig4, fontSize: 12, color: '#4A3B00' }}>{s.supportMessage.length} / 1000</Text>
          </View>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <PillButton label={tr('common.cancel')} kind="white" height={52} fontSize={15} flex={1} style={{ shadowOpacity: 0, elevation: 0 }} onPress={() => s.setYouView('profile')} />
            <PillButton label={s.supportSending ? tr('common.sending') : tr('you.sendSupport')} kind={s.supportSending ? 'busy' : 'navy'} disabled={s.supportSending} height={52} fontSize={16} flex={2} onPress={s.sendSupport} />
          </View>
          {s.supportRequests.length ? (
            <View style={{ gap: 8, paddingTop: 6 }}>
              {s.supportRequests.slice(0, 3).map((request) => (
                <View key={request.id} style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 10 }}>
                  <Text numberOfLines={1} style={{ flex: 1, fontFamily: F.fig4, fontSize: 14, color: c.navy }}>{request.message}</Text>
                  <Text style={{ fontFamily: F.fig7, fontSize: 14, color: request.status === 'open' ? c.blueDark : c.brown }}>{tr(request.status === 'open' ? 'you.sent' : 'you.pending')}</Text>
                </View>
              ))}
            </View>
          ) : null}
        </View>
      </ScrollView>
    </KeyboardView>
  );
}

export function ProfileScreen({ s }: { s: RaiseSafe }) {
  if (s.youView === 'support') return <Support s={s} />;
  if (s.kidsDetailOpen && s.activeChild) return <ChildDetail s={s} />;
  return <Profile s={s} />;
}
