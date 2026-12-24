import { allOk } from "@medplum/core";
import { MockClient } from "@medplum/mock";
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { StrictMode } from "react";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import constant from "../../constants";
import { EXTERNAL_SIGN_IN_REFUSALS } from "../../constants/password-reset";
import { AuthenticationProvider, PasswordResetProvider } from "../../providers";
import { networkFailure } from "../../test-medplum";
import { answerPosts, refuse } from "../../test-password-reset";
import { TestProviders } from "../../test-providers";
import {
  answerWithRecaptcha,
  blockRecaptchaScript,
  findRecaptchaScripts,
  RECAPTCHA_SITE_KEY,
  removeRecaptcha,
  silenceRecaptchaErrors,
} from "../../test-recaptcha";
import ForgotPassword from "./forgot-password.page";

const EMAIL = "riley@example.com";
const RESET_REQUEST = {
  email: EMAIL,
  projectId: "test-project",
  sendEmail: false,
};

const mockedConfiguration = vi.hoisted(() => ({
  medplumServerAddress: "http://localhost:8103/",
  medplumProjectIdentifier: "test-project",
  isPasswordResetEnabled: true,
  isSignUpEnabled: false,
  demoPatients: [],
  recaptchaSiteKey: undefined as string | undefined,
}));

vi.mock("../../configuration", () => ({ configuration: mockedConfiguration }));

const renderForgotPassword = (medplum = new MockClient({ profile: null })) => {
  const post = answerPosts(medplum);
  render(
    <StrictMode>
      <TestProviders medplum={medplum}>
        <AuthenticationProvider>
          <MemoryRouter>
            <PasswordResetProvider>
              <ForgotPassword />
            </PasswordResetProvider>
          </MemoryRouter>
        </AuthenticationProvider>
      </TestProviders>
    </StrictMode>,
  );
  return post;
};

const askForLink = async (
  user: ReturnType<typeof userEvent.setup>,
  email = EMAIL,
) => {
  await user.click(screen.getByTestId("email"));
  await user.paste(email);
  await user.click(screen.getByTestId("send-link"));
};

beforeEach(() => {
  mockedConfiguration.recaptchaSiteKey = undefined;
});

afterEach(() => {
  removeRecaptcha();
});

