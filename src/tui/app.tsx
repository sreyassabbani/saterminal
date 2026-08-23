import { useRenderer } from "@opentui/react";
import { useCallback, useEffect, useState } from "react";
import { errorMessage } from "@/errors.ts";
import { loadFocus, saveFocus } from "@/database/focus-repository.ts";
import { dataDirectoryExists } from "@/database/index.ts";
import { loadAttemptEvents, loadAttempts } from "@/database/progress-repository.ts";
import { dataDirectory, displayPath } from "@/local-data/paths.ts";
import { ensureLocalData } from "@/local-data/setup.ts";
import { answerQuestion } from "@/practice/answer-question.ts";
import {
  emptyQueueMessage,
  questionsToReview,
  skipQuestion,
  takeNextQuestion,
  unansweredQuestions,
  type QuestionQueue,
} from "@/practice/question-queue.ts";
import { weakPracticeFocus } from "@/practice/weak-focus.ts";
import { defaultPreferences, loadPreferences, savePreferences, type Preferences, type ReviewPreferences } from "@/preferences/index.ts";
import { activity } from "@/progress/activity.ts";
import type { AnswerRecord, Attempt, AttemptEvent } from "@/progress/attempt.ts";
import { progressStatistics } from "@/progress/statistics.ts";
import type { Focus } from "@/questions/focus.ts";
import { defaultFocus } from "@/questions/focus.ts";
import { findQuestion, loadQuestionBank } from "@/questions/local-bank.ts";
import type { Question } from "@/questions/question.ts";
import { Box, Text } from "@/tui/components/primitives.tsx";
import { useInput } from "@/tui/hooks/use-input.ts";
import { useTerminalSize } from "@/tui/hooks/use-terminal-size.ts";
import { DetailScreen } from "@/tui/screens/detail.tsx";
import { FocusScreen } from "@/tui/screens/focus.tsx";
import { HistoryScreen } from "@/tui/screens/history.tsx";
import { HomeScreen, type HomeDestination } from "@/tui/screens/home.tsx";
import { PracticeScreen } from "@/tui/screens/practice.tsx";
import { PreferencesScreen } from "@/tui/screens/preferences.tsx";
import { ResultScreen } from "@/tui/screens/result.tsx";
import { SetupScreen } from "@/tui/screens/setup.tsx";
import { SummaryScreen } from "@/tui/screens/summary.tsx";

type View = "setup" | "loading" | "home" | "focus" | "preferences" | "practice" | "result" | "history" | "summary" | "detail" | "error";

type StudyRecords = {
  attempts: ReadonlyMap<string, Attempt>;
  events: readonly AttemptEvent[];
  reviewPreferences: ReviewPreferences;
  focus: Focus;
};

type Destination = HomeDestination | "home";

const loadingFrames = ["◐", "◓", "◑", "◒"];

export function PracticeSession() {
  return <StudyShell initialDestination="home" />;
}

export function ReviewSession() {
  return <StudyShell initialDestination="review" />;
}

