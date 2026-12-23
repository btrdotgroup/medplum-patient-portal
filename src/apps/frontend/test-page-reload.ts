import { onTestFinished, vi } from "vitest";

export const watchPageReload = () => {
  const reload = vi.fn();
  vi.stubGlobal("location", { ...window.location, reload });
  onTestFinished(() => {
    vi.unstubAllGlobals();
  });
  return reload;
};
