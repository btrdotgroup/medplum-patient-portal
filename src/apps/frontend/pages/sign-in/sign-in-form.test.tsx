import { badRequest, ContentType } from "@medplum/core";
import { HomerSimpson, MockClient } from "@medplum/mock";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { describe, expect, it, vi } from "vitest";

import constant from "../../constants";
import { RESOURCE_TYPE } from "../../constants/fhir";
import { AuthenticationProvider } from "../../providers";
import { internalServerErrorResponse } from "../../test-medplum";
import { measureSpaceAroundEye } from "../../test-password-field";
import { TestProviders } from "../../test-providers";
import SignInForm from "./sign-in-form";
import useSignIn from "./sign-in.hook";

const SignInFormWithItsState = () => (
  <SignInForm signInForm={useSignIn().signInForm} />
);

const renderForm = (medplum: MockClient) =>
  render(
    <TestProviders medplum={medplum}>
      <AuthenticationProvider>
        <MemoryRouter>
          <SignInFormWithItsState />
        </MemoryRouter>
      </AuthenticationProvider>
    </TestProviders>,
  );

const submitCredentials = async (
  user: ReturnType<typeof userEvent.setup>,
  password: string,
) => {
  await user.type(screen.getByTestId("email"), "patient@example.com");
  await user.type(screen.getByTestId("password"), password);
  await user.click(screen.getByTestId("sign-in"));
};

