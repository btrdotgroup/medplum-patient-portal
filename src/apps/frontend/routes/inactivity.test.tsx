import {
  createReference,
  type LoginAuthenticationResponse,
  type MedplumRequestOptions,
  type WithId,
} from "@medplum/core";
import type { Patient } from "@medplum/fhirtypes";
import { HomerSimpson, MockClient } from "@medplum/mock";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { StrictMode } from "react";
import { createMemoryRouter, type InitialEntry } from "react-router";
import { beforeEach, describe, expect, it, onTestFinished, vi } from "vitest";

import constant from "../constants";
import routes, { ROUTE_SEARCH_PARAMETER } from "../constants/routes";
import "../pages/landing/landing.page";
import { AuthenticationProvider } from "../providers";
import { AuthenticationService } from "../services";
import { MINUTE_IN_MILLISECONDS, newPatient } from "../test-medplum";
import { buildLinkPath } from "../test-password-reset";
import { TestProviders } from "../test-providers";
import { getSearchBox } from "../test-record-filter";
import {
  createPatientWithUnreadableName,
  silenceExpectedRenderError,
  UNREADABLE_NAME_FAILURE,
} from "../test-render-error";
import {
  answerSignIn,
  clearMedplumStorage,
  createPortalClient,
  GOALS_PATH,
  readAddress,
  signIn,
} from "../test-sign-in";
import { mockSignUp, SIGN_UP_DETAILS } from "../test-sign-up";
import { FIRST_PAGE_WAIT } from "../test-timeouts";
import { ApplicationRoutes } from "./index";
import { routeObjects } from "./route-objects";

vi.mock("../configuration", () => ({
  configuration: {
    medplumServerAddress: "http://localhost:8103/",
    medplumProjectIdentifier: "test-project",
    isPasswordResetEnabled: true,
    isSignUpEnabled: true,
    demoPatients: [
      {
        name: "Eleanor Walsh",
        journey: "Three clinics",
        record: "Eczema care.",
        sources: ["Oak Dermatology"],
        email: "eleanor.walsh@example.com",
        password: "synthetic-password",
      },
    ],
  },
}));

const WARNING_DELAY =
  (constant.INACTIVITY_SIGN_OUT_MINUTES - constant.INACTIVITY_WARNING_MINUTES) *
  MINUTE_IN_MILLISECONDS;
const WARNING_LENGTH =
  constant.INACTIVITY_WARNING_MINUTES * MINUTE_IN_MILLISECONDS;
const SIGN_OUT_DELAY = WARNING_DELAY + WARNING_LENGTH;
const TWO_HOURS = 120 * MINUTE_IN_MILLISECONDS;
const THIRTY_DAYS = 30 * 24 * 60 * MINUTE_IN_MILLISECONDS;
const NOTICE_TEXT = "You were signed out after 15 minutes without activity.";

type SignOutAnswer = (options?: MedplumRequestOptions) => Promise<unknown>;

const answerSignOutRequest = (
  medplum: MockClient,
  answer: SignOutAnswer = async () => ({}),
) => {
  const post = medplum.post.bind(medplum);
  const signOutRequest = vi.fn(answer);
  vi.spyOn(medplum, "post").mockImplementation((async (
    url,
    body,
    contentType,
    options,
  ) =>
    String(url) === medplum.getLogoutUrl()
      ? signOutRequest(options)
      : post(url, body, contentType, options)) as typeof medplum.post);
  const clear = medplum.clear.bind(medplum);
  vi.spyOn(medplum, "clear").mockImplementation(() => {
    clear();
    medplum.mock.setProfile(undefined);
  });
  return signOutRequest;
};

type SignOutRequest = ReturnType<typeof answerSignOutRequest>;

const createSignedInClient = (answer?: SignOutAnswer) => {
  const medplum = createPortalClient({ profile: HomerSimpson });
  const signOutRequest = answerSignOutRequest(medplum, answer);
  return { medplum, signOutRequest };
};

const holdSignOutRequest = () => {
  let finishSignOutRequest = () => {};
  const answer = () =>
    new Promise<void>((resolve) => {
      finishSignOutRequest = resolve;
    });
  return {
    answer,
    finishSignOutRequest: () => act(async () => finishSignOutRequest()),
  };
};

const renderPortal = (
  medplum: MockClient,
  path: InitialEntry = routes.HOME,
) => {
  const router = createMemoryRouter(routeObjects, { initialEntries: [path] });
  const view = render(
    <TestProviders medplum={medplum}>
      <AuthenticationProvider>
        <ApplicationRoutes router={router} />
      </AuthenticationProvider>
    </TestProviders>,
  );
  return { router, unmount: view.unmount };
};

const renderSignedIn = async (path: InitialEntry = routes.HOME) => {
  const { medplum, signOutRequest } = createSignedInClient();
  const { router, unmount } = renderPortal(medplum, path);
  await screen.findByTestId("sign-out");
  return { medplum, router, signOutRequest, unmount };
};

const passTime = (milliseconds: number) =>
  act(() => vi.advanceTimersByTimeAsync(milliseconds));

const passTimeUntil = (time: number) => passTime(time - Date.now());

const setClockBack = (milliseconds: number) =>
  vi.setSystemTime(Date.now() - milliseconds);

const readStoredActivity = () =>
  Number(localStorage.getItem(constant.LAST_ACTIVITY_STORAGE_KEY));

const readCountStartedSince = (earliestStart: number) => {
  const countStart = readStoredActivity();
  expect(countStart).toBeGreaterThanOrEqual(earliestStart);
  expect(countStart).toBeLessThanOrEqual(Date.now());
  return countStart;
};

const checkAgainWhenShown = () =>
  act(async () => {
    document.dispatchEvent(new Event("visibilitychange"));
  });

const expectWarningAndSignOutCountedFrom = async (
  countStart: number,
  signOutRequest: SignOutRequest,
) => {
  await passTimeUntil(countStart + WARNING_DELAY / 2);
  await checkAgainWhenShown();
  await passTimeUntil(countStart + WARNING_DELAY - 1000);
  expect(screen.queryByTestId("sign-out-warning")).not.toBeInTheDocument();
  await passTime(1000);
  expect(await screen.findByTestId("sign-out-warning")).toBeInTheDocument();
  await passTimeUntil(countStart + SIGN_OUT_DELAY - 1000);
  expect(signOutRequest).not.toHaveBeenCalled();
  await passTime(1000);
  expect(
    await screen.findByTestId("inactivity-sign-out-notice"),
  ).toHaveTextContent(NOTICE_TEXT);
  expect(signOutRequest).toHaveBeenCalledOnce();
};

const recordActivityInAnotherTab = (time = Date.now()) => {
  localStorage.setItem(constant.LAST_ACTIVITY_STORAGE_KEY, String(time));
  window.dispatchEvent(
    new StorageEvent("storage", {
      key: constant.LAST_ACTIVITY_STORAGE_KEY,
      newValue: String(time),
    }),
  );
};

const ACTIVE_LOGIN_STORAGE_KEY = `${constant.MEDPLUM_STORAGE_PREFIX}${constant.MEDPLUM_ACTIVE_LOGIN_STORAGE_KEY}`;

