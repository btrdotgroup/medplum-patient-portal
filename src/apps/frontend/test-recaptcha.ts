import { badRequest, OperationOutcomeError } from "@medplum/core";
import type { MockClient } from "@medplum/mock";
import { act } from "@testing-library/react";
import { vi } from "vitest";

const RECAPTCHA_SCRIPT_SELECTOR = 'script[src*="recaptcha"]';

export const RECAPTCHA_SITE_KEY = "synthetic-site-key";

export const findRecaptchaScripts = () => [
  ...document.querySelectorAll<HTMLScriptElement>(RECAPTCHA_SCRIPT_SELECTOR),
];

const settleRecaptchaScript = (eventName: "error" | "load") =>
  act(async () => {
    findRecaptchaScripts().forEach((script) =>
      script.dispatchEvent(new Event(eventName)),
    );
  });

export const blockRecaptchaScript = () => settleRecaptchaScript("error");

export const answerWithEmptyScript = () => settleRecaptchaScript("load");

export const answerWithFirstFileOnly = () => {
  Object.assign(window, { grecaptcha: { ready: () => undefined } });
  return settleRecaptchaScript("load");
};

export const silenceRecaptchaErrors = () =>
  vi.spyOn(console, "error").mockImplementation(() => undefined);

export const answerWithRecaptcha = async () => {
  let tokenCount = 0;
  const recaptcha = {
    execute: vi.fn(async () => {
      tokenCount += 1;
      return `synthetic-token-${tokenCount}`;
    }),
    ready: vi.fn((onReady: () => void) => onReady()),
  };
  window.grecaptcha = recaptcha;
  await settleRecaptchaScript("load");
  return recaptcha;
};

export const removeRecaptcha = () => {
  findRecaptchaScripts().forEach((script) => script.remove());
  delete window.grecaptcha;
};

const refuse = (reason: string) =>
  new OperationOutcomeError(badRequest(reason));

export const requireRecaptcha = (medplum: MockClient) => {
  const usedTokens = new Set<string>();
  return vi
    .spyOn(medplum, "startNewUser")
    .mockImplementation(async ({ recaptchaSiteKey, recaptchaToken }) => {
      if (!recaptchaToken) {
        throw refuse("Recaptcha token is required");
      }
      if (recaptchaSiteKey !== RECAPTCHA_SITE_KEY) {
        throw refuse("Invalid recaptchaSiteKey");
      }
      if (usedTokens.has(recaptchaToken)) {
        throw refuse("Recaptcha failed");
      }
      usedTokens.add(recaptchaToken);
      return { login: "synthetic-login" };
    });
};