function StudyShell({ initialDestination }: { initialDestination: Destination }) {
  const renderer = useRenderer();
  const exit = useCallback(() => renderer.destroy(), [renderer]);
  const terminal = useTerminalSize();
  const [view, setView] = useState<View>("loading");
  const [focus, setFocus] = useState<Focus>(defaultFocus);
  const [attempts, setAttempts] = useState<ReadonlyMap<string, Attempt>>(() => new Map());
  const [events, setEvents] = useState<readonly AttemptEvent[]>([]);
  const [preferences, setPreferences] = useState<Preferences>(() => structuredClone(defaultPreferences));
  const [bankSize, setBankSize] = useState(0);
  const [question, setQuestion] = useState<Question>();
  const [detail, setDetail] = useState<{ question: Question; attempt: Attempt }>();
  const [result, setResult] = useState<AnswerRecord>();
  const [notice, setNotice] = useState<string>();
  const [error, setError] = useState<string>();
  const [queue, setQueue] = useState<QuestionQueue>(() => unansweredQuestions());

  const showNextQuestion = useCallback(async (
    currentQueue = queue,
    currentAttempts = attempts,
    currentFocus = focus,
  ) => {
    setView("loading");
    try {
      const next = await takeNextQuestion(currentQueue, currentAttempts, currentFocus);
      setQueue(next.queue);
      if (!next.question) {
        setNotice(emptyQueueMessage(next.queue));
        setView("home");
        return;
      }
      setQuestion(next.question);
      setResult(undefined);
      setView("practice");
    } catch (cause) {
      setError(errorMessage(cause));
      setView("error");
    }
  }, [attempts, focus, queue]);

  const openDestination = async (destination: Destination, records: StudyRecords) => {
    setNotice(undefined);
    if (destination === "home") setView("home");
    else if (destination === "focus") setView("focus");
    else if (destination === "preferences") setView("preferences");
    else if (destination === "stats") setView("summary");
    else if (destination === "history") setView("history");
    else if (destination === "practice") {
      await showNextQuestion(unansweredQuestions(), records.attempts, records.focus);
    } else if (destination === "review") {
      const reviewQueue = questionsToReview(records.attempts.values(), records.events, records.reviewPreferences);
      if (reviewQueue.kind === "review" && !reviewQueue.pendingIds.length) {
        setNotice(`No missed questions are ready. Review requires ${records.reviewPreferences.minimumDays} days and ${records.reviewPreferences.minimumAnswersAfter} later answers.`);
        setView("home");
      } else {
        await showNextQuestion(reviewQueue, records.attempts, records.focus);
      }
    } else {
      const weakFocus = weakPracticeFocus(records.attempts.values(), records.focus);
      if (!weakFocus) {
        setNotice("Answer a few questions first; no weak skills are known yet.");
        setView("home");
      } else {
        await showNextQuestion(unansweredQuestions(), records.attempts, weakFocus);
      }
    }
  };

  const currentRecords = (): StudyRecords => ({
    attempts,
    events,
    reviewPreferences: preferences.review,
    focus,
  });

  const initialize = useCallback(async () => {
    setView("loading");
    try {
      await ensureLocalData();
      const currentPreferences = await loadPreferences();
      const records: StudyRecords = {
        attempts: loadAttempts(),
        events: loadAttemptEvents(),
        reviewPreferences: currentPreferences.review,
        focus: loadFocus(),
      };
      const bank = await loadQuestionBank();
      setAttempts(records.attempts);
      setEvents(records.events);
      setFocus(records.focus);
      setPreferences(currentPreferences);
      setBankSize(bank.questions.length);
      await openDestination(initialDestination, records);
    } catch (cause) {
      setError(errorMessage(cause));
      setView("error");
    }
  }, [initialDestination]);

  useEffect(() => {
    void dataDirectoryExists()
      .then((exists) => { if (exists) void initialize(); else setView("setup"); })
      .catch((cause) => { setError(errorMessage(cause)); setView("error"); });
  }, [initialize]);

  const navigate = useCallback((next: View) => {
    setNotice(undefined);
    setView(next);
  }, []);

  useInput((input) => {
    if (input === "q") exit();
    else if (view === "practice" || view === "result") {
      if (input === "m") navigate("home");
    } else if (view === "error" || view === "loading" || view === "setup") return;
    else if (input === "m") navigate("home");
    else if (view !== "home" && view !== "preferences" && input === "f") navigate("focus");
    else if (view !== "home" && view !== "preferences" && view !== "summary" && input === "h") navigate("history");
    else if (view !== "home" && view !== "preferences" && input === "s") navigate("summary");
    else if (view !== "home" && view !== "preferences" && input === "p") {
      if (question) navigate("practice");
      else void showNextQuestion(unansweredQuestions());
    }
  });

  const answer = async (choice: string, durationSeconds: number) => {
    if (!question) return;
    setView("loading");
    try {
      const answerResult = await answerQuestion({ attempts, question, answer: choice, durationSeconds });
      setAttempts((current) => new Map(current).set(answerResult.attempt.questionId, answerResult.attempt));
      setEvents((current) => [...current, answerResult.event]);
      setResult(answerResult);
      setView("result");
    } catch (cause) {
      setError(errorMessage(cause));
      setView("error");
    }
  };

  const updateFocus = (next: Focus) => {
    try {
      saveFocus(next);
      setFocus(next);
      setQuestion(undefined);
      setQueue(unansweredQuestions());
    } catch (cause) {
      setError(errorMessage(cause));
      setView("error");
    }
  };

  const updatePreferences = async (next: Preferences) => {
    setView("loading");
    try {
      await savePreferences(next);
      setPreferences(next);
      setNotice("Preferences saved.");
      setView("home");
    } catch (cause) {
      setError(errorMessage(cause));
      setView("error");
    }
  };

  const openHomeDestination = (destination: HomeDestination) => {
    void openDestination(destination, currentRecords());
  };

  const openAttempt = async (attempt: Attempt) => {
    setView("loading");
    try {
      const found = await findQuestion(attempt.questionId);
      if (found) {
        setDetail({ question: found, attempt });
        setView("detail");
      } else {
        setNotice(`Question ${attempt.questionId} is no longer in the local bank.`);
        setView("history");
      }
    } catch (cause) {
      setError(errorMessage(cause));
      setView("error");
    }
  };

  let content;
  if (view === "setup") {
    content = <SetupScreen location={displayPath(dataDirectory)} onAccept={() => void initialize()} onDecline={exit} />;
  } else if (view === "home") {
    const stats = progressStatistics(attempts.values());
    const currentActivity = activity(events);
    const reviewQueue = questionsToReview(attempts.values(), events, preferences.review);
    const weakFocus = weakPracticeFocus(attempts.values(), focus);
    content = (
      <HomeScreen
        stats={stats}
        activity={currentActivity}
        focus={focus}
        preferences={preferences}
        bankSize={bankSize}
        reviewEligible={reviewQueue.kind === "review" ? reviewQueue.pendingIds.length : 0}
        weakSkillCount={weakFocus?.skills.length ?? 0}
        notice={notice}
        onOpen={(destination) => void openHomeDestination(destination)}
      />
    );
  } else if (view === "focus") {
    content = <FocusScreen focus={focus} notice={notice} onChange={updateFocus} onStart={() => void showNextQuestion(unansweredQuestions())} />;
  } else if (view === "preferences") {
    content = <PreferencesScreen preferences={preferences} onSave={(next) => void updatePreferences(next)} onBack={() => setView("home")} />;
  } else if (view === "practice" && question) {
    content = (
      <PracticeScreen
        key={question.id}
        question={question}
        onAnswer={(choice, duration) => void answer(choice, duration)}
        onSkip={() => void showNextQuestion(skipQuestion(queue, question.id))}
      />
    );
  } else if (view === "result" && question && result) {
    content = <ResultScreen question={question} result={result} resultDetail={preferences.display.resultDetail} onNext={() => void showNextQuestion()} />;
  } else if (view === "history") {
    content = <HistoryScreen attempts={[...attempts.values()]} notice={notice} onOpen={(attempt) => void openAttempt(attempt)} />;
  } else if (view === "summary") {
    content = <SummaryScreen attempts={[...attempts.values()]} events={events} onOpen={(attempt) => void openAttempt(attempt)} onBack={() => setView("home")} />;
  } else if (view === "detail" && detail) {
    content = (
      <DetailScreen
        question={detail.question}
        attempt={detail.attempt}
        resultDetail={preferences.display.resultDetail}
        onBack={() => setView("history")}
      />
    );
  } else if (view === "error") {
    content = (
      <Box flexDirection="column">
        <Text bold color="red">Something went wrong.</Text>
        <Text>{error}</Text>
        <Text color="gray">Press q to quit.</Text>
      </Box>
    );
  } else {
    content = <Loading />;
  }

  return <Box width={terminal.width} height={terminal.height}>{content}</Box>;
}

function Loading() {
  const [frame, setFrame] = useState(0);
  useEffect(() => {
    const interval = setInterval(() => setFrame((current) => current + 1), 120);
    return () => clearInterval(interval);
  }, []);
  return <Text color="cyan">{loadingFrames[frame % loadingFrames.length]} Loading local SAT data</Text>;
}