const clearSessionInAnotherTab = () => {
  clearMedplumStorage();
  window.dispatchEvent(
    new StorageEvent("storage", {
      key: ACTIVE_LOGIN_STORAGE_KEY,
      newValue: null,
    }),
  );
};

const fillField = async (testIdentifier: string, value: string) =>
  fireEvent.change(
    await screen.findByTestId(testIdentifier, {}, FIRST_PAGE_WAIT),
    { target: { value } },
  );

const signInWithoutActivity = async () => {
  await fillField("email", "patient@example.com");
  await fillField("password", "password");
  fireEvent.click(screen.getByTestId("sign-in"));
};

const signInAsDemoPatientWithoutActivity = async () =>
  fireEvent.click(
    await screen.findByTestId("demo-patient-sign-in", {}, FIRST_PAGE_WAIT),
  );

const signUpWithoutActivity = async () => {
  await fillField("first-name", SIGN_UP_DETAILS.firstName);
  await fillField("last-name", SIGN_UP_DETAILS.lastName);
  await fillField("email", SIGN_UP_DETAILS.email);
  await fillField("password", SIGN_UP_DETAILS.password);
  fireEvent.click(screen.getByTestId("continue"));
};

const resetPasswordAndSignInWithoutActivity = async () => {
  await fillField("password", "orange");
  fireEvent.click(screen.getByTestId("save-password"));
  await screen.findByTestId("password-changed");
  fireEvent.click(screen.getByTestId("sign-in-link"));
  await signInWithoutActivity();
};

const refuseToStoreLastActivity = () => {
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  const setItem = Storage.prototype.setItem;
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(function (
    this: Storage,
    key,
    value,
  ) {
    if (key === constant.LAST_ACTIVITY_STORAGE_KEY) {
      throw new DOMException("No room", "QuotaExceededError");
    }
    setItem.call(this, key, value);
  });
};

const holdFirstAnswer = (
  medplum: MockClient,
  request: "startLogin" | "startNewUser",
) => {
  let finishRequest = () => {};
  vi.spyOn(medplum, request).mockReturnValue(
    new Promise<LoginAuthenticationResponse>((resolve) => {
      finishRequest = () =>
        resolve({ login: "synthetic-login", code: "synthetic-code" });
    }),
  );
  return () => finishRequest();
};

const holdSession = (medplum: MockClient) => {
  let finishRequest = () => {};
  vi.spyOn(medplum, "processCode").mockReturnValue(
    new Promise((resolve) => {
      finishRequest = () => {
        medplum.mock.setProfile(HomerSimpson);
        resolve(HomerSimpson as WithId<Patient>);
      };
    }),
  );
  return () => finishRequest();
};

const renderVisitorAfterBreak = (
  path: string,
  answer: (medplum: MockClient) => void = answerSignIn,
) => {
  localStorage.setItem(
    constant.LAST_ACTIVITY_STORAGE_KEY,
    String(Date.now() - 4 * SIGN_OUT_DELAY),
  );
  const medplum = createPortalClient({ profile: null });
  const signOutRequest = answerSignOutRequest(medplum);
  answer(medplum);
  return { medplum, signOutRequest, ...renderPortal(medplum, path) };
};

