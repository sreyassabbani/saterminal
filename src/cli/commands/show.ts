import { z } from "zod";
import { formatQuestion } from "@/cli/reports/question.ts";
import { findQuestion } from "@/questions/local-bank.ts";

export const description = "Inspect a question by ID";
export const args = z.tuple([
  z.string(),
]);

export async function showQuestion(id: string): Promise<string> {
  const question = await findQuestion(id);
  if (!question) throw new Error(`question ${id} was not found.`);
  return formatQuestion(question);
}
