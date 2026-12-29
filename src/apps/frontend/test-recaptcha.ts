import { badRequest, OperationOutcomeError } from "@medplum/core";
import type { MockClient } from "@medplum/mock";
import { act } from "@testing-library/react";
import { onTestFinished, vi } from "vitest";

import RecaptchaService from "./services/recaptcha/recaptcha.service";

const RECAPTCHA_SCRIPT_SELECTOR = 'script[src*="recaptcha"]';

const FORMER_PORTAL_SCRIPT_IDENTIFIER = "recaptcha-script";

export const RECAPTCHA_SITE_KEY = "synthetic-site-key";

export const findRecaptchaScripts = () => [
  ...document.querySelectorAll<HTMLScriptElement>(RECAPTCHA_SCRIPT_SELECTOR),
];

export const findPortalRecaptchaScripts = () =>
  findRecaptchaScripts().filter(({ src }) => src.includes(RECAPTCHA_SITE_KEY));

export const addForeignRecaptchaScript = () => {
  const script = document.createElement("script");
  script.id = FORMER_PORTAL_SCRIPT_IDENTIFIER;
  script.src = "https://www.google.com/recaptcha/api.js?render=foreign-key";
  document.head.append(script);
};

export const answerForeignScriptOnly = () => {
  window.grecaptcha = {
    execute: async () => {
      throw new Error("Invalid site key or not loaded in api.js");
    },
  };
};

const settleRecaptchaScript = (
  eventName: "error" | "load",
  scripts = findRecaptchaScripts(),
) =>
  act(async () => {
    scripts.forEach((script) => script.dispatchEvent(new Event(eventName)));
  });

export const blockRecaptchaScript = (scripts?: HTMLScriptElement[]) =>
  settleRecaptchaScript("error", scripts);

export const answerWithEmptyScript = () => settleRecaptchaScript("load");

export const answerWithFirstFileOnly = (scripts?: HTMLScriptElement[]) => {
  if (!window.grecaptcha) {
    Object.assign(window, { grecaptcha: {} });
  }
  return settleRecaptchaScript("load", scripts);
};

export const silenceRecaptchaErrors = () =>
  vi.spyOn(console, "error").mockImplementation(() => undefined);

export const answerWithRecaptcha = async (scripts?: HTMLScriptElement[]) => {
  let tokenCount = 0;
  const recaptcha = {
    execute: vi.fn(async () => {
      tokenCount += 1;
      return `synthetic-token-${tokenCount}`;
    }),
  };
  await answerWithFirstFileOnly(scripts);
  window.grecaptcha = recaptcha;
  await act(async () => window.onPortalRecaptchaReady?.());
  return recaptcha;
};

const failAndRemove = (script: HTMLScriptElement) => {
  script.dispatchEvent(new Event("error"));
  script.remove();
};

export const removeRecaptcha = () => {
  findRecaptchaScripts().forEach(failAndRemove);
  RecaptchaService["readyRecaptcha"] = undefined;
  delete window.grecaptcha;
  delete window.onPortalRecaptchaReady;
};

export const takePortalScriptOutOfPage = () => {
  const [script] = findPortalRecaptchaScripts();
  script.remove();
  onTestFinished(() => failAndRemove(script));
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
