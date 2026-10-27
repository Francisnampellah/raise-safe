import { Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { Avatar, HumanArt, LockArt, StarArt } from '../components/art';
import { FieldLabel, KeyboardView, OptionPill, PillButton } from '../components/ui';
import { c, F, shadow } from '../theme';
import type { RaiseSafe } from '../state/useRaiseSafe';
import type { ChildMemory } from '../lib/api';

const card = [{ borderRadius: 28, backgroundColor: c.white }, shadow.card];
const h2 = { fontFamily: F.fre6, fontSize: 20, color: c.navy } as const;
const categories: { id: ChildMemory['category']; label: string }[] = [
  { id: 'preference', label: 'Preference' },
  { id: 'strength', label: 'Strength' },
  { id: 'routine', label: 'Routine' },
  { id: 'strategy', label: 'Strategy' },
];
const categoryLabel = (id: ChildMemory['category']) => categories.find((x) => x.id === id)?.label ?? id;

function Row({ label, danger, last, onPress }: { label: string; danger?: boolean; last?: boolean; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', minHeight: 56, borderBottomWidth: last ? 0 : 1, borderBottomColor: c.line }}>
      <Text style={{ fontFamily: danger ? F.fig7 : F.fig6, fontSize: 16, color: danger ? c.red : c.navy }}>{label}</Text>
      <Text style={{ color: danger ? c.red : c.gray, fontSize: 18 }}>›</Text>
    </Pressable>
  );
}

function Profile({ s }: { s: RaiseSafe }) {
  const active = s.activeChild;
  return (
    <ScrollView contentContainerStyle={{ paddingBottom: 16 }}>
      <View style={{ gap: 2, paddingTop: 14, paddingHorizontal: 24, paddingBottom: 16 }}>
        <Text accessibilityRole="header" style={{ fontFamily: F.fre6, fontSize: 32, color: c.navy }}>You</Text>
        <Text style={{ fontFamily: F.fig4, fontSize: 15, color: c.gray }}>{s.parentEmail}</Text>
      </View>
      <View style={{ gap: 12, paddingHorizontal: 16 }}>
        <Pressable accessibilityRole="button" onPress={s.openSupport} style={{ minHeight: 150, gap: 6, padding: 22, borderRadius: 32, backgroundColor: c.butter, overflow: 'hidden' }}>
          <HumanArt />
          <Text style={{ fontFamily: F.fre6, fontSize: 22, color: c.navy }}>Talk to a human</Text>
          <Text style={{ maxWidth: 190, fontFamily: F.fig4, fontSize: 14, lineHeight: 19.6, color: c.body }}>A real person from our team, always available.</Text>
          <View style={{ flex: 1, minHeight: 12 }} />
          <View style={{ alignSelf: 'flex-start', height: 44, paddingHorizontal: 18, borderRadius: 999, justifyContent: 'center', backgroundColor: c.navy }}>
            <Text style={{ fontFamily: F.fig7, fontSize: 14, color: c.white }}>Write to support</Text>
          </View>
        </Pressable>

        <View style={[...card, { gap: 14, paddingVertical: 18, paddingHorizontal: 20 }]}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <Text accessibilityRole="header" style={h2}>Your children</Text>
            <Pressable accessibilityRole="button" onPress={() => s.openWizard('create')} style={{ minHeight: 44, justifyContent: 'center' }}>
              <Text style={{ fontFamily: F.fig7, fontSize: 15, color: c.blue }}>+ Add</Text>
            </Pressable>
          </View>
          {s.children.length === 0 ? <Text style={{ fontFamily: F.fig4, fontSize: 15, color: c.gray }}>No children added yet.</Text> : null}
          {s.children.map((child) => {
            const isActive = child.id === active?.id;
            return (
              <Pressable key={child.id} accessibilityRole="button" accessibilityState={{ selected: isActive }} onPress={() => s.selectChild(child)} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 48 }}>
                <Avatar size={48} />
                <View style={{ flex: 1 }}>
                  <Text style={{ fontFamily: F.fig7, fontSize: 16, color: c.navy }}>{child.name}{child.age !== null ? `, ${child.age}` : ''}</Text>
                  <Text style={{ fontFamily: F.fig4, fontSize: 13, color: c.blueDark }}>{child.goals || child.challenges ? 'Ready for tailored coaching' : 'Add a goal to personalize coaching'}</Text>
                </View>
                {isActive && s.children.length > 1 ? <Text style={{ fontFamily: F.fig7, fontSize: 12, color: c.blueDark }}>Selected</Text> : null}
              </Pressable>
            );
          })}
          {active ? (
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <PillButton label="Edit profile" kind="cream" height={48} fontSize={15} flex={1} onPress={() => s.openWizard('edit')} />
              <PillButton label="Delete" kind="ghostRed" height={48} fontSize={15} flex={1} onPress={() => s.setSheet('delete-child')} />
            </View>
          ) : null}
        </View>

        {active ? (
          <Pressable accessibilityRole="button" onPress={() => s.setYouView('support')} style={{ flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 18, paddingHorizontal: 20, borderRadius: 26, backgroundColor: c.sky }}>
            <StarArt />
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={{ fontFamily: F.fre6, fontSize: 18, color: c.navy }}>Things to remember</Text>
              <Text style={{ fontFamily: F.fig4, fontSize: 13, color: c.body }}>What helps {active.name}, in your words</Text>
            </View>
            <Text style={{ fontSize: 20, color: c.blue }}>›</Text>
          </Pressable>
        ) : null}

        <View style={[...card, { gap: 10, padding: 20 }]}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <LockArt />
            <Text accessibilityRole="header" style={h2}>Your privacy</Text>
          </View>
          <Text style={{ fontFamily: F.fig4, fontSize: 15, lineHeight: 22.5, color: c.navy }}><Text style={{ fontFamily: F.fig7 }}>What we keep:</Text> the child profiles, chats, reflections and memories you save.</Text>
          <Text style={{ fontFamily: F.fig4, fontSize: 15, lineHeight: 22.5, color: c.navy }}><Text style={{ fontFamily: F.fig7 }}>What the coach sees:</Text> to reply, your message, recent chat, your child’s first name and saved profile, memories and feedback go to Google’s Gemini AI. Your email and account details don’t.</Text>
          <Text style={{ fontFamily: F.fig4, fontSize: 15, lineHeight: 22.5, color: c.navy }}><Text style={{ fontFamily: F.fig7 }}>What coaching isn’t:</Text> diagnosis, monitoring or crisis care.</Text>
          <Text style={{ fontFamily: F.fig4, fontSize: 15, lineHeight: 22.5, color: c.navy }}><Text style={{ fontFamily: F.fig7 }}>Your control:</Text> delete anything, any time.</Text>
        </View>

        <View style={[{ paddingVertical: 4, paddingHorizontal: 20, borderRadius: 26, backgroundColor: c.white }, shadow.card]}>
          <Row label="Sign out" onPress={() => void s.signOut()} />
          <Row label="Delete my account" danger last onPress={() => s.setSheet('delete-account')} />
        </View>
      </View>
    </ScrollView>
  );
}

