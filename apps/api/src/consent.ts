import type { AgreementAcceptance, ConsentSnapshot, Take } from "./domain.js";
import type { Store } from "./ports.js";

/** An optional use a volunteer can allow, one tick each (proposal §7). */
export type Use = keyof AgreementAcceptance["optional"];

export const uses = [
  "modelTraining",
  "voiceSynthesis",
  "datasetRelease",
  "publicRelease",
] as const satisfies readonly Use[];

/** What a take keeps of the volunteer's acceptance at the moment it is sent. */
export function snapshotOf(acceptance: AgreementAcceptance): ConsentSnapshot {
  return {
    agreementVersion: acceptance.agreementVersion,
    acceptedAt: acceptance.acceptedAt,
    credit: acceptance.credit,
    ...(acceptance.displayName ? { displayName: acceptance.displayName } : {}),
    optional: { ...acceptance.optional },
  };
}

/**
 * Whether a take may be used for an optional purpose. It must be approved and
 * its own snapshot must carry that exact tick. A take with no snapshot, or a
 * value that is not exactly `true`, is refused: the answer is no unless the
 * volunteer said yes to that use.
 */
export function mayUse(take: Take, use: Use): boolean {
  return take.status === "approved" && take.consent?.optional?.[use] === true;
}

/** The takes that may be used for a purpose. Every export or job goes through here. */
export function takesFor(takes: readonly Take[], use: Use): Take[] {
  return takes.filter((take) => mayUse(take, use));
}

/** The approved takes in the store that may be used for a purpose. */
export async function approvedTakesFor(
  store: Pick<Store, "listTakes">,
  use: Use,
): Promise<Take[]> {
  return takesFor(await store.listTakes({ status: "approved" }), use);
}
