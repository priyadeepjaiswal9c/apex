import assert from "node:assert/strict";
import test from "node:test";
import seed from "../src/data/profile.seed.json";
import { parseResumeData } from "../src/lib/resume";
import { applyTailorPatch, isDerivedHighlight, type TailorPatch } from "../src/lib/tailor";

const profile = parseResumeData(seed);

function emptyPatch(): TailorPatch {
  return {
    rationale: "test",
    work: [],
    projects: [],
    skills: [],
    awardIdsInOrder: [],
  };
}

test("invented work bullets with no source overlap are rejected", () => {
  const invented = "Launched a quantum payments platform that generated $50 million in revenue.";
  assert.equal(isDerivedHighlight(invented, profile.work[0].highlights), false);

  const patch = emptyPatch();
  patch.work = [{ id: profile.work[0].id, highlights: [invented] }];
  const tailored = applyTailorPatch(profile, patch);
  assert.deepEqual(tailored.work[0].highlights, profile.work[0].highlights);
});

test("recognizable shortened source bullets remain eligible", () => {
  const rewrite = "Unified **14 OCR engines** and **9 LLM extractors** with **250+** automated tests.";
  assert.equal(isDerivedHighlight(rewrite, profile.work[0].highlights), true);
});

test("include:false projects stay dropped", () => {
  const patch = emptyPatch();
  patch.projects = [
    { id: profile.projects[0].id, include: false, highlights: [] },
  ];
  const tailored = applyTailorPatch(profile, patch);
  assert.equal(tailored.projects.some((project) => project.id === profile.projects[0].id), false);
  assert.equal(tailored.projects.length, profile.projects.length - 1);
});
