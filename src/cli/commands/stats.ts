import { loadAttemptEvents, loadAttempts } from "@/database/progress-repository.ts";
import { activity } from "@/progress/activity.ts";
import { progressStatistics } from "@/progress/statistics.ts";
import { formatStats } from "@/cli/reports/stats.ts";
import { outputMode, reportColor, reportOptions, type ReportOptions } from "@/cli/report-options.ts";

export const description = "Show progress, streak, and recent activity";
export const options = reportOptions;

export function showStats(options: ReportOptions): string {
  const attempts = loadAttempts();
  return formatStats(progressStatistics(attempts.values()), activity(loadAttemptEvents()), {
    mode: outputMode(options),
    color: reportColor(options),
  });
}
