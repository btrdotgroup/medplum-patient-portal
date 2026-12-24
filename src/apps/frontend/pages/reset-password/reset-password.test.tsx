import { allOk, gone, notFound, OperationOutcomeError } from "@medplum/core";
import { MockClient } from "@medplum/mock";
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { StrictMode } from "react";
import { MemoryRouter } from "react-router";
import { describe, expect, it, vi } from "vitest";

import constant from "../../constants";
import routes from "../../constants/routes";
import { AuthenticationProvider, PasswordResetProvider } from "../../providers";
import { networkFailure } from "../../test-medplum";
import {
  answerPosts,
  buildLinkPath,
  PASSWORD_RESET_LINK,
  refuse,
} from "../../test-password-reset";
import { TestProviders } from "../../test-providers";
import ResetPassword from "./reset-password.page";

const NEW_PASSWORD = "synthetic-password-91";

const renderResetPassword = ({
  medplum = new MockClient({ profile: null }),
  path = buildLinkPath(),
} = {}) => {
  const post = answerPosts(medplum);
  render(
    <StrictMode>
      <TestProviders medplum={medplum}>
        <AuthenticationProvider>
          <MemoryRouter initialEntries={[path]}>
            <PasswordResetProvider>
              <ResetPassword />
            </PasswordResetProvider>
          </MemoryRouter>
        </AuthenticationProvider>
      </TestProviders>
    </StrictMode>,
  );
  return post;
};

const savePassword = async (
  user: ReturnType<typeof userEvent.setup>,
  password = NEW_PASSWORD,
) => {
  await user.click(screen.getByTestId("password"));
  await user.paste(password);
  await user.click(screen.getByTestId("save-password"));
};

const expectHeading = (title: string) =>
  expect(screen.getByTestId("authentication-heading")).toHaveTextContent(title);

const expectOfferOfNewLink = () =>
  expect(screen.getByTestId("forgot-password-link")).toHaveAttribute(
    "href",
    routes.FORGOT_PASSWORD,
  );

