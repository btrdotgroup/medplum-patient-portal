import { HomerSimpson, MockClient } from "@medplum/mock";
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter, type InitialEntry } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import routes from "../constants/routes";
import "../pages/landing/landing.page";
import { AuthenticationProvider } from "../providers";
import { networkFailure } from "../test-medplum";
import { watchPageReload } from "../test-page-reload";
import { answerPosts } from "../test-password-reset";
import { TestProviders } from "../test-providers";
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
  silenceRecaptchaErrors,
  takePortalScriptOutOfPage,
} from "../test-recaptcha";
import { mockSignUp, signUp } from "../test-sign-up";
import { FIRST_PAGE_WAIT } from "../test-timeouts";
import { ApplicationRoutes } from "./index";
import { routeObjects } from "./route-objects";

const mockedConfiguration = vi.hoisted(() => ({
  medplumServerAddress: "http://localhost:8103/",
  medplumProjectIdentifier: "test-project",
  isPasswordResetEnabled: true,
  isSignUpEnabled: true,
  recaptchaSiteKey: undefined as string | undefined,
  demoPatients: [],
}));

vi.mock("../configuration", () => ({ configuration: mockedConfiguration }));

const renderPortal = (
  initialEntries: InitialEntry[],
  medplum = new MockClient({ profile: null }),
) => {
  const router = createMemoryRouter(routeObjects, { initialEntries });
  const { unmount } = render(
    <TestProviders medplum={medplum}>
      <AuthenticationProvider>
        <ApplicationRoutes router={router} />
      </AuthenticationProvider>
    </TestProviders>,
  );
  return { router, unmount };
};

const renderRoutes = (...parameters: Parameters<typeof renderPortal>) =>
  renderPortal(...parameters).router;

const findSignUpForm = () =>
  screen.findByTestId("first-name", {}, FIRST_PAGE_WAIT);

const expectNoPageContent = () => {
  expect(screen.getByTestId("session-loading")).toBeInTheDocument();
  expect(screen.queryByTestId("home-greeting")).not.toBeInTheDocument();
  expect(screen.queryByTestId("sign-in")).not.toBeInTheDocument();
  expect(screen.queryByTestId("landing")).not.toBeInTheDocument();
};

