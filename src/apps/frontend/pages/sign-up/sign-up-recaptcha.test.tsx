import { badRequest, OperationOutcomeError } from "@medplum/core";
import { MockClient } from "@medplum/mock";
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { StrictMode } from "react";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import constant from "../../constants";
import { AuthenticationProvider } from "../../providers";
import { networkFailure } from "../../test-medplum";
import { TestProviders } from "../../test-providers";
import {
  addForeignRecaptchaScript,
  answerForeignScriptOnly,
  answerWithEmptyScript,
  answerWithFirstFileOnly,
  answerWithRecaptcha,
  blockRecaptchaScript,
  findPortalRecaptchaScripts,
  findRecaptchaScripts,
  RECAPTCHA_SITE_KEY,
  removeRecaptcha,
  requireRecaptcha,
  silenceRecaptchaErrors,
} from "../../test-recaptcha";
import { mockSignUp, signUp } from "../../test-sign-up";
import SignUp from "./sign-up.page";

const NEW_USER = {
  email: "riley@example.com",
  firstName: "Riley",
  lastName: "Synthetic",
  password: "synthetic-password-91",
  projectId: "test-project",
};

const mockedConfiguration = vi.hoisted(() => ({
  medplumServerAddress: "http://localhost:8103/",
  medplumProjectIdentifier: "test-project",
  isSignUpEnabled: true,
  demoPatients: [],
  recaptchaSiteKey: undefined as string | undefined,
}));

vi.mock("../../configuration", () => ({ configuration: mockedConfiguration }));

const renderSignUp = (medplum = new MockClient({ profile: null })) => {
  render(
    <StrictMode>
      <TestProviders medplum={medplum}>
        <AuthenticationProvider>
          <MemoryRouter>
            <SignUp />
          </MemoryRouter>
        </AuthenticationProvider>
      </TestProviders>
    </StrictMode>,
  );
  return medplum;
};

const renderProtectedSignUp = () => {
  const medplum = new MockClient({ profile: null });
  mockSignUp(medplum);
  const startNewUser = requireRecaptcha(medplum);
  renderSignUp(medplum);
  return { medplum, startNewUser };
};

const pressContinue = (user: ReturnType<typeof userEvent.setup>) =>
  user.click(screen.getByTestId("continue"));

const countNewUserRequests = async () => {
  const user = userEvent.setup();
  const fetchFromServer = vi.fn(async () => {
    throw networkFailure();
  });
  renderSignUp(new MockClient({ profile: null, fetch: fetchFromServer }));
  if (mockedConfiguration.recaptchaSiteKey) {
    await answerWithRecaptcha();
  }
  await signUp(user);
  expect(await screen.findByTestId("sign-up-error")).toHaveTextContent(
    constant.DEFAULT_ERROR_MESSAGE,
  );
  return fetchFromServer.mock.calls.length;
};

describe("Sign up without a reCAPTCHA site key", () => {
  beforeEach(() => {
    mockedConfiguration.recaptchaSiteKey = undefined;
  });

  it("loads nothing from Google, shows no notice and sends the account alone", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: null });
    mockSignUp(medplum);

    renderSignUp(medplum);
    await signUp(user);

    await waitFor(() => expect(medplum.processCode).toHaveBeenCalledOnce());
    expect(vi.mocked(medplum.startNewUser).mock.calls).toStrictEqual([
      [NEW_USER],
    ]);
    expect(findRecaptchaScripts()).toHaveLength(0);
    expect(screen.queryByTestId("recaptcha-notice")).not.toBeInTheDocument();
  });

  it("shows Medplum's refusal on a server that requires a token", async () => {
    const user = userEvent.setup();
    const { medplum } = renderProtectedSignUp();

    await signUp(user);

    expect(await screen.findByTestId("sign-up-error")).toHaveTextContent(
      "Recaptcha token is required",
    );
    expect(medplum.startNewPatient).not.toHaveBeenCalled();
  });

  it("lets Medplum's client send the account again when the server cannot be reached", async () => {
    expect(await countNewUserRequests()).toBe(3);
  });
});

