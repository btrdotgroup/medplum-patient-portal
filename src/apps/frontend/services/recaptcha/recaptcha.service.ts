import type { NewUserRequest } from "@medplum/core";

import { configuration } from "../../configuration";
import constant from "../../constants";
import { AsynchronousOperationError } from "../../types";

interface GoogleRecaptcha {
  execute: (
    siteKey: string,
    options: { action: string },
  ) => PromiseLike<string>;
}

declare global {
  interface Window {
    grecaptcha?: GoogleRecaptcha;
    onPortalRecaptchaReady?: () => void;
  }
}

type RecaptchaProof = Required<
  Pick<NewUserRequest, "recaptchaSiteKey" | "recaptchaToken">
>;

const SCRIPT_ADDRESS = "https://www.google.com/recaptcha/api.js";
const READY_CALLBACK = "onPortalRecaptchaReady";
const READY_EVENT = "ready";
const ACTION = "submit";
const TIME_LIMIT_IN_MILLISECONDS = 15 * 1000;

const waitUntilReady = (script: HTMLScriptElement): Promise<void> =>
  new Promise((resolve, reject) => {
    script.addEventListener(READY_EVENT, () => resolve());
    script.addEventListener("error", () =>
      reject(new Error("reCAPTCHA could not be loaded")),
    );
  });

const failOnAbort = (signal: AbortSignal): Promise<never> =>
  new Promise((_resolve, reject) => {
    signal.addEventListener("abort", () => reject(signal.reason));
  });

export default class RecaptchaService {
  private static readonly scriptsInPage = new Set<HTMLScriptElement>();

  private static awaitedScript?: HTMLScriptElement;

  private static readyRecaptcha?: GoogleRecaptcha;

  private pendingProof?: AbortController;

  isInPage = (): boolean =>
    RecaptchaService.scriptsInPage.size > 0 ||
    RecaptchaService.readyRecaptcha !== undefined;

  load = (): void => {
    if (configuration.recaptchaSiteKey && !this.isInPage()) {
      this.addScript(configuration.recaptchaSiteKey);
    }
  };

  createProof = async (): Promise<RecaptchaProof | undefined> => {
    const { recaptchaSiteKey } = configuration;
    if (!recaptchaSiteKey) {
      return undefined;
    }
    const pendingProof = new AbortController();
    this.pendingProof = pendingProof;
    const timeLimit = setTimeout(
      () => pendingProof.abort(new Error("reCAPTCHA did not answer in time")),
      TIME_LIMIT_IN_MILLISECONDS,
    );
    try {
      const recaptchaToken = await Promise.race([
        this.createToken(recaptchaSiteKey, pendingProof.signal),
        failOnAbort(pendingProof.signal),
      ]);
      return { recaptchaSiteKey, recaptchaToken };
    } catch (error) {
      console.error(error);
      RecaptchaService.awaitedScript = undefined;
      throw new AsynchronousOperationError(
        constant.RECAPTCHA_UNAVAILABLE_ERROR,
        { cause: error },
      );
    } finally {
      clearTimeout(timeLimit);
    }
  };

  cancelProof = (): void =>
    this.pendingProof?.abort(
      new Error("The person left the page before reCAPTCHA answered"),
    );

  private static startUsingRecaptcha(): void {
    if (window.grecaptcha) {
      RecaptchaService.readyRecaptcha = window.grecaptcha;
      RecaptchaService.scriptsInPage.forEach((script) =>
        script.dispatchEvent(new Event(READY_EVENT)),
      );
    }
  }

  private addScript(siteKey: string): HTMLScriptElement {
    const script = document.createElement("script");
    script.src = `${SCRIPT_ADDRESS}?render=${siteKey}&onload=${READY_CALLBACK}`;
    script.addEventListener("error", () => this.removeScript(script));
    script.addEventListener("load", () => {
      if (!window.grecaptcha) {
        script.dispatchEvent(new Event("error"));
      }
    });
    window[READY_CALLBACK] = RecaptchaService.startUsingRecaptcha;
    RecaptchaService.scriptsInPage.add(script);
    RecaptchaService.awaitedScript = script;
    document.head.append(script);
    return script;
  }

  private async createToken(
    siteKey: string,
    signal: AbortSignal,
  ): Promise<string> {
    if (!RecaptchaService.readyRecaptcha) {
      await waitUntilReady(
        RecaptchaService.awaitedScript ?? this.addScript(siteKey),
      );
      signal.throwIfAborted();
    }
    const { readyRecaptcha } = RecaptchaService;
    if (!readyRecaptcha) {
      throw new Error("reCAPTCHA is missing from the script that loaded");
    }
    return readyRecaptcha.execute(siteKey, { action: ACTION });
  }

  private removeScript(script: HTMLScriptElement): void {
    script.remove();
    RecaptchaService.scriptsInPage.delete(script);
    RecaptchaService.awaitedScript = undefined;
  }
}
