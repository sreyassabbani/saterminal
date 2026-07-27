import { loadFocus } from "@/database/focus-repository.ts";
import { formatFocus } from "@/cli/reports/focus.ts";
import { outputMode, reportColor, reportOptions, type ReportOptions } from "@/cli/report-options.ts";

export const description = "Show the current question focus";
export const options = reportOptions;

export function showFocus(options: ReportOptions): string {
  return formatFocus(loadFocus(), {
    mode: outputMode(options),
    color: reportColor(options),
  });
}
