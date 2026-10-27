import { Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { Avatar, WizardArt } from '../components/art';
import { FieldLabel, HelpPill, Input, KeyboardView, PillButton, Screen } from '../components/ui';
import { c, F, shadow } from '../theme';
import type { RaiseSafe } from '../state/useRaiseSafe';

const h1 = { fontFamily: F.fre6, fontSize: 30, lineHeight: 33.6, color: c.navy } as const;
const sub = { fontFamily: F.fig4, fontSize: 16, lineHeight: 24, color: c.gray } as const;

function Area({ id, label, placeholder, value, onChange, bg }: { id: string; label: string; placeholder: string; value: string; onChange: (v: string) => void; bg: 'butter' | 'sky' | 'white' }) {
  const fill = bg === 'butter' ? c.butter : bg === 'sky' ? c.sky : c.white;
  return (
    <View style={[{ gap: 8, paddingVertical: 16, paddingHorizontal: 18, borderRadius: 24, backgroundColor: fill }, bg === 'white' && shadow.card]}>
      <Text nativeID={id} style={{ fontFamily: F.fre6, fontSize: 18, color: c.navy }}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        accessibilityLabelledBy={id}
        maxLength={500}
        multiline
        onChangeText={onChange}
        placeholder={placeholder}
        placeholderTextColor="#8A8478"
        textAlignVertical="top"
        value={value}
        style={[{ minHeight: 70, borderRadius: 16, paddingHorizontal: 16, paddingVertical: 12, fontFamily: F.fig4, fontSize: 15, color: c.navy, backgroundColor: c.white }, bg === 'white' && { borderWidth: 1.5, borderColor: c.outline }]}
      />
    </View>
  );
}

export function WizardScreen({ s }: { s: RaiseSafe }) {
  const step = s.wizardStep;
  const editing = s.wizardMode === 'edit';
  const name = s.childName.trim();
  const ageNumber = s.childAge.trim();

  const back = () => (step > 1 ? s.setWizardStep(step - 1) : editing ? s.closeWizard() : undefined);
  const next = () => {
    if (step === 1 && !name) return;
    s.setWizardStep(step + 1);
  };

  return (
    <Screen>
      <KeyboardView>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, paddingTop: 16, paddingHorizontal: 20 }}>
          <View accessibilityLabel={`Step ${step} of 3`} style={{ flex: 1, gap: 6 }}>
            <View style={{ flexDirection: 'row', gap: 6 }}>
              {[1, 2, 3].map((n) => (
                <View key={n} style={{ flex: 1, height: 8, borderRadius: 999, backgroundColor: n <= step ? c.yellow : c.track }} />
              ))}
            </View>
            <Text style={{ fontFamily: F.fig6, fontSize: 13, color: c.gray }}>Step {step} of 3</Text>
          </View>
          <HelpPill onPress={() => s.setSheet('urgent')} />
        </View>

        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ flexGrow: 1 }}>
          {step === 1 ? (
            <>
              <View style={{ gap: 14, paddingTop: 26, paddingHorizontal: 24, paddingBottom: 20 }}>
                <WizardArt />
                <Text accessibilityRole="header" style={h1}>{editing ? 'Update the basics' : 'Who are we planning for?'}</Text>
                <Text style={sub}>{editing ? 'Change your child’s name or age.' : 'Add your child’s name to begin their raising plan.'}</Text>
              </View>
              <View style={[{ gap: 18, marginHorizontal: 16, paddingVertical: 22, paddingHorizontal: 20, borderRadius: 28, backgroundColor: c.white }, shadow.card]}>
                <View style={{ gap: 8 }}>
                  <FieldLabel>Child’s name</FieldLabel>
                  <Input accessibilityLabel="Child’s name" autoCapitalize="words" maxLength={80} onChangeText={s.setChildName} placeholder="e.g. Neema" value={s.childName} />
                </View>
                <View style={{ gap: 8 }}>
                  <FieldLabel optional>Age</FieldLabel>
                  <Input accessibilityLabel="Age, optional" keyboardType="number-pad" maxLength={2} onChangeText={s.setChildAge} placeholder="0–25" style={{ width: 130 }} value={s.childAge} />
                </View>
              </View>
              <Text style={{ paddingTop: 14, paddingHorizontal: 28, fontFamily: F.fig4, fontSize: 14, color: c.gray }}>This profile stays private to you.</Text>
            </>
          ) : null}

          {step === 2 ? (
            <>
              <View style={{ gap: 6, paddingTop: 24, paddingHorizontal: 24, paddingBottom: 18 }}>
                <Text accessibilityRole="header" style={h1}>Tell us about {name || 'your child'}</Text>
                <Text style={sub}>All optional. Add whatever helps.</Text>
              </View>
              <View style={{ gap: 12, paddingHorizontal: 16 }}>
                <Area id="lbl-int" bg="butter" label={`What does ${name || 'your child'} love?`} placeholder="Drawing, football, bedtime stories…" value={s.childInterests} onChange={s.setChildInterests} />
                <Area id="lbl-chl" bg="sky" label="What feels hard right now?" placeholder="Bedtime, sharing, big feelings…" value={s.childChallenges} onChange={s.setChildChallenges} />
                <Area id="lbl-gls" bg="white" label="What would you like to grow together?" placeholder="Calmer mornings, more patience…" value={s.childGoals} onChange={s.setChildGoals} />
                <Text style={{ paddingHorizontal: 8, fontFamily: F.fig4, fontSize: 13, color: c.gray }}>Up to 500 characters each.</Text>
              </View>
            </>
          ) : null}

          {step === 3 ? (
            <>
              <View style={{ gap: 6, paddingTop: 24, paddingHorizontal: 24, paddingBottom: 18 }}>
                <Text accessibilityRole="header" style={h1}>Here’s {name || 'your child'}’s plan, so far</Text>
                <Text style={sub}>Coaching uses only what you save here.</Text>
              </View>
              <View style={[{ marginHorizontal: 16, borderRadius: 28, backgroundColor: c.white, overflow: 'hidden' }, shadow.card]}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, padding: 20, backgroundColor: c.blue }}>
                  <Avatar size={56} />
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontFamily: F.fre6, fontSize: 22, color: c.white }}>{name || 'Your child'}</Text>
                    <Text style={{ fontFamily: F.fig4, fontSize: 14, color: c.skyPale }}>{ageNumber ? `${ageNumber} years old` : 'Age not added'}</Text>
                  </View>
                  <Pressable accessibilityRole="button" onPress={() => s.setWizardStep(1)} style={{ height: 44, paddingHorizontal: 14, borderRadius: 999, justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.18)' }}>
                    <Text style={{ fontFamily: F.fig7, fontSize: 14, color: c.white }}>Edit</Text>
                  </Pressable>
                </View>
                {[
                  { label: 'Loves', value: s.childInterests.trim() },
                  { label: 'Finding hard', value: s.childChallenges.trim() },
                  { label: 'Growing together', value: s.childGoals.trim() },
                ].map((row, index, all) => (
                  <View key={row.label} style={{ gap: 4, paddingVertical: 16, paddingHorizontal: 20, borderBottomWidth: index < all.length - 1 ? 1 : 0, borderBottomColor: c.line }}>
                    <Text style={{ fontFamily: F.fig7, fontSize: 13, color: c.gray }}>{row.label}</Text>
                    <Text style={{ fontFamily: F.fig4, fontSize: 16, lineHeight: 22, color: row.value ? c.navy : c.gray }}>{row.value || 'Not added yet — that’s fine'}</Text>
                  </View>
                ))}
              </View>
            </>
          ) : null}

          {s.wizardError ? <Text accessibilityRole="alert" style={{ paddingTop: 12, paddingHorizontal: 28, fontFamily: F.fig6, fontSize: 14, color: c.red }}>{s.wizardError}</Text> : null}
          <View style={{ flex: 1, minHeight: 20 }} />
          <View style={{ flexDirection: 'row', gap: 12, paddingHorizontal: 20, paddingTop: 12, paddingBottom: 28 }}>
            {step === 1 && !editing ? (
              <PillButton label="Back" kind="disabled" disabled flex={1} fontSize={16} />
            ) : (
              <PillButton label={step === 1 ? 'Cancel' : 'Back'} kind="white" flex={1} fontSize={16} onPress={back} />
            )}
            {step < 3 ? (
              <PillButton label="Continue" flex={2} disabled={step === 1 && !name} onPress={next} />
            ) : (
              <PillButton label={s.wizardBusy ? 'Saving…' : editing ? 'Save profile' : 'Create raising plan'} flex={2} kind={s.wizardBusy ? 'busy' : 'primary'} disabled={s.wizardBusy} onPress={s.saveChild} />
            )}
          </View>
        </ScrollView>
      </KeyboardView>
    </Screen>
  );
}
