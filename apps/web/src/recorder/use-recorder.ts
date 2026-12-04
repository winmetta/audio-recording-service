import { useEffect, useRef, useSyncExternalStore } from "react";
import { createRecorder, type Recorder, type RecorderState } from "./recorder";
import { browserEnv } from "./support";

export function useRecorder(): { state: RecorderState; recorder: Recorder } {
  const ref = useRef<Recorder | null>(null);
  ref.current ??= createRecorder({ env: browserEnv() });
  const recorder = ref.current;
  const state = useSyncExternalStore(recorder.subscribe, recorder.getState);
  useEffect(() => () => recorder.dispose(), [recorder]);
  return { state, recorder };
}