function SupportAndMemory({ s }: { s: RaiseSafe }) {
  const active = s.activeChild;
  return (
    <KeyboardView>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 12, paddingTop: 14, paddingHorizontal: 16, paddingBottom: 16 }}>
        <View style={{ gap: 12, padding: 20, borderRadius: 28, backgroundColor: c.butter }}>
          <Text accessibilityRole="header" style={{ fontFamily: F.fre6, fontSize: 24, color: c.navy }}>Talk to a human</Text>
          <FieldLabel>How can we help?</FieldLabel>
          <TextInput
            accessibilityLabel="How can we help?"
            maxLength={1000}
            multiline
            onChangeText={s.setSupportMessage}
            placeholder="At least 10 characters"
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
            <PillButton label="Cancel" kind="white" height={52} fontSize={15} flex={1} style={{ shadowOpacity: 0, elevation: 0 }} onPress={() => s.setYouView('profile')} />
            <PillButton label={s.supportSending ? 'Sending…' : 'Send to support'} kind={s.supportSending ? 'busy' : 'navy'} disabled={s.supportSending} height={52} fontSize={16} flex={2} onPress={s.sendSupport} />
          </View>
          {s.supportRequests.length ? (
            <View style={{ gap: 8, paddingTop: 6 }}>
              {s.supportRequests.slice(0, 3).map((request) => (
                <View key={request.id} style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 10 }}>
                  <Text numberOfLines={1} style={{ flex: 1, fontFamily: F.fig4, fontSize: 14, color: c.navy }}>{request.message}</Text>
                  <Text style={{ fontFamily: F.fig7, fontSize: 14, color: request.status === 'open' ? c.blueDark : c.brown }}>{request.status === 'open' ? 'Sent' : 'Delivery pending'}</Text>
                </View>
              ))}
            </View>
          ) : null}
        </View>

        {active ? (
          <View style={{ gap: 14, padding: 20, borderRadius: 28, backgroundColor: c.white, ...shadow.card }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <StarArt size={40} />
              <Text accessibilityRole="header" style={{ flex: 1, fontFamily: F.fre6, fontSize: 22, color: c.navy }}>Things to remember about {active.name}</Text>
            </View>
            <View accessibilityRole="radiogroup" accessibilityLabel="Category" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {categories.map((cat) => (
                <OptionPill key={cat.id} role="radio" label={cat.label} selected={s.memoryCategory === cat.id} disabled={s.memorySaving} onPress={() => s.setMemoryCategory(cat.id)} />
              ))}
            </View>
            <TextInput
              accessibilityLabel="Memory note"
              maxLength={500}
              multiline
              onChangeText={s.setMemoryNote}
              placeholder="A five-minute drawing break helps after school."
              placeholderTextColor="#8A8478"
              textAlignVertical="top"
              value={s.memoryNote}
              style={{ minHeight: 74, borderRadius: 20, borderWidth: 1.5, borderColor: c.outline, paddingHorizontal: 18, paddingVertical: 14, fontFamily: F.fig4, fontSize: 16, color: c.navy }}
            />
            {s.memoryError ? <Text accessibilityRole="alert" style={{ fontFamily: F.fig6, fontSize: 14, color: c.red }}>{s.memoryError}</Text> : null}
            <PillButton label={s.memorySaving ? 'Saving…' : 'Save memory'} kind={s.memorySaving ? 'busy' : 'primary'} disabled={s.memorySaving} height={52} fontSize={16} onPress={s.saveMemory} />
            <View style={{ gap: 8 }}>
              {s.memories.length === 0 ? <Text style={{ fontFamily: F.fig4, fontSize: 14, color: c.gray }}>No memories saved yet.</Text> : null}
              {s.memories.map((memory, index) => (
                <View key={memory.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 12, paddingHorizontal: 14, borderRadius: 20, backgroundColor: index % 2 === 0 ? c.sky : c.butterSoft }}>
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text style={{ fontFamily: F.fig7, fontSize: 12, color: index % 2 === 0 ? c.blueDark : c.brown }}>{categoryLabel(memory.category)}</Text>
                    <Text style={{ fontFamily: F.fig4, fontSize: 15, lineHeight: 21, color: c.navy }}>{memory.note}</Text>
                  </View>
                  <Pressable accessibilityRole="button" accessibilityLabel={`Delete memory: ${memory.note}`} onPress={() => void s.removeMemory(memory.id)} style={{ height: 44, paddingHorizontal: 10, justifyContent: 'center' }}>
                    <Text style={{ fontFamily: F.fig7, fontSize: 14, color: c.red }}>Delete</Text>
                  </Pressable>
                </View>
              ))}
            </View>
          </View>
        ) : null}
      </ScrollView>
    </KeyboardView>
  );
}

export function YouScreen({ s }: { s: RaiseSafe }) {
  return s.youView === 'support' ? <SupportAndMemory s={s} /> : <Profile s={s} />;
}
