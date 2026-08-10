import { describe, expect, test } from "bun:test";
import { normalizeFocus, selectedDomains, toggleDomain, toggleSkill } from "@/questions/focus.ts";
import { nextQuestion } from "@/questions/local-bank.ts";

describe("question selection", () => {
  test("derives domains from selected skills instead of storing two sources of truth", () => {
    const focus = normalizeFocus({ difficulties: ["H"], skills: ["WIC", "BOU"] });

    expect(selectedDomains(focus)).toEqual(["CAS", "SEC"]);
    expect(toggleSkill(focus, "WIC").skills).toEqual(["BOU"]);
    expect(toggleDomain(focus, "CAS").skills).toEqual(["WIC", "TSP", "CTC", "BOU"]);
  });

  test("normalizes the old domain-only focus without leaking it into the model", () => {
    expect(normalizeFocus({ difficulties: ["E"], domains: ["EOI"] })).toEqual({
      newOnly: false,
      difficulties: ["E"],
      skills: ["SYN", "TRA"],
    });
  });

  test("the bundled offline bank returns a focused, unanswered question", async () => {
    const question = await nextQuestion([], { newOnly: false, difficulties: ["H"], skills: ["WIC"] }, () => 0);

    expect(question).toMatchObject({ difficulty: "H", skill: "WIC", domain: "CAS" });
    expect(question?.choices.length).toBeGreaterThan(1);
  });

  test("limits selection to the newest tagged question-bank release", async () => {
    const question = await nextQuestion([], { newOnly: true, difficulties: ["E", "M", "H"], skills: ["CID", "INF", "COE", "WIC", "TSP", "CTC", "SYN", "TRA", "BOU", "FSS"] }, () => 0);

    expect(question?.addedAt).toBe("2026-07-30");
  });
});
