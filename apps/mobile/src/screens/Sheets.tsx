import { Linking, Pressable, Text, View } from 'react-native';
import { Avatar, IconBadge } from '../components/art';
import { PillButton, Sheet } from '../components/ui';
import { EMERGENCY_NUMBER, emergencyTelUrl } from '../lib/emergency';
import { c, F } from '../theme';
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
          <IconBadge kind="help" />
          <Text accessibilityRole="header" style={{ ...title, fontSize: 28 }}>{tr('urgent.title')}</Text>
          <Text style={{ fontFamily: F.fig7, fontSize: 18, lineHeight: 25.2, color: c.red }}>{tr('urgent.callNow')}</Text>
          <Text style={{ fontFamily: F.fig4, fontSize: 16, lineHeight: 24, color: c.body }}>{tr('urgent.body')}</Text>
          {emergencyTelUrl ? <PillButton label={tr('urgent.call', { number: EMERGENCY_NUMBER })} kind="danger" onPress={() => void Linking.openURL(emergencyTelUrl)} /> : null}
          <PillButton label={tr('coach.talkHuman')} kind="white" fontSize={16} onPress={s.openSupport} />
          <PillButton label={tr('urgent.understand')} kind="ghostBlue" height={48} fontSize={16} onPress={() => { s.setSafetyMode(false); close(); }} />
        </View>
      </Sheet>

      <Sheet visible={s.sheet === 'switch-child'} onClose={close} label={tr('switch.title')}>
        <View style={{ gap: 12, paddingHorizontal: 24 }}>
          <Text accessibilityRole="header" style={title}>{tr('switch.title')}</Text>
          <Text style={{ fontFamily: F.fig4, fontSize: 15, lineHeight: 22, color: c.body }}>{tr('switch.sub')}</Text>
          {s.children.map((item) => {
            const on = item.id === child?.id;
            return (
              <Pressable key={item.id} accessibilityRole="radio" accessibilityState={{ checked: on }} onPress={() => s.selectChild(item)} style={{ flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 64, paddingHorizontal: 16, borderRadius: 14, backgroundColor: on ? c.navy : c.white }}>
                <Avatar size={40} name={item.name} />
                <Text style={{ flex: 1, fontFamily: F.fig7, fontSize: 17, color: on ? c.white : c.navy }}>{item.name}</Text>
                {on ? <Text style={{ fontFamily: F.fig7, fontSize: 18, color: c.yellow }}>✓</Text> : null}
              </Pressable>
            );
          })}
        </View>
      </Sheet>

      <Sheet visible={s.sheet === 'delete-child' || isAccount} onClose={s.deleting ? () => undefined : close} label={tr(isAccount ? 'delete.labelAccount' : 'delete.labelProfile')} alert>
        <View style={{ gap: 16, paddingHorizontal: 24 }}>
          <IconBadge kind="delete" />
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
