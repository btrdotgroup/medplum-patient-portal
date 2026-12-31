import type { MockClient } from "@medplum/mock";
import {
  act,
  fireEvent,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent, { type UserEvent } from "@testing-library/user-event";
import { expect } from "vitest";

import constant from "./constants";
import { controlAnswers, recordStatuses } from "./test-load-status";
import { interceptSearches } from "./test-medplum";

type Answers = Pick<
  ReturnType<typeof controlAnswers<string>>,
  "failingNames" | "holdAnswers" | "releaseAnswers"
>;

interface RetryNoticeSource {
  answers: Answers;
  errorTestIdentifier: string;
  failingName: string;
  focusTargetTestIdentifier: string;
  hasLoadingButton?: boolean;
  message?: string;
  retryTestIdentifier: string;
}

interface RetryNoticeCase extends Required<RetryNoticeSource> {
  user: UserEvent;
}

const FAILED_AGAIN_STATUS = "Tried again. It did not work.";

export const controlSearches = (medplum: MockClient) => {
  const answers = controlAnswers<string>();
  interceptSearches(medplum, (search, resourceType) =>
    answers.answer(resourceType, search),
  );
  return answers;
};

export const failBehindNotice = (
  retryNoticeSource: RetryNoticeSource,
): RetryNoticeCase => {
  retryNoticeSource.answers.failingNames.add(retryNoticeSource.failingName);
  return {
    hasLoadingButton: false,
    message: constant.DEFAULT_ERROR_MESSAGE,
    user: userEvent.setup(),
    ...retryNoticeSource,
  };
};

export const findRetryButton = async (retryTestIdentifier: string) => {
  const retry = await screen.findByTestId(retryTestIdentifier);
  return retry.matches("button") ? retry : within(retry).getByRole("button");
};

const waitUntilNoticeHasLeft = (errorTestIdentifier: string) =>
  waitFor(() =>
    expect(screen.queryByTestId(errorTestIdentifier)).not.toBeInTheDocument(),
  );

const pressWithoutFocus = (button: HTMLElement) => {
  act(() => {
    button.focus();
    button.blur();
  });
  fireEvent.click(button);
};

export const expectNoticeThroughRetries = async ({
  answers: { failingNames, holdAnswers, releaseAnswers },
  errorTestIdentifier,
  failingName,
  focusTargetTestIdentifier,
  hasLoadingButton,
  message,
  retryTestIdentifier,
  user,
}: RetryNoticeCase) => {
  const retryButton = await findRetryButton(retryTestIdentifier);
  const error = screen.getByTestId(errorTestIdentifier);
  const status = screen.getByTestId(`${retryTestIdentifier}-status`);
  const tryingStatus = hasLoadingButton ? "" : "Trying again…";
  expect(error).toHaveAttribute("role", "alert");
  expect(error).toHaveTextContent(message);
  expect(error).not.toContainElement(status);
  expect(status).toHaveAttribute("role", "status");
  expect(status.classList.contains("visually-hidden")).toBe(hasLoadingButton);
  const statuses = recordStatuses(status);
  act(() => retryButton.focus());

  for (const tryCount of [1, 2]) {
    holdAnswers(failingName);
    await user.keyboard("{Enter}");

    expect(screen.getByTestId(errorTestIdentifier)).toBe(error);
    expect(error).toHaveTextContent(message);
    expect(retryButton).toHaveFocus();
    expect(status.textContent).toBe(tryingStatus);
    await releaseAnswers(failingName);
    await waitFor(() => expect(status.textContent).toBe(FAILED_AGAIN_STATUS));
    expect(
      statuses.filter((text) => text === FAILED_AGAIN_STATUS),
    ).toHaveLength(tryCount);
    expect(screen.getByTestId(errorTestIdentifier)).toBe(error);
    expect(retryButton).toHaveFocus();
  }

  failingNames.delete(failingName);
  await user.keyboard("{Enter}");
  await waitUntilNoticeHasLeft(errorTestIdentifier);
  await waitFor(() =>
    expect(screen.getByTestId(focusTargetTestIdentifier)).toHaveFocus(),
  );
  expect(
    screen.queryByTestId(`${retryTestIdentifier}-status`),
  ).not.toBeInTheDocument();
};

const moveToAnotherControl = async (user: UserEvent) => {
  await user.tab();
  if (document.activeElement === document.body) {
    await user.tab({ shift: true });
    await user.tab({ shift: true });
  }
};

export const WAYS_TO_MOVE_ON: [string, (user: UserEvent) => Promise<void>][] = [
  ["another control", moveToAnotherControl],
  ["a place on the page with no control", (user) => user.click(document.body)],
];

export const expectFocusLeftWhereMoved = async (
  {
    answers: { failingNames, holdAnswers, releaseAnswers },
    errorTestIdentifier,
    failingName,
    retryTestIdentifier,
    user,
  }: RetryNoticeCase,
  moveOn: (user: UserEvent) => Promise<void>,
) => {
  const retryButton = await findRetryButton(retryTestIdentifier);
  const moveOnWhileTrying = async () => {
    holdAnswers(failingName);
    await user.click(retryButton);
    await moveOn(user);
    expect(retryButton).not.toHaveFocus();
    return document.activeElement;
  };

  const failAgain = async () => {
    await releaseAnswers(failingName);
    await waitFor(() =>
      expect(
        screen.getByTestId(`${retryTestIdentifier}-status`).textContent,
      ).toBe(FAILED_AGAIN_STATUS),
    );
  };

  holdAnswers(failingName);
  pressWithoutFocus(retryButton);
  await failAgain();
  expect(document.body).toHaveFocus();

  const placeWhenItFails = await moveOnWhileTrying();
  await failAgain();
  expect(placeWhenItFails).toHaveFocus();

  failingNames.delete(failingName);
  const placeWhenItSucceeds = await moveOnWhileTrying();
  await releaseAnswers(failingName);
  await waitUntilNoticeHasLeft(errorTestIdentifier);
  expect(placeWhenItSucceeds).toHaveFocus();
};
