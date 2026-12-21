import { useCallback, useEffect, useRef, useState, type RefObject } from "react";

type State = "idle" | "waiting" | "blocked" | "failed";

export function usePlayback(
  ref: RefObject<HTMLVideoElement | null>,
  enabled: boolean,
  source?: string | null,
) {
  const [state, setState] = useState<State>("idle");
  const generation = useRef({ id: 0 }).current;
  const start = useCallback(
    (reload = false) => {
      const video = ref.current;
      if (!video || !enabled) return;
      const ticket = ++generation.id;
      setState("waiting");
      if (reload || video.error) video.load();
      void video
        .play()
        .then(() => {
          if (ticket === generation.id) setState("idle");
        })
        .catch((e: unknown) => {
          if (ticket === generation.id)
            setState(e instanceof Error && e.name === "NotAllowedError" ? "blocked" : "failed");
        });
    },
    [enabled, ref, generation],
  );
  useEffect(() => {
    const video = ref.current;
    if (!video) return;
    if (enabled) start();
    else {
      video.pause();
      setState("idle");
    }
    return () => {
      generation.id++;
      video.pause();
    };
  }, [ref, enabled, source, start, generation]);
  useEffect(() => {
    if (state !== "waiting" || !enabled) return;
    const id = setTimeout(() => setState("failed"), 15000);
    return () => clearTimeout(id);
  }, [state, enabled]);
  return {
    state,
    retry: () => start(state === "failed"),
    events: {
      onWaiting: () => {
        if (enabled) setState("waiting");
      },
      onPlaying: () => {
        if (enabled) setState("idle");
        else ref.current?.pause();
      },
      onError: () => {
        if (enabled) setState("failed");
      },
    },
  };
}
