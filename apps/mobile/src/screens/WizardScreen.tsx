import { useRef, useState } from 'react';
import { Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { ArrowUp, CoachAvatar } from '../components/art';
import { HelpPill, KeyboardView, PillButton, Screen, TopBar } from '../components/ui';
import { c, F, shadow } from '../theme';
import type { RaiseSafe } from '../state/useRaiseSafe';

type Step = 'name' | 'age' | 'gender' | 'interests' | 'challenges' | 'goals' | 'review';
type Line = { id: number; from: 'coach' | 'me'; text: string };

const ORDER: Step[] = ['name', 'age', 'gender', 'interests', 'challenges', 'goals', 'review'];
const MAX_LONG = 500;

const bubbleMe = { alignSelf: 'flex-end', maxWidth: '80%', paddingVertical: 14, paddingHorizontal: 18, borderTopLeftRadius: 24, borderTopRightRadius: 24, borderBottomLeftRadius: 24, borderBottomRightRadius: 6, backgroundColor: c.blue } as const;

const nextStep = (step: Step): Step => ORDER[Math.min(ORDER.indexOf(step) + 1, ORDER.length - 1)]!;

function question(step: Step, name: string, editing: boolean): string {
  switch (step) {
    case 'name': return editing ? 'Let’s update the profile. What’s your child’s name?' : 'Hi, I’m your Raise Safe coach. Let’s set up your child’s profile together. What’s their name?';
    case 'age': return `Nice to meet ${name}! How old are they? A number is fine.`;
    case 'gender': return `Is ${name} a girl, a boy, or non-binary? This helps me use the right words when we talk.`;
    case 'interests': return `What does ${name} love doing?`;
    case 'challenges': return `What feels hardest with ${name} right now?`;
    case 'goals': return 'And what would you like to grow together?';
    case 'review': return `Thanks, that gives me a good picture of ${name}. Here’s what I’ll remember. Look right?`;
  }
}

const GENDERS = [{ id: 'girl', label: 'Girl' }, { id: 'boy', label: 'Boy' }, { id: 'non_binary', label: 'Non-binary' }] as const;

const placeholder: Record<Exclude<Step, 'review'>, string> = {
  name: 'Their first name',
  age: 'Age, like 7',
  gender: '',
  interests: 'Drawing, football, bedtime stories…',
  challenges: 'Bedtime, sharing, big feelings…',
  goals: 'Calmer mornings, more patience…',
};

export function WizardScreen({ s }: { s: RaiseSafe }) {
  const editing = s.wizardMode === 'edit';
  const canCancel = editing || s.children.length > 0;
  const list = useRef<ScrollView>(null);
  const nextId = useRef(2);
  const [step, setStep] = useState<Step>('name');
  const [lines, setLines] = useState<Line[]>([{ id: 1, from: 'coach', text: question('name', '', editing) }]);
  const [text, setText] = useState('');

  const add = (from: Line['from'], value: string) => setLines((all) => [...all, { id: nextId.current++, from, text: value }]);
  const name = s.childName.trim() || 'your child';

  const advance = (shown: string, from: Step, nameForNext = name) => {
    add('me', shown);
    const to = nextStep(from);
    setStep(to);
    add('coach', question(to, nameForNext, editing));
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
        add('coach', 'I need a number from 0 to 25, or you can skip this one.');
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

  const pickGender = (id: (typeof GENDERS)[number]['id'], label: string) => { s.setChildGender(id); advance(label, 'gender'); };

  const skip = () => {
    if (step === 'review' || (step === 'name' && !editing)) return;
    advance(editing ? 'Keep as is' : 'Skip', step);
  };

  const startOver = () => {
    if (!editing) { s.setChildName(''); s.setChildAge(''); s.setChildGender(''); s.setChildInterests(''); s.setChildChallenges(''); s.setChildGoals(''); }
    nextId.current = 2;
    setStep('name');
    setLines([{ id: 1, from: 'coach', text: question('name', '', editing) }]);
    setText('');
  };

  const reviewRows = [
    { label: 'Name', value: s.childName.trim() },
    { label: 'Age', value: s.childAge.trim() },
    { label: 'Gender', value: GENDERS.find((g) => g.id === s.childGender)?.label ?? '' },
    { label: 'Loves', value: s.childInterests.trim() },
    { label: 'Finding hard', value: s.childChallenges.trim() },
    { label: 'Growing together', value: s.childGoals.trim() },
  ];
  const canSend = text.trim().length > 0;
  const reviewing = step === 'review';

  return (
    <Screen edges={['left', 'right', 'bottom']}>
      <KeyboardView>
        <TopBar
          left={canCancel ? (
            <Pressable accessibilityRole="button" accessibilityLabel="Cancel" onPress={s.closeWizard} style={{ flexDirection: 'row', alignItems: 'center', height: 44, paddingHorizontal: 18, borderRadius: 999, backgroundColor: c.white }}>
              <Text style={{ fontFamily: F.fig7, fontSize: 14, color: c.navy }}>Cancel</Text>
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
                  <Text style={{ fontFamily: F.fig4, fontSize: 16, lineHeight: 22, color: row.value ? c.navy : c.gray }}>{row.value || 'Not added, that’s fine'}</Text>
                </View>
              ))}
            </View>
          ) : null}

          {s.wizardError ? <Text accessibilityRole="alert" style={{ fontFamily: F.fig6, fontSize: 14, color: c.red }}>{s.wizardError}</Text> : null}
        </ScrollView>

        {reviewing ? (
          <View style={{ flexDirection: 'row', gap: 12, paddingHorizontal: 20, paddingTop: 8, paddingBottom: 16 }}>
            <PillButton label="Start over" kind="white" flex={1} fontSize={16} onPress={startOver} />
            <PillButton label={s.wizardBusy ? 'Saving…' : editing ? 'Save profile' : 'Create raising plan'} flex={2} kind={s.wizardBusy ? 'busy' : 'primary'} disabled={s.wizardBusy} onPress={s.saveChild} />
          </View>
        ) : (
          <>
            {step !== 'name' || editing ? (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingHorizontal: 16, paddingBottom: 10 }}>
                {step === 'gender' ? GENDERS.map((g) => (
                  <Pressable key={g.id} accessibilityRole="button" onPress={() => pickGender(g.id, g.label)} style={{ height: 44, paddingHorizontal: 18, borderRadius: 999, justifyContent: 'center', backgroundColor: c.sky }}>
                    <Text style={{ fontFamily: F.fig6, fontSize: 14, color: c.navy }}>{g.label}</Text>
                  </Pressable>
                )) : null}
                <Pressable accessibilityRole="button" onPress={skip} style={{ height: 44, paddingHorizontal: 18, borderRadius: 999, justifyContent: 'center', backgroundColor: c.butter }}>
                  <Text style={{ fontFamily: F.fig6, fontSize: 14, color: c.navy }}>{editing ? 'Keep as is' : 'Skip'}</Text>
                </Pressable>
              </View>
            ) : null}
            {step !== 'gender' ? <View style={{ paddingHorizontal: 16, paddingBottom: 12 }}>
              <View style={[{ flexDirection: 'row', alignItems: 'flex-end', gap: 8, paddingVertical: 6, paddingLeft: 20, paddingRight: 6, borderRadius: 28, backgroundColor: c.white }, shadow.input]}>
                <TextInput
                  accessibilityLabel="Your answer"
                  autoCapitalize={step === 'name' ? 'words' : 'sentences'}
                  keyboardType={step === 'age' ? 'number-pad' : 'default'}
                  maxLength={step === 'name' ? 80 : step === 'age' ? 2 : MAX_LONG}
                  multiline={step !== 'name' && step !== 'age'}
                  onChangeText={setText}
                  onSubmitEditing={submit}
                  placeholder={placeholder[step]}
                  placeholderTextColor="#8A8478"
                  value={text}
                  style={{ flex: 1, minWidth: 0, minHeight: 48, maxHeight: 120, paddingVertical: 12, fontFamily: F.fig4, fontSize: 16, color: c.navy, textAlignVertical: 'center' }}
                />
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Send answer"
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
