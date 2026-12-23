import { act } from "@testing-library/react";
import { expect, onTestFinished, vi } from "vitest";

import { STATUS_CHANGE_DELAY_MILLISECONDS } from "./hooks/settled-status.hook";
import { networkFailure } from "./test-medplum";

const LIVE_REGION_SELECTOR =
  "[aria-live], [role=alert], [role=log], [role=status]";

export const expectOutsideEveryLiveRegion = (element: HTMLElement) => {
  expect(element.closest(LIVE_REGION_SELECTOR)).toBeNull();
  expect(element.querySelector(LIVE_REGION_SELECTOR)).toBeNull();
};

export const controlAnswers = <Name>() => {
  const heldAnswers = new Map<Name, (() => Promise<void>)[]>();
  const failingNames = new Set<Name>();

  const answer = <Answer>(
    name: Name,
    read: () => Promise<Answer>,
  ): Promise<Answer> => {
    const readOrFail = () =>
      failingNames.has(name) ? Promise.reject(networkFailure()) : read();
    const held = heldAnswers.get(name);
    return held
      ? new Promise((resolve, reject) =>
          held.push(async () => {
            try {
              resolve(await readOrFail());
            } catch (error) {
              reject(error);
            }
          }),
        )
      : readOrFail();
  };

  const holdAnswers = (...names: Name[]) =>
    names.forEach((name) => heldAnswers.set(name, []));

  const releaseAnswers = (name: Name) =>
    act(async () => {
      const held = heldAnswers.get(name) ?? [];
      heldAnswers.delete(name);
      await Promise.allSettled(held.map((release) => release()));
    });

  return { answer, failingNames, holdAnswers, releaseAnswers };
};

export const recordStatuses = (status: HTMLElement) => {
  const statuses = [status.textContent];
  const observer = new MutationObserver(() =>
    statuses.push(status.textContent),
  );
  observer.observe(status, {
    characterData: true,
    childList: true,
    subtree: true,
  });
  onTestFinished(() => observer.disconnect());
  return statuses;
};

export const waitUntilStatusMayChange = () =>
  act(
    () =>
      new Promise<void>((resolve) =>
        setTimeout(resolve, STATUS_CHANGE_DELAY_MILLISECONDS),
      ),
  );

export const controlTime = () => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  onTestFinished(() => {
    vi.useRealTimers();
  });
  return (milliseconds: number) =>
    act(() => vi.advanceTimersByTimeAsync(milliseconds));
};
