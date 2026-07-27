import { createCliRenderer } from "@opentui/core";
import { createRoot } from "@opentui/react";
import { PracticeSession, ReviewSession } from "@/tui/app.tsx";

export async function runTui(session: "practice" | "review"): Promise<void> {
  let resolveDestroyed = () => {};
  const destroyed = new Promise<void>((resolve) => { resolveDestroyed = resolve; });
  const renderer = await createCliRenderer({
    exitOnCtrlC: false,
    screenMode: "alternate-screen",
    onDestroy: resolveDestroyed,
  });
  const Session = session === "review" ? ReviewSession : PracticeSession;
  createRoot(renderer).render(<Session />);
  await destroyed;
}
