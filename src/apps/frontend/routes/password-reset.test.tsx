import { allOk, createReference } from "@medplum/core";
import { HomerSimpson } from "@medplum/mock";
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { StrictMode } from "react";
import { createMemoryRouter } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";

import constant from "../constants";
import { RESOURCE_TYPE } from "../constants/fhir";
import routes, { INACTIVITY_SIGN_OUT_STATE } from "../constants/routes";
import "../pages/landing/landing.page";
import { AuthenticationProvider } from "../providers";
import { MINUTE_IN_MILLISECONDS } from "../test-medplum";
import {
  answerPosts,
  buildLinkPath,
  PASSWORD_RESET_LINK,
  refuse,
} from "../test-password-reset";
import { TestProviders } from "../test-providers";
import {
  answerSignIn,
  clearMedplumStorage,
  createPortalClient,
  fillSignInForm,
  readAddress,
} from "../test-sign-in";
import { FIRST_PAGE_WAIT } from "../test-timeouts";
import { ApplicationRoutes } from "./index";
import { routeObjects } from "./route-objects";

const IDLE_MINUTES = constant.INACTIVITY_SIGN_OUT_MINUTES + 5;
const NEW_PASSWORD = "synthetic-password-91";

const renderRoutes = (
  initialEntries: string[],
  medplum = createPortalClient({ profile: null }),
) => {
  const router = createMemoryRouter(routeObjects, { initialEntries });
  render(
    <StrictMode>
      <TestProviders medplum={medplum}>
        <AuthenticationProvider>
          <ApplicationRoutes router={router} />
        </AuthenticationProvider>
      </TestProviders>
    </StrictMode>,
  );
  return router;
};

const createSignedInClient = () => {
  const medplum = createPortalClient({ profile: HomerSimpson });
  vi.spyOn(medplum, "getActiveLogin").mockReturnValue({
    accessToken: "synthetic-token",
    refreshToken: "",
    profile: createReference(HomerSimpson),
    project: createReference({
      resourceType: RESOURCE_TYPE.PROJECT,
      id: "synthetic-project",
    }),
  });
  const clear = medplum.clear.bind(medplum);
  vi.spyOn(medplum, "clear").mockImplementation(() => {
    clear();
    medplum.mock.setProfile(undefined);
  });
  return medplum;
};

const findPasswordField = () =>
  screen.findByTestId("save-password", {}, FIRST_PAGE_WAIT);

const savePassword = async (user: ReturnType<typeof userEvent.setup>) => {
  await findPasswordField();
  await user.click(screen.getByTestId("password"));
  await user.paste(NEW_PASSWORD);
  await user.click(screen.getByTestId("save-password"));
};

beforeEach(() => {
  clearMedplumStorage();
  localStorage.removeItem(constant.LAST_ACTIVITY_STORAGE_KEY);
  sessionStorage.clear();
});

