import type { NewUserRequest } from "@medplum/core";

import { configuration } from "../../configuration";
import constant from "../../constants";
import { AsynchronousOperationError } from "../../types";

interface GoogleRecaptcha {
  execute: (
    siteKey: string,
    options: { action: string },
  ) => PromiseLike<string>;
  ready: (onReady: () => void) => void;
}

declare global {
  interface Window {
    grecaptcha?: GoogleRecaptcha;
  }
}

type RecaptchaProof = Required<
  Pick<NewUserRequest, "recaptchaSiteKey" | "recaptchaToken">
>;

const SCRIPT_ADDRESS = "https://www.google.com/recaptcha/api.js";
const SCRIPT_IN_USE_IDENTIFIER = "recaptcha-script";
const ACTION = "submit";
const TIME_LIMIT_IN_MILLISECONDS = 15 * 1000;

const waitUntilLoaded = (script: HTMLElement): Promise<void> =>
  new Promise((resolve, reject) => {
    script.addEventListener("load", () => resolve());
    script.addEventListener("error", () =>
      reject(new Error("reCAPTCHA could not be loaded")),
    );
  });

const failOnAbort = (signal: AbortSignal): Promise<never> =>
  new Promise((_resolve, reject) => {
    signal.addEventListener("abort", () => reject(signal.reason));
  });

export default class RecaptchaService {
  private pendingProof?: AbortController;

  isInPage = (): boolean =>
    document.querySelector(`script[src^="${SCRIPT_ADDRESS}"]`) !== null;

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
        this.createToken(recaptchaSiteKey),
        failOnAbort(pendingProof.signal),
      ]);
      return { recaptchaSiteKey, recaptchaToken };
    } catch (error) {
      console.error(error);
      this.stopUsingUnfinishedScript();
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

  private findScriptInUse(): HTMLElement | null {
    return document.getElementById(SCRIPT_IN_USE_IDENTIFIER);
  }

  private stopUsingUnfinishedScript(): void {
    if (!window.grecaptcha?.execute) {
      this.findScriptInUse()?.removeAttribute("id");
    }
  }

  private addScript(siteKey: string): HTMLScriptElement {
    const script = document.createElement("script");
    script.id = SCRIPT_IN_USE_IDENTIFIER;
    script.src = `${SCRIPT_ADDRESS}?render=${siteKey}`;
    script.addEventListener("error", () => script.remove());
    script.addEventListener("load", () => {
      if (!window.grecaptcha) {
        script.remove();
      }
    });
    document.head.append(script);
    return script;
  }

  private async createToken(siteKey: string): Promise<string> {
    const scriptInUse = this.findScriptInUse();
    if (!scriptInUse || !window.grecaptcha) {
      await waitUntilLoaded(scriptInUse ?? this.addScript(siteKey));
    }
    const { grecaptcha } = window;
    if (!grecaptcha) {
      throw new Error("reCAPTCHA is missing from the script that loaded");
    }
    await new Promise<void>((resolve) => grecaptcha.ready(resolve));
    return grecaptcha.execute(siteKey, { action: ACTION });
  }
}
