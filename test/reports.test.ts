import { describe, expect, test } from "bun:test";
import { ansi, type FormatSettings, type OutputMode } from "@/cli/reports/terminal-format.ts";
import { formatFocus } from "@/cli/reports/focus.ts";
import { formatHistory } from "@/cli/reports/history.ts";
import { formatQuestion } from "@/cli/reports/question.ts";
import { formatStats } from "@/cli/reports/stats.ts";
import { formatWeaknesses } from "@/cli/reports/weaknesses.ts";
import type { Difficulty, DomainCode, Question, SkillCode } from "@/questions/question.ts";
import { accuracyLevel } from "@/progress/accuracy-level.ts";
import type { Activity } from "@/progress/activity.ts";
import type { Attempt } from "@/progress/attempt.ts";
import type { ProgressStatistics } from "@/progress/statistics.ts";
import type { Weakness } from "@/progress/weaknesses.ts";

const modes: OutputMode[] = ["pretty", "plain", "json"];

function settings(mode: OutputMode, color = false): FormatSettings {
  return { mode, color };
}

const stats: ProgressStatistics = {
  answered: 10,
  correct: 8,
  incorrect: 1,
  corrected: 1,
  mastered: 9,
  accuracy: 0.85,
  averageSeconds: 42.5,
};

const activity: Activity = {
  streak: 3,
  activeDays: 5,
  todayCount: 2,
  totalAnswers: 10,
  days: [{ date: "2026-08-21", count: 2 }],
};

function attempt(overrides: Partial<Attempt> = {}): Attempt {
  return {
    questionId: "q1",
    outcome: "incorrect",
    answer: "B",
    answeredAt: "2026-02-01T14:30:00.000Z",
    durationSeconds: 30,
    difficulty: "M" as Difficulty,
    domain: "CAS" as DomainCode,
    skill: "WIC" as SkillCode,
    ...overrides,
  };
}

function weakness(overrides: Partial<Weakness> = {}): Weakness {
  return {
    skill: "WIC",
    label: "Words in Context",
    domain: "CAS",
    domainLabel: "Craft and Structure",
    total: 10,
    mastered: 8,
    missed: 2,
    accuracy: 0.8,
    averageSeconds: 25,
    ...overrides,
  };
}

describe("accuracy level", () => {
  test("grades on one shared scale", () => {
    const boundaries: Array<[number, ReturnType<typeof accuracyLevel>]> = [
      [1, "strong"],
      [0.8, "strong"],
      [0.799, "fair"],
      [0.6, "fair"],
      [0.599, "weak"],
      [0, "weak"],
    ];
    for (const [value, expected] of boundaries) expect(accuracyLevel(value)).toBe(expected);
  });
});

describe("stats report", () => {
  test("renders every output mode", () => {
    const rendered = modes.map((mode) => formatStats(stats, activity, settings(mode)));
    expect(JSON.parse(rendered[2])).toMatchObject({ answered: 10, accuracy: 0.85 });
    expect(rendered[1]).toContain("accuracy");
    expect(rendered[1]).toContain("85%");
    expect(rendered[0]).toContain("stats");
    expect(rendered[0]).toContain("3-day streak");
  });

  test("json renames activity days to heatmap", () => {
    const parsed = JSON.parse(formatStats(stats, activity, settings("json")));
    expect(parsed.activity.days).toBeUndefined();
    expect(parsed.activity.heatmap).toEqual([{ date: "2026-08-21", count: 2 }]);
  });

  test("colors overall accuracy on the shared scale", () => {
    const colored = (accuracy: number) => formatStats({ ...stats, accuracy }, activity, settings("pretty", true));
    expect(colored(0.85)).toContain(`${ansi.green}${ansi.bold}85%`);
    expect(colored(0.65)).toContain(`${ansi.yellow}${ansi.bold}65%`);
    expect(colored(0.59)).toContain(`${ansi.red}${ansi.bold}59%`);
  });

  test("plain and json stay uncolored even when color is requested", () => {
    for (const mode of ["plain", "json"] as const) {
      expect(formatStats(stats, activity, settings(mode, true))).not.toContain(ansi.reset);
    }
  });
});