describe("Reset your password", () => {
  it("asks Medplum for a link to this project's account, without Medplum's own email", async () => {
    const user = userEvent.setup();
    const post = renderForgotPassword();

    await askForLink(user);

    expect(
      await screen.findByTestId("forgot-password-answer"),
    ).toHaveTextContent(
      "If the email you entered has an account, we have sent it a link to choose a new password. The link works once, for one hour, and a newer link replaces it.",
    );
    expect(post.mock.calls).toStrictEqual([
      ["auth/resetpassword", RESET_REQUEST, undefined, { maxRetries: 0 }],
    ]);
    expect(findRecaptchaScripts()).toHaveLength(0);
  });

  it.each(EXTERNAL_SIGN_IN_REFUSALS)(
    "says that this email's password cannot be reset here, and never that a link was sent, when Medplum says %s",
    async (refusal) => {
      const user = userEvent.setup();
      const post = renderForgotPassword();
      post.mockRejectedValueOnce(refuse(refusal));

      await askForLink(user);

      expect(
        await screen.findByTestId("forgot-password-error"),
      ).toHaveTextContent(
        /^We can't reset the password for this email here\. Please contact your clinic\.$/,
      );
      expect(screen.getByTestId("forgot-password-error")).toHaveAttribute(
        "role",
        "alert",
      );
      expect(
        screen.queryByTestId("forgot-password-answer"),
      ).not.toBeInTheDocument();
      expect(screen.getByTestId("send-link")).toHaveFocus();
      expect(screen.getByTestId("email")).toHaveValue(EMAIL);

      await user.click(screen.getByTestId("send-link"));

      expect(
        await screen.findByTestId("forgot-password-answer"),
      ).toBeInTheDocument();
    },
  );

  it("moves focus to the answer's heading, and back to the form's with the email kept", async () => {
    const user = userEvent.setup();
    renderForgotPassword();

    await askForLink(user);

    await screen.findByTestId("forgot-password-answer");
    expect(screen.getByTestId("authentication-heading")).toHaveTextContent(
      "Check your email",
    );
    expect(screen.getByTestId("authentication-heading")).toHaveFocus();

    await user.click(screen.getByTestId("ask-again"));

    expect(screen.getByTestId("authentication-heading")).toHaveTextContent(
      "Reset your password",
    );
    expect(screen.getByTestId("authentication-heading")).toHaveFocus();
    expect(screen.getByTestId("email")).toHaveValue(EMAIL);
  });

  it("tells a screen reader that the email is required, and does not call it wrong before the person types", () => {
    renderForgotPassword();

    expect(screen.getByTestId("email")).toBeRequired();
    expect(screen.getByTestId("email")).toHaveAttribute(
      "aria-invalid",
      "false",
    );
  });

  it("leaves focus alone when the page opens", () => {
    renderForgotPassword();

    expect(document.body).toHaveFocus();
  });

  it.each(["", "riley"])(
    "sends nothing for the email %j, and moves focus to the field",
    async (email) => {
      const user = userEvent.setup();
      const post = renderForgotPassword();
      if (email) {
        await user.click(screen.getByTestId("email"));
        await user.paste(email);
      }

      await user.click(screen.getByTestId("send-link"));

      expect(await screen.findByTestId("email-error")).toHaveTextContent(
        constant.EMAIL_VALIDATION_ERROR,
      );
      expect(screen.getByTestId("email")).toHaveFocus();
      expect(screen.getByTestId("email")).toBeInvalid();
      expect(post).not.toHaveBeenCalled();
    },
  );

  it("shows Medplum's reason about the email under the field", async () => {
    const user = userEvent.setup();
    const post = renderForgotPassword();
    const reason =
      "Valid email address between 3 and 72 characters is required";
    post.mockRejectedValue(refuse(reason, "email"));

    await askForLink(user);

    expect(await screen.findByTestId("email-error")).toHaveTextContent(reason);
    expect(screen.getByTestId("email")).toHaveFocus();
    expect(
      screen.queryByTestId("forgot-password-error"),
    ).not.toBeInTheDocument();
  });

  it("says that nothing was sent when the server cannot be reached, then sends on the next press", async () => {
    const user = userEvent.setup();
    const post = renderForgotPassword();
    post.mockRejectedValueOnce(networkFailure());

    await askForLink(user);

    expect(
      await screen.findByTestId("forgot-password-error"),
    ).toHaveTextContent(constant.DEFAULT_ERROR_MESSAGE);
    expect(screen.getByTestId("forgot-password-error")).toHaveAttribute(
      "role",
      "alert",
    );
    expect(
      screen.queryByTestId("forgot-password-answer"),
    ).not.toBeInTheDocument();
    expect(screen.getByTestId("send-link")).toHaveFocus();

    await user.click(screen.getByTestId("send-link"));

    expect(
      await screen.findByTestId("forgot-password-answer"),
    ).toBeInTheDocument();
  });

  it("sends one request however often the person presses while it is on its way, and keeps focus", async () => {
    const user = userEvent.setup();
    const post = renderForgotPassword();
    let finishRequest = () => {};
    post.mockReturnValue(
      new Promise((resolve) => {
        finishRequest = () => resolve(allOk);
      }),
    );
    await user.type(screen.getByTestId("email"), `${EMAIL}{Enter}`);
    await waitFor(() => expect(post).toHaveBeenCalledOnce());

    expect(screen.getByTestId("email")).toHaveFocus();
    await user.keyboard("x{Enter}{Enter}");
    await user.click(screen.getByTestId("send-link"));

    expect(screen.getByTestId("email")).toHaveValue(EMAIL);
    expect(post).toHaveBeenCalledOnce();
    await act(async () => finishRequest());
    expect(
      await screen.findByTestId("forgot-password-answer"),
    ).toBeInTheDocument();
  });

  it("sends a request only once, even when the server cannot be reached", async () => {
    const user = userEvent.setup();
    const fetchFromServer = vi.fn(async () => {
      throw networkFailure();
    });
    renderForgotPassword(
      new MockClient({ profile: null, fetch: fetchFromServer }),
    ).mockRestore();

    await askForLink(user);

    expect(
      await screen.findByTestId("forgot-password-error"),
    ).toHaveTextContent(constant.DEFAULT_ERROR_MESSAGE);
    expect(fetchFromServer).toHaveBeenCalledOnce();
  });
});

describe("Reset your password with a reCAPTCHA site key", () => {
  beforeEach(() => {
    mockedConfiguration.recaptchaSiteKey = RECAPTCHA_SITE_KEY;
  });

  it("shows Google's notice and sends a new token with each request", async () => {
    const user = userEvent.setup();
    const post = renderForgotPassword();
    post.mockRejectedValueOnce(refuse("Recaptcha failed"));
    expect(screen.getByTestId("recaptcha-notice")).toBeInTheDocument();
    await answerWithRecaptcha();

    await askForLink(user);

    expect(
      await screen.findByTestId("forgot-password-error"),
    ).toHaveTextContent(/^Recaptcha failed$/);

    await user.click(screen.getByTestId("send-link"));

    await screen.findByTestId("forgot-password-answer");
    expect(post.mock.calls.map(([, body]) => body)).toStrictEqual(
      ["synthetic-token-1", "synthetic-token-2"].map((recaptchaToken) => ({
        ...RESET_REQUEST,
        recaptchaSiteKey: RECAPTCHA_SITE_KEY,
        recaptchaToken,
      })),
    );
  });

  it("says so and sends nothing when Google's script is blocked", async () => {
    silenceRecaptchaErrors();
    const user = userEvent.setup();
    const post = renderForgotPassword();
    await blockRecaptchaScript();

    await askForLink(user);
    await blockRecaptchaScript();

    expect(
      await screen.findByTestId("forgot-password-error"),
    ).toHaveTextContent(constant.RECAPTCHA_UNAVAILABLE_ERROR);
    expect(post).not.toHaveBeenCalled();
  });
});
