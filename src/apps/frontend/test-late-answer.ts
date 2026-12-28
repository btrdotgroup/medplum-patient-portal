import type { MockClient } from "@medplum/mock";
import { act } from "@testing-library/react";
import type { MockInstance } from "vitest";

export const holdAnswer = () => {
  let release = () => {};
  const released = new Promise<void>((resolve) => {
    release = resolve;
  });
  return { release: () => release(), released };
};

export const answerJustAfter = (
  choose: () => void,
  releaseAnswer: () => void,
  search: MockInstance<MockClient["search"]>,
) =>
  act(async () => {
    choose();
    releaseAnswer();
    await Promise.all(search.mock.results.map(({ value }) => value));
    await new Promise((resolve) => setTimeout(resolve));
  });