describe("weaknesses report", () => {
  test("renders empty guidance per mode", () => {
    expect(formatWeaknesses([], settings("plain"))).toBe("No metadata-backed attempts yet.");
    expect(formatWeaknesses([], settings("pretty"))).toContain("No skill data yet.");
    expect(formatWeaknesses([], settings("json"))).toBe("[]");
  });

  test("plain mode lists skill rows in a stable table", () => {
    const output = formatWeaknesses([weakness()], settings("plain"));
    expect(output).toContain("skill");
    expect(output).toContain("WIC");
    expect(output).toContain("80%");
    expect(output).toContain("2");
    expect(output).toContain("10");
    expect(output).toContain("Words in Context");
  });

  test("colors skill accuracy on the unified scale", () => {
    const colored = (row: Weakness) => formatWeaknesses([row], settings("pretty", true));
    expect(colored(weakness({ accuracy: 0.85 }))).toContain(`${ansi.green}${ansi.bold} 85%`);
    expect(colored(weakness({ accuracy: 0.75 }))).toContain(`${ansi.yellow}${ansi.bold} 75%`);
    expect(colored(weakness({ accuracy: 0.4 }))).toContain(`${ansi.red}${ansi.bold} 40%`);
  });

  test("highlights missed counts in red", () => {
    expect(formatWeaknesses([weakness({ missed: 3 })], settings("pretty", true))).toContain(`${ansi.red} 3/10`);
    expect(formatWeaknesses([weakness({ missed: 0 })], settings("pretty", true))).toContain(`${ansi.gray} 0/10`);
  });
});

describe("history report", () => {
  test("renders empty guidance per mode", () => {
    expect(formatHistory([], settings("plain"))).toBe("No attempts matched.");
    expect(formatHistory([], settings("pretty"))).toContain("No attempts matched.");
    expect(formatHistory([], settings("json"))).toBe("[]");
  });

  test("plain mode keeps raw timestamps", () => {
    const output = formatHistory([attempt()], settings("plain"));
    expect(output).toContain("q1");
    expect(output).toContain("2026-02-01T14:30:00.000Z");
  });

  test("pretty mode summarizes outcomes and reformats timestamps", () => {
    const attempts = [
      attempt(),
      attempt({ questionId: "q2", outcome: "corrected", answer: "C", skill: "INF" }),
      attempt({ questionId: "q3", outcome: "correct" }),
    ];
    const output = formatHistory(attempts, settings("pretty"));
    expect(output).toContain("3 attempts");
    expect(output).toContain("2 mastered");
    expect(output).toContain("1 needs review");

    const date = new Date(attempts[0].answeredAt);
    const expected = `${String(date.getMonth() + 1).padStart(2, "0")}/${String(date.getDate()).padStart(2, "0")} ${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;
    expect(output).toContain(expected);
  });

  test("keeps unparsable timestamps verbatim", () => {
    const output = formatHistory([attempt({ answeredAt: "not-a-date" })], settings("pretty"));
    expect(output).toContain("not-a-date");
  });
});

describe("focus report", () => {
  const focus = { newOnly: true, difficulties: ["M", "H"] as Difficulty[], skills: ["WIC", "TSP"] as SkillCode[] };

  test("renders every output mode", () => {
    const rendered = modes.map((mode) => formatFocus(focus, settings(mode)));
    expect(JSON.parse(rendered[2])).toEqual({
      newOnly: true,
      difficulties: ["M", "H"],
      skills: ["WIC", "TSP"],
      domains: ["CAS"],
    });
    expect(rendered[1]).toContain("new only: yes");
    expect(rendered[1]).toContain("domains: CAS");
    expect(rendered[0]).toContain("Words in Context");
    expect(rendered[0]).toContain("Hard");
  });

  test("plain mode reports an unselected domain", () => {
    const narrowed = { newOnly: false, difficulties: ["E"] as Difficulty[], skills: ["BOU"] as SkillCode[] };
    expect(formatFocus(narrowed, settings("plain"))).toContain("new only: no");
    expect(formatFocus(narrowed, settings("plain"))).toContain("difficulties: E");
    expect(formatFocus(narrowed, settings("plain"))).toContain("skills: BOU");
    expect(JSON.parse(formatFocus(narrowed, settings("json")))).toMatchObject({ domains: ["SEC"] });
  });
});

describe("question report", () => {
  const question: Question = {
    id: "q9",
    sourceId: "source-q9",
    difficulty: "H",
    domain: "INI",
    skill: "INF",
    passage: "<p>A passage.</p>",
    prompt: "<p>What?</p>",
    choices: [
      { key: "A", content: "First" },
      { key: "B", content: "Second" },
    ],
    correctAnswers: ["B"],
    explanation: "<p>Because.</p>",
  };

  test("renders metadata, prompt, choices, and explanation without html", () => {
    const output = formatQuestion(question);
    expect(output).toContain("Question q9");
    expect(output).toContain("Hard · Information and Ideas · Inferences");
    expect(output).toContain("A passage.");
    expect(output).not.toContain("<p>");
    expect(output).toContain("A. First");
    expect(output).toContain("Correct answer: B");
    expect(output).toContain("Explanation");
    expect(output).toContain("Because.");
  });

  test("falls back when no explanation exists", () => {
    const unexplained = { ...question, explanation: undefined };
    delete unexplained.explanation;
    expect(formatQuestion(unexplained)).toContain("No explanation is available.");
  });
});
