import { useEffect, useRef, useSyncExternalStore } from "react";
import { createRecorder, type Recorder, type RecorderState } from "./recorder";
import { browserEnv } from "./support";

export function useRecorder(): { state: RecorderState; recorder: Recorder } {
  const ref = useRef<Recorder | null>(null);
  ref.current ??= createRecorder({
    env: browserEnv(),
    // Switch the meter off with VITE_LEVEL_METER=off at build time.
    levelMeter: import.meta.env.VITE_LEVEL_METER !== "off",
  });
  const recorder = ref.current;
  const state = useSyncExternalStore(recorder.subscribe, recorder.getState);
  useEffect(() => () => recorder.dispose(), [recorder]);
  return { state, recorder };
}
