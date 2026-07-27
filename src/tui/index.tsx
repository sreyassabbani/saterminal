import { defaultTheme, ThemeProvider } from "@inkjs/ui";
import { render } from "ink";
import { PracticeSession, ReviewSession } from "@/tui/app.tsx";

export async function runTui(session: "practice" | "review"): Promise<void> {
  const Session = session === "review" ? ReviewSession : PracticeSession;
  render(
    <ThemeProvider theme={defaultTheme}>
      <Session />
    </ThemeProvider>,
  );
}
