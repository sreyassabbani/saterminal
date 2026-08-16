import { useMemo, useState } from "react";
import { activity, type ActivityDay } from "@/progress/activity.ts";
import type { Attempt, AttemptEvent } from "@/progress/attempt.ts";
import { progressStatistics } from "@/progress/statistics.ts";
import { PaneTitle, Screen } from "@/tui/components/chrome.tsx";
import { Box, Text, type ReactNode, type TuiColor } from "@/tui/components/primitives.tsx";
import { useInput } from "@/tui/hooks/use-input.ts";
import { useTerminalSize } from "@/tui/hooks/use-terminal-size.ts";

type SummaryPane = "overview" | "heatmap" | "day";

export function SummaryScreen({ attempts, events, onOpen, onBack }: { attempts: readonly Attempt[]; events: readonly AttemptEvent[]; onOpen: (attempt: Attempt) => void; onBack: () => void }) {
  const values = attempts;
  const stats = progressStatistics(values);
  const currentActivity = activity(events);
  const { width, height } = useTerminalSize();
  const sideBySide = width >= 96;
  const [activePane, setActivePane] = useState<SummaryPane>("overview");
  const [selectedDay, setSelectedDay] = useState(() => currentActivity.days.length - 1);
  const [selectedExplicitly, setSelectedExplicitly] = useState(false);
  const [selectedAnswer, setSelectedAnswer] = useState(0);
  const selected = currentActivity.days[selectedDay];
  const attemptsById = useMemo(() => new Map(values.map((attempt) => [attempt.questionId, attempt])), [values]);
  const dayAttempts = selected ? events
    .filter((event) => localDate(event.answeredAt) === selected.date)
    .map((event) => attemptsById.get(event.questionId))
    .filter((attempt): attempt is Attempt => attempt !== undefined)
    .reverse() : [];
  const visibleAnswers = Math.max(3, height - 14);

  useInput((input, key) => {
    if (key.escape || input === "m") {
      onBack();
      return true;
    }
    if (key.tab) {
      setActivePane((pane) => nextPane(pane, sideBySide));
      return true;
    }
    if (activePane === "heatmap") {
      if (key.upArrow || input === "k") { moveDay(-1); return true; }
      if (key.downArrow || input === "j") { moveDay(1); return true; }
      if (key.leftArrow || input === "h") { moveDay(-7); return true; }
      if (key.rightArrow || input === "l") { moveDay(7); return true; }
    } else if (activePane === "day") {
      if (key.upArrow || input === "k") { setSelectedAnswer((value) => Math.max(0, value - 1)); return true; }
      if (key.downArrow || input === "j") { setSelectedAnswer((value) => Math.min(dayAttempts.length - 1, value + 1)); return true; }
      if (key.return && dayAttempts[selectedAnswer]) { onOpen(dayAttempts[selectedAnswer]); return true; }
    }

    function moveDay(distance: number) {
      setSelectedDay((value) => Math.max(0, Math.min(currentActivity.days.length - 1, value + distance)));
      setSelectedExplicitly(true);
      setSelectedAnswer(0);
    }
  });

  const overview = (
    <Box flexDirection="column">
      <Text>
        <Text bold>{stats.answered}</Text><Text color="gray"> answered  ·  </Text>
        <Text bold color={accuracyColor(stats.accuracy)}>{percent(stats.accuracy)}</Text><Text color="gray"> accuracy  ·  </Text>
        <Text color="cyan">{stats.averageSeconds.toFixed(1)}s</Text><Text color="gray"> avg  ·  </Text>
        <Text bold color="green">{currentActivity.streak}</Text><Text color="gray">-day streak</Text>
      </Text>
      <Box flexDirection="column" marginTop={1}>
        <Outcome label="correct" value={stats.correct} total={stats.answered} color="green" />
        <Outcome label="incorrect" value={stats.incorrect} total={stats.answered} color="red" />
        <Outcome label="corrected" value={stats.corrected} total={stats.answered} color="yellow" />
      </Box>
    </Box>
  );

  const footer = activePane === "heatmap"
    ? "hjkl move day · tab next section · esc/m home"
    : activePane === "day"
      ? "j/k move question · enter details · tab next section · esc/m home"
      : "tab heatmap · esc/m home";
  const dayTitle = selectedExplicitly && selected ? longDate(selected.date) : "Today";

  return (
    <Screen title="stats" detail={`${stats.mastered}/${stats.answered} mastered`} footer={footer} globalNavigation={false}>
      {sideBySide ? (
        <Box flexDirection="row" gap={4}>
          <Box width={Math.floor((width - 4) / 2)} flexDirection="column" gap={1}>
            <StatsPanel active={activePane === "overview"}>
              <PaneTitle active={activePane === "overview"}>Overview</PaneTitle>
              {overview}
            </StatsPanel>
            <StatsPanel active={activePane === "heatmap"}>
              <PaneTitle active={activePane === "heatmap"}>Activity</PaneTitle>
              <Text color="gray">{currentActivity.activeDays} active days  ·  {currentActivity.todayCount} today</Text>
              <ActivityLegend />
              <ActivityHeatmap days={currentActivity.days} selected={selectedDay} />
            </StatsPanel>
          </Box>
          <StatsPanel width={Math.floor((width - 4) / 2)} active={activePane === "day"}>
            <PaneTitle active={activePane === "day"}>{dayTitle}</PaneTitle>
            <DayAttempts day={selected} attempts={dayAttempts} selected={selectedAnswer} height={visibleAnswers} />
          </StatsPanel>
        </Box>
      ) : (
        <Box flexDirection="column" gap={1}>
          <StatsPanel active={activePane === "overview"}>
            <PaneTitle active={activePane === "overview"}>Overview</PaneTitle>
            {overview}
          </StatsPanel>
          <StatsPanel active={activePane === "heatmap"}>
            <PaneTitle active={activePane === "heatmap"}>Activity</PaneTitle>
            <Text color="gray">{currentActivity.activeDays} active days  ·  {currentActivity.todayCount} today</Text>
            <ActivityLegend />
            <ActivityHeatmap days={currentActivity.days} selected={selectedDay} />
          </StatsPanel>
        </Box>
      )}
    </Screen>
  );
}