describe("Google's reCAPTCHA outside the pages that need it", () => {
  let reload: ReturnType<typeof watchPageReload>;

  beforeEach(() => {
    mockedConfiguration.recaptchaSiteKey = RECAPTCHA_SITE_KEY;
    reload = watchPageReload();
  });

  afterEach(() => {
    vi.useRealTimers();
    removeRecaptcha();
  });

  it("opens Home afresh after sign-up, before it shows or asks for any record", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: null });
    mockSignUp(medplum);
    const search = vi.spyOn(medplum, "search");
    const executeBatch = vi.spyOn(medplum, "executeBatch");
    const router = renderRoutes([routes.SIGN_UP], medplum);
    await findSignUpForm();
    await answerWithRecaptcha();

    await signUp(user);

    await waitFor(() => expect(reload).toHaveBeenCalledOnce());
    expect(router.state.location.pathname).toBe(routes.HOME);
    expectNoPageContent();
    expect(search).not.toHaveBeenCalled();
    expect(executeBatch).not.toHaveBeenCalled();
  });

  it("puts focus on Home's heading once Home has opened afresh after sign-up", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: null });
    mockSignUp(medplum);
    const { router, unmount } = renderPortal([routes.SIGN_UP], medplum);
    await findSignUpForm();
    await answerWithRecaptcha();
    await signUp(user);
    await waitFor(() => expect(reload).toHaveBeenCalledOnce());
    const { pathname, state } = router.state.location;
    unmount();
    removeRecaptcha();

    renderPortal(
      [{ pathname, state }],
      new MockClient({ profile: HomerSimpson }),
    );

    const heading = await screen.findByTestId("home-greeting");
    await waitFor(() => expect(heading).toHaveFocus());
  });

  it.each([
    ["sign-in-link", routes.SIGN_IN],
    ["authentication-brand", routes.HOME],
  ])(
    "opens the next page afresh from the link %s, even while the script loads",
    async (testIdentifier, path) => {
      const user = userEvent.setup();
      const router = renderRoutes([routes.SIGN_UP]);

      await findSignUpForm();
      await user.click(screen.getByTestId(testIdentifier));

      await waitFor(() => expect(reload).toHaveBeenCalledOnce());
      expect(router.state.location.pathname).toBe(path);
      expectNoPageContent();
    },
  );

  it("opens the previous page afresh with the back button", async () => {
    const router = renderRoutes([routes.SIGN_IN, routes.SIGN_UP]);
    await findSignUpForm();

    await act(() => router.navigate(-1));

    await waitFor(() => expect(reload).toHaveBeenCalledOnce());
    expect(router.state.location.pathname).toBe(routes.SIGN_IN);
    expectNoPageContent();
  });

  it.each([
    ["sign-in-link", routes.SIGN_IN],
    ["authentication-brand", routes.HOME],
  ])(
    "opens the next page afresh from the link %s of the page that asks for a reset",
    async (testIdentifier, path) => {
      const user = userEvent.setup();
      const router = renderRoutes([routes.FORGOT_PASSWORD]);
      await screen.findByTestId("send-link", {}, FIRST_PAGE_WAIT);
      expect(findRecaptchaScripts()).toHaveLength(1);

      await user.click(screen.getByTestId(testIdentifier));

      await waitFor(() => expect(reload).toHaveBeenCalledOnce());
      expect(router.state.location.pathname).toBe(path);
      expectNoPageContent();
    },
  );

  it("keeps the page that asks for a reset open when it is drawn again with Google's script in it", async () => {
    const router = renderRoutes([routes.FORGOT_PASSWORD]);
    await screen.findByTestId("send-link", {}, FIRST_PAGE_WAIT);
    await answerWithRecaptcha();

    await act(() => router.navigate(routes.FORGOT_PASSWORD));

    expect(screen.getByTestId("send-link")).toBeInTheDocument();
    expect(findRecaptchaScripts()).toHaveLength(1);
    expect(reload).not.toHaveBeenCalled();
  });

  it("asks Medplum for no link when the person leaves before Google gives a token", async () => {
    silenceRecaptchaErrors();
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: null });
    const post = answerPosts(medplum);
    let finishToken = (_token: string) => {};
    renderRoutes([routes.FORGOT_PASSWORD], medplum);
    await screen.findByTestId("send-link", {}, FIRST_PAGE_WAIT);
    const recaptcha = await answerWithRecaptcha();
    recaptcha.execute.mockReturnValue(
      new Promise((resolve) => {
        finishToken = resolve;
      }),
    );
    await user.type(screen.getByTestId("email"), "riley@example.com{Enter}");
    await waitFor(() => expect(recaptcha.execute).toHaveBeenCalledOnce());

    await user.click(screen.getByTestId("sign-in-link"));

    await waitFor(() => expect(reload).toHaveBeenCalledOnce());
    await act(async () => finishToken("synthetic-token"));

    expect(post).not.toHaveBeenCalled();
  });

  it("never leaves Google's script on the page that holds the link's secret", async () => {
    const router = renderRoutes([
      routes.RESET_PASSWORD,
      routes.FORGOT_PASSWORD,
    ]);
    await screen.findByTestId("send-link", {}, FIRST_PAGE_WAIT);

    await act(() => router.navigate(-1));

    await waitFor(() => expect(reload).toHaveBeenCalledOnce());
    expect(router.state.location.pathname).toBe(routes.RESET_PASSWORD);
    expectNoPageContent();
    expect(screen.queryByTestId("unusable-link")).not.toBeInTheDocument();
  });

  it("finishes creating the account before it opens afresh the page the person left for", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: null });
    mockSignUp(medplum);
    let finishNewUser = () => {};
    vi.mocked(medplum.startNewUser).mockReturnValue(
      new Promise((resolve) => {
        finishNewUser = () => resolve({ login: "synthetic-login" });
      }),
    );
    renderRoutes([routes.SIGN_UP], medplum);
    await findSignUpForm();
    await answerWithRecaptcha();
    await signUp(user);
    await waitFor(() => expect(medplum.startNewUser).toHaveBeenCalledOnce());

    await user.click(screen.getByTestId("sign-in-link"));

    await waitFor(() => expectNoPageContent());
    expect(reload).not.toHaveBeenCalled();

    await act(async () => finishNewUser());

    await waitFor(() => expect(reload).toHaveBeenCalledOnce());
    expect(medplum.startNewPatient).toHaveBeenCalledOnce();
    expect(medplum.processCode).toHaveBeenCalledOnce();
  });

  it("creates no account, and does not wait, when the person leaves before Google gives a token", async () => {
    silenceRecaptchaErrors();
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: null });
    mockSignUp(medplum);
    let finishToken = (_token: string) => {};
    renderRoutes([routes.SIGN_UP], medplum);
    await findSignUpForm();
    const recaptcha = await answerWithRecaptcha();
    recaptcha.execute.mockReturnValue(
      new Promise((resolve) => {
        finishToken = resolve;
      }),
    );
    await signUp(user);
    await waitFor(() => expect(recaptcha.execute).toHaveBeenCalledOnce());

    await user.click(screen.getByTestId("sign-in-link"));

    await waitFor(() => expect(reload).toHaveBeenCalledOnce());
    expectNoPageContent();

    await act(async () => finishToken("synthetic-token"));

    expect(medplum.startNewUser).not.toHaveBeenCalled();
  });

  it.each([
    ["is still on its way", () => undefined],
    ["brought only its first file", answerWithFirstFileOnly],
  ])(
    "opens the next page afresh after a failed Continue when Google's script %s",
    async (_case, answerInPart) => {
      silenceRecaptchaErrors();
      vi.useFakeTimers({ shouldAdvanceTime: true });
      const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
      renderRoutes([routes.SIGN_UP]);
      await findSignUpForm();
      await answerInPart();
      await signUp(user);
      await act(() => vi.advanceTimersByTimeAsync(15_000));
      expect(await screen.findByTestId("sign-up-error")).toBeInTheDocument();

      await user.click(screen.getByTestId("sign-in-link"));

      await waitFor(() => expect(reload).toHaveBeenCalledOnce());
      expectNoPageContent();
    },
  );

  it("opens the next page as usual when Google's script never loaded", async () => {
    const user = userEvent.setup();
    renderRoutes([routes.SIGN_UP]);
    await findSignUpForm();
    await blockRecaptchaScript();

    await user.click(screen.getByTestId("sign-in-link"));

    expect(await screen.findByTestId("sign-in")).toBeInTheDocument();
    expect(reload).not.toHaveBeenCalled();
  });

  it.each([
    ["ends with a slash", `${routes.SIGN_UP}/`],
    ["has an encoded letter", routes.SIGN_UP.replace("s", "%73")],
  ])(
    "keeps the page to create an account open at an address that %s, though the sign-up is refused",
    async (_case, path) => {
      const user = userEvent.setup();
      const medplum = new MockClient({ profile: null });
      vi.spyOn(medplum, "startNewUser").mockRejectedValue(networkFailure());
      renderRoutes([path], medplum);
      await findSignUpForm();
      await answerWithRecaptcha();

      await signUp(user);

      expect(await screen.findByTestId("sign-up-error")).toBeInTheDocument();
      expect(findRecaptchaScripts()).toHaveLength(1);
      expect(reload).not.toHaveBeenCalled();
    },
  );

  it.each([
    [routes.SIGN_IN, null, "sign-in"],
    [routes.HOME, null, "landing"],
    [routes.HOME, HomerSimpson, "home-greeting"],
    [routes.SIGN_UP, HomerSimpson, "home-greeting"],
    [routes.FORGOT_PASSWORD, HomerSimpson, "home-greeting"],
    [routes.RESET_PASSWORD, null, "unusable-link"],
    [
      `${routes.RESET_PASSWORD}#request=synthetic-request&secret=synthetic-secret`,
      null,
      "save-password",
    ],
  ])(
    "loads nothing from Google at %s for the profile %o",
    async (path, profile, testIdentifier) => {
      renderRoutes([path], new MockClient({ profile }));

      expect(
        await screen.findByTestId(testIdentifier, {}, FIRST_PAGE_WAIT),
      ).toBeInTheDocument();
      expect(findRecaptchaScripts()).toHaveLength(0);
      expect(screen.queryByTestId("recaptcha-notice")).not.toBeInTheDocument();
      expect(reload).not.toHaveBeenCalled();
    },
  );
});