describe("resetting a forgotten password", () => {
  it("takes a visitor from the sign-in page to ask for a link, with focus on the heading, and back", async () => {
    const user = userEvent.setup();
    const medplum = createPortalClient({ profile: null });
    const post = answerPosts(medplum);
    const router = renderRoutes([routes.SIGN_IN], medplum);

    await user.click(
      await screen.findByTestId("forgot-password-link", {}, FIRST_PAGE_WAIT),
    );

    expect(router.state.location.pathname).toBe(routes.FORGOT_PASSWORD);
    expect(await screen.findByTestId("authentication-heading")).toHaveFocus();
    await user.type(screen.getByTestId("email"), "riley@example.com");
    await user.click(screen.getByTestId("send-link"));
    await screen.findByTestId("forgot-password-answer");
    expect(post).toHaveBeenCalledOnce();

    await user.click(screen.getByTestId("sign-in-link"));

    expect(await screen.findByTestId("sign-in")).toBeInTheDocument();
    expect(router.state.location.pathname).toBe(routes.SIGN_IN);
  });

  it("takes a patient from the email's link to a new password, then to Home with it", async () => {
    const user = userEvent.setup();
    const medplum = createPortalClient({ profile: null });
    answerPosts(medplum);
    answerSignIn(medplum);
    const router = renderRoutes([buildLinkPath()], medplum);

    await savePassword(user);
    await screen.findByTestId("password-changed");
    await user.click(screen.getByTestId("sign-in-link"));
    await fillSignInForm(user);

    expect(
      await screen.findByTestId("home-greeting", {}, FIRST_PAGE_WAIT),
    ).toBeInTheDocument();
    expect(router.state.location.pathname).toBe(routes.HOME);
  });

  it("takes the secret out of the address and the history as soon as it is read, and still saves with it", async () => {
    const user = userEvent.setup();
    const medplum = createPortalClient({ profile: null });
    const post = answerPosts(medplum);
    const router = renderRoutes([routes.SIGN_IN, buildLinkPath()], medplum);

    await findPasswordField();

    await waitFor(() =>
      expect(readAddress(router)).toBe(routes.RESET_PASSWORD),
    );
    expect(JSON.stringify(router.state.location)).not.toContain(
      PASSWORD_RESET_LINK.secret,
    );
    expect(
      JSON.stringify({ ...localStorage, ...sessionStorage }),
    ).not.toContain(PASSWORD_RESET_LINK.secret);
    expect(screen.getByRole("main").innerHTML).not.toContain(
      PASSWORD_RESET_LINK.secret,
    );

    await savePassword(user);

    await screen.findByTestId("password-changed");
    expect(post).toHaveBeenCalledWith(
      "auth/setpassword",
      expect.objectContaining({ secret: PASSWORD_RESET_LINK.secret }),
      undefined,
      expect.anything(),
    );

    await act(() => router.navigate(-1));
    expect(await screen.findByTestId("sign-in")).toBeInTheDocument();
    await act(() => router.navigate(1));
    expect(await screen.findByTestId("unusable-link")).toBeInTheDocument();
    expect(screen.queryByTestId("password")).not.toBeInTheDocument();
  });

  it("starts again with a newer link opened in the same tab after an older one failed", async () => {
    const user = userEvent.setup();
    const medplum = createPortalClient({ profile: null });
    const post = answerPosts(medplum);
    post.mockRejectedValueOnce(refuse("Already used"));
    const router = renderRoutes([buildLinkPath()], medplum);
    await savePassword(user);
    await screen.findByTestId("unusable-link");

    await act(() =>
      router.navigate(
        buildLinkPath({ ...PASSWORD_RESET_LINK, secret: "synthetic-secret-2" }),
      ),
    );
    await findPasswordField();
    expect(screen.getByTestId("password")).toHaveValue("");
    expect(screen.getByTestId("authentication-heading")).toHaveFocus();
    await savePassword(user);

    await screen.findByTestId("password-changed");
    expect(post).toHaveBeenLastCalledWith(
      "auth/setpassword",
      expect.objectContaining({ secret: "synthetic-secret-2" }),
      undefined,
      expect.anything(),
    );
  });
});

describe("keyboard focus between the pages that reset a password", () => {
  const openAnswer = async (user: ReturnType<typeof userEvent.setup>) => {
    await user.type(
      await screen.findByTestId("email", {}, FIRST_PAGE_WAIT),
      "riley@example.com{Enter}",
    );
    await screen.findByTestId("forgot-password-answer");
  };
  const openChangedPassword = async (
    user: ReturnType<typeof userEvent.setup>,
  ) => {
    await savePassword(user);
    await screen.findByTestId("password-changed");
  };
  const stay = async () => undefined;

  it.each([
    ["the page that asks for the email", routes.FORGOT_PASSWORD, stay],
    ["the answer to the email", routes.FORGOT_PASSWORD, openAnswer],
    ["the changed password", buildLinkPath(), openChangedPassword],
    ["a page without a link", routes.RESET_PASSWORD, stay],
  ])(
    "goes to the heading of the sign-in page from %s",
    async (_case, path, open) => {
      const user = userEvent.setup();
      const medplum = createPortalClient({ profile: null });
      answerPosts(medplum);
      renderRoutes([path], medplum);
      await open(user);

      await user.click(
        await screen.findByTestId("sign-in-link", {}, FIRST_PAGE_WAIT),
      );

      expect(await screen.findByTestId("sign-in-heading")).toHaveFocus();
    },
  );

  it("goes to the heading of the page that asks for the email from a page without a link", async () => {
    const user = userEvent.setup();
    renderRoutes([routes.RESET_PASSWORD]);

    await user.click(
      await screen.findByTestId("forgot-password-link", {}, FIRST_PAGE_WAIT),
    );

    await screen.findByTestId("send-link");
    expect(screen.getByTestId("authentication-heading")).toHaveFocus();
  });

  it("stays where the browser puts it when the email's link opens the page", async () => {
    const router = renderRoutes([buildLinkPath()]);

    await findPasswordField();
    await waitFor(() =>
      expect(readAddress(router)).toBe(routes.RESET_PASSWORD),
    );

    expect(document.body).toHaveFocus();
  });
});

