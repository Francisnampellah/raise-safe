import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import Svg, { Line, Path } from 'react-native-svg';
import { c, F } from '../theme';

export type WeekBucket = { start: Date; activities: number; checkIns: number; memories: number };

const PLOT_HEIGHT = 150;
const AXIS_WIDTH = 30;
const LABEL_HEIGHT = 22;
const MAX_BAR = 24;
const GAP = 2;
const RADIUS = 4;

const total = (week: WeekBucket) => week.activities + week.checkIns + week.memories;
const shortDate = (date: Date) => date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

/** Clean top value for the axis: even once it is above 4 so the midpoint tick is a whole number. */
function niceMax(max: number) {
  if (max <= 4) return 4;
  return Math.ceil(max / 2) * 2;
}

/** Column with a rounded top and a square baseline. */
function columnPath(x: number, width: number, height: number, baseline: number) {
  const r = Math.min(RADIUS, width / 2, height);
  const top = baseline - height;
  return `M${x},${baseline} L${x},${top + r} Q${x},${top} ${x + r},${top} L${x + width - r},${top} Q${x + width},${top} ${x + width},${top + r} L${x + width},${baseline} Z`;
}

function describe(week: WeekBucket, label: string) {
  const parts = [
    week.activities ? plural(week.activities, 'activity tried', 'activities tried') : '',
    week.checkIns ? plural(week.checkIns, 'check-in', 'check-ins') : '',
    week.memories ? plural(week.memories, 'memory saved', 'memories saved') : '',
  ].filter(Boolean);
  return `${label}: ${parts.length ? parts.join(', ') : 'nothing logged'}`;
}

/**
 * One series of columns, oldest week on the left. The selected week (this week until you tap another)
 * is the accent blue and the rest are a quieter blue, so one week reads as the story.
 */
