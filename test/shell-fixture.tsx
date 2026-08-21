import { createTestRenderer } from "@opentui/core/testing";
import { createRoot } from "@opentui/react";
import { act, type ReactNode } from "react";
import { recordAnswer } from "@/database/progress-repository.ts";
import { databasePath, preferencesPath } from "@/local-data/paths.ts";
import { ensureLocalData } from "@/local-data/setup.ts";
import { loadPreferences, savePreferences } from "@/preferences/index.ts";
import { checkAnswer, type Question } from "@/questions/question.ts";
import { loadQuestionBank } from "@/questions/local-bank.ts";
import { hasHtmlTable } from "@/text/html.ts";
import { errorMessage } from "@/errors.ts";
import { createAnswerRecord } from "@/progress/attempt.ts";
import { PracticeSession, ReviewSession } from "@/tui/app.tsx";

// @ts-expect-error React uses this global to enforce test updates through act().
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

type FrameMap = Record<string, string>;
type ScenarioResult = FrameMap & { questionId?: string };

const scenarioName = process.argv[2];

async function main(): Promise<ScenarioResult> {
  const boot = await createTestRenderer({ width: 100, height: 30 });
  const root = createRoot(boot.renderer);
  const frames: FrameMap = {};

  const mount = (node: ReactNode) => {
    act(() => root.render(node));
  };
  const type = async (text: string) => {
    await act(async () => boot.mockInput.typeText(text));
  };
  const pressEnter = async () => {
    await act(async () => boot.mockInput.pressEnter());
  };
  const settle = async () => {
    await act(async () => boot.renderOnce());
  };
  const capture = () => boot.captureCharFrame();

  const waitUntil = async (predicate: (frame: string) => boolean, label: string): Promise<string> => {
    const deadline = Date.now() + 15000;
    for (;;) {
      await settle();
      const frame = capture();
      if (predicate(frame)) return frame;
      if (Date.now() > deadline) throw new Error(`timed out waiting for ${label}\n--- last frame ---\n${frame}`);
      await Bun.sleep(50);
    }
  };

  const prepareData = async (zeroThresholds: boolean): Promise<Question> => {
    await ensureLocalData();
    if (zeroThresholds) {
      const preferences = await loadPreferences();
      await savePreferences({ ...preferences, review: { minimumDays: 0, minimumAnswersAfter: 0 } });
    }
    const bank = await loadQuestionBank();
    const question = bank.questions.find((candidate) =>
      candidate.choices.length >= 2
      && candidate.choices.length <= 4
      && candidate.prompt.length < 160
      && !hasHtmlTable(candidate.passage, candidate.prompt, candidate.explanation, ...candidate.choices.map((choice) => choice.content))
    );
    if (!question) throw new Error("no usable practice question in the bank");
    return question;
  };

  const seedMissedAttempt = (question: Question): string => {
    const rightKey = question.correctAnswers[0]!;
    const missed = question.choices.find((choice) => !checkAnswer(question, choice.key)) ?? question.choices[0]!;
    recordAnswer(createAnswerRecord(undefined, question, missed.key, 5), databasePath);
    return rightKey;
  };

  switch (scenarioName) {
    case "setup": {
      mount(<PracticeSession />);
      frames.setup = await waitUntil((frame) => frame.includes("saterminal :: setup"), "the setup screen");
      await type("y");
      frames.home = await waitUntil((frame) => frame.includes("saterminal :: home"), "home after accepting setup");
      return frames;
    }
    case "resume": {
      await prepareData(false);
      mount(<PracticeSession />);
      frames.home = await waitUntil((frame) => frame.includes("saterminal :: home"), "home without setup");
      return frames;
    }
    case "review-empty": {
      await prepareData(true);
      mount(<ReviewSession />);
      frames.home = await waitUntil(
        (frame) => frame.includes("No missed questions are ready"),
        "the empty review notice on home",
      );
      return frames;
    }
    case "practice-hotkeys": {
      const question = await prepareData(true);
      seedMissedAttempt(question);
      mount(<ReviewSession />);
      frames.practice = await waitUntil((frame) => frame.includes("saterminal :: practice"), "review to open practice");
      for (const key of ["f", "h", "s", "p"]) {
        await type(key);
        await settle();
        frames[`after-${key}`] = capture();
      }
      await type("m");
      frames.homeAfterM = await waitUntil((frame) => frame.includes("saterminal :: home"), "home after m");
      return frames;
    }
    case "answer-flow": {
      const question = await prepareData(true);
      const rightKey = seedMissedAttempt(question);
      mount(<ReviewSession />);
      frames.practice = await waitUntil((frame) => frame.includes("saterminal :: practice"), "review to open practice");
      await type(rightKey.toLowerCase());
      await pressEnter();
      frames.result = await waitUntil((frame) => frame.includes("saterminal :: answer"), "the result screen");
      await pressEnter();
      frames.afterNext = await waitUntil((frame) => frame.includes("Review queue complete."), "the exhausted review notice");
      return { ...frames, questionId: question.id };
    }
    case "result-hotkeys": {
      const question = await prepareData(true);
      const rightKey = seedMissedAttempt(question);
      mount(<ReviewSession />);
      frames.practice = await waitUntil((frame) => frame.includes("saterminal :: practice"), "review to open practice");
      await type(rightKey.toLowerCase());
      await pressEnter();
      frames.result = await waitUntil((frame) => frame.includes("saterminal :: answer"), "the result screen");
      for (const key of ["p", "f", "h", "s"]) {
        await type(key);
        await settle();
        frames[`after-${key}`] = capture();
      }
      await pressEnter();
      frames.afterNext = await waitUntil((frame) => frame.includes("Review queue complete."), "the exhausted review notice");
      return { ...frames, questionId: question.id };
    }
    case "error": {
      await ensureLocalData();
      await Bun.write(preferencesPath, "{ broken json");
      mount(<PracticeSession />);
      frames.errorView = await waitUntil((frame) => frame.includes("Something went wrong"), "the error view");
      return frames;
    }
    default:
      throw new Error(`unknown scenario: ${scenarioName}`);
  }
}

main()
  .then((result) => {
    console.log(`RESULT:${JSON.stringify(result)}`);
    process.exit(0);
  })
  .catch((cause) => {
    console.log(`RESULT:${JSON.stringify({ error: errorMessage(cause) })}`);
    process.exit(1);
  });
