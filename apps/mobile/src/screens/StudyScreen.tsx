import { useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { EmptyZzzArt } from '../components/art';
import { UrgentLink } from '../components/ui';
import { c, F, shadow, type as t } from '../theme';
import { articles } from '../content/articles';
import type { RaiseSafe } from '../state/useRaiseSafe';

const categoryKeys = { routine: 'article.cat.routine', feelings: 'article.cat.feelings', play: 'article.cat.play', sleep: 'article.cat.sleep', screens: 'article.cat.screens' } as const;

export function StudyScreen({ s }: { s: RaiseSafe }) {
  const tr = s.tr;
  const language = s.language;
  const [openId, setOpenId] = useState<string | null>(null);
  const open = articles.find((a) => a.id === openId) ?? null;

  if (open) {
    const body = open[language];
    return (
      <ScrollView contentContainerStyle={{ gap: 12, paddingTop: 14, paddingHorizontal: 16, paddingBottom: 16 }}>
        <Pressable accessibilityRole="button" accessibilityLabel={tr('common.back')} onPress={() => setOpenId(null)} style={{ alignSelf: 'flex-start', minHeight: 44, justifyContent: 'center' }}>
          <Text style={{ fontFamily: F.fig7, fontSize: 14, color: c.blue }}>‹ {tr('common.back')}</Text>
        </Pressable>
        <View style={[{ gap: 10, padding: 22, borderRadius: 28, backgroundColor: c.blue }, shadow.card]}>
          <Text style={[t.eyebrow, { color: c.yellowSoft }]}>{tr(categoryKeys[open.category])} · {tr('study.minutes', { n: open.minutes })}</Text>
          <Text accessibilityRole="header" style={{ fontFamily: F.fre6, fontSize: 26, lineHeight: 30, color: c.white }}>{body.title}</Text>
          <Text style={{ fontFamily: F.fig4, fontSize: 15, lineHeight: 22, color: c.skyPale }}>{body.summary}</Text>
        </View>
        <View style={{ gap: 14, padding: 20, borderRadius: 28, backgroundColor: c.white }}>
          {body.body.map((paragraph, index) => (
            <Text key={index} style={{ fontFamily: F.fig4, fontSize: 16, lineHeight: 25, color: c.navy }}>{paragraph}</Text>
          ))}
        </View>
      </ScrollView>
    );
  }

  return (
    <ScrollView contentContainerStyle={{ gap: 12, paddingTop: 14, paddingHorizontal: 16, paddingBottom: 16 }}>
      <View style={{ gap: 2, paddingHorizontal: 8, paddingBottom: 2 }}>
        <Text accessibilityRole="header" style={{ fontFamily: F.fre6, fontSize: 32, color: c.navy }}>{tr('study.title')}</Text>
        <Text style={{ fontFamily: F.fig4, fontSize: 15, color: c.gray }}>{tr('study.sub')}</Text>
      </View>
      {articles.map((article) => {
        const body = article[language];
        return (
          <Pressable key={article.id} accessibilityRole="button" accessibilityLabel={tr('study.read')} onPress={() => setOpenId(article.id)} style={[{ gap: 8, padding: 18, borderRadius: 26, backgroundColor: c.white }, shadow.card]}>
            <Text style={[t.eyebrow, { color: c.blueDark }]}>{tr(categoryKeys[article.category])} · {tr('study.minutes', { n: article.minutes })}</Text>
            <Text style={{ fontFamily: F.fre6, fontSize: 19, lineHeight: 24, color: c.navy }}>{body.title}</Text>
            <Text style={{ fontFamily: F.fig4, fontSize: 14, lineHeight: 20, color: c.body }}>{body.summary}</Text>
          </Pressable>
        );
      })}
      <View style={{ gap: 10, padding: 20, borderRadius: 26, backgroundColor: c.butterSoft }}>
        <EmptyZzzArt />
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Text accessibilityRole="header" style={{ flex: 1, fontFamily: F.fre6, fontSize: 20, color: c.navy }}>{tr('study.community')}</Text>
          <View style={{ paddingVertical: 6, paddingHorizontal: 12, borderRadius: 999, backgroundColor: c.yellow }}>
            <Text style={{ fontFamily: F.fig7, fontSize: 12, color: c.navy }}>{tr('study.comingSoon')}</Text>
          </View>
        </View>
        <Text style={{ fontFamily: F.fig4, fontSize: 14, lineHeight: 20, color: c.body }}>{tr('study.communitySub')}</Text>
      </View>
      <View style={{ gap: 10, padding: 20, borderRadius: 26, backgroundColor: c.sky }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Text accessibilityRole="header" style={{ flex: 1, fontFamily: F.fre6, fontSize: 20, color: c.navy }}>{tr('study.watch')}</Text>
          <View style={{ paddingVertical: 6, paddingHorizontal: 12, borderRadius: 999, backgroundColor: c.yellow }}>
            <Text style={{ fontFamily: F.fig7, fontSize: 12, color: c.navy }}>{tr('study.comingSoon')}</Text>
          </View>
        </View>
        <Text style={{ fontFamily: F.fig4, fontSize: 14, lineHeight: 20, color: c.body }}>{tr('study.watchSub')}</Text>
      </View>
      <UrgentLink onPress={() => s.setSheet('urgent')} />
    </ScrollView>
  );
}
