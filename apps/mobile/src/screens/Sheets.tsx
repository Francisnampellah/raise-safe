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