describe("Choose a new password", () => {
  it("saves the password with the link's identifier and secret, and leads to sign-in", async () => {
    const user = userEvent.setup();
    const post = renderResetPassword();

    await savePassword(user);

    expect(await screen.findByTestId("password-changed")).toBeInTheDocument();
    expectHeading("Your password is changed");
    expect(screen.getByTestId("authentication-heading")).toHaveFocus();
    expect(screen.getByTestId("sign-in-link")).toHaveAttribute(
      "href",
      routes.SIGN_IN,
    );
    expect(post.mock.calls).toStrictEqual([
      [
        "auth/setpassword",
        {
          id: PASSWORD_RESET_LINK.identifier,
          secret: PASSWORD_RESET_LINK.secret,
          password: NEW_PASSWORD,
        },
        undefined,
        { maxRetries: 0 },
      ],
    ]);
  });

  it.each([
    ["Already used", "This link was already used or replaced"],
    ["Expired", "This link has expired"],
    ["Incorrect secret", "This link does not work"],
    ["Invalid request ID", "This link does not work"],
    ["Invalid request type", "This link does not work"],
  ])(
    "says so and offers a new link when Medplum answers %s",
    async (refusal, title) => {
      const user = userEvent.setup();
      const post = renderResetPassword();
      post.mockRejectedValue(refuse(refusal));

      await savePassword(user);

      expect(await screen.findByTestId("unusable-link")).toBeInTheDocument();
      expectHeading(title);
      expect(screen.getByTestId("authentication-heading")).toHaveFocus();
      expectOfferOfNewLink();
      expect(screen.queryByTestId("password")).not.toBeInTheDocument();
    },
  );

  it.each([
    ["no such link", notFound],
    ["a deleted link", gone],
  ])(
    "says so and offers a new link when Medplum answers for %s",
    async (_case, outcome) => {
      const user = userEvent.setup();
      const post = renderResetPassword();
      post.mockRejectedValue(new OperationOutcomeError(outcome));

      await savePassword(user);

      expect(await screen.findByTestId("unusable-link")).toBeInTheDocument();
      expectHeading("This link does not work");
      expectOfferOfNewLink();
    },
  );

  it.each([
    routes.RESET_PASSWORD,
    `${routes.RESET_PASSWORD}#request=${PASSWORD_RESET_LINK.identifier}`,
  ])("asks for the email's link and offers a new one at %s", (path) => {
    renderResetPassword({ path });

    expectHeading("Open the link in your email");
    expectOfferOfNewLink();
    expect(screen.queryByTestId("password")).not.toBeInTheDocument();
  });

  it("shows Medplum's reason for a refused password under the field, and saves the next one", async () => {
    const user = userEvent.setup();
    const post = renderResetPassword();
    const reason = "Password must be at least 8 characters";
    post.mockRejectedValueOnce(refuse(reason, "password"));

    await savePassword(user, "short");

    expect(await screen.findByTestId("password-error")).toHaveTextContent(
      reason,
    );
    expect(screen.getByTestId("password")).toHaveFocus();
    expect(
      screen.queryByTestId("reset-password-error"),
    ).not.toBeInTheDocument();

    await savePassword(user);

    expect(await screen.findByTestId("password-changed")).toBeInTheDocument();
  });

  it("shows a reason that names no field above the form, and keeps the link", async () => {
    const user = userEvent.setup();
    const post = renderResetPassword();
    const reason = "Password found in breach database";
    post.mockRejectedValueOnce(refuse(reason));

    await savePassword(user);

    expect(await screen.findByTestId("reset-password-error")).toHaveTextContent(
      reason,
    );
    expect(screen.getByTestId("reset-password-error")).toHaveAttribute(
      "role",
      "alert",
    );
    expect(screen.getByTestId("save-password")).toHaveFocus();
    expect(screen.queryByTestId("unusable-link")).not.toBeInTheDocument();
  });

  it("tells a screen reader that the password is required, and does not call it wrong before the person types", () => {
    renderResetPassword();

    expect(screen.getByTestId("password")).toBeRequired();
    expect(screen.getByTestId("password")).toHaveAttribute(
      "aria-invalid",
      "false",
    );
  });

  it("leads to sign-in with the new password when Medplum saved it but failed before it answered", async () => {
    const user = userEvent.setup();
    const post = renderResetPassword();
    post
      .mockRejectedValueOnce(networkFailure())
      .mockRejectedValueOnce(refuse("Already used"));
    await savePassword(user);
    await screen.findByTestId("reset-password-error");

    await user.click(screen.getByTestId("save-password"));

    expect(await screen.findByTestId("unusable-link")).toHaveTextContent(
      "If you have just chosen a new password, sign in with it.",
    );
    expect(screen.getByTestId("sign-in-link")).toHaveAttribute(
      "href",
      routes.SIGN_IN,
    );
  });

  it("sends nothing for an empty password, and moves focus to the field", async () => {
    const user = userEvent.setup();
    const post = renderResetPassword();

    await user.click(screen.getByTestId("save-password"));

    expect(await screen.findByTestId("password-error")).toHaveTextContent(
      constant.NEW_PASSWORD_VALIDATION_ERROR,
    );
    expect(screen.getByTestId("password")).toHaveFocus();
    expect(post).not.toHaveBeenCalled();
  });

  it("saves one password however often the person presses while it is on its way, and keeps focus", async () => {
    const user = userEvent.setup();
    const post = renderResetPassword();
    let finishRequest = () => {};
    post.mockReturnValue(
      new Promise((resolve) => {
        finishRequest = () => resolve(allOk);
      }),
    );
    await user.type(screen.getByTestId("password"), `${NEW_PASSWORD}{Enter}`);
    await waitFor(() => expect(post).toHaveBeenCalledOnce());

    expect(screen.getByTestId("password")).toHaveFocus();
    await user.keyboard("x{Enter}{Enter}");
    await user.click(screen.getByTestId("save-password"));

    expect(screen.getByTestId("password")).toHaveValue(NEW_PASSWORD);
    expect(post).toHaveBeenCalledOnce();
    await act(async () => finishRequest());
    expect(await screen.findByTestId("password-changed")).toBeInTheDocument();
  });

  it("sends the link's secret only once, even when the server cannot be reached", async () => {
    const user = userEvent.setup();
    const fetchFromServer = vi.fn(async () => {
      throw networkFailure();
    });
    renderResetPassword({
      medplum: new MockClient({ profile: null, fetch: fetchFromServer }),
    }).mockRestore();

    await savePassword(user);

    expect(await screen.findByTestId("reset-password-error")).toHaveTextContent(
      constant.DEFAULT_ERROR_MESSAGE,
    );
    expect(fetchFromServer).toHaveBeenCalledOnce();
  });

  it("asks a password manager to keep the new password, and shows it on request", async () => {
    const user = userEvent.setup();
    renderResetPassword();

    expect(screen.getByTestId("password")).toHaveAttribute(
      "autocomplete",
      "new-password",
    );
    expect(screen.getByTestId("password")).toHaveAttribute("type", "password");

    await user.click(screen.getByTestId("password-visibility"));

    expect(screen.getByTestId("password")).toHaveAttribute("type", "text");
  });
});
