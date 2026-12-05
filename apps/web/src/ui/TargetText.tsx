import type { TargetView } from "../api/types";

/** Every written form of the target, each tagged with its own language and script. */
export function TargetText({ target }: { target: TargetView | null }) {
  if (!target) return null;
  return (
    <div className="space-y-1">
      {target.writtenForms.map((form) => (
        <p
          key={`${form.language}-${form.script}-${form.text}`}
          lang={`${form.language}-${form.script}`}
          className="text-2xl font-semibold"
        >
          {form.text}
        </p>
      ))}
    </div>
  );
}
