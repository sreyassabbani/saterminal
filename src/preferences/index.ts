import { chmod, mkdir, rename } from "node:fs/promises";
import { basename, dirname, join } from "node:path";
import preferencesSchemaAsset from "./preferences.schema.json" with { type: "file" };
import { errorMessage } from "@/errors.ts";
import { preferencesPath } from "@/local-data/paths.ts";
import { z } from "zod";

export const resultDetailLevels = ["brief", "standard", "detailed"] as const;
export type ResultDetail = typeof resultDetailLevels[number];
export const bundledPreferencesSchemaPath = preferencesSchemaAsset as unknown as string;

const preferencesSchema = z.strictObject({
  $schema: z.string().optional(),
  review: z.strictObject({
    minimumDays: z.number().int().nonnegative().optional(),
    minimumAnswersAfter: z.number().int().nonnegative().optional(),
  }).optional(),
  display: z.strictObject({
    resultDetail: z.enum(resultDetailLevels).optional(),
    showTaxonomy: z.boolean().optional(),
  }).optional(),
});

export type ReviewPreferences = {
  minimumDays: number;
  minimumAnswersAfter: number;
};

export type Preferences = {
  review: ReviewPreferences;
  display: {
    resultDetail: ResultDetail;
  };
};

export const defaultPreferences: Preferences = {
  review: {
    minimumDays: 7,
    minimumAnswersAfter: 100,
  },
  display: {
    resultDetail: "standard",
  },
};

export async function ensurePreferences(path = preferencesPath): Promise<void> {
  if (await Bun.file(path).exists()) await savePreferences(await loadPreferences(path), path);
  else await savePreferences(defaultPreferences, path);
}

export async function loadPreferences(path = preferencesPath): Promise<Preferences> {
  let source: string;
  try {
    source = await Bun.file(path).text();
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return structuredClone(defaultPreferences);
    throw error;
  }

  try {
    return parsePreferences(JSON.parse(source));
  } catch (error) {
    throw new Error(`Invalid preferences at ${path}: ${errorMessage(error)}`);
  }
}

export async function savePreferences(preferences: Preferences, path = preferencesPath): Promise<void> {
  const normalized = parsePreferences(preferences);
  await mkdir(dirname(path), { recursive: true });
  await writePreferencesSchema(path);
  const temporaryPath = `${path}.${process.pid}.tmp`;
  const document = { $schema: `./${basename(schemaPathFor(path))}`, ...normalized };
  await Bun.write(temporaryPath, `${JSON.stringify(document, null, 2)}\n`);
  await chmod(temporaryPath, 0o600);
  await rename(temporaryPath, path);
}

export function parsePreferences(value: unknown): Preferences {
  const parsed = preferencesSchema.safeParse(value);
  if (!parsed.success) throw new Error(describePreferencesIssue(parsed.error.issues[0]!));
  const { review, display } = parsed.data;
  const legacyTaxonomy = display?.showTaxonomy;
  return {
    review: {
      minimumDays: review?.minimumDays ?? defaultPreferences.review.minimumDays,
      minimumAnswersAfter: review?.minimumAnswersAfter ?? defaultPreferences.review.minimumAnswersAfter,
    },
    display: {
      resultDetail: display?.resultDetail
        ?? (legacyTaxonomy !== undefined ? (legacyTaxonomy ? "detailed" : "standard") : defaultPreferences.display.resultDetail),
    },
  };
}

function describePreferencesIssue(issue: z.core.$ZodIssue): string {
  const field = issue.path.join(".");
  if (issue.code === "unrecognized_keys") return `unknown ${field || "preferences"} setting: ${issue.keys[0]}`;
  if (field === "review" || field === "display") return `${field} must be an object`;
  if (field.startsWith("review.")) return `${field} must be a non-negative integer`;
  if (field === "display.resultDetail") return `display.resultDetail must be one of: ${resultDetailLevels.join(", ")}`;
  if (field === "display.showTaxonomy") return "display.showTaxonomy must be a boolean";
  if (field === "$schema") return "$schema must be a string";
  if (!field) return "preferences must be an object";
  return `${field} is invalid`;
}

async function writePreferencesSchema(path: string): Promise<void> {
  const schemaPath = schemaPathFor(path);
  const temporaryPath = `${schemaPath}.${process.pid}.tmp`;
  await Bun.write(temporaryPath, Bun.file(bundledPreferencesSchemaPath));
  await chmod(temporaryPath, 0o600);
  await rename(temporaryPath, schemaPath);
}

function schemaPathFor(path: string): string {
  return join(dirname(path), "preferences.schema.json");
}
