import { Linking, Pressable, Text, View } from 'react-native';
import { Avatar, DeleteArt, HeartArt } from '../components/art';
import { PillButton, Sheet } from '../components/ui';
import { EMERGENCY_NUMBER, emergencyTelUrl } from '../lib/emergency';
import { c, F, shadow } from '../theme';
import type { RaiseSafe } from '../state/useRaiseSafe';

const title = { fontFamily: F.fre6, fontSize: 26, color: c.navy } as const;

export function Sheets({ s }: { s: RaiseSafe }) {
  const tr = s.tr;
  const close = () => s.setSheet(null);
  const child = s.activeChild;
  const isAccount = s.sheet === 'delete-account';

  return (
    <>
      <Sheet visible={s.sheet === 'urgent'} onClose={close} label={tr('urgent.label')} alert>
        <View style={{ gap: 16, paddingHorizontal: 24 }}>
          <HeartArt />
          <Text accessibilityRole="header" style={{ ...title, fontSize: 28 }}>{tr('urgent.title')}</Text>
          <Text style={{ fontFamily: F.fig7, fontSize: 18, lineHeight: 25.2, color: c.red }}>{tr('urgent.callNow')}</Text>
          <Text style={{ fontFamily: F.fig4, fontSize: 16, lineHeight: 24, color: c.body }}>{tr('urgent.body')}</Text>
          {emergencyTelUrl ? <PillButton label={tr('urgent.call', { number: EMERGENCY_NUMBER })} kind="danger" onPress={() => void Linking.openURL(emergencyTelUrl)} /> : null}
          <PillButton label={tr('coach.talkHuman')} kind="white" fontSize={16} onPress={s.openSupport} />
          <PillButton label={tr('urgent.understand')} kind="ghostBlue" height={48} fontSize={16} onPress={() => { s.setSafetyMode(false); close(); }} />
        </View>
      </Sheet>

      <Sheet visible={s.sheet === 'switcher'} onClose={close} label={tr('switcher.label')}>
        <View style={{ gap: 16, paddingHorizontal: 20 }}>
          <View style={{ gap: 4, paddingHorizontal: 4 }}>
            <Text nativeID="switcher-title" accessibilityRole="header" style={title}>{tr('switcher.title')}</Text>
            <Text style={{ fontFamily: F.fig4, fontSize: 15, color: c.gray }}>{tr('switcher.sub')}</Text>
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
                  <Text style={{ fontFamily: F.fig4, fontSize: 13, color: c.gray }}>{tr(item.age !== null ? 'switcher.age' : 'switcher.ageMissing', item.age !== null ? { age: item.age } : undefined)}</Text>
                </Pressable>
              );
            })}
          </View>
          <PillButton label={tr('switcher.addAnother')} onPress={() => s.openWizard('create')} />
          {s.children.length === 1 ? <Text style={{ textAlign: 'center', fontFamily: F.fig4, fontSize: 13, color: c.gray }}>{tr('switcher.oneChild')}</Text> : null}
        </View>
      </Sheet>

      <Sheet visible={s.sheet === 'delete-child' || isAccount} onClose={s.deleting ? () => undefined : close} label={tr(isAccount ? 'delete.labelAccount' : 'delete.labelProfile')} alert>
        <View style={{ gap: 16, paddingHorizontal: 24 }}>
          <DeleteArt />
          <Text accessibilityRole="header" style={title}>{isAccount ? tr('delete.accountTitle') : tr('delete.childTitle', { name: child?.name ?? 'this' })}</Text>
          <Text style={{ fontFamily: F.fig4, fontSize: 16, lineHeight: 24, color: c.body }}>
            {isAccount ? tr('delete.accountBody') : tr('delete.childBody')}
          </Text>
          <PillButton label={tr(isAccount ? 'delete.keepAccount' : 'delete.keepProfile')} kind="navy" onPress={close} disabled={s.deleting} />
          <PillButton label={s.deleting ? tr('delete.deleting') : tr(isAccount ? 'delete.yesAccount' : 'delete.yesProfile')} kind="dangerSoft" height={52} fontSize={16} disabled={s.deleting} onPress={() => void s.confirmDelete()} />
        </View>
      </Sheet>
    </>
  );
}