describe("resetting a password in a browser where a patient is signed in", () => {
  it("keeps the link when the patient's session had been idle too long, and signs them out", async () => {
    const user = userEvent.setup();
    localStorage.setItem(
      constant.LAST_ACTIVITY_STORAGE_KEY,
      String(Date.now() - IDLE_MINUTES * MINUTE_IN_MILLISECONDS),
    );
    const medplum = createSignedInClient();
    const post = answerPosts(medplum);
    const router = renderRoutes([buildLinkPath()], medplum);

    await waitFor(() => expect(medplum.clear).toHaveBeenCalled());
    await savePassword(user);

    await screen.findByTestId("password-changed");
    expect(router.state.location.pathname).toBe(routes.RESET_PASSWORD);
    expect(post).toHaveBeenCalledWith(
      "auth/setpassword",
      expect.objectContaining({ secret: PASSWORD_RESET_LINK.secret }),
      undefined,
      expect.anything(),
    );

    await user.click(screen.getByTestId("sign-in-link"));
    await screen.findByTestId("sign-in");
    expect(router.state.location.state).not.toMatchObject(
      INACTIVITY_SIGN_OUT_STATE,
    );
  });

  it("opens the link instead of Home, keeps the session until the password is saved, then ends it", async () => {
    const user = userEvent.setup();
    const medplum = createSignedInClient();
    const post = answerPosts(medplum);
    renderRoutes([buildLinkPath()], medplum);
    await findPasswordField();
    post.mockRejectedValueOnce(refuse("Password found in breach database"));

    await savePassword(user);

    await screen.findByTestId("reset-password-error");
    expect(medplum.clear).not.toHaveBeenCalled();

    await savePassword(user);

    await screen.findByTestId("password-changed");
    expect(post).toHaveBeenLastCalledWith(
      medplum.getLogoutUrl(),
      {},
      undefined,
      expect.anything(),
    );
    expect(medplum.clear).toHaveBeenCalled();

    await user.click(screen.getByTestId("sign-in-link"));
    expect(await screen.findByTestId("sign-in")).toBeInTheDocument();
  });

  it("stays busy until the old session has ended, so no second password is sent", async () => {
    const user = userEvent.setup();
    const medplum = createSignedInClient();
    let finishSignOut = () => {};
    const post = answerPosts(medplum);
    post.mockImplementation(async (url) =>
      String(url) === medplum.getLogoutUrl()
        ? new Promise((resolve) => {
            finishSignOut = () => resolve(allOk);
          })
        : allOk,
    );
    renderRoutes([buildLinkPath()], medplum);

    await savePassword(user);
    await waitFor(() => expect(post).toHaveBeenCalledTimes(2));
    await user.click(screen.getByTestId("save-password"));

    expect(post).toHaveBeenCalledTimes(2);
    await act(async () => finishSignOut());
    expect(await screen.findByTestId("password-changed")).toBeInTheDocument();
  });

  it.each([
    [
      "send a new link",
      "sign-out-and-send-link",
      routes.FORGOT_PASSWORD,
      "authentication-heading",
    ],
    [
      "sign in with the password just saved",
      "sign-out-and-sign-in",
      routes.SIGN_IN,
      "sign-in-heading",
    ],
  ])(
    "signs the patient out to %s after an unusable link",
    async (_case, button, page, heading) => {
      const user = userEvent.setup();
      const medplum = createSignedInClient();
      vi.spyOn(medplum, "signOut").mockImplementation(async () =>
        medplum.clear(),
      );
      const post = answerPosts(medplum);
      post.mockRejectedValueOnce(refuse("Expired"));
      const router = renderRoutes([buildLinkPath()], medplum);
      await savePassword(user);
      await screen.findByTestId("unusable-link");
      expect(
        screen.queryByTestId("forgot-password-link"),
      ).not.toBeInTheDocument();

      await user.click(screen.getByTestId(button));

      await waitFor(() =>
        expect(screen.queryByTestId("unusable-link")).not.toBeInTheDocument(),
      );
      expect(router.state.location.pathname).toBe(page);
      expect(await screen.findByTestId(heading)).toHaveFocus();
      expect(medplum.signOut).toHaveBeenCalledOnce();
    },
  );
});
