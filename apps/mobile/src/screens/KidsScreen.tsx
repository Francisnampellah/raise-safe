import { Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { Avatar, StarArt } from '../components/art';
import { FieldLabel, KeyboardView, OptionPill, PillButton } from '../components/ui';
import { c, F, shadow } from '../theme';
import type { TranslationKey } from '../i18n';
import type { RaiseSafe } from '../state/useRaiseSafe';
import type { Child, ChildMemory } from '../lib/api';
import { BehaviorsCard, StageCard } from './PlanScreen';

const card = [{ borderRadius: 28, backgroundColor: c.white }, shadow.card];

const categories: { id: ChildMemory['category']; key: TranslationKey }[] = [
  { id: 'preference', key: 'category.preference' },
  { id: 'strength', key: 'category.strength' },
  { id: 'routine', key: 'category.routine' },
  { id: 'strategy', key: 'category.strategy' },
];
const categoryKey = (id: ChildMemory['category']): TranslationKey =>
  categories.find((x) => x.id === id)?.key ?? 'category.preference';

const genderKeys = { girl: 'gender.girl', boy: 'gender.boy', non_binary: 'gender.non_binary' } as const;

function Memories({ s }: { s: RaiseSafe }) {
  const tr = s.tr;
  const active = s.activeChild;
  if (!active) return null;
  return (
    <View style={[...card, { gap: 14, padding: 20 }]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <StarArt size={40} />
        <Text accessibilityRole="header" style={{ flex: 1, fontFamily: F.fre6, fontSize: 22, color: c.navy }}>{tr('you.rememberAbout', { name: active.name })}</Text>
      </View>
      <View accessibilityRole="radiogroup" accessibilityLabel={tr('you.category')} style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {categories.map((cat) => (
          <OptionPill key={cat.id} role="radio" label={tr(cat.key)} selected={s.memoryCategory === cat.id} disabled={s.memorySaving} onPress={() => s.setMemoryCategory(cat.id)} />
        ))}
      </View>
      <FieldLabel>{tr('you.memoryNote')}</FieldLabel>
      <TextInput
        accessibilityLabel={tr('you.memoryNote')}
        maxLength={500}
        multiline
        onChangeText={s.setMemoryNote}
        placeholder={tr('you.memoryPlaceholder')}
        placeholderTextColor="#8A8478"
        textAlignVertical="top"
        value={s.memoryNote}
        style={{ minHeight: 74, borderRadius: 20, borderWidth: 1.5, borderColor: c.outline, paddingHorizontal: 18, paddingVertical: 14, fontFamily: F.fig4, fontSize: 16, color: c.navy }}
      />
      {s.memoryError ? <Text accessibilityRole="alert" style={{ fontFamily: F.fig6, fontSize: 14, color: c.red }}>{s.memoryError}</Text> : null}
      <PillButton label={s.memorySaving ? tr('common.saving') : tr('you.saveMemory')} kind={s.memorySaving ? 'busy' : 'primary'} disabled={s.memorySaving} height={52} fontSize={16} onPress={s.saveMemory} />
      <View style={{ gap: 6, padding: 14, borderRadius: 20, backgroundColor: c.sky }}>
        <Text style={{ fontFamily: F.fig7, fontSize: 14, color: c.blueDark }}>{tr('notes.title')}</Text>
        <Text style={{ fontFamily: F.fig4, fontSize: 13, lineHeight: 18, color: c.gray }}>{tr('notes.sub')}</Text>
        <Text style={{ fontFamily: F.fig4, fontSize: 15, lineHeight: 21, color: c.navy }}>{s.coachNotes ?? tr('notes.empty')}</Text>
        {s.coachNotes ? (
          <Pressable accessibilityRole="button" onPress={s.clearNotes} style={{ height: 44, justifyContent: 'center', alignSelf: 'flex-start' }}>
            <Text style={{ fontFamily: F.fig7, fontSize: 14, color: c.red }}>{tr('notes.clear')}</Text>
          </Pressable>
        ) : null}
      </View>
      <View style={{ gap: 8 }}>
        {s.memories.length === 0 ? <Text style={{ fontFamily: F.fig4, fontSize: 14, color: c.gray }}>{tr('you.noMemories')}</Text> : null}
        {s.memories.map((memory, index) => (
          <View key={memory.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 12, paddingHorizontal: 14, borderRadius: 20, backgroundColor: index % 2 === 0 ? c.sky : c.butterSoft }}>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={{ fontFamily: F.fig7, fontSize: 12, color: index % 2 === 0 ? c.blueDark : c.brown }}>{tr(categoryKey(memory.category))}</Text>
              <Text style={{ fontFamily: F.fig4, fontSize: 15, lineHeight: 21, color: c.navy }}>{memory.note}</Text>
            </View>
            <Pressable accessibilityRole="button" accessibilityLabel={tr('you.deleteMemory', { note: memory.note })} onPress={() => s.removeMemory(memory.id, memory.note)} style={{ height: 44, paddingHorizontal: 10, justifyContent: 'center' }}>
              <Text style={{ fontFamily: F.fig7, fontSize: 14, color: c.red }}>{tr('common.delete')}</Text>
            </Pressable>
          </View>
        ))}
      </View>
    </View>
  );
}

export function ChildDetail({ s }: { s: RaiseSafe }) {
  const tr = s.tr;
  const child = s.activeChild;
  if (!child) return null;
  const facts = [
    { label: tr('wizard.age'), value: child.age !== null ? String(child.age) : tr('kids.notSet') },
    { label: tr('wizard.gender'), value: child.gender ? tr(genderKeys[child.gender]) : tr('kids.notSet') },
    { label: tr('wizard.loves'), value: child.interests || tr('kids.notSet') },
    { label: tr('wizard.hard'), value: child.challenges || tr('kids.notSet') },
    { label: tr('wizard.growing'), value: child.goals || tr('kids.notSet') },
  ];
  const hasStage = !!s.development.stage;
  const hasBehaviors = s.development.behaviors.length > 0;
  return (
    <KeyboardView>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 12, paddingTop: 8, paddingHorizontal: 16, paddingBottom: 16 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, paddingTop: 4, paddingHorizontal: 8 }}>
          <Avatar size={64} />
          <View style={{ flex: 1, gap: 2 }}>
            <Text accessibilityRole="header" style={{ fontFamily: F.fre6, fontSize: 30, lineHeight: 34, color: c.navy }}>{child.name}</Text>
            <Text style={{ fontFamily: F.fig4, fontSize: 15, color: c.gray }}>{child.goals || child.challenges ? tr('you.ready') : tr('you.addGoalPersonalize')}</Text>
          </View>
        </View>

        <View style={[...card, { gap: 4, paddingVertical: 14, paddingHorizontal: 20 }]}>
          {facts.map((fact, index) => (
            <View key={fact.label} style={{ gap: 2, paddingVertical: 10, borderBottomWidth: index < facts.length - 1 ? 1 : 0, borderBottomColor: c.line }}>
              <Text style={{ fontFamily: F.fig7, fontSize: 13, color: c.gray }}>{fact.label}</Text>
              <Text style={{ fontFamily: F.fig4, fontSize: 16, lineHeight: 23, color: c.navy }}>{fact.value}</Text>
            </View>
          ))}
        </View>

        <Text style={{ paddingHorizontal: 8, paddingTop: 4, fontFamily: F.fre6, fontSize: 20, color: c.navy }}>{tr('kids.development')}</Text>
        {hasStage || hasBehaviors ? (
          <>
            <StageCard s={s} />
            <BehaviorsCard s={s} />
          </>
        ) : (
          <View style={[...card, { paddingVertical: 16, paddingHorizontal: 20 }]}>
            <Text style={{ fontFamily: F.fig4, fontSize: 15, lineHeight: 22, color: c.gray }}>{tr('kids.noStage')}</Text>
          </View>
        )}

        <Memories s={s} />

        <View style={{ flexDirection: 'row', gap: 10, paddingTop: 2 }}>
          <PillButton label={tr('you.edit')} kind="cream" height={48} fontSize={15} flex={1} onPress={() => s.openWizard('edit')} />
          <PillButton label={tr('common.delete')} kind="ghostRed" height={48} fontSize={15} flex={1} onPress={() => s.setSheet('delete-child')} />
        </View>
      </ScrollView>
    </KeyboardView>
  );
}

