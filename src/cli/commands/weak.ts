import { loadAttempts } from "@/database/progress-repository.ts";
import { weaknesses } from "@/progress/weaknesses.ts";
import { formatWeaknesses } from "@/cli/reports/weaknesses.ts";
import { outputMode, reportColor, reportOptions, type ReportOptions } from "@/cli/report-options.ts";

export const description = "Rank skills that need the most work";
export const options = reportOptions;

export function showWeaknesses(options: ReportOptions): string {
  return formatWeaknesses(weaknesses(loadAttempts().values()), {
    mode: outputMode(options),
    color: reportColor(options),
  });
}
