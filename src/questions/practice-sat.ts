import { spawn } from "node:child_process";
import type { Question } from "@/questions/question.ts";

export const practiceSatSite = "https://practicesat.vercel.app";

export function questionPageUrl(question: Question): string {
  return `${practiceSatSite}/question/${encodeURIComponent(question.id)}`;
}

export function openQuestionPage(question: Question): void {
  const url = questionPageUrl(question);
  if (process.platform === "win32") {
    const child = spawn("cmd", ["/c", "start", "", url], { detached: true, stdio: "ignore" });
    child.unref();
    return;
  }
  const command = process.platform === "darwin" ? "open" : "xdg-open";
  const child = spawn(command, [url], { detached: true, stdio: "ignore" });
  child.unref();
}
