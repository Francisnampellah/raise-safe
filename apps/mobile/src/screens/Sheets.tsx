import { Linking, Pressable, Text, View } from 'react-native';
import { Avatar, DeleteArt, HeartArt } from '../components/art';
import { PillButton, Sheet } from '../components/ui';
import { EMERGENCY_NUMBER, emergencyTelUrl } from '../lib/emergency';
import { c, F, shadow } from '../theme';
import type { RaiseSafe } from '../state/useRaiseSafe';

const title = { fontFamily: F.fre6, fontSize: 26, color: c.navy } as const;

export function Sheets({ s }: { s: RaiseSafe }) {
  const close = () => s.setSheet(null);
  const child = s.activeChild;
  const isAccount = s.sheet === 'delete-account';

  return (
    <>
      <Sheet visible={s.sheet === 'urgent'} onClose={close} label="Urgent help" alert>
        <View style={{ gap: 16, paddingHorizontal: 24 }}>
          <HeartArt />
          <Text accessibilityRole="header" style={{ ...title, fontSize: 28 }}>You’re not alone</Text>
          <Text style={{ fontFamily: F.fig7, fontSize: 18, lineHeight: 25.2, color: c.red }}>If anyone may be in immediate danger, call your local emergency number now.</Text>
          <Text style={{ fontFamily: F.fig4, fontSize: 16, lineHeight: 24, color: c.body }}>Raise Safe is a coach, not an emergency service. For a medical or safety emergency, contact local emergency services or go to the nearest hospital.</Text>
          {emergencyTelUrl ? <PillButton label={`Call ${EMERGENCY_NUMBER}`} kind="danger" onPress={() => void Linking.openURL(emergencyTelUrl)} /> : null}
          <PillButton label="Talk to a human" kind="white" fontSize={16} onPress={s.openSupport} />
          <PillButton label="I understand" kind="ghostBlue" height={48} fontSize={16} onPress={() => { s.setSafetyMode(false); close(); }} />
        </View>
      </Sheet>

      <Sheet visible={s.sheet === 'switcher'} onClose={close} label="Choose a child">
        <View style={{ gap: 16, paddingHorizontal: 20 }}>
          <View style={{ gap: 4, paddingHorizontal: 4 }}>
            <Text nativeID="switcher-title" accessibilityRole="header" style={title}>Who are we focusing on?</Text>
            <Text style={{ fontFamily: F.fig4, fontSize: 15, color: c.gray }}>Your choice carries across every tab.</Text>
          </View>
          <View accessibilityRole="radiogroup" accessibilityLabelledBy="switcher-title" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
            {s.children.map((item, index) => {
              const selected = item.id === child?.id;
              return (
                <Pressable
                  key={item.id}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: selected }}
                  onPress={() => s.selectChild(item)}
                  style={[{ width: s.children.length === 1 ? '100%' : '31.5%', alignItems: 'center', gap: 8, paddingVertical: 16, paddingHorizontal: 8, borderRadius: 26, backgroundColor: c.white }, selected ? { borderWidth: 3, borderColor: c.navy } : shadow.card]}
                >
                  <Avatar size={64} tone={(['yellow', 'blue', 'sky'] as const)[index % 3]} />
                  <Text numberOfLines={1} style={{ fontFamily: F.fig7, fontSize: 16, color: c.navy }}>{item.name}</Text>
                  <Text style={{ fontFamily: F.fig4, fontSize: 13, color: c.gray }}>{item.age !== null ? `Age ${item.age}` : 'Age not added'}</Text>
                </Pressable>
              );
            })}
          </View>
          <PillButton label="Add another child" onPress={() => s.openWizard('create')} />
          {s.children.length === 1 ? <Text style={{ textAlign: 'center', fontFamily: F.fig4, fontSize: 13, color: c.gray }}>With one child, the header chip just shows their name.</Text> : null}
        </View>
      </Sheet>

      <Sheet visible={s.sheet === 'delete-child' || isAccount} onClose={s.deleting ? () => undefined : close} label={isAccount ? 'Delete account' : 'Delete profile'} alert>
        <View style={{ gap: 16, paddingHorizontal: 24 }}>
          <DeleteArt />
          <Text accessibilityRole="header" style={title}>{isAccount ? 'Delete your account?' : `Delete ${child?.name ?? 'this'}’s profile?`}</Text>
          <Text style={{ fontFamily: F.fig4, fontSize: 16, lineHeight: 24, color: c.body }}>
            {isAccount
              ? 'This removes your account, every child profile, plans, chats, check-ins and memories. It can’t be undone.'
              : 'This removes their profile, plans, chats, check-ins and memories. It can’t be undone.'}
          </Text>
          <PillButton label={isAccount ? 'Keep my account' : 'Keep profile'} kind="navy" onPress={close} disabled={s.deleting} />
          <PillButton label={s.deleting ? 'Deleting…' : isAccount ? 'Yes, delete my account' : 'Yes, delete profile'} kind="dangerSoft" height={52} fontSize={16} disabled={s.deleting} onPress={() => void s.confirmDelete()} />
        </View>
      </Sheet>
    </>
  );
}