function ChildCard({ s, child, focused }: { s: RaiseSafe; child: Child; focused: boolean }) {
  const tr = s.tr;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={child.name} onPress={() => s.openKidsDetail(child)} style={[...card, { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 18 }]}>
      <Avatar size={52} />
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={{ fontFamily: F.fig7, fontSize: 17, color: c.navy }}>{child.name}{child.age !== null ? `, ${child.age}` : ''}</Text>
        <Text style={{ fontFamily: F.fig4, fontSize: 13, color: c.blueDark }}>{child.goals || child.challenges ? tr('you.ready') : tr('you.addGoalPersonalize')}</Text>
      </View>
      {focused ? <Text style={{ fontFamily: F.fig7, fontSize: 12, color: c.blueDark }}>{tr('you.selected')}</Text> : null}
      <Text style={{ fontSize: 20, color: c.blue }}>›</Text>
    </Pressable>
  );
}

/** The family at the top of Profile: one card per child, tapping opens that child's own profile. */
export function FamilySection({ s }: { s: RaiseSafe }) {
  const tr = s.tr;
  return (
    <View style={{ gap: 12 }}>
      <View style={{ gap: 2, paddingHorizontal: 8 }}>
        <Text accessibilityRole="header" style={{ fontFamily: F.fre6, fontSize: 22, color: c.navy }}>{tr('family.title')}</Text>
        <Text style={{ fontFamily: F.fig4, fontSize: 14, color: c.gray }}>{tr(s.children.length === 1 ? 'family.countOne' : 'family.countMany', { n: s.children.length })}</Text>
      </View>
      {s.children.length === 0 ? (
        <View style={[...card, { alignItems: 'center', gap: 12, padding: 20 }]}>
          <Avatar size={96} />
          <Text style={{ fontFamily: F.fig4, fontSize: 15, lineHeight: 22, color: c.gray, textAlign: 'center' }}>{tr('you.noChildren')}</Text>
          <PillButton label={tr('common.addChild')} align="stretch" style={{ alignSelf: 'stretch' }} onPress={() => s.openWizard('create')} />
        </View>
      ) : (
        <>
          {s.children.map((child) => (
            <ChildCard key={child.id} s={s} child={child} focused={child.id === s.activeChild?.id} />
          ))}
          <Pressable accessibilityRole="button" onPress={() => s.openWizard('create')} style={[...card, { alignItems: 'center', justifyContent: 'center', minHeight: 56, borderStyle: 'dashed', borderWidth: 2, borderColor: c.handle, backgroundColor: 'transparent' }]}>
            <Text style={{ fontFamily: F.fig7, fontSize: 15, color: c.blue }}>{tr('common.addChild')}</Text>
          </Pressable>
        </>
      )}
    </View>
  );
}
