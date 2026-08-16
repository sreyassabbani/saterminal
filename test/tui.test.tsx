import { afterEach, describe, expect, test } from "bun:test";
import { TextAttributes, type CapturedFrame } from "@opentui/core";
import { createTestRenderer, type TestRenderer } from "@opentui/core/testing";
import { createRoot } from "@opentui/react";
import { act, useState } from "react";
import { Screen } from "@/tui/components/chrome.tsx";
import { defaultFocus } from "@/questions/focus.ts";
import type { Question } from "@/questions/question.ts";
import { Box, Text } from "@/tui/components/primitives.tsx";
import { useInput } from "@/tui/hooks/use-input.ts";
import { FocusScreen } from "@/tui/screens/focus.tsx";
import { HistoryScreen } from "@/tui/screens/history.tsx";
import { PracticeScreen } from "@/tui/screens/practice.tsx";
import { SummaryScreen } from "@/tui/screens/summary.tsx";

const renderers: TestRenderer[] = [];

// @ts-expect-error React uses this global to enforce test updates through act().
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

afterEach(() => {
  act(() => {
    while (renderers.length) renderers.pop()!.destroy();
  });
});

describe("tui", () => {
  test("renders the shared screen chrome and nested text", async () => {
    const setup = await createTestRenderer({ width: 60, height: 10 });
    renderers.push(setup.renderer);

    act(() => {
      createRoot(setup.renderer).render(
        <Screen title="test" detail="offline" footer="enter select" globalNavigation={false}>
          <Text><Text bold color="cyan">7</Text> questions</Text>
          <Box><Text>left</Text><Text>right</Text></Box>
        </Screen>,
      );
    });
    await act(() => setup.renderOnce());

    const frame = setup.captureCharFrame();
    expect(frame).toContain("saterminal :: test");
    expect(frame).toContain("offline");
    expect(frame).toContain("7 questions");
    expect(frame).toContain("leftright");
    expect(frame).toContain("enter select");
  });

  test("maps OpenTUI keyboard events to screen input", async () => {
    const setup = await createTestRenderer({ width: 30, height: 4 });
    renderers.push(setup.renderer);

    act(() => createRoot(setup.renderer).render(<InputFixture />));
    await act(() => setup.renderOnce());
    act(() => setup.mockInput.pressArrow("down"));
    await act(() => setup.renderOnce());
    act(() => setup.mockInput.pressEnter());
    await act(() => setup.renderOnce());

    const frame = setup.captureCharFrame();
    expect(frame).toContain("selected 1");
    expect(frame).toContain("submitted");
  });

  test("toggles newest-release questions from the focus screen", async () => {
    const setup = await createTestRenderer({ width: 100, height: 30 });
    renderers.push(setup.renderer);

    act(() => createRoot(setup.renderer).render(<FocusFixture />));
    await act(() => setup.renderOnce());
    expect(setup.captureCharFrame()).toContain("Newest release only");

    await act(async () => setup.mockInput.typeText(" "));
    await act(() => setup.renderOnce());

    expect(setup.captureCharFrame()).toContain("newest release · 10 skills");
  });

  test("blanks the practice screen while paused", async () => {
    const setup = await createTestRenderer({ width: 60, height: 12 });
    renderers.push(setup.renderer);

    act(() => createRoot(setup.renderer).render(
      <PracticeScreen question={question} onAnswer={() => {}} onSkip={() => {}} />,
    ));
    await act(() => setup.renderOnce());
    expect(setup.captureCharFrame()).toContain("Practice prompt");

    await act(async () => setup.mockInput.typeText(" "));
    await act(() => setup.renderOnce());

    const pausedFrame = setup.captureCharFrame();
    expect(pausedFrame).toContain("PAUSED");
    expect(pausedFrame).not.toContain("Practice prompt");
    expect(pausedFrame).not.toContain("saterminal :: practice");
    expect(pausedFrame).not.toContain("space pause");
  });

  test("crosses out and restores the highlighted practice answer", async () => {
    const setup = await createTestRenderer({ width: 60, height: 12 });
    renderers.push(setup.renderer);

    act(() => {
      createRoot(setup.renderer).render(
        <PracticeScreen question={question} onAnswer={() => {}} onSkip={() => {}} />,
      );
    });
    await act(() => setup.renderOnce());

    await act(() => setup.mockInput.pressTab());
    await act(() => setup.renderOnce());
    await act(async () => setup.mockInput.typeText("x"));
    await act(() => setup.renderOnce());
    expect(answerAttributes(setup, "First answer")).toBe(TextAttributes.BOLD | TextAttributes.STRIKETHROUGH);

    await act(async () => setup.mockInput.typeText("x"));
    await act(() => setup.renderOnce());
    expect(answerAttributes(setup, "First answer")).toBe(TextAttributes.BOLD);
  });

  test("opens an answered question from the selected stats day", async () => {
    const setup = await createTestRenderer({ width: 100, height: 30 });
    renderers.push(setup.renderer);
    const answeredAt = new Date().toISOString();
    const attempt = { questionId: "today", outcome: "correct" as const, answeredAt, durationSeconds: 42, skill: "CID" as const };
    const event = { questionId: "today", correct: true, answeredAt, durationSeconds: 42, difficulty: "E" as const, domain: "INI" as const, skill: "CID" as const };
    let opened: string | undefined;
    let returned = false;

    act(() => {
      createRoot(setup.renderer).render(
        <SummaryScreen attempts={[attempt]} events={[event]} onOpen={(value) => { opened = value.questionId; }} onBack={() => { returned = true; }} />,
      );
    });
    await act(() => setup.renderOnce());
    expect(setup.captureCharFrame()).toContain("1 answered");
    expect(setup.captureCharFrame()).toContain("Today");
    expect(setup.captureCharFrame()).toContain("less");

    await act(() => setup.mockInput.pressTab());
    await act(() => setup.mockInput.pressTab());
    await act(() => setup.mockInput.pressEnter());
    expect(opened).toBe("today");

    await act(async () => setup.mockInput.typeText("m"));
    expect(returned).toBe(true);
  });

  test("pages through history with ctrl-u and ctrl-d", async () => {
    const setup = await createTestRenderer({ width: 60, height: 12 });
    renderers.push(setup.renderer);
    const attempts = Array.from({ length: 12 }, (_, index) => ({
      questionId: `q${index}`,
      outcome: "correct" as const,
      answeredAt: new Date(2026, 0, index + 1).toISOString(),
      durationSeconds: 0,
    }));

    act(() => createRoot(setup.renderer).render(<HistoryScreen attempts={attempts} onOpen={() => {}} />));
    await act(() => setup.renderOnce());
    expect(setup.captureCharFrame()).toContain("> q11");

    act(() => setup.mockInput.pressKey("d", { ctrl: true }));
    await act(() => setup.renderOnce());
    expect(setup.captureCharFrame()).toContain("> q9");

    act(() => setup.mockInput.pressKey("u", { ctrl: true }));
    await act(() => setup.renderOnce());
    expect(setup.captureCharFrame()).toContain("> q11");
  });
});

const question: Question = {
  id: "practice-test",
  sourceId: "practice-test",
  difficulty: "E",
  domain: "INI",
  skill: "CID",
  prompt: "Practice prompt",
  choices: [
    { key: "A", content: "First answer" },
    { key: "B", content: "Second answer" },
  ],
  correctAnswers: ["A"],
};

function InputFixture() {
  const [selected, setSelected] = useState(0);
  const [submitted, setSubmitted] = useState(false);
  useInput((_input, key) => {
    if (key.downArrow) setSelected((value) => value + 1);
    if (key.return) setSubmitted(true);
  });
  return <Text>selected {selected} {submitted ? "submitted" : "waiting"}</Text>;
}

function FocusFixture() {
  const [focus, setFocus] = useState(defaultFocus);
  return <FocusScreen focus={focus} onChange={setFocus} onStart={() => {}} />;
}

function answerAttributes(setup: { captureSpans: () => CapturedFrame }, text: string): number | undefined {
  return setup.captureSpans().lines.flatMap((line) => line.spans).find((span) => span.text.includes(text))?.attributes;
}