export function WeeklyChart({ weeks }: { weeks: WeekBucket[] }) {
  const [width, setWidth] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [asList, setAsList] = useState(false);

  const count = weeks.length;
  const current = count - 1;
  const selected = picked ?? current;
  const totals = weeks.map(total);
  const top = niceMax(Math.max(...totals, 1));
  const plotWidth = Math.max(width - AXIS_WIDTH, 0);
  const slot = count ? plotWidth / count : 0;
  const barWidth = Math.min(MAX_BAR, Math.max(slot - GAP * 2, 4));
  const y = (value: number) => (value / top) * PLOT_HEIGHT;
  const labelFor = (index: number) => (index === current ? 'This week' : `Week of ${shortDate(weeks[index]!.start)}`);

  const thisWeek = totals[current] ?? 0;
  const lastWeek = totals[current - 1] ?? 0;
  const change = thisWeek - lastWeek;
  const headline = change === 0 ? 'Same as last week' : `${Math.abs(change)} ${change > 0 ? 'more' : 'fewer'} than last week`;
  const summary = `Things you did each week over the last ${count} weeks. This week ${thisWeek}. ${headline}.`;

  return (
    <View style={{ gap: 12 }}>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 10 }}>
        <Text style={{ fontFamily: F.fre6, fontSize: 40, lineHeight: 44, color: c.navy }}>{thisWeek}</Text>
        <View style={{ flexShrink: 1 }}>
          <Text style={{ fontFamily: F.fig7, fontSize: 14, color: c.navy }}>this week</Text>
          <Text style={{ fontFamily: F.fig4, fontSize: 13, color: c.gray }}>{change > 0 ? '▲ ' : change < 0 ? '▼ ' : ''}{headline}</Text>
        </View>
      </View>

      {asList ? (
        <View accessibilityLabel={summary} style={{ gap: 6 }}>
          {weeks.map((week, index) => (
            <View key={week.start.toISOString()} style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12 }}>
              <Text style={{ flexShrink: 1, fontFamily: index === current ? F.fig7 : F.fig4, fontSize: 14, color: c.navy }}>{labelFor(index)}</Text>
              <Text style={{ fontFamily: F.fig7, fontSize: 14, color: c.navy }}>{total(week)}</Text>
            </View>
          )).reverse()}
        </View>
      ) : (
        <View accessible accessibilityRole="image" accessibilityLabel={summary} onLayout={(event) => setWidth(event.nativeEvent.layout.width)}>
          {width > 0 ? (
            <View style={{ height: PLOT_HEIGHT + LABEL_HEIGHT + 14, paddingTop: 14 }}>
              <Svg width={width} height={PLOT_HEIGHT + 14}>
                {[0, top / 2, top].map((tick) => (
                  <Line key={tick} x1={AXIS_WIDTH} x2={width} y1={14 + PLOT_HEIGHT - y(tick)} y2={14 + PLOT_HEIGHT - y(tick)} stroke={tick === 0 ? c.handle : c.line} strokeWidth={1} />
                ))}
                {weeks.map((week, index) => {
                  const value = totals[index]!;
                  if (!value) return null;
                  const x = AXIS_WIDTH + index * slot + (slot - barWidth) / 2;
                  return <Path key={week.start.toISOString()} d={columnPath(x, barWidth, y(value), 14 + PLOT_HEIGHT)} fill={index === selected ? c.blue : c.hillDark} />;
                })}
              </Svg>

              {[0, top / 2, top].map((tick) => (
                <Text key={`t${tick}`} style={{ position: 'absolute', left: 0, width: AXIS_WIDTH - 8, textAlign: 'right', top: 14 + PLOT_HEIGHT - y(tick) - 8 + 0, fontFamily: F.fig4, fontSize: 11, color: c.gray }}>{tick}</Text>
              ))}

              {/* Only the selected week is labelled with its value, so the numbers never crowd the bars. */}
              {totals[selected] ? (
                <Text style={{ position: 'absolute', left: AXIS_WIDTH + selected * slot, width: slot, textAlign: 'center', top: 14 + PLOT_HEIGHT - y(totals[selected]!) - 20, fontFamily: F.fig7, fontSize: 13, color: c.navy }}>{totals[selected]}</Text>
              ) : null}

              {weeks.map((week, index) => (
                <Pressable
                  key={`p${week.start.toISOString()}`}
                  accessibilityRole="button"
                  accessibilityLabel={describe(week, labelFor(index))}
                  accessibilityState={{ selected: index === selected }}
                  onPress={() => setPicked(index)}
                  style={{ position: 'absolute', left: AXIS_WIDTH + index * slot, width: slot, top: 0, height: PLOT_HEIGHT + 14, alignItems: 'center', justifyContent: 'flex-end' }}
                />
              ))}

              {weeks.map((week, index) => (index === current || (current - index) % 2 === 0 ? (
                <Text key={`l${week.start.toISOString()}`} numberOfLines={1} style={{ position: 'absolute', left: AXIS_WIDTH + index * slot - 12, width: slot + 24, textAlign: 'center', top: PLOT_HEIGHT + 14 + 6, fontFamily: index === selected ? F.fig7 : F.fig4, fontSize: 11, color: index === selected ? c.navy : c.gray }}>
                  {index === current ? 'Now' : shortDate(week.start)}
                </Text>
              ) : null))}
            </View>
          ) : <View style={{ height: PLOT_HEIGHT + LABEL_HEIGHT + 14 }} />}
        </View>
      )}

      <Text accessibilityLiveRegion="polite" style={{ fontFamily: F.fig6, fontSize: 14, lineHeight: 20, color: c.navy }}>{describe(weeks[selected]!, labelFor(selected))}</Text>

      <Pressable accessibilityRole="button" onPress={() => setAsList((value) => !value)} style={{ alignSelf: 'flex-start', minHeight: 44, justifyContent: 'center' }}>
        <Text style={{ fontFamily: F.fig7, fontSize: 14, color: c.blue }}>{asList ? 'Show chart' : 'View as list'}</Text>
      </Pressable>
    </View>
  );
}
