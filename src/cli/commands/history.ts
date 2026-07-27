import { z } from "zod";
import { loadAttempts } from "@/database/progress-repository.ts";
import { history } from "@/progress/history.ts";
import { formatHistory } from "@/cli/reports/history.ts";
import { outputMode, reportColor, reportOptions } from "@/cli/report-options.ts";

export const description = "Show answered questions";
export const options = reportOptions.extend({
  wrong: z.boolean(),
  corrected: z.boolean(),
  limit: z.number().int().positive().optional(),
  since: z.string().optional(),
});
type Options = z.infer<typeof options>;

export function showHistory(options: Options): string {
  return formatHistory(history(loadAttempts().values(), options), {
    mode: outputMode(options),
    color: reportColor(options),
  });
}