function StatsPanel({ active, children, width }: { active: boolean; children: ReactNode; width?: number }) {
  return (
    <Box
      width={width}
      flexDirection="column"
      backgroundColor="#111827"
      border
      borderColor={active ? "#22d3ee" : "#334155"}
      paddingLeft={1}
      paddingRight={1}
      paddingTop={1}
      paddingBottom={1}
    >
      {children}
    </Box>
  );
}

function nextPane(current: SummaryPane, sideBySide: boolean): SummaryPane {
  if (current === "overview") return "heatmap";
  if (current === "heatmap" && sideBySide) return "day";
  return "overview";
}

function Outcome({ label, value, total, color }: { label: string; value: number; total: number; color: TuiColor }) {
  const filled = Math.round((total ? value / total : 0) * 20);
  return <Text><Text bold color={color}>{label.padEnd(10)}</Text> {String(value).padStart(3)}  <Text color={color}>{"█".repeat(filled)}</Text><Text color="gray">{"░".repeat(20 - filled)}</Text></Text>;
}

function ActivityHeatmap({ days, selected }: { days: readonly ActivityDay[]; selected: number }) {
  const weeks = Math.ceil(days.length / 7);
  return (
    <Box flexDirection="column" marginTop={1}>
      {Array.from({ length: 7 }, (_, weekday) => {
        const label = weekday === 1 ? "Mon" : weekday === 3 ? "Wed" : weekday === 5 ? "Fri" : "   ";
        return (
          <Text key={weekday}>
            <Text color="gray">{label} </Text>
            {Array.from({ length: weeks }, (_, week) => {
              const index = week * 7 + weekday;
              const day = days[index];
              return <Text key={day?.date ?? index} color={activityColor(day?.count ?? 0)} bold={index === selected} underline={index === selected}>{activityCell(day?.count ?? 0, index === selected)}</Text>;
            })}
          </Text>
        );
      })}
    </Box>
  );
}

function ActivityLegend() {
  return (
    <Text marginTop={1} color="gray">
      less <Text color="gray">□</Text><Text color="green">■</Text><Text color="cyan">■</Text><Text color="yellow">■</Text> more
    </Text>
  );
}

function DayAttempts({ day, attempts, selected, height }: { day: ActivityDay | undefined; attempts: readonly Attempt[]; selected: number; height: number }) {
  if (!day) return null;
  const start = Math.max(0, Math.min(selected - height + 1, attempts.length - height));
  return (
    <Box flexDirection="column">
      <Text color="gray">{day.count} submission{day.count === 1 ? "" : "s"}</Text>
      {attempts.length === 0 ? <Text color="gray" marginTop={1}>No questions answered.</Text> : (
        <Box flexDirection="column" marginTop={1}>
          {attempts.slice(start, start + height).map((attempt, offset) => {
            const active = start + offset === selected;
            return <Text key={`${attempt.questionId}-${offset}`} bold={active} color={active ? "yellow" : outcomeColor(attempt.outcome)}>{active ? ">" : " "} {attempt.questionId.padEnd(10)} {attempt.outcome.padEnd(10)} {shortTime(attempt.answeredAt)}</Text>;
          })}
        </Box>
      )}
    </Box>
  );
}

function activityCell(count: number, selected: boolean): string {
  if (selected) return count ? "▣" : "▢";
  return count ? "■" : "□";
}

function activityColor(count: number): TuiColor {
  if (count === 0) return "gray";
  if (count === 1) return "green";
  if (count <= 3) return "cyan";
  return "yellow";
}

function accuracyColor(value: number): TuiColor { return value >= 0.8 ? "green" : value >= 0.6 ? "yellow" : "red"; }
function outcomeColor(value: Attempt["outcome"]): TuiColor { return value === "correct" ? "green" : value === "incorrect" ? "red" : "yellow"; }
function percent(value: number): string { return `${Math.round(value * 100)}%`; }
function localDate(value: string): string { const date = new Date(value); return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`; }
function longDate(value: string): string { return new Date(`${value}T12:00:00`).toLocaleDateString(undefined, { weekday: "long", month: "short", day: "numeric" }); }
function shortTime(value: string): string { const date = new Date(value); return `${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`; }
