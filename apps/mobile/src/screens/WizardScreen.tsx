import { useRef, useState } from 'react';
import { Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import type { ScrollViewInstance } from 'react-native';
import { ArrowUp, CoachAvatar } from '../components/art';
import { HelpPill, KeyboardView, PillButton, Screen, TopBar } from '../components/ui';
import { c, F, shadow } from '../theme';
import type { LanguageParams, TranslationKey } from '../i18n';
import type { RaiseSafe } from '../state/useRaiseSafe';

type Step = 'name' | 'age' | 'gender' | 'interests' | 'challenges' | 'goals' | 'review';
type Line = { id: number; from: 'coach' | 'me'; text: string };
type Tr = (key: TranslationKey, params?: LanguageParams) => string;

const ORDER: Step[] = ['name', 'age', 'gender', 'interests', 'challenges', 'goals', 'review'];
const MAX_LONG = 500;

const bubbleMe = { alignSelf: 'flex-end', maxWidth: '80%', paddingVertical: 14, paddingHorizontal: 18, borderTopLeftRadius: 24, borderTopRightRadius: 24, borderBottomLeftRadius: 24, borderBottomRightRadius: 6, backgroundColor: c.blue } as const;

const nextStep = (step: Step): Step => ORDER[Math.min(ORDER.indexOf(step) + 1, ORDER.length - 1)]!;

function question(step: Step, name: string, editing: boolean, tr: Tr): string {
  const ask: Record<Step, TranslationKey> = {
    name: editing ? 'wizard.questionNameEdit' : 'wizard.questionNameNew',
    age: 'wizard.questionAge',
    gender: 'wizard.questionGender',
    interests: 'wizard.questionInterests',
    challenges: 'wizard.questionChallenges',
    goals: 'wizard.questionGoals',
    review: 'wizard.questionReview',
  };
  return tr(ask[step], { name });
}

const GENDERS = [{ id: 'girl', key: 'gender.girl' }, { id: 'boy', key: 'gender.boy' }, { id: 'non_binary', key: 'gender.non_binary' }] as const;

const placeholder: Record<Exclude<Step, 'review'>, TranslationKey | ''> = {
  name: 'wizard.childPlaceholder',
  age: 'wizard.agePlaceholder',
  gender: '',
  interests: 'wizard.interestsPlaceholder',
  challenges: 'wizard.challengesPlaceholder',
  goals: 'wizard.goalsPlaceholder',
};

export function WizardScreen({ s }: { s: RaiseSafe }) {
  const tr = s.tr;
  const editing = s.wizardMode === 'edit';
  const canCancel = editing || s.children.length > 0;
  const list = useRef<ScrollViewInstance>(null);
  const nextId = useRef(2);
  const [step, setStep] = useState<Step>('name');
  const [lines, setLines] = useState<Line[]>([{ id: 1, from: 'coach', text: question('name', '', editing, tr) }]);
  const [text, setText] = useState('');

  const add = (from: Line['from'], value: string) => setLines((all) => [...all, { id: nextId.current++, from, text: value }]);
  const name = s.childName.trim() || tr('wizard.yourChild');

  const advance = (shown: string, from: Step, nameForNext = name) => {
    add('me', shown);
    const to = nextStep(from);
    setStep(to);
    add('coach', question(to, nameForNext, editing, tr));
    setText('');
  };

  const submit = () => {
    const value = text.trim();
    if (!value || step === 'review') return;
    if (step === 'name') {
      s.setChildName(value);
      advance(value, 'name', value);
    } else if (step === 'age') {
      const age = Number(value);
      if (!/^\d{1,2}$/.test(value) || age > 25) {
        add('me', value);
        add('coach', tr('wizard.ageError'));
        setText('');
        return;
      }
      s.setChildAge(String(age));
      advance(value, 'age');
    } else {
      const trimmed = value.slice(0, MAX_LONG);
      if (step === 'interests') s.setChildInterests(trimmed);
      if (step === 'challenges') s.setChildChallenges(trimmed);
      if (step === 'goals') s.setChildGoals(trimmed);
      advance(value, step);
    }
  };

  const pickGender = (id: (typeof GENDERS)[number]['id']) => { s.setChildGender(id); advance(tr(`gender.${id}`), 'gender'); };

  const skip = () => {
    if (step === 'review' || (step === 'name' && !editing)) return;
    advance(tr(editing ? 'wizard.keep' : 'wizard.skip'), step);
  };

  const startOver = () => {
    if (!editing) { s.setChildName(''); s.setChildAge(''); s.setChildGender(''); s.setChildInterests(''); s.setChildChallenges(''); s.setChildGoals(''); }
    nextId.current = 2;
    setStep('name');
    setLines([{ id: 1, from: 'coach', text: question('name', '', editing, tr) }]);
    setText('');
  };

  const reviewRows = [
    { label: tr('wizard.name'), value: s.childName.trim() },
    { label: tr('wizard.age'), value: s.childAge.trim() },
    { label: tr('wizard.gender'), value: s.childGender ? tr(`gender.${s.childGender}` as TranslationKey) : '' },
    { label: tr('wizard.loves'), value: s.childInterests.trim() },
    { label: tr('wizard.hard'), value: s.childChallenges.trim() },
    { label: tr('wizard.growing'), value: s.childGoals.trim() },
  ];
  const canSend = text.trim().length > 0;
  const reviewing = step === 'review';

  return (
    <Screen edges={['left', 'right', 'bottom']}>
      <KeyboardView>
        <TopBar
          left={canCancel ? (
            <Pressable accessibilityRole="button" accessibilityLabel="Cancel" onPress={s.closeWizard} style={{ flexDirection: 'row', alignItems: 'center', height: 44, paddingHorizontal: 18, borderRadius: 999, backgroundColor: c.white }}>
              <Text style={{ fontFamily: F.fig7, fontSize: 14, color: c.navy }}>{tr('common.cancel')}</Text>
            </Pressable>
          ) : undefined}
          right={<HelpPill onPress={() => s.setSheet('urgent')} />}
        />

        <ScrollView
          ref={list}
          accessibilityLiveRegion="polite"
          keyboardShouldPersistTaps="handled"
          onContentSizeChange={() => list.current?.scrollToEnd({ animated: true })}
          contentContainerStyle={{ gap: 16, paddingVertical: 18, paddingHorizontal: 16 }}
          style={{ flex: 1 }}
        >
          {lines.map((line) => (line.from === 'me' ? (
            <View key={line.id} style={bubbleMe}>
              <Text style={{ fontFamily: F.fig4, fontSize: 16, lineHeight: 23, color: c.white }}>{line.text}</Text>
            </View>
          ) : (
            <View key={line.id} style={{ alignSelf: 'flex-start', flexDirection: 'row', gap: 10, maxWidth: '90%' }}>
              <View style={{ marginTop: 4 }}><CoachAvatar mood="happy" /></View>
              <View style={[{ flexShrink: 1, paddingVertical: 16, paddingHorizontal: 18, borderTopLeftRadius: 24, borderTopRightRadius: 24, borderBottomRightRadius: 24, borderBottomLeftRadius: 6, backgroundColor: c.white }, shadow.card]}>
                <Text style={{ fontFamily: F.fig4, fontSize: 16, lineHeight: 24, color: c.navy }}>{line.text}</Text>
              </View>
            </View>
          )))}

          {reviewing ? (
            <View style={[{ marginLeft: 46, borderRadius: 24, backgroundColor: c.white, overflow: 'hidden' }, shadow.card]}>
              {reviewRows.map((row, index) => (
                <View key={row.label} style={{ gap: 2, paddingVertical: 12, paddingHorizontal: 18, borderBottomWidth: index < reviewRows.length - 1 ? 1 : 0, borderBottomColor: c.line }}>
                  <Text style={{ fontFamily: F.fig7, fontSize: 13, color: c.gray }}>{row.label}</Text>
                  <Text style={{ fontFamily: F.fig4, fontSize: 16, lineHeight: 22, color: row.value ? c.navy : c.gray }}>{row.value || tr('wizard.notAdded')}</Text>
                </View>
              ))}
            </View>
          ) : null}

          {s.wizardError ? <Text accessibilityRole="alert" style={{ fontFamily: F.fig6, fontSize: 14, color: c.red }}>{s.wizardError}</Text> : null}
        </ScrollView>

        {reviewing ? (
          <View style={{ flexDirection: 'row', gap: 12, paddingHorizontal: 20, paddingTop: 8, paddingBottom: 16 }}>
            <PillButton label={tr('wizard.startOver')} kind="white" flex={1} fontSize={16} onPress={startOver} />
            <PillButton label={s.wizardBusy ? tr('common.saving') : tr(editing ? 'wizard.saveProfile' : 'wizard.createPlan')} flex={2} kind={s.wizardBusy ? 'busy' : 'primary'} disabled={s.wizardBusy} onPress={s.saveChild} />
          </View>
        ) : (
          <>
            {step !== 'name' || editing ? (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingHorizontal: 16, paddingBottom: 10 }}>
                {step === 'gender' ? GENDERS.map((g) => (
                  <Pressable key={g.id} accessibilityRole="button" onPress={() => pickGender(g.id)} style={{ height: 44, paddingHorizontal: 18, borderRadius: 999, justifyContent: 'center', backgroundColor: c.sky }}>
                    <Text style={{ fontFamily: F.fig6, fontSize: 14, color: c.navy }}>{tr(g.key)}</Text>
                  </Pressable>
                )) : null}
                <Pressable accessibilityRole="button" onPress={skip} style={{ height: 44, paddingHorizontal: 18, borderRadius: 999, justifyContent: 'center', backgroundColor: c.butter }}>
                  <Text style={{ fontFamily: F.fig6, fontSize: 14, color: c.navy }}>{tr(editing ? 'wizard.keep' : 'wizard.skip')}</Text>
                </Pressable>
              </View>
            ) : null}
            {step !== 'gender' ? <View style={{ paddingHorizontal: 16, paddingBottom: 12 }}>
              <View style={[{ flexDirection: 'row', alignItems: 'flex-end', gap: 8, paddingVertical: 6, paddingLeft: 20, paddingRight: 6, borderRadius: 28, backgroundColor: c.white }, shadow.input]}>
                <TextInput
                  accessibilityLabel={tr('wizard.yourAnswer')}
                  autoCapitalize={step === 'name' ? 'words' : 'sentences'}
                  keyboardType={step === 'age' ? 'number-pad' : 'default'}
                  maxLength={step === 'name' ? 80 : step === 'age' ? 2 : MAX_LONG}
                  multiline={step !== 'name' && step !== 'age'}
                  onChangeText={setText}
                  onSubmitEditing={submit}
                  placeholder={placeholder[step] ? tr(placeholder[step]) : ''}
                  placeholderTextColor="#8A8478"
                  value={text}
                  style={{ flex: 1, minWidth: 0, minHeight: 48, maxHeight: 120, paddingVertical: 12, fontFamily: F.fig4, fontSize: 16, color: c.navy, textAlignVertical: 'center' }}
                />
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={tr('wizard.sendAnswer')}
                  accessibilityState={{ disabled: !canSend }}
                  disabled={!canSend}
                  onPress={submit}
                  style={{ width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', backgroundColor: canSend ? c.yellow : c.track }}
                >
                  <ArrowUp color={canSend ? c.navy : c.disabledText} />
                </Pressable>
              </View>
            </View> : null}
          </>
        )}
      </KeyboardView>
    </Screen>
  );
}