describe("Sign-out after a period without activity", () => {
  beforeEach(() => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    onTestFinished(() => {
      vi.useRealTimers();
      sessionStorage.clear();
    });
  });

  it("warns a minute before, then signs the patient out and says why on the sign-in page", async () => {
    const { router, signOutRequest } = await renderSignedIn(routes.MEDICATIONS);

    await passTime(WARNING_DELAY - 1000);
    expect(screen.queryByTestId("sign-out-warning")).not.toBeInTheDocument();

    await passTime(1000);
    expect(await screen.findByTestId("sign-out-warning")).toBeInTheDocument();

    await passTime(WARNING_LENGTH - 1000);
    expect(signOutRequest).not.toHaveBeenCalled();

    await passTime(1000);
    expect(
      await screen.findByTestId("inactivity-sign-out-notice"),
    ).toHaveTextContent(NOTICE_TEXT);
    expect(screen.getByTestId("inactivity-sign-out-status")).toHaveAttribute(
      "role",
      "status",
    );
    expect(signOutRequest).toHaveBeenCalledOnce();
    expect(router.state.location.pathname).toBe(routes.SIGN_IN);
    expect(screen.queryByTestId("sign-out-warning")).not.toBeInTheDocument();
  });

  it("shows the sign-in page, not the first page, to a patient signed out on Home", async () => {
    const { router, signOutRequest } = await renderSignedIn(routes.HOME);

    await passTime(SIGN_OUT_DELAY);

    expect(
      await screen.findByTestId("inactivity-sign-out-notice"),
    ).toHaveTextContent(NOTICE_TEXT);
    expect(router.state.location.pathname).toBe(routes.SIGN_IN);
    expect(screen.queryByTestId("landing")).not.toBeInTheDocument();
    expect(signOutRequest).toHaveBeenCalledOnce();
  });

  it.each([
    {
      start: "Home, with nothing focused",
      path: routes.HOME,
      findStart: () => document.body,
    },
    {
      start: "Medications, with nothing focused",
      path: routes.MEDICATIONS,
      findStart: () => document.body,
    },
    {
      start: "Medications, with the menu button focused",
      path: routes.MEDICATIONS,
      findStart: () => screen.getByTestId("open-navigation"),
    },
  ])(
    "keeps focus on the sign-in heading once the warning has left the page, after a sign-out on $start",
    async ({ path, findStart }) => {
      await renderSignedIn(path);
      const startingElement = findStart();
      startingElement.focus();
      expect(startingElement).toHaveFocus();
      await passTime(WARNING_DELAY);
      await waitFor(() =>
        expect(screen.getByTestId("stay-signed-in")).toHaveFocus(),
      );

      await passTime(WARNING_LENGTH);
      const heading = await screen.findByTestId("sign-in-heading");
      await waitFor(() =>
        expect(
          screen.queryByTestId("sign-out-warning"),
        ).not.toBeInTheDocument(),
      );

      expect(heading).toHaveFocus();
    },
  );

  it("adds the notice to its status region after the page shows", async () => {
    await renderSignedIn(routes.MEDICATIONS);

    await passTime(SIGN_OUT_DELAY);
    const status = await screen.findByTestId("inactivity-sign-out-status");

    expect(
      within(status).queryByTestId("inactivity-sign-out-notice"),
    ).not.toBeInTheDocument();
    expect(
      await within(status).findByTestId("inactivity-sign-out-notice"),
    ).toHaveTextContent(NOTICE_TEXT);
  });

  it("announces the warning as an alert dialog, with its text, and puts focus on Stay signed in", async () => {
    await renderSignedIn();

    await passTime(WARNING_DELAY);

    const warning = await screen.findByTestId("sign-out-warning");
    expect(warning).toHaveAttribute("role", "alertdialog");
    expect(warning).toHaveAccessibleName("You will be signed out soon");
    expect(warning).toHaveAccessibleDescription(
      "To keep your health record private, the portal signs you out after 15 minutes without activity. You will be signed out within 1 minute.",
    );
    await waitFor(() =>
      expect(screen.getByTestId("stay-signed-in")).toHaveFocus(),
    );
  });

  it("keeps the patient signed in when they choose Stay signed in, and counts the time again from then", async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const { signOutRequest } = await renderSignedIn();

    await passTime(WARNING_DELAY);
    await user.click(await screen.findByTestId("stay-signed-in"));
    await waitFor(() =>
      expect(screen.queryByTestId("sign-out-warning")).not.toBeInTheDocument(),
    );

    await passTime(WARNING_LENGTH);
    expect(signOutRequest).not.toHaveBeenCalled();
    expect(screen.getByTestId("sign-out")).toBeInTheDocument();

    await passTime(WARNING_DELAY - WARNING_LENGTH);
    expect(await screen.findByTestId("sign-out-warning")).toBeInTheDocument();
    expect(signOutRequest).not.toHaveBeenCalled();
  });

  it("keeps the patient signed in when they close the warning with the Escape key", async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const { signOutRequest } = await renderSignedIn();

    await passTime(WARNING_DELAY);
    await screen.findByTestId("sign-out-warning");
    await user.keyboard("{Escape}");
    await waitFor(() =>
      expect(screen.queryByTestId("sign-out-warning")).not.toBeInTheDocument(),
    );

    await passTime(WARNING_LENGTH);
    expect(signOutRequest).not.toHaveBeenCalled();
  });

  it.each([
    { choice: "Stay signed in", key: "{Enter}" },
    { choice: "the Escape key", key: "{Escape}" },
  ])(
    "returns focus to where it was once the patient stays signed in with $choice",
    async ({ key }) => {
      const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
      await renderSignedIn();
      const menuButton = screen.getByTestId("open-navigation");
      menuButton.focus();

      await passTime(WARNING_DELAY);
      await waitFor(() =>
        expect(screen.getByTestId("stay-signed-in")).toHaveFocus(),
      );
      await user.keyboard(key);

      await waitFor(() => expect(menuButton).toHaveFocus());
      expect(screen.queryByTestId("sign-out-warning")).not.toBeInTheDocument();
    },
  );

  it.each([
    {
      activity: "a key press",
      recordActivity: () => fireEvent.keyDown(document.body, { key: "a" }),
    },
    {
      activity: "a click",
      recordActivity: () => fireEvent.pointerDown(document.body),
    },
    {
      activity: "a scroll",
      recordActivity: () => fireEvent.wheel(document.body),
    },
  ])("counts $activity as activity", async ({ recordActivity }) => {
    const { signOutRequest } = await renderSignedIn();

    await passTime(WARNING_LENGTH);
    recordActivity();
    await passTime(WARNING_DELAY - 1000);

    expect(screen.queryByTestId("sign-out-warning")).not.toBeInTheDocument();
    expect(signOutRequest).not.toHaveBeenCalled();
    await passTime(1000);
    expect(await screen.findByTestId("sign-out-warning")).toBeInTheDocument();
  });

  it("records a burst of scrolling once, and again only after a few seconds", async () => {
    await renderSignedIn();
    const setItem = vi.spyOn(Storage.prototype, "setItem");
    const countActivityWrites = () =>
      setItem.mock.calls.filter(
        ([key]) => key === constant.LAST_ACTIVITY_STORAGE_KEY,
      ).length;

    await passTime(WARNING_LENGTH);
    for (let wheelTurn = 0; wheelTurn < 120; wheelTurn += 1) {
      fireEvent.wheel(document.body);
    }
    expect(countActivityWrites()).toBe(1);

    await passTime(5 * 1000);
    fireEvent.wheel(document.body);
    expect(countActivityWrites()).toBe(2);
  });

  it("does not count moving the pointer as activity", async () => {
    await renderSignedIn();

    await passTime(WARNING_LENGTH);
    fireEvent.pointerMove(document.body);
    await passTime(WARNING_DELAY - WARNING_LENGTH);

    expect(await screen.findByTestId("sign-out-warning")).toBeInTheDocument();
  });

  it("does not count a key press inside the open warning as activity", async () => {
    const { signOutRequest } = await renderSignedIn();

    await passTime(WARNING_DELAY);
    fireEvent.keyDown(await screen.findByTestId("stay-signed-in"), {
      key: "Tab",
    });
    await passTime(WARNING_LENGTH);

    await waitFor(() => expect(signOutRequest).toHaveBeenCalledOnce());
  });

  it("keeps the patient signed in while they are active in another tab", async () => {
    const { signOutRequest } = await renderSignedIn();

    await passTime(WARNING_DELAY - 1000);
    recordActivityInAnotherTab();
    await passTime(WARNING_DELAY - 1000);

    expect(screen.queryByTestId("sign-out-warning")).not.toBeInTheDocument();
    await passTime(SIGN_OUT_DELAY);
    await waitFor(() => expect(signOutRequest).toHaveBeenCalledOnce());
  });

  it("closes the warning when the patient stays signed in from another tab", async () => {
    const { signOutRequest } = await renderSignedIn();

    await passTime(WARNING_DELAY);
    await screen.findByTestId("sign-out-warning");
    recordActivityInAnotherTab();

    await waitFor(() =>
      expect(screen.queryByTestId("sign-out-warning")).not.toBeInTheDocument(),
    );
    await passTime(WARNING_LENGTH);
    expect(signOutRequest).not.toHaveBeenCalled();
  });

  it("shows the notice after the reload when another tab signed out once the time ran out", async () => {
    const { unmount } = await renderSignedIn(routes.HOME);

    await passTime(WARNING_DELAY);
    vi.setSystemTime(Date.now() + WARNING_LENGTH);
    clearSessionInAnotherTab();
    unmount();
    const { router } = renderPortal(createPortalClient({ profile: null }));

    expect(
      await screen.findByTestId("inactivity-sign-out-notice"),
    ).toHaveTextContent(NOTICE_TEXT);
    expect(router.state.location.pathname).toBe(routes.SIGN_IN);
  });

  it("does not take a session that another tab renews for the end of this one", async () => {
    const { unmount } = await renderSignedIn(routes.HOME);

    await passTime(WARNING_DELAY);
    vi.setSystemTime(Date.now() + WARNING_LENGTH);
    window.dispatchEvent(
      new StorageEvent("storage", {
        key: ACTIVE_LOGIN_STORAGE_KEY,
        newValue: JSON.stringify({
          accessToken: "synthetic-refreshed-token",
          profile: createReference(HomerSimpson),
        }),
      }),
    );
    unmount();
    clearMedplumStorage();
    renderPortal(createPortalClient({ profile: null }), routes.MEDICATIONS);

    expect(await screen.findByTestId("email")).toBeInTheDocument();
    await passTime(constant.INACTIVITY_NOTICE_DELAY_MILLISECONDS);
    expect(
      screen.queryByTestId("inactivity-sign-out-notice"),
    ).not.toBeInTheDocument();
  });

  it("shows the notice after the reload when this tab also lost its session before the reload", async () => {
    const { medplum, unmount } = await renderSignedIn(routes.MEDICATIONS);

    await passTime(WARNING_DELAY);
    vi.setSystemTime(Date.now() + WARNING_LENGTH);
    clearSessionInAnotherTab();
    act(() => medplum.mock.setProfile(undefined));
    unmount();
    const { router } = renderPortal(
      createPortalClient({ profile: null }),
      routes.MEDICATIONS,
    );

    expect(
      await screen.findByTestId("inactivity-sign-out-notice"),
    ).toHaveTextContent(NOTICE_TEXT);
    expect(router.state.location.pathname).toBe(routes.SIGN_IN);
  });

  it("does not show the notice after the reload when the patient signed out by hand in another tab", async () => {
    const { unmount } = await renderSignedIn(routes.MEDICATIONS);

    await passTime(WARNING_DELAY - 1000);
    clearSessionInAnotherTab();
    unmount();
    const { router } = renderPortal(
      createPortalClient({ profile: null }),
      routes.MEDICATIONS,
    );

    expect(await screen.findByTestId("email")).toBeInTheDocument();
    expect(router.state.location.pathname).toBe(routes.SIGN_IN);
    await passTime(constant.INACTIVITY_NOTICE_DELAY_MILLISECONDS);
    expect(
      screen.queryByTestId("inactivity-sign-out-notice"),
    ).not.toBeInTheDocument();
  });

  it("does not show the notice when another tab signed out by hand after this tab's own recent activity", async () => {
    const { unmount } = await renderSignedIn(routes.MEDICATIONS);

    await passTime(WARNING_DELAY - 1000);
    fireEvent.keyDown(document.body, { key: "a" });
    vi.setSystemTime(Date.now() + WARNING_LENGTH + 1000);
    clearSessionInAnotherTab();
    unmount();
    renderPortal(createPortalClient({ profile: null }), routes.MEDICATIONS);

    expect(await screen.findByTestId("email")).toBeInTheDocument();
    await passTime(constant.INACTIVITY_NOTICE_DELAY_MILLISECONDS);
    expect(
      screen.queryByTestId("inactivity-sign-out-notice"),
    ).not.toBeInTheDocument();
  });

  it("signs out at once a stored session whose last activity is more than 15 minutes old", async () => {
    localStorage.setItem(
      constant.LAST_ACTIVITY_STORAGE_KEY,
      String(Date.now() - SIGN_OUT_DELAY),
    );
    const { medplum, signOutRequest } = createSignedInClient();
    const isLoading = vi.spyOn(medplum, "isLoading").mockReturnValue(true);
    vi.spyOn(medplum, "getProfileAsync").mockImplementation(async () => {
      isLoading.mockReturnValue(false);
      return HomerSimpson as WithId<Patient>;
    });
    const { router } = renderPortal(medplum, routes.HOME);

    expect(
      await screen.findByTestId("inactivity-sign-out-notice"),
    ).toHaveTextContent(NOTICE_TEXT);
    expect(screen.getByTestId("sign-in-heading")).toHaveFocus();
    expect(signOutRequest).toHaveBeenCalledOnce();
    expect(router.state.location.pathname).toBe(routes.SIGN_IN);
  });

  it("counts from when the tab opens a stored session with no activity recorded", async () => {
    const openedAt = Date.now();
    const { signOutRequest } = await renderSignedIn();

    expect(readStoredActivity()).toBeGreaterThanOrEqual(openedAt);
    await passTime(WARNING_DELAY - 1000);
    expect(screen.queryByTestId("sign-out-warning")).not.toBeInTheDocument();
    expect(signOutRequest).not.toHaveBeenCalled();
  });

  it.each([
    {
      stored: "a moment ahead",
      createStoredTime: () => String(Date.now() + 5 * 1000),
    },
    {
      stored: "two hours ahead",
      createStoredTime: () => String(Date.now() + TWO_HOURS),
    },
    {
      stored: "30 days ahead",
      createStoredTime: () => String(Date.now() + THIRTY_DAYS),
    },
    { stored: "endlessly far ahead", createStoredTime: () => "Infinity" },
    { stored: "not a number", createStoredTime: () => "yesterday" },
  ])(
    "counts once, from when the tab opens, a stored session whose last activity is $stored",
    async ({ createStoredTime }) => {
      const openedAt = Date.now();
      localStorage.setItem(
        constant.LAST_ACTIVITY_STORAGE_KEY,
        createStoredTime(),
      );

      const { signOutRequest } = await renderSignedIn();

      const countStart = readCountStartedSince(openedAt);
      await expectWarningAndSignOutCountedFrom(countStart, signOutRequest);
    },
  );

  it.each([
    { change: "5 seconds", milliseconds: 5 * 1000 },
    { change: "two hours", milliseconds: TWO_HOURS },
    { change: "30 days", milliseconds: THIRTY_DAYS },
  ])(
    "counts a key press made after the clock was set back by $change while the portal is open",
    async ({ milliseconds }) => {
      const { signOutRequest } = await renderSignedIn();
      await passTime(WARNING_LENGTH);
      fireEvent.keyDown(document.body, { key: "a" });

      setClockBack(milliseconds);
      const pressedAt = Date.now();
      fireEvent.keyDown(document.body, { key: "b" });

      const countStart = readCountStartedSince(pressedAt);
      await expectWarningAndSignOutCountedFrom(countStart, signOutRequest);
    },
  );

  it("warns and signs out a patient who left the portal open before the clock was set back, counted from the next check", async () => {
    const { signOutRequest } = await renderSignedIn();
    const lastActivity = readStoredActivity();

    setClockBack(TWO_HOURS);
    await passTimeUntil(lastActivity - TWO_HOURS + WARNING_DELAY);

    const countStart = readCountStartedSince(Date.now() - 1000);
    await expectWarningAndSignOutCountedFrom(countStart, signOutRequest);
  });

  it("closes an open warning nobody answers when the clock was set back, then warns and signs out counted from that check", async () => {
    const { signOutRequest } = await renderSignedIn();
    await passTime(WARNING_DELAY);
    await screen.findByTestId("sign-out-warning");

    setClockBack(TWO_HOURS);
    await passTime(WARNING_LENGTH);

    await waitFor(() =>
      expect(screen.queryByTestId("sign-out-warning")).not.toBeInTheDocument(),
    );
    expect(signOutRequest).not.toHaveBeenCalled();
    const countStart = readCountStartedSince(Date.now() - WARNING_LENGTH);
    await expectWarningAndSignOutCountedFrom(countStart, signOutRequest);
  });

  it("keeps the patient signed in when they choose Stay signed in after the clock was set back", async () => {
    const { signOutRequest } = await renderSignedIn();
    await passTime(WARNING_DELAY);
    const staySignedIn = await screen.findByTestId("stay-signed-in");

    setClockBack(TWO_HOURS);
    const pressedAt = Date.now();
    fireEvent.click(staySignedIn);

    await waitFor(() =>
      expect(screen.queryByTestId("sign-out-warning")).not.toBeInTheDocument(),
    );
    const countStart = readCountStartedSince(pressedAt);
    await expectWarningAndSignOutCountedFrom(countStart, signOutRequest);
  });

  it("replaces a time in the future that another tab saves", async () => {
    const { signOutRequest } = await renderSignedIn();
    await passTime(WARNING_LENGTH);

    const heardAt = Date.now();
    await act(async () => recordActivityInAnotherTab(heardAt + TWO_HOURS));

    const countStart = readCountStartedSince(heardAt);
    await expectWarningAndSignOutCountedFrom(countStart, signOutRequest);
  });

  it("replaces a time only a millisecond in the future", async () => {
    await renderSignedIn();

    const heardAt = Date.now();
    recordActivityInAnotherTab(heardAt + 1);

    expect(readStoredActivity()).toBe(heardAt);
  });

  it("replaces a time in the future when a visitor presses a key on the sign-in page after the clock was set back", async () => {
    renderPortal(createPortalClient({ profile: null }), routes.SIGN_IN);
    await screen.findByTestId("email", {}, FIRST_PAGE_WAIT);
    fireEvent.keyDown(document.body, { key: "a" });

    setClockBack(TWO_HOURS);
    const pressedAt = Date.now();
    fireEvent.keyDown(document.body, { key: "b" });

    readCountStartedSince(pressedAt);
  });

  it("follows the time another tab saved in place of the one in the future, and saves none of its own", async () => {
    const { signOutRequest } = await renderSignedIn();
    setClockBack(TWO_HOURS);
    await passTime(WARNING_LENGTH);

    const replacedAt = Date.now() - 1000;
    await act(async () => recordActivityInAnotherTab(replacedAt));

    expect(readStoredActivity()).toBe(replacedAt);
    await expectWarningAndSignOutCountedFrom(replacedAt, signOutRequest);
    expect(readStoredActivity()).toBe(replacedAt);
  });

  it("does not check again and again when the last activity is 30 days ahead", async () => {
    localStorage.setItem(
      constant.LAST_ACTIVITY_STORAGE_KEY,
      String(Date.now() + THIRTY_DAYS),
    );
    await renderSignedIn();
    const getItem = vi.spyOn(Storage.prototype, "getItem");

    await passTime(1000);

    expect(
      getItem.mock.calls.filter(
        ([key]) => key === constant.LAST_ACTIVITY_STORAGE_KEY,
      ),
    ).toHaveLength(0);
  });

  it("warns and signs out, after the clock was set back, in a browser that refuses to save the time", async () => {
    refuseToStoreLastActivity();
    const { signOutRequest } = await renderSignedIn();

    setClockBack(TWO_HOURS);
    await checkAgainWhenShown();
    const countStart = Date.now();

    expect(localStorage.getItem(constant.LAST_ACTIVITY_STORAGE_KEY)).toBeNull();
    await expectWarningAndSignOutCountedFrom(countStart, signOutRequest);
  });

  it("counts from when the session starts when the clock was set back after the patient pressed Sign in", async () => {
    let finishRequest = () => {};
    const { signOutRequest } = renderVisitorAfterBreak(
      routes.SIGN_IN,
      (medplum) => {
        answerSignIn(medplum);
        finishRequest = holdFirstAnswer(medplum, "startLogin");
      },
    );
    await signInWithoutActivity();
    await passTime(1000);

    setClockBack(TWO_HOURS);
    const startedAt = Date.now();
    await act(async () => finishRequest());
    await screen.findByTestId("sign-out", {}, FIRST_PAGE_WAIT);

    const countStart = readCountStartedSince(startedAt);
    await expectWarningAndSignOutCountedFrom(countStart, signOutRequest);
  });

  it("signs out a tab whose timer was held back, as soon as it is shown again", async () => {
    const { router, signOutRequest } = await renderSignedIn(routes.MEDICATIONS);

    vi.setSystemTime(Date.now() + SIGN_OUT_DELAY);
    document.dispatchEvent(new Event("visibilitychange"));

    expect(
      await screen.findByTestId("inactivity-sign-out-notice"),
    ).toHaveTextContent(NOTICE_TEXT);
    expect(signOutRequest).toHaveBeenCalledOnce();
    expect(router.state.location.pathname).toBe(routes.SIGN_IN);
  });

  it("signs out, and does not count as activity, a key press made after the time ran out but before the tab checked", async () => {
    const { router, signOutRequest } = await renderSignedIn(routes.MEDICATIONS);

    vi.setSystemTime(Date.now() + SIGN_OUT_DELAY);
    fireEvent.keyDown(document.body, { key: "ArrowDown" });

    expect(
      await screen.findByTestId("inactivity-sign-out-notice"),
    ).toHaveTextContent(NOTICE_TEXT);
    expect(signOutRequest).toHaveBeenCalledOnce();
    expect(router.state.location.pathname).toBe(routes.SIGN_IN);
  });

  it("counts a key press on the sign-in page as activity, though the last activity stored is more than 15 minutes old", async () => {
    localStorage.setItem(
      constant.LAST_ACTIVITY_STORAGE_KEY,
      String(Date.now() - SIGN_OUT_DELAY),
    );
    const medplum = createPortalClient({ profile: HomerSimpson });
    medplum.mock.setProfile(undefined);
    const signOutRequest = answerSignOutRequest(medplum);
    renderPortal(medplum, routes.SIGN_IN);
    await screen.findByTestId("email");

    fireEvent.keyDown(document.body, { key: "ArrowDown" });

    expect(readStoredActivity()).toBeGreaterThan(Date.now() - SIGN_OUT_DELAY);
    await passTime(constant.INACTIVITY_NOTICE_DELAY_MILLISECONDS);
    expect(signOutRequest).not.toHaveBeenCalled();
    expect(
      screen.queryByTestId("inactivity-sign-out-notice"),
    ).not.toBeInTheDocument();
  });

  it("signs out, and does not keep the patient signed in, when Stay signed in is pressed after the time ran out", async () => {
    const { answer, finishSignOutRequest } = holdSignOutRequest();
    const { medplum, signOutRequest } = createSignedInClient(answer);
    const { router } = renderPortal(medplum, routes.MEDICATIONS);
    await screen.findByTestId("sign-out");
    await passTime(WARNING_DELAY);
    const staySignedIn = await screen.findByTestId("stay-signed-in");

    vi.setSystemTime(Date.now() + WARNING_LENGTH);
    fireEvent.click(staySignedIn);

    await waitFor(() =>
      expect(screen.queryByTestId("stay-signed-in")).not.toBeInTheDocument(),
    );
    expect(signOutRequest).toHaveBeenCalledOnce();
    await finishSignOutRequest();
    expect(
      await screen.findByTestId("inactivity-sign-out-notice"),
    ).toHaveTextContent(NOTICE_TEXT);
    expect(router.state.location.pathname).toBe(routes.SIGN_IN);
  });

  it("warns and signs out a patient left on the screen shown when the app around the page fails", async () => {
    silenceExpectedRenderError(UNREADABLE_NAME_FAILURE);
    const { patient } = createPatientWithUnreadableName();
    const medplum = createPortalClient({ profile: patient });
    const signOutRequest = answerSignOutRequest(medplum);
    const { router } = renderPortal(medplum, routes.HOME);
    await screen.findByTestId("application-error");

    await passTime(WARNING_DELAY);
    expect(await screen.findByTestId("sign-out-warning")).toBeInTheDocument();

    await passTime(WARNING_LENGTH);
    expect(
      await screen.findByTestId("inactivity-sign-out-notice"),
    ).toHaveTextContent(NOTICE_TEXT);
    expect(signOutRequest).toHaveBeenCalledOnce();
    expect(router.state.location.pathname).toBe(routes.SIGN_IN);
  });

  it("signs out once, though the tab checks again while the sign-out request is under way", async () => {
    const { answer, finishSignOutRequest } = holdSignOutRequest();
    const { medplum, signOutRequest } = createSignedInClient(answer);
    renderPortal(medplum, routes.MEDICATIONS);
    await screen.findByTestId("sign-out");

    await passTime(SIGN_OUT_DELAY);
    document.dispatchEvent(new Event("visibilitychange"));
    await finishSignOutRequest();

    expect(
      await screen.findByTestId("inactivity-sign-out-notice"),
    ).toBeInTheDocument();
    expect(signOutRequest).toHaveBeenCalledOnce();
  });

  it("closes the warning as the sign-out starts, so Stay signed in cannot be pressed while the request is under way", async () => {
    const { answer, finishSignOutRequest } = holdSignOutRequest();
    const { medplum, signOutRequest } = createSignedInClient(answer);
    const { router } = renderPortal(medplum, routes.MEDICATIONS);
    await screen.findByTestId("sign-out");

    await passTime(WARNING_DELAY);
    expect(await screen.findByTestId("stay-signed-in")).toBeInTheDocument();
    await passTime(WARNING_LENGTH);

    await waitFor(() =>
      expect(screen.queryByTestId("stay-signed-in")).not.toBeInTheDocument(),
    );
    expect(signOutRequest).toHaveBeenCalledOnce();
    await finishSignOutRequest();
    expect(
      await screen.findByTestId("inactivity-sign-out-notice"),
    ).toHaveTextContent(NOTICE_TEXT);
    expect(router.state.location.pathname).toBe(routes.SIGN_IN);
  });

  it("ends the session and shows the notice when the sign-out request fails", async () => {
    const consoleError = vi
      .spyOn(console, "error")
      .mockImplementation(() => undefined);
    const { medplum } = createSignedInClient(async () => {
      throw new TypeError("offline");
    });
    const { router } = renderPortal(medplum, routes.MEDICATIONS);
    await screen.findByTestId("sign-out");

    await passTime(SIGN_OUT_DELAY);

    expect(
      await screen.findByTestId("inactivity-sign-out-notice"),
    ).toBeInTheDocument();
    expect(router.state.location.pathname).toBe(routes.SIGN_IN);
    expect(consoleError).toHaveBeenCalledWith(expect.any(TypeError));
  });

  it("stops waiting for a sign-out request Medplum never answers, and ends the session", async () => {
    const consoleError = vi
      .spyOn(console, "error")
      .mockImplementation(() => undefined);
    const timeLimit = new AbortController();
    const timeout = vi
      .spyOn(AbortSignal, "timeout")
      .mockReturnValue(timeLimit.signal);
    const { medplum, signOutRequest } = createSignedInClient(
      (options) =>
        new Promise((_, reject) => {
          options?.signal?.addEventListener("abort", () =>
            reject(options.signal?.reason),
          );
        }),
    );
    const { router } = renderPortal(medplum, routes.MEDICATIONS);
    await screen.findByTestId("sign-out");

    await passTime(SIGN_OUT_DELAY);
    expect(signOutRequest).toHaveBeenCalledOnce();
    expect(router.state.location.pathname).toBe(routes.MEDICATIONS);
    act(() =>
      timeLimit.abort(
        new DOMException("The request timed out.", "TimeoutError"),
      ),
    );

    expect(
      await screen.findByTestId("inactivity-sign-out-notice"),
    ).toHaveTextContent(NOTICE_TEXT);
    expect(router.state.location.pathname).toBe(routes.SIGN_IN);
    expect(timeout).toHaveBeenCalledOnce();
    expect(signOutRequest.mock.calls[0][0]?.signal).toBe(timeLimit.signal);
    expect(consoleError).toHaveBeenCalledWith(expect.any(DOMException));
  });

  it("signs out once and shows the notice under React's StrictMode, which runs every effect twice in development", async () => {
    const { medplum, signOutRequest } = createSignedInClient();
    const router = createMemoryRouter(routeObjects, {
      initialEntries: [routes.MEDICATIONS],
    });
    render(
      <StrictMode>
        <TestProviders medplum={medplum}>
          <AuthenticationProvider>
            <ApplicationRoutes router={router} />
          </AuthenticationProvider>
        </TestProviders>
      </StrictMode>,
    );
    await screen.findByTestId("sign-out");

    await passTime(WARNING_DELAY);
    expect(await screen.findAllByTestId("sign-out-warning")).toHaveLength(1);
    await passTime(WARNING_LENGTH);

    expect(
      await screen.findByTestId("inactivity-sign-out-notice"),
    ).toHaveTextContent(NOTICE_TEXT);
    expect(signOutRequest).toHaveBeenCalledOnce();
    expect(router.state.location.pathname).toBe(routes.SIGN_IN);
  });

  it("shows the notice only until the patient leaves the sign-in page", async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    await renderSignedIn(routes.MEDICATIONS);

    await passTime(SIGN_OUT_DELAY);
    await screen.findByTestId("inactivity-sign-out-notice");
    await user.click(screen.getByTestId("sign-in-back"));
    await user.click(
      await screen.findByTestId("landing-sign-in", {}, FIRST_PAGE_WAIT),
    );

    expect(await screen.findByTestId("email")).toBeInTheDocument();
    await passTime(constant.INACTIVITY_NOTICE_DELAY_MILLISECONDS);
    expect(
      screen.queryByTestId("inactivity-sign-out-notice"),
    ).not.toBeInTheDocument();
  });

  it("says why again when a patient who signed in from the notice is signed out after another 15 minutes", async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const { medplum, router, signOutRequest } = await renderSignedIn(
      routes.MEDICATIONS,
    );
    await passTime(SIGN_OUT_DELAY);
    await screen.findByTestId("inactivity-sign-out-notice");
    await signIn(user, medplum);
    await act(() => router.navigate(routes.MEDICATIONS));
    await screen.findByTestId("sign-out");

    await passTime(SIGN_OUT_DELAY);

    expect(
      await screen.findByTestId("inactivity-sign-out-notice"),
    ).toHaveTextContent(NOTICE_TEXT);
    expect(signOutRequest).toHaveBeenCalledTimes(2);
    expect(router.state.location.pathname).toBe(routes.SIGN_IN);
  });

  it("does not say why when a patient who signed in from the notice later signs out with the button", async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const { medplum, router } = await renderSignedIn(routes.MEDICATIONS);
    await passTime(SIGN_OUT_DELAY);
    await screen.findByTestId("inactivity-sign-out-notice");
    await signIn(user, medplum);
    await act(() => router.navigate(routes.MEDICATIONS));
    await screen.findByTestId("sign-out");

    await user.click(await screen.findByTestId("sign-out"));

    expect(await screen.findByTestId("email")).toBeInTheDocument();
    expect(router.state.location.pathname).toBe(routes.SIGN_IN);
    await passTime(constant.INACTIVITY_NOTICE_DELAY_MILLISECONDS);
    expect(
      screen.queryByTestId("inactivity-sign-out-notice"),
    ).not.toBeInTheDocument();
  });

  it("gives a patient who signs in again the full 15 minutes", async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const { medplum, signOutRequest } = await renderSignedIn(
      routes.MEDICATIONS,
    );
    await passTime(SIGN_OUT_DELAY);
    await screen.findByTestId("inactivity-sign-out-notice");
    localStorage.setItem(
      constant.LAST_ACTIVITY_STORAGE_KEY,
      String(Date.now() - SIGN_OUT_DELAY),
    );

    await signIn(user, medplum);
    await passTime(WARNING_DELAY - 1000);

    expect(signOutRequest).toHaveBeenCalledOnce();
    expect(screen.queryByTestId("sign-out-warning")).not.toBeInTheDocument();
    expect(screen.getByTestId("sign-out")).toBeInTheDocument();
  });

  it.each([
    {
      way: "with the form",
      path: routes.SIGN_IN,
      signInHere: signInWithoutActivity,
    },
    {
      way: "with the form, on the way to another page",
      path: routes.MEDICATIONS,
      signInHere: signInWithoutActivity,
    },
    {
      way: "as a demo patient on the sign-in page",
      path: routes.SIGN_IN,
      signInHere: signInAsDemoPatientWithoutActivity,
    },
    {
      way: "as a demo patient on the first page",
      path: routes.HOME,
      signInHere: signInAsDemoPatientWithoutActivity,
    },
    {
      way: "after choosing a new password",
      path: buildLinkPath(),
      signInHere: resetPasswordAndSignInWithoutActivity,
    },
    {
      way: "by creating an account",
      path: routes.SIGN_UP,
      answer: mockSignUp,
      signInHere: signUpWithoutActivity,
    },
  ])(
    "gives the full 15 minutes, after a break, to a patient who signs in $way with no key press, pointer press or scroll",
    async ({ answer, path, signInHere }) => {
      const { signOutRequest } = renderVisitorAfterBreak(path, answer);

      await signInHere();

      expect(
        await screen.findByTestId("sign-out", {}, FIRST_PAGE_WAIT),
      ).toBeInTheDocument();
      await passTime(WARNING_DELAY - 5 * 1000);
      expect(screen.queryByTestId("sign-out-warning")).not.toBeInTheDocument();
      expect(signOutRequest).not.toHaveBeenCalled();
      await passTime(5 * 1000);
      expect(await screen.findByTestId("sign-out-warning")).toBeInTheDocument();
      expect(signOutRequest).not.toHaveBeenCalled();
      await passTime(WARNING_LENGTH);
      expect(
        await screen.findByTestId("inactivity-sign-out-notice"),
      ).toHaveTextContent(NOTICE_TEXT);
      expect(signOutRequest).toHaveBeenCalledOnce();
    },
  );

  it("keeps a new patient signed in when Home loads as a new document after they create an account", async () => {
    const { signOutRequest, unmount } = renderVisitorAfterBreak(
      routes.SIGN_UP,
      mockSignUp,
    );
    await signUpWithoutActivity();
    await screen.findByTestId("sign-out", {}, FIRST_PAGE_WAIT);
    unmount();

    const { signOutRequest: laterSignOutRequest } = await renderSignedIn();
    await passTime(WARNING_DELAY - 5 * 1000);

    expect(screen.queryByTestId("sign-out-warning")).not.toBeInTheDocument();
    expect(signOutRequest).not.toHaveBeenCalled();
    expect(laterSignOutRequest).not.toHaveBeenCalled();
  });

  it("signs the patient in, and still warns them and signs them out, when the browser refuses to save the time of the last activity", async () => {
    const { signOutRequest } = renderVisitorAfterBreak(routes.SIGN_IN);
    refuseToStoreLastActivity();

    await signInWithoutActivity();

    expect(
      await screen.findByTestId("home-greeting", {}, FIRST_PAGE_WAIT),
    ).toBeInTheDocument();
    await passTime(WARNING_LENGTH);
    fireEvent.keyDown(document.body, { key: "ArrowDown" });
    await passTime(WARNING_DELAY - 1000);
    expect(screen.queryByTestId("sign-out-warning")).not.toBeInTheDocument();
    await passTime(1000);
    expect(await screen.findByTestId("sign-out-warning")).toBeInTheDocument();
    expect(signOutRequest).not.toHaveBeenCalled();
    await passTime(WARNING_LENGTH);
    expect(
      await screen.findByTestId("inactivity-sign-out-notice"),
    ).toHaveTextContent(NOTICE_TEXT);
    expect(signOutRequest).toHaveBeenCalledOnce();
  });

  it("signs out, and does not count as activity, a key press made after the time ran out in a browser that refuses to save the time", async () => {
    const { signOutRequest } = renderVisitorAfterBreak(routes.SIGN_IN);
    refuseToStoreLastActivity();
    await signInWithoutActivity();
    await screen.findByTestId("sign-out", {}, FIRST_PAGE_WAIT);

    vi.setSystemTime(Date.now() + SIGN_OUT_DELAY);
    fireEvent.keyDown(document.body, { key: "ArrowDown" });

    expect(
      await screen.findByTestId("inactivity-sign-out-notice"),
    ).toHaveTextContent(NOTICE_TEXT);
    expect(signOutRequest).toHaveBeenCalledOnce();
  });

  it.each([
    {
      way: "signs in",
      late: "first answer",
      path: routes.SIGN_IN,
      hold: (medplum: MockClient) => {
        answerSignIn(medplum);
        return holdFirstAnswer(medplum, "startLogin");
      },
      signInHere: signInWithoutActivity,
    },
    {
      way: "signs in as a demo patient on the first page",
      late: "first answer",
      path: routes.HOME,
      hold: (medplum: MockClient) => {
        answerSignIn(medplum);
        return holdFirstAnswer(medplum, "startLogin");
      },
      signInHere: signInAsDemoPatientWithoutActivity,
    },
    {
      way: "creates an account",
      late: "first answer",
      path: routes.SIGN_UP,
      hold: (medplum: MockClient) => {
        mockSignUp(medplum);
        return holdFirstAnswer(medplum, "startNewUser");
      },
      signInHere: signUpWithoutActivity,
    },
    {
      way: "signs in",
      late: "session",
      path: routes.SIGN_IN,
      hold: (medplum: MockClient) => {
        answerSignIn(medplum);
        return holdSession(medplum);
      },
      signInHere: signInWithoutActivity,
    },
  ])(
    "signs out at once a patient who $way when Medplum's $late comes more than 15 minutes later",
    async ({ hold, path, signInHere }) => {
      let finishRequest = () => {};
      const { router, signOutRequest } = renderVisitorAfterBreak(
        path,
        (medplum) => {
          finishRequest = hold(medplum);
        },
      );
      await signInHere();

      await passTime(1000);
      vi.setSystemTime(Date.now() + SIGN_OUT_DELAY);
      await act(async () => finishRequest());

      expect(
        await screen.findByTestId("inactivity-sign-out-notice"),
      ).toHaveTextContent(NOTICE_TEXT);
      expect(signOutRequest).toHaveBeenCalledOnce();
      expect(router.state.location.pathname).toBe(routes.SIGN_IN);
      expect(screen.getByTestId("password")).toHaveValue("");
    },
  );

  it("does not count as activity a key press that wakes the computer before Medplum's first answer", async () => {
    let finishRequest = () => {};
    const { signOutRequest } = renderVisitorAfterBreak(
      routes.SIGN_IN,
      (medplum) => {
        answerSignIn(medplum);
        finishRequest = holdFirstAnswer(medplum, "startLogin");
      },
    );
    await signInWithoutActivity();
    await passTime(1000);

    vi.setSystemTime(Date.now() + SIGN_OUT_DELAY);
    fireEvent.keyDown(document.body, { key: "Shift" });
    await act(async () => finishRequest());

    expect(
      await screen.findByTestId("inactivity-sign-out-notice"),
    ).toHaveTextContent(NOTICE_TEXT);
    expect(signOutRequest).toHaveBeenCalledOnce();
  });

  it("returns a patient whose late sign-in was signed out to the page they had asked for", async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    let finishRequest = () => {};
    const { medplum, router } = renderVisitorAfterBreak(
      GOALS_PATH,
      (client) => {
        answerSignIn(client);
        finishRequest = holdFirstAnswer(client, "startLogin");
      },
    );
    await signInWithoutActivity();
    await passTime(1000);
    vi.setSystemTime(Date.now() + SIGN_OUT_DELAY);
    await act(async () => finishRequest());
    await screen.findByTestId("inactivity-sign-out-notice");

    await signIn(user, medplum);

    expect(await screen.findByTestId("care-plans")).toBeInTheDocument();
    expect(readAddress(router)).toBe(GOALS_PATH);
  });

  it("returns a patient who signs in again to the page they were signed out on", async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const { medplum, router } = await renderSignedIn(GOALS_PATH);
    await passTime(SIGN_OUT_DELAY);
    await screen.findByTestId("inactivity-sign-out-notice");

    await signIn(user, medplum);

    expect(await screen.findByTestId("care-plans")).toBeInTheDocument();
    expect(readAddress(router)).toBe(GOALS_PATH);
  });

  it("returns a patient to the page an open tab shows when another tab signed out once the time ran out", async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const { unmount } = await renderSignedIn(GOALS_PATH);
    await passTime(WARNING_DELAY);
    vi.setSystemTime(Date.now() + WARNING_LENGTH);
    clearSessionInAnotherTab();
    unmount();
    const medplum = createPortalClient({ profile: null });
    const { router } = renderPortal(medplum, GOALS_PATH);
    await screen.findByTestId("inactivity-sign-out-notice");

    await signIn(user, medplum);

    expect(await screen.findByTestId("care-plans")).toBeInTheDocument();
    expect(readAddress(router)).toBe(GOALS_PATH);
  });

  it("returns a patient to their page, and shows the notice, when the tab reached the sign-in page before it reloaded", async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const {
      medplum: firstMedplum,
      router: firstRouter,
      unmount,
    } = await renderSignedIn(GOALS_PATH);
    await passTime(WARNING_DELAY);
    vi.setSystemTime(Date.now() + WARNING_LENGTH);
    clearSessionInAnotherTab();
    act(() => firstMedplum.mock.setProfile(undefined));
    await screen.findByTestId("email");
    const { pathname, state } = firstRouter.state.location;
    expect(pathname).toBe(routes.SIGN_IN);
    unmount();
    const medplum = createPortalClient({ profile: null });
    const { router } = renderPortal(medplum, { pathname, state });
    expect(
      await screen.findByTestId("inactivity-sign-out-notice"),
    ).toHaveTextContent(NOTICE_TEXT);

    await signIn(user, medplum);

    expect(await screen.findByTestId("care-plans")).toBeInTheDocument();
    expect(readAddress(router)).toBe(GOALS_PATH);
  });

  it("returns a patient signed out on the screen shown when the app around the page fails to the page it replaced", async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    silenceExpectedRenderError(UNREADABLE_NAME_FAILURE);
    const { patient } = createPatientWithUnreadableName();
    const medplum = createPortalClient({ profile: patient });
    answerSignOutRequest(medplum);
    const { router } = renderPortal(medplum, GOALS_PATH);
    await screen.findByTestId("application-error");
    await passTime(SIGN_OUT_DELAY);
    await screen.findByTestId("inactivity-sign-out-notice");

    await signIn(user, medplum);

    expect(await screen.findByTestId("care-plans")).toBeInTheDocument();
    expect(readAddress(router)).toBe(GOALS_PATH);
  });

  it("leaves out what the previous patient had searched for when another patient signs in after the notice", async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const { medplum, router } = await renderSignedIn(
      `${routes.HEALTH_RECORDS}?${ROUTE_SEARCH_PARAMETER.SEARCH}=eczema`,
    );
    expect(await screen.findByTestId("health-records")).toBeInTheDocument();
    expect(getSearchBox()).toHaveValue("eczema");
    await passTime(SIGN_OUT_DELAY);
    await screen.findByTestId("inactivity-sign-out-notice");

    await signIn(user, medplum, newPatient);

    expect(await screen.findByTestId("health-records")).toBeInTheDocument();
    expect(getSearchBox()).toHaveValue("");
    expect(readAddress(router)).toBe(routes.HEALTH_RECORDS);
  });

  it("opens Home for a patient who chose Sign out, though Medplum never answered and the time ran out", async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const answers = [() => new Promise(() => undefined), async () => ({})];
    const { medplum, signOutRequest } = createSignedInClient(() =>
      (answers.shift() ?? (async () => ({})))(),
    );
    const { router } = renderPortal(medplum, GOALS_PATH);
    await user.click(await screen.findByTestId("sign-out"));
    await waitFor(() => expect(signOutRequest).toHaveBeenCalledOnce());
    await passTime(SIGN_OUT_DELAY);
    await screen.findByTestId("inactivity-sign-out-notice");

    await signIn(user, medplum);

    expect(await screen.findByTestId("home-greeting")).toBeInTheDocument();
    expect(readAddress(router)).toBe(routes.HOME);
  });

  it("opens Home in another tab the browser had dropped too when the time ran out before Medplum answered the patient's Sign out", async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const { unmount } = await renderSignedIn(GOALS_PATH);
    const anotherTab = createPortalClient({ profile: HomerSimpson });
    vi.spyOn(anotherTab, "signOut").mockReturnValue(
      new Promise(() => undefined),
    );
    answerSignOutRequest(anotherTab);
    const anotherTabService = new AuthenticationService(anotherTab);
    void anotherTabService.signOut();
    await anotherTabService.signOutWithTimeLimit();
    unmount();
    const medplum = createPortalClient({ profile: null });
    const { router } = renderPortal(medplum, GOALS_PATH);
    await screen.findByTestId("email");

    await signIn(user, medplum);

    expect(await screen.findByTestId("home-greeting")).toBeInTheDocument();
    expect(readAddress(router)).toBe(routes.HOME);
  });
});