describe("A reCAPTCHA script the portal did not add", () => {
  let reload: ReturnType<typeof watchPageReload>;

  beforeEach(() => {
    mockedConfiguration.recaptchaSiteKey = RECAPTCHA_SITE_KEY;
    reload = watchPageReload();
  });

  afterEach(removeRecaptcha);

  describe.each([
    ["with a site key", RECAPTCHA_SITE_KEY],
    ["without a site key", undefined],
  ])("in a portal %s", (_case, recaptchaSiteKey) => {
    beforeEach(() => {
      mockedConfiguration.recaptchaSiteKey = recaptchaSiteKey;
    });

    it.each([
      [routes.SIGN_IN, null, "sign-in"],
      [routes.HOME, null, "landing"],
      [routes.HOME, HomerSimpson, "home-greeting"],
      [routes.MEDICATIONS, HomerSimpson, "medications"],
      [routes.RESET_PASSWORD, null, "unusable-link"],
      [routes.SIGN_UP, null, "first-name"],
      [routes.FORGOT_PASSWORD, null, "send-link"],
    ])(
      "lets the page at %s open as usual for the profile %o",
      async (path, profile, testIdentifier) => {
        addForeignRecaptchaScript();
        answerForeignScriptOnly();

        renderRoutes([path], new MockClient({ profile }));

        expect(
          await screen.findByTestId(testIdentifier, {}, FIRST_PAGE_WAIT),
        ).toBeInTheDocument();
        expect(reload).not.toHaveBeenCalled();
      },
    );

    it("lets the next page open as usual when it is added after the first page", async () => {
      const router = renderRoutes(
        [routes.HOME],
        new MockClient({ profile: HomerSimpson }),
      );
      await screen.findByTestId("home-greeting", {}, FIRST_PAGE_WAIT);
      addForeignRecaptchaScript();

      await act(() => router.navigate(routes.MEDICATIONS));

      expect(
        await screen.findByTestId("medications", {}, FIRST_PAGE_WAIT),
      ).toBeInTheDocument();
      expect(reload).not.toHaveBeenCalled();
    });
  });

  it.each([
    [routes.SIGN_UP, "first-name", "before"],
    [routes.SIGN_UP, "first-name", "after"],
    [routes.FORGOT_PASSWORD, "send-link", "before"],
    [routes.FORGOT_PASSWORD, "send-link", "after"],
  ])(
    "does not repeat the new document after %s (%s) when it is added %s the portal's own",
    async (path, testIdentifier, order) => {
      const user = userEvent.setup();
      if (order === "before") {
        addForeignRecaptchaScript();
      }
      const { router, unmount } = renderPortal([path]);
      await screen.findByTestId(testIdentifier, {}, FIRST_PAGE_WAIT);
      expect(findPortalRecaptchaScripts()).toHaveLength(1);
      if (order === "after") {
        addForeignRecaptchaScript();
      }

      await user.click(screen.getByTestId("sign-in-link"));

      await waitFor(() => expect(reload).toHaveBeenCalledOnce());
      expectNoPageContent();
      const { pathname } = router.state.location;
      unmount();
      removeRecaptcha();
      addForeignRecaptchaScript();

      renderPortal([pathname]);

      expect(await screen.findByTestId("sign-in")).toBeInTheDocument();
      expect(reload).toHaveBeenCalledOnce();
    },
  );

  it("opens the next page afresh even when Google's script seemed empty and then called back", async () => {
    const user = userEvent.setup();
    renderRoutes([routes.SIGN_UP]);
    await findSignUpForm();
    await answerWithEmptyScript();
    expect(findRecaptchaScripts()).toHaveLength(0);
    await answerWithRecaptcha();

    await user.click(screen.getByTestId("sign-in-link"));

    await waitFor(() => expect(reload).toHaveBeenCalledOnce());
    expectNoPageContent();
  });

  it.each([
    ["is ready", answerWithRecaptcha],
    ["is still on its way", () => undefined],
  ])(
    "opens the next page afresh even when another program takes the portal's own script out of the page while it %s",
    async (_case, answer) => {
      const user = userEvent.setup();
      renderRoutes([routes.SIGN_UP]);
      await findSignUpForm();
      await answer();
      takePortalScriptOutOfPage();
      expect(findRecaptchaScripts()).toHaveLength(0);

      await user.click(screen.getByTestId("sign-in-link"));

      await waitFor(() => expect(reload).toHaveBeenCalledOnce());
      expectNoPageContent();
    },
  );
});