describe("SignInForm", () => {
  it("shows and hides the password without signing in", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: null });
    const startLogin = vi.spyOn(medplum, "startLogin");

    renderForm(medplum);

    await user.type(screen.getByTestId("email"), "patient@example.com");
    await user.type(screen.getByTestId("password"), "synthetic-password-91");
    expect(screen.getByTestId("password")).toHaveAttribute("type", "password");
    expect(screen.getByTestId("password-visibility")).toHaveAccessibleName(
      "Show password text",
    );

    await user.click(screen.getByTestId("password-visibility"));

    expect(screen.getByTestId("password")).toHaveAttribute("type", "text");
    expect(screen.getByTestId("password")).toHaveValue("synthetic-password-91");
    expect(screen.getByTestId("password-visibility")).toHaveAccessibleName(
      "Hide password text",
    );

    await user.click(screen.getByTestId("password-visibility"));

    expect(screen.getByTestId("password")).toHaveAttribute("type", "password");
    expect(screen.getByTestId("password-visibility")).toHaveAccessibleName(
      "Show password text",
    );
    expect(screen.queryByTestId("password-error")).not.toBeInTheDocument();
    expect(startLogin).not.toHaveBeenCalled();
  });

  it("centers the eye, with room beside its button for the focus outline, hidden and shown", async () => {
    const user = userEvent.setup();

    renderForm(new MockClient({ profile: null }));

    const expectCenteredEye = () => {
      expect(measureSpaceAroundEye()).toEqual({
        above: 10,
        right: 10,
        afterButton: 2,
      });
      expect(screen.getByTestId("password-visibility-icon")).toHaveAttribute(
        "viewBox",
        "-2 -2 24 24",
      );
    };
    const readDrawing = () =>
      screen
        .getByTestId("password-visibility-icon")
        .lastElementChild?.getAttribute("d");
    const hiddenPasswordDrawing = readDrawing();
    expectCenteredEye();

    await user.click(screen.getByTestId("password-visibility"));

    expect(readDrawing()).not.toBe(hiddenPasswordDrawing);
    expectCenteredEye();
  });

  it("keeps the focus outline on the eye button while the mouse is over it", async () => {
    const user = userEvent.setup();

    renderForm(new MockClient({ profile: null }));

    await user.click(screen.getByTestId("password"));
    await user.hover(screen.getByTestId("password-visibility"));
    expect(
      getComputedStyle(screen.getByTestId("password-visibility")).outline,
    ).toBe("none");

    await user.tab();

    expect(screen.getByTestId("password-visibility")).toHaveFocus();
    expect(
      getComputedStyle(screen.getByTestId("password-visibility")).outline,
    ).toContain("solid");
  });

  it("keeps the keyboard on the eye button while it shows and hides the password", async () => {
    const user = userEvent.setup();

    renderForm(new MockClient({ profile: null }));

    await user.click(screen.getByTestId("password"));
    await user.tab();
    expect(screen.getByTestId("password-visibility")).toHaveFocus();

    await user.keyboard("{Enter}");
    expect(screen.getByTestId("password")).toHaveAttribute("type", "text");
    expect(screen.getByTestId("password-visibility")).toHaveFocus();

    await user.keyboard(" ");
    expect(screen.getByTestId("password")).toHaveAttribute("type", "password");
    expect(screen.getByTestId("password-visibility")).toHaveFocus();
  });

  it("turns off the password field, not the eye button, while signing in", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: null });
    vi.spyOn(medplum, "startLogin").mockReturnValue(new Promise(() => {}));

    renderForm(medplum);

    await submitCredentials(user, "password");

    await waitFor(() => expect(screen.getByTestId("password")).toBeDisabled());
    expect(screen.getByTestId("password-visibility")).toBeEnabled();
  });

  it("blocks submission and shows validation errors for empty fields", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: null });
    const startLogin = vi.spyOn(medplum, "startLogin");

    renderForm(medplum);

    await user.click(screen.getByTestId("sign-in"));

    expect(await screen.findByTestId("email-error")).toHaveTextContent(
      constant.EMAIL_VALIDATION_ERROR,
    );
    expect(screen.getByTestId("password-error")).toHaveTextContent(
      constant.PASSWORD_VALIDATION_ERROR,
    );
    expect(startLogin).not.toHaveBeenCalled();
  });

  it("signs a patient in with the typed credentials", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: null });
    const startLogin = vi.spyOn(medplum, "startLogin");
    const processCode = vi
      .spyOn(medplum, "processCode")
      .mockResolvedValue(HomerSimpson);

    renderForm(medplum);

    await submitCredentials(user, "password");

    await waitFor(() => expect(processCode).toHaveBeenCalledTimes(1));
    expect(startLogin).toHaveBeenCalledWith(
      expect.objectContaining({
        email: "patient@example.com",
        password: "password",
        projectId: "test-project",
        resourceType: RESOURCE_TYPE.PATIENT,
      }),
    );
    expect(screen.queryByTestId("sign-in-error")).not.toBeInTheDocument();
  });

  it("announces Medplum's reason when it rejects the credentials", async () => {
    const user = userEvent.setup();

    renderForm(new MockClient({ profile: null }));

    await submitCredentials(user, "wrong-password");

    const signInError = await screen.findByTestId("sign-in-error");
    expect(signInError).toHaveAttribute("role", "alert");
    expect(signInError).toHaveTextContent("Invalid password");
  });

  it("removes the previous error as soon as the patient submits again", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: null });

    renderForm(medplum);

    await submitCredentials(user, "wrong-password");
    expect(await screen.findByTestId("sign-in-error")).toBeInTheDocument();

    vi.spyOn(medplum, "startLogin").mockReturnValue(new Promise(() => {}));
    await user.click(screen.getByTestId("sign-in"));

    await waitFor(() =>
      expect(screen.queryByTestId("sign-in-error")).not.toBeInTheDocument(),
    );
  });

  it("shows a general message when Medplum cannot be reached", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: null });
    vi.spyOn(medplum, "startLogin").mockRejectedValue(
      new TypeError("Failed to fetch"),
    );

    renderForm(medplum);

    await submitCredentials(user, "password");

    expect(await screen.findByTestId("sign-in-error")).toHaveTextContent(
      constant.DEFAULT_ERROR_MESSAGE,
    );
  });

  it("shows the general message when Medplum fails unexpectedly", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({
      profile: null,
      fetch: async () => internalServerErrorResponse(),
    });

    renderForm(medplum);
    await submitCredentials(user, "password");

    expect(
      await screen.findByTestId("sign-in-error", {}, { timeout: 5000 }),
    ).toHaveTextContent(constant.DEFAULT_ERROR_MESSAGE);
  }, 15000);

  it("shows the general message when only the token request fails unexpectedly", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({
      profile: null,
      fetch: async (url) =>
        String(url).endsWith("auth/login")
          ? new Response(
              JSON.stringify({
                login: "synthetic-login",
                code: "synthetic-code",
              }),
              {
                status: 200,
                headers: { "content-type": ContentType.JSON },
              },
            )
          : internalServerErrorResponse(),
    });

    renderForm(medplum);
    await submitCredentials(user, "password");

    expect(
      await screen.findByTestId("sign-in-error", {}, { timeout: 5000 }),
    ).toHaveTextContent(constant.DEFAULT_ERROR_MESSAGE);
  }, 15000);

  it.each([
    ["a plain text answer", "Bad gateway", 502, "text/plain"],
    [
      "an HTML page",
      "<html><body>502 Bad Gateway</body></html>",
      502,
      "text/html",
    ],
    ["an empty answer", "", 503, "text/plain"],
  ])(
    "shows the general message when Medplum fails with %s",
    async (_case, body, status, contentType) => {
      const user = userEvent.setup();
      const medplum = new MockClient({
        profile: null,
        fetch: async () =>
          new Response(body, {
            status,
            headers: { "content-type": contentType },
          }),
      });

      renderForm(medplum);
      await submitCredentials(user, "password");

      expect(
        await screen.findByTestId("sign-in-error", {}, { timeout: 5000 }),
      ).toHaveTextContent(constant.DEFAULT_ERROR_MESSAGE);
    },
    15000,
  );

  it("keeps Medplum's reason when it answers the sign-in with a refusal", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({
      profile: null,
      fetch: async () =>
        new Response(
          JSON.stringify(badRequest("Email or password is invalid")),
          {
            status: 400,
            headers: { "content-type": ContentType.FHIR_JSON },
          },
        ),
    });

    renderForm(medplum);
    await submitCredentials(user, "password");

    expect(
      await screen.findByTestId("sign-in-error", {}, { timeout: 5000 }),
    ).toHaveTextContent("Email or password is invalid");
  }, 15000);

  it("says so when the account needs a sign-in step the portal does not support", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: null });
    vi.spyOn(medplum, "startLogin").mockResolvedValue({ login: "login" });

    renderForm(medplum);

    await submitCredentials(user, "password");

    expect(await screen.findByTestId("sign-in-error")).toHaveTextContent(
      constant.UNSUPPORTED_SIGN_IN_STEP_ERROR,
    );
  });
});
