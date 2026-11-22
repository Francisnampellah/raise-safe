import { Pressable, ScrollView, Text, View } from 'react-native';
import { ScreenHeader, UrgentLink } from '../components/ui';
import { c, F, shadow, type as t } from '../theme';
import { articles } from '../content/articles';
import type { RaiseSafe } from '../state/useRaiseSafe';

const categoryKeys = { routine: 'article.cat.routine', feelings: 'article.cat.feelings', play: 'article.cat.play', sleep: 'article.cat.sleep', screens: 'article.cat.screens' } as const;

export function StudyScreen({ s }: { s: RaiseSafe }) {
  const tr = s.tr;
  const language = s.language;
  const open = articles.find((a) => a.id === s.articleId) ?? null;

  if (open) {
    const body = open[language];
    return (
      <ScrollView contentContainerStyle={{ gap: 12, paddingTop: 14, paddingHorizontal: 16, paddingBottom: 16 }}>
        <Pressable accessibilityRole="button" accessibilityLabel={tr('common.back')} onPress={() => s.setArticleId(null)} style={{ alignSelf: 'flex-start', minHeight: 44, justifyContent: 'center' }}>
          <Text style={{ fontFamily: F.fig7, fontSize: 14, color: c.blue }}>‹ {tr('common.back')}</Text>
        </Pressable>
        <View style={[{ gap: 10, padding: 22, borderRadius: 16, backgroundColor: c.blue }, shadow.card]}>
          <Text style={[t.eyebrow, { color: c.yellowSoft }]}>{tr(categoryKeys[open.category])} · {tr('study.minutes', { n: open.minutes })}</Text>
          <Text accessibilityRole="header" style={{ fontFamily: F.fre6, fontSize: 26, lineHeight: 30, color: c.white }}>{body.title}</Text>
          <Text style={{ fontFamily: F.fig4, fontSize: 15, lineHeight: 22, color: c.skyPale }}>{body.summary}</Text>
        </View>
        <View style={{ gap: 14, padding: 20, borderRadius: 16, backgroundColor: c.white }}>
          {body.body.map((paragraph, index) => (
            <Text key={index} style={{ fontFamily: F.fig4, fontSize: 16, lineHeight: 25, color: c.navy }}>{paragraph}</Text>
          ))}
        </View>
      </ScrollView>
    );
  }

  return (
    <ScrollView contentContainerStyle={{ gap: 12, paddingHorizontal: 16, paddingBottom: 16 }}>
      <View style={{ marginHorizontal: -16 }}><ScreenHeader title={tr('home.read')} sub={tr('study.sub')} /></View>
      {articles.map((article) => {
        const body = article[language];
        return (
          <Pressable key={article.id} accessibilityRole="button" accessibilityLabel={tr('study.read')} onPress={() => s.setArticleId(article.id)} style={[{ gap: 8, padding: 18, borderRadius: 16, backgroundColor: c.white }, shadow.card]}>
            <Text style={[t.eyebrow, { color: c.blueDark }]}>{tr(categoryKeys[article.category])} · {tr('study.minutes', { n: article.minutes })}</Text>
            <Text style={{ fontFamily: F.fre6, fontSize: 19, lineHeight: 24, color: c.navy }}>{body.title}</Text>
            <Text style={{ fontFamily: F.fig4, fontSize: 14, lineHeight: 20, color: c.body }}>{body.summary}</Text>
          </Pressable>
        );
      })}
      <UrgentLink onPress={() => s.setSheet('urgent')} />
    </ScrollView>
  );
}
