import type { Store } from "./ports.js";

/**
 * Synthetic sample data so a local run has something to show: one pronunciation
 * target and one open request for it. Never used outside local runs.
 */
export async function seedSample(store: Store, now: Date): Promise<void> {
  const at = now.toISOString();
  await store.putTarget({
    id: "sample-target",
    spokenLanguage: "pi",
    writtenForms: [
      { text: "Namo tassa bhagavato", language: "pi", script: "Latn" },
    ],
    context: "Opening line of the recitation (synthetic sample)",
    createdBy: "seed",
    createdAt: at,
  });
  await store.putRequest({
    id: "sample-request",
    targetId: "sample-target",
    instructions: [{ version: 1, text: "Say it once, calmly.", createdAt: at }],
    desiredSpeakers: 3,
    open: true,
    assignees: [],
    claims: [],
    createdBy: "seed",
    createdAt: at,
  });
}