describe("Sign up with a reCAPTCHA site key", () => {
  beforeEach(() => {
    mockedConfiguration.recaptchaSiteKey = RECAPTCHA_SITE_KEY;
  });

  afterEach(() => {
    vi.useRealTimers();
    removeRecaptcha();
  });

  it("loads Google's script once, with the site key, as soon as the page opens, and shows Google's notice", () => {
    renderSignUp();

    expect(findRecaptchaScripts().map((script) => script.src)).toEqual([
      `https://www.google.com/recaptcha/api.js?render=${RECAPTCHA_SITE_KEY}&onload=onPortalRecaptchaReady`,
    ]);
    expect(screen.getByTestId("recaptcha-notice")).toHaveTextContent(
      /^This site is protected by reCAPTCHA\.$/,
    );
  });

  it("signs up on a server that requires a token, asking for the token only when Continue is pressed", async () => {
    const user = userEvent.setup();
    const { medplum, startNewUser } = renderProtectedSignUp();
    const recaptcha = await answerWithRecaptcha();
    expect(recaptcha.execute).not.toHaveBeenCalled();

    await signUp(user);

    await waitFor(() => expect(medplum.processCode).toHaveBeenCalledOnce());
    expect(recaptcha.execute).toHaveBeenCalledExactlyOnceWith(
      RECAPTCHA_SITE_KEY,
      { action: "submit" },
    );
    expect(startNewUser.mock.calls[0][0]).toStrictEqual({
      ...NEW_USER,
      recaptchaSiteKey: RECAPTCHA_SITE_KEY,
      recaptchaToken: "synthetic-token-1",
    });
    expect(screen.queryByTestId("sign-up-error")).not.toBeInTheDocument();
  });

  it("asks for no token while a field is empty", async () => {
    const user = userEvent.setup();
    renderProtectedSignUp();
    const recaptcha = await answerWithRecaptcha();

    await pressContinue(user);

    expect(await screen.findByTestId("email-error")).toHaveTextContent(
      constant.EMAIL_VALIDATION_ERROR,
    );
    expect(recaptcha.execute).not.toHaveBeenCalled();
  });

  it("shows Medplum's reason when it refuses the token, and sends a new token on the next Continue", async () => {
    const user = userEvent.setup();
    const { medplum, startNewUser } = renderProtectedSignUp();
    startNewUser.mockRejectedValueOnce(
      new OperationOutcomeError(badRequest("Recaptcha failed")),
    );
    await answerWithRecaptcha();

    await signUp(user);

    expect(await screen.findByTestId("sign-up-error")).toHaveTextContent(
      /^Recaptcha failed$/,
    );
    expect(screen.getByTestId("email")).toHaveValue(NEW_USER.email);

    await pressContinue(user);

    await waitFor(() => expect(medplum.processCode).toHaveBeenCalledOnce());
    expect(
      startNewUser.mock.calls.map(([{ recaptchaToken }]) => recaptchaToken),
    ).toEqual(["synthetic-token-1", "synthetic-token-2"]);
  });

  it("sends each token only once, even when the server cannot be reached", async () => {
    expect(await countNewUserRequests()).toBe(1);
  });

  it("asks for no second token to finish an account Medplum already created", async () => {
    const user = userEvent.setup();
    const { medplum, startNewUser } = renderProtectedSignUp();
    vi.mocked(medplum.startNewPatient).mockRejectedValueOnce(networkFailure());
    const recaptcha = await answerWithRecaptcha();

    await signUp(user);
    expect(await screen.findByTestId("sign-up-error")).toHaveTextContent(
      constant.INCOMPLETE_SIGN_UP_ERROR,
    );
    await pressContinue(user);

    await waitFor(() => expect(medplum.processCode).toHaveBeenCalledOnce());
    expect(recaptcha.execute).toHaveBeenCalledOnce();
    expect(startNewUser).toHaveBeenCalledOnce();
  });

  it("creates one account when Continue is pressed twice while Google prepares the token", async () => {
    const user = userEvent.setup();
    const { medplum, startNewUser } = renderProtectedSignUp();
    const recaptcha = await answerWithRecaptcha();
    let finishToken = (_token: string) => {};
    recaptcha.execute.mockReturnValue(
      new Promise((resolve) => {
        finishToken = resolve;
      }),
    );

    await signUp(user);
    await waitFor(() => expect(recaptcha.execute).toHaveBeenCalledOnce());
    await pressContinue(user);
    await user.type(screen.getByTestId("email"), "{Enter}");
    await act(async () => finishToken("synthetic-token"));

    await waitFor(() => expect(medplum.processCode).toHaveBeenCalledOnce());
    expect(recaptcha.execute).toHaveBeenCalledOnce();
    expect(startNewUser).toHaveBeenCalledOnce();
  });

  it("waits for Google's script when Continue is pressed before it has loaded", async () => {
    const user = userEvent.setup();
    const { medplum, startNewUser } = renderProtectedSignUp();

    await signUp(user);
    expect(startNewUser).not.toHaveBeenCalled();
    expect(findRecaptchaScripts()).toHaveLength(1);
    await answerWithRecaptcha();

    await waitFor(() => expect(medplum.processCode).toHaveBeenCalledOnce());
    expect(startNewUser).toHaveBeenCalledOnce();
  });

  it.each([
    ["is blocked", blockRecaptchaScript],
    ["is replaced with an empty one", answerWithEmptyScript],
  ])(
    "says so and sends nothing when Google's script %s, then signs up once it loads",
    async (_case, failScript) => {
      silenceRecaptchaErrors();
      const user = userEvent.setup();
      const { medplum, startNewUser } = renderProtectedSignUp();
      await failScript();
      expect(findRecaptchaScripts()).toHaveLength(0);

      await signUp(user);
      expect(findRecaptchaScripts()).toHaveLength(1);
      await failScript();

      expect(await screen.findByTestId("sign-up-error")).toHaveTextContent(
        constant.RECAPTCHA_UNAVAILABLE_ERROR,
      );
      expect(startNewUser).not.toHaveBeenCalled();

      await pressContinue(user);
      await answerWithRecaptcha();

      await waitFor(() => expect(medplum.processCode).toHaveBeenCalledOnce());
    },
  );

  it("says so, writes Google's reason to the console and sends nothing when Google gives no token", async () => {
    const writeError = silenceRecaptchaErrors();
    const wrongSiteKey = new Error(
      "Invalid site key or not loaded in api.js: synthetic-site-key",
    );
    const user = userEvent.setup();
    const { startNewUser } = renderProtectedSignUp();
    const recaptcha = await answerWithRecaptcha();
    recaptcha.execute.mockRejectedValue(wrongSiteKey);

    await signUp(user);

    expect(await screen.findByTestId("sign-up-error")).toHaveTextContent(
      constant.RECAPTCHA_UNAVAILABLE_ERROR,
    );
    expect(writeError).toHaveBeenCalledExactlyOnceWith(wrongSiteKey);
    expect(startNewUser).not.toHaveBeenCalled();

    await pressContinue(user);

    await waitFor(() => expect(recaptcha.execute).toHaveBeenCalledTimes(2));
    expect(findRecaptchaScripts()).toHaveLength(1);
  });

  it("stops waiting after 15 seconds when Google's script never becomes ready", async () => {
    silenceRecaptchaErrors();
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const { startNewUser } = renderProtectedSignUp();
    await answerWithFirstFileOnly();

    await signUp(user);
    await act(() => vi.advanceTimersByTimeAsync(14_000));
    expect(screen.queryByTestId("sign-up-error")).not.toBeInTheDocument();
    await act(() => vi.advanceTimersByTimeAsync(1_000));

    expect(await screen.findByTestId("sign-up-error")).toHaveTextContent(
      constant.RECAPTCHA_UNAVAILABLE_ERROR,
    );
    expect(startNewUser).not.toHaveBeenCalled();
  });

  it("loads Google's script again on the next Continue when only its first file arrived", async () => {
    silenceRecaptchaErrors();
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const { medplum, startNewUser } = renderProtectedSignUp();
    await answerWithFirstFileOnly();
    await signUp(user);
    await act(() => vi.advanceTimersByTimeAsync(15_000));
    expect(await screen.findByTestId("sign-up-error")).toBeInTheDocument();
    expect(findRecaptchaScripts()).toHaveLength(1);

    await pressContinue(user);
    await waitFor(() => expect(findRecaptchaScripts()).toHaveLength(2));
    await blockRecaptchaScript();

    expect(await screen.findByTestId("sign-up-error")).toHaveTextContent(
      constant.RECAPTCHA_UNAVAILABLE_ERROR,
    );
    expect(startNewUser).not.toHaveBeenCalled();

    await pressContinue(user);
    await waitFor(() => expect(findRecaptchaScripts()).toHaveLength(1));
    await answerWithRecaptcha();

    await waitFor(() => expect(medplum.processCode).toHaveBeenCalledOnce());
    expect(startNewUser).toHaveBeenCalledOnce();
  });

  it("waits for the portal's own script when another program's reCAPTCHA is already in the page", async () => {
    const writeError = silenceRecaptchaErrors();
    addForeignRecaptchaScript();
    answerForeignScriptOnly();
    const user = userEvent.setup();
    const { medplum, startNewUser } = renderProtectedSignUp();
    expect(findPortalRecaptchaScripts()).toHaveLength(1);

    await signUp(user);
    expect(screen.queryByTestId("sign-up-error")).not.toBeInTheDocument();
    expect(startNewUser).not.toHaveBeenCalled();
    await answerWithRecaptcha();

    await waitFor(() => expect(medplum.processCode).toHaveBeenCalledOnce());
    expect(writeError).not.toHaveBeenCalled();
    expect(findPortalRecaptchaScripts()).toHaveLength(1);
  });

  it("loads its own script again on the next Continue when only another program's reCAPTCHA arrived in time", async () => {
    silenceRecaptchaErrors();
    vi.useFakeTimers({ shouldAdvanceTime: true });
    addForeignRecaptchaScript();
    answerForeignScriptOnly();
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const { medplum } = renderProtectedSignUp();
    await signUp(user);
    await act(() => vi.advanceTimersByTimeAsync(15_000));
    expect(await screen.findByTestId("sign-up-error")).toHaveTextContent(
      constant.RECAPTCHA_UNAVAILABLE_ERROR,
    );
    expect(findPortalRecaptchaScripts()).toHaveLength(1);

    await pressContinue(user);
    await waitFor(() => expect(findPortalRecaptchaScripts()).toHaveLength(2));
    await answerWithRecaptcha();

    await waitFor(() => expect(medplum.processCode).toHaveBeenCalledOnce());
  });

  it("loads its own script again on the next Continue when it came back empty beside another program's reCAPTCHA", async () => {
    silenceRecaptchaErrors();
    vi.useFakeTimers({ shouldAdvanceTime: true });
    addForeignRecaptchaScript();
    answerForeignScriptOnly();
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const { medplum, startNewUser } = renderProtectedSignUp();
    await answerWithEmptyScript();
    await signUp(user);
    await act(() => vi.advanceTimersByTimeAsync(15_000));
    expect(await screen.findByTestId("sign-up-error")).toHaveTextContent(
      constant.RECAPTCHA_UNAVAILABLE_ERROR,
    );
    expect(startNewUser).not.toHaveBeenCalled();

    await pressContinue(user);
    await waitFor(() => expect(findPortalRecaptchaScripts()).toHaveLength(2));
    await answerWithRecaptcha();

    await waitFor(() => expect(medplum.processCode).toHaveBeenCalledOnce());
  });

  it.each([
    ["first", 0, 1],
    ["second", 1, 0],
  ])(
    "uses whichever of its two scripts is ready when the %s one arrives and the other then fails",
    async (_case, readyIndex, failedIndex) => {
      silenceRecaptchaErrors();
      vi.useFakeTimers({ shouldAdvanceTime: true });
      const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
      const { medplum, startNewUser } = renderProtectedSignUp();
      startNewUser.mockRejectedValueOnce(
        new OperationOutcomeError(badRequest("Recaptcha failed")),
      );
      await signUp(user);
      await act(() => vi.advanceTimersByTimeAsync(15_000));
      expect(await screen.findByTestId("sign-up-error")).toBeInTheDocument();
      await pressContinue(user);
      await waitFor(() => expect(findRecaptchaScripts()).toHaveLength(2));
      const scripts = findRecaptchaScripts();

      await answerWithRecaptcha([scripts[readyIndex]]);
      await waitFor(() => expect(startNewUser).toHaveBeenCalledOnce());
      await blockRecaptchaScript([scripts[failedIndex]]);
      await pressContinue(user);

      await waitFor(() => expect(medplum.processCode).toHaveBeenCalledOnce());
      expect(findRecaptchaScripts()).toEqual([scripts[readyIndex]]);
    },
  );

  it("signs up with its second script when the first one fails while the second is on its way", async () => {
    silenceRecaptchaErrors();
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const { medplum } = renderProtectedSignUp();
    await signUp(user);
    await act(() => vi.advanceTimersByTimeAsync(15_000));
    expect(await screen.findByTestId("sign-up-error")).toBeInTheDocument();
    await pressContinue(user);
    await waitFor(() => expect(findRecaptchaScripts()).toHaveLength(2));
    const [first, second] = findRecaptchaScripts();

    await blockRecaptchaScript([first]);
    await answerWithRecaptcha([second]);

    await waitFor(() => expect(medplum.processCode).toHaveBeenCalledOnce());
    expect(findRecaptchaScripts()).toEqual([second]);
  });

  it("asks Google for one token when its script arrives during a second Continue", async () => {
    silenceRecaptchaErrors();
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const { medplum } = renderProtectedSignUp();
    await signUp(user);
    await act(() => vi.advanceTimersByTimeAsync(15_000));
    expect(await screen.findByTestId("sign-up-error")).toBeInTheDocument();
    await pressContinue(user);
    await waitFor(() => expect(findRecaptchaScripts()).toHaveLength(2));

    const recaptcha = await answerWithRecaptcha();

    await waitFor(() => expect(medplum.processCode).toHaveBeenCalledOnce());
    expect(recaptcha.execute).toHaveBeenCalledOnce();
  });

  it.each([
    ["replaces", answerForeignScriptOnly],
    ["deletes", () => delete window.grecaptcha],
    [
      "calls back without",
      () => {
        delete window.grecaptcha;
        window.onPortalRecaptchaReady?.();
      },
    ],
  ])(
    "signs up when another program %s window.grecaptcha after Google is ready",
    async (_case, changeRecaptcha) => {
      const user = userEvent.setup();
      const { medplum } = renderProtectedSignUp();
      const recaptcha = await answerWithRecaptcha();
      changeRecaptcha();

      await signUp(user);

      await waitFor(() => expect(medplum.processCode).toHaveBeenCalledOnce());
      expect(recaptcha.execute).toHaveBeenCalledOnce();
      expect(findRecaptchaScripts()).toHaveLength(1);
    },
  );

  it("keeps waiting for Google when another program makes Google's call too early", async () => {
    const writeError = silenceRecaptchaErrors();
    const user = userEvent.setup();
    const { medplum, startNewUser } = renderProtectedSignUp();
    await signUp(user);

    await act(async () => window.onPortalRecaptchaReady?.());
    expect(screen.queryByTestId("sign-up-error")).not.toBeInTheDocument();
    expect(startNewUser).not.toHaveBeenCalled();
    await answerWithRecaptcha();

    await waitFor(() => expect(medplum.processCode).toHaveBeenCalledOnce());
    expect(writeError).not.toHaveBeenCalled();
  });

  it("signs up on the next Continue when another program replaced the function Google calls", async () => {
    silenceRecaptchaErrors();
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const { medplum, startNewUser } = renderProtectedSignUp();
    window.onPortalRecaptchaReady = () => undefined;
    await answerWithRecaptcha();
    await signUp(user);
    await act(() => vi.advanceTimersByTimeAsync(15_000));
    expect(await screen.findByTestId("sign-up-error")).toBeInTheDocument();
    expect(startNewUser).not.toHaveBeenCalled();

    await pressContinue(user);
    await waitFor(() => expect(findRecaptchaScripts()).toHaveLength(2));
    await answerWithRecaptcha();

    await waitFor(() => expect(medplum.processCode).toHaveBeenCalledOnce());
  });

  it("uses a script that arrives after the person was told it could not finish", async () => {
    silenceRecaptchaErrors();
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const { medplum } = renderProtectedSignUp();
    await signUp(user);
    await act(() => vi.advanceTimersByTimeAsync(15_000));
    expect(await screen.findByTestId("sign-up-error")).toBeInTheDocument();
    await answerWithRecaptcha();

    await pressContinue(user);

    await waitFor(() => expect(medplum.processCode).toHaveBeenCalledOnce());
    expect(findRecaptchaScripts()).toHaveLength(1);
  });
});
