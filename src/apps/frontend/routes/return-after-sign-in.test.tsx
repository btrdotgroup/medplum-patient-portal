import { unauthorized, type WithId } from "@medplum/core";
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
import { StrictMode, type FC, type PropsWithChildren } from "react";
import { createMemoryRouter, type InitialEntry } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";

import constant from "../constants";
import { APPOINTMENT_STATUS, RESOURCE_TYPE } from "../constants/fhir";
import routes, {
  APPOINTMENTS_TAB,
  HEADING_FOCUS_STATE,
  HEALTH_RECORDS_TAB,
  ROUTE_SEARCH_PARAMETER,
} from "../constants/routes";
import "../pages/landing/landing.page";
import { AuthenticationProvider } from "../providers";
import { AuthenticationService } from "../services";
import {
  answerPatientSearches,
  createAppointment,
  DAY_IN_MILLISECONDS,
  interceptSearches,
  networkFailure,
  newPatient,
} from "../test-medplum";
import { TestProviders } from "../test-providers";
import { getSearchBox } from "../test-record-filter";
import {
  answerSignIn,
  clearMedplumStorage,
  createPortalClient,
  fillSignInForm,
  GOALS_PATH,
  readAddress,
  signIn,
} from "../test-sign-in";
import { FIRST_PAGE_WAIT } from "../test-timeouts";
import { ApplicationRoutes } from "./index";
import { routeObjects } from "./route-objects";

type User = ReturnType<typeof userEvent.setup>;

const ECZEMA_SEARCH = `?${ROUTE_SEARCH_PARAMETER.SEARCH}=eczema`;
const ECZEMA_PATH = `${routes.HEALTH_RECORDS}${ECZEMA_SEARCH}`;

const createRouter = (initialEntries: InitialEntry[]) =>
  createMemoryRouter(routeObjects, { initialEntries });

const renderRouter = (
  medplum: MockClient,
  router: ReturnType<typeof createRouter>,
  Wrapper?: FC<PropsWithChildren>,
) => {
  const view = render(
    <TestProviders medplum={medplum}>
      <AuthenticationProvider>
        <ApplicationRoutes router={router} />
      </AuthenticationProvider>
    </TestProviders>,
    { wrapper: Wrapper },
  );
  return { container: view.container, router, unmount: view.unmount };
};

const renderPortal = (
  medplum: MockClient,
  initialEntries: InitialEntry[],
  Wrapper?: FC<PropsWithChildren>,
) => renderRouter(medplum, createRouter(initialEntries), Wrapper);

const loadPageBy = (type: NavigationTimingType) =>
  vi
    .spyOn(performance, "getEntriesByType")
    .mockReturnValue([{ type } as PerformanceNavigationTiming]);

const renderSignedIn = async (
  initialEntries: InitialEntry[],
  unansweredResourceTypes: readonly string[] = [],
) => {
  loadPageBy("navigate");
  const medplum = createPortalClient({ profile: HomerSimpson });
  const search = interceptSearches(medplum, (searchNow, resourceType) =>
    unansweredResourceTypes.includes(resourceType)
      ? new Promise(() => {})
      : searchNow(),
  );
  vi.spyOn(medplum, "signOut").mockImplementation(async () => {
    medplum.clear();
    medplum.mock.setProfile(undefined);
  });
  const portal = renderPortal(medplum, initialEntries);
  await screen.findByTestId("sign-out");
  return { medplum, search, ...portal };
};

const reloadPage = (
  { router, unmount }: ReturnType<typeof renderPortal>,
  medplum = createPortalClient({ profile: null }),
  Wrapper?: FC<PropsWithChildren>,
  navigationType: NavigationTimingType = "reload",
) => {
  const { hash, pathname, search, state } = router.state.location;
  unmount();
  loadPageBy(navigationType);
  return renderPortal(medplum, [{ hash, pathname, search, state }], Wrapper);
};

const dropTab = ({ router, unmount }: ReturnType<typeof renderPortal>) => {
  const { hash, pathname, search, state } = router.state.location;
  const tabStorage = Object.entries(sessionStorage);
  unmount();
  sessionStorage.clear();
  return (medplum: MockClient, navigationType: NavigationTimingType) => {
    sessionStorage.clear();
    for (const [key, value] of tabStorage) {
      sessionStorage.setItem(key, value);
    }
    loadPageBy(navigationType);
    return renderPortal(medplum, [{ hash, pathname, search, state }]);
  };
};

const endSession = (medplum: MockClient) =>
  act(() => {
    medplum.clear();
    medplum.mock.setProfile(undefined);
  });

const signOutInAnotherTab = async () => {
  const anotherTab = createPortalClient({ profile: HomerSimpson });
  vi.spyOn(anotherTab, "signOut").mockImplementation(async () =>
    anotherTab.clear(),
  );
  await new AuthenticationService(anotherTab).signOut();
};

const hearFromAnotherTab = (newValue: string | null) =>
  act(() => {
    if (newValue === null) {
      localStorage.removeItem(constant.PATIENT_SIGN_OUT_STORAGE_KEY);
    } else {
      localStorage.setItem(constant.PATIENT_SIGN_OUT_STORAGE_KEY, newValue);
    }
    window.dispatchEvent(
      new StorageEvent("storage", {
        key: constant.PATIENT_SIGN_OUT_STORAGE_KEY,
        newValue,
      }),
    );
  });

describe("The page a patient lands on after signing in", () => {
  beforeEach(() => sessionStorage.clear());

  it.each([
    ["Test results", routes.TEST_RESULTS, "test-results"],
    [
      "a tab, a search and a section of a page",
      `${routes.HEALTH_RECORDS}?${ROUTE_SEARCH_PARAMETER.TAB}=${HEALTH_RECORDS_TAB.ALLERGIES.key}&${ROUTE_SEARCH_PARAMETER.SEARCH}=penicillin#latest`,
      "health-records",
    ],
    [
      "an address that ends in a slash",
      `${routes.TEST_RESULTS}/`,
      "test-results",
    ],
    ["an encoded address", "/test%2Dresults", "test-results"],
  ])(
    "is the page a visitor opened, %s, and Back does not return to the sign-in page",
    async (_, address, pageTestIdentifier) => {
      const user = userEvent.setup();
      const medplum = createPortalClient({ profile: null });
      const portal = renderPortal(medplum, [routes.HOME, address]);
      await screen.findByTestId("email");
      expect(portal.router.state.location.pathname).toBe(routes.SIGN_IN);

      await signIn(user, medplum);

      expect(await screen.findByTestId(pageTestIdentifier)).toBeInTheDocument();
      expect(readAddress(portal.router)).toBe(address);
      await act(() => portal.router.navigate(-1));
      expect(await screen.findByTestId("home-greeting")).toBeInTheDocument();
      expect(readAddress(portal.router)).toBe(routes.HOME);
    },
  );

  it("is the visit a visitor opened by its link, with its details open", async () => {
    const user = userEvent.setup();
    const medplum = createPortalClient({ profile: HomerSimpson });
    const visit = await createAppointment(
      medplum,
      APPOINTMENT_STATUS.BOOKED,
      new Date(Date.now() + 3 * DAY_IN_MILLISECONDS),
    );
    medplum.mock.setProfile(undefined);
    const address = `${routes.APPOINTMENTS}?${ROUTE_SEARCH_PARAMETER.TAB}=${APPOINTMENTS_TAB.UPCOMING.key}&${ROUTE_SEARCH_PARAMETER.VISIT}=${visit.id}`;
    const portal = renderPortal(medplum, [address]);

    await signIn(user, medplum);

    expect(await screen.findByTestId("appointment-dialog")).toBeInTheDocument();
    expect(readAddress(portal.router)).toBe(address);
  });

  it("is the page a visitor opened, though they reload the sign-in page first", async () => {
    const user = userEvent.setup();
    const portal = renderPortal(createPortalClient({ profile: null }), [
      GOALS_PATH,
    ]);
    await screen.findByTestId("email");
    const medplum = createPortalClient({ profile: null });
    const reloadedPortal = reloadPage(portal, medplum);
    expect(await screen.findByTestId("email")).toBeInTheDocument();

    await signIn(user, medplum);

    expect(await screen.findByTestId("care-plans")).toBeInTheDocument();
    expect(readAddress(reloadedPortal.router)).toBe(GOALS_PATH);
  });

  it("is the page a visitor opened, in a tab left on the sign-in page while they signed in from another", async () => {
    const portal = renderPortal(createPortalClient({ profile: null }), [
      GOALS_PATH,
    ]);
    await screen.findByTestId("email");

    const reloadedPortal = reloadPage(
      portal,
      createPortalClient({ profile: HomerSimpson }),
    );

    expect(await screen.findByTestId("care-plans")).toBeInTheDocument();
    expect(readAddress(reloadedPortal.router)).toBe(GOALS_PATH);
  });

  it("is the page the patient was on when their session ended", async () => {
    const user = userEvent.setup();
    const { medplum, ...portal } = await renderSignedIn([GOALS_PATH]);

    endSession(medplum);
    expect(await screen.findByTestId("email")).toBeInTheDocument();
    expect(portal.router.state.location.pathname).toBe(routes.SIGN_IN);
    await signIn(user, medplum);

    expect(await screen.findByTestId("care-plans")).toBeInTheDocument();
    expect(readAddress(portal.router)).toBe(GOALS_PATH);
  });

  it("is the page the patient reloads once their session has ended", async () => {
    const user = userEvent.setup();
    const portal = await renderSignedIn([GOALS_PATH]);
    const medplum = createPortalClient({ profile: null });
    vi.spyOn(medplum, "getProfileAsync").mockImplementation(async () => {
      clearMedplumStorage();
      throw new Error(unauthorized.id);
    });

    const reloadedPortal = reloadPage(portal, medplum);
    await signIn(user, medplum);

    expect(await screen.findByTestId("care-plans")).toBeInTheDocument();
    expect(readAddress(reloadedPortal.router)).toBe(GOALS_PATH);
  });

  it.each([
    [
      "Medplum refuses the password",
      (medplum: MockClient) =>
        vi
          .spyOn(medplum, "startLogin")
          .mockRejectedValue(new Error("Invalid password")),
    ],
    [
      "the profile cannot be loaded once the password is accepted",
      (medplum: MockClient) => {
        vi.spyOn(medplum, "startLogin").mockResolvedValue({
          login: "synthetic-login",
          code: "synthetic-code",
        });
        return vi
          .spyOn(medplum, "processCode")
          .mockRejectedValue(networkFailure());
      },
    ],
  ])(
    "is still the page a visitor opened when %s and they sign in again",
    async (_, failSignIn) => {
      const user = userEvent.setup();
      const medplum = createPortalClient({ profile: null });
      const portal = renderPortal(medplum, [GOALS_PATH]);
      failSignIn(medplum);
      await fillSignInForm(user);
      expect(await screen.findByTestId("sign-in-error")).toBeInTheDocument();
      expect(portal.router.state.location.pathname).toBe(routes.SIGN_IN);
      await user.clear(screen.getByTestId("email"));
      await user.clear(screen.getByTestId("password"));

      await signIn(user, medplum);

      expect(await screen.findByTestId("care-plans")).toBeInTheDocument();
      expect(readAddress(portal.router)).toBe(GOALS_PATH);
    },
  );

  it.each([
    ["the sign-in page", routes.SIGN_IN],
    ["an address the portal has no page for", "/login"],
    ["an address that starts like another site's", "//example.com/"],
  ])("is Home for a visitor who opened %s", async (_, address) => {
    const user = userEvent.setup();
    const medplum = createPortalClient({ profile: null });
    const portal = renderPortal(medplum, [address]);

    await signIn(user, medplum);

    expect(await screen.findByTestId("home-greeting")).toBeInTheDocument();
    expect(readAddress(portal.router)).toBe(routes.HOME);
  });

  it("is Home for a visitor who opened a page, went back to the first page and signed in from there", async () => {
    const user = userEvent.setup();
    const medplum = createPortalClient({ profile: null });
    const portal = renderPortal(medplum, [GOALS_PATH]);
    await user.click(await screen.findByTestId("sign-in-back"));
    await user.click(
      await screen.findByTestId("landing-sign-in", {}, FIRST_PAGE_WAIT),
    );

    await signIn(user, medplum);

    expect(await screen.findByTestId("home-greeting")).toBeInTheDocument();
    expect(readAddress(portal.router)).toBe(routes.HOME);
  });

  it("is Home for a person who opened a page and created an account instead", async () => {
    const user = userEvent.setup();
    const medplum = createPortalClient({ profile: null });
    vi.spyOn(medplum, "startNewUser").mockResolvedValue({
      login: "synthetic-login",
    });
    vi.spyOn(medplum, "startNewPatient").mockResolvedValue({
      login: "synthetic-login",
      code: "synthetic-code",
    });
    vi.spyOn(medplum, "processCode").mockImplementation(async () => {
      medplum.mock.setProfile(newPatient);
      return newPatient as WithId<Patient>;
    });
    const portal = renderPortal(medplum, [GOALS_PATH]);
    await user.click(await screen.findByTestId("create-account-link"));
    await user.type(await screen.findByTestId("first-name"), "Riley");
    await user.type(screen.getByTestId("last-name"), "Synthetic");
    await user.type(screen.getByTestId("email"), "riley@example.com");
    await user.type(screen.getByTestId("password"), "synthetic-password-91");
    await user.click(screen.getByTestId("continue"));

    expect(await screen.findByTestId("home-greeting")).toHaveTextContent(
      "Hello, Riley",
    );
    expect(readAddress(portal.router)).toBe(routes.HOME);
  });
});

describe("The page a patient lands on after they chose to sign out", () => {
  beforeEach(() => sessionStorage.clear());

  it("is Home, not the page they signed out on", async () => {
    const user = userEvent.setup();
    const { medplum, ...portal } = await renderSignedIn([GOALS_PATH]);

    await user.click(screen.getByTestId("sign-out"));
    await signIn(user, medplum);

    expect(await screen.findByTestId("home-greeting")).toBeInTheDocument();
    expect(readAddress(portal.router)).toBe(routes.HOME);
  });

  it("is Home after they reload the sign-in page", async () => {
    const user = userEvent.setup();
    const portal = await renderSignedIn([GOALS_PATH]);
    await user.click(screen.getByTestId("sign-out"));
    await screen.findByTestId("email");
    const medplum = createPortalClient({ profile: null });
    const reloadedPortal = reloadPage(portal, medplum);

    await signIn(user, medplum);

    expect(await screen.findByTestId("home-greeting")).toBeInTheDocument();
    expect(readAddress(reloadedPortal.router)).toBe(routes.HOME);
  });

  it("is Home though Back took them to an earlier page first", async () => {
    const user = userEvent.setup();
    const { medplum, ...portal } = await renderSignedIn([
      routes.TEST_RESULTS,
      GOALS_PATH,
    ]);
    await user.click(screen.getByTestId("sign-out"));
    await screen.findByTestId("email");
    await act(() => portal.router.navigate(-1));
    await waitFor(() =>
      expect(portal.router.state.location.pathname).toBe(routes.SIGN_IN),
    );

    await signIn(user, medplum);

    expect(await screen.findByTestId("home-greeting")).toBeInTheDocument();
    expect(readAddress(portal.router)).toBe(routes.HOME);
  });

  it("is Home when their session had already ended at Medplum, and Medplum's client ended it here first", async () => {
    const user = userEvent.setup();
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const { medplum, ...portal } = await renderSignedIn([GOALS_PATH]);
    vi.spyOn(medplum, "signOut").mockImplementation(async () => {
      medplum.clear();
      medplum.mock.setProfile(undefined);
      await new Promise((resolve) => setTimeout(resolve, 50));
      throw new Error(unauthorized.id);
    });

    await user.click(screen.getByTestId("sign-out"));
    await signIn(user, medplum);

    expect(await screen.findByTestId("home-greeting")).toBeInTheDocument();
    expect(readAddress(portal.router)).toBe(routes.HOME);
  });

  it.each<[NavigationTimingType, string, typeof StrictMode | undefined]>([
    ["reload", "", undefined],
    ["reload", ", under React's StrictMode", StrictMode],
    ["back_forward", "", undefined],
    ["back_forward", ", under React's StrictMode", StrictMode],
  ])(
    "is Home in another open tab that the browser had dropped, and loads again as a %s%s",
    async (navigationType, _, Wrapper) => {
      const user = userEvent.setup();
      const portal = await renderSignedIn([GOALS_PATH]);
      await signOutInAnotherTab();
      const medplum = createPortalClient({ profile: null });
      const reloadedPortal = reloadPage(
        portal,
        medplum,
        Wrapper as FC<PropsWithChildren> | undefined,
        navigationType,
      );
      expect(await screen.findByTestId("email")).toBeInTheDocument();

      await signIn(user, medplum);

      expect(await screen.findByTestId("home-greeting")).toBeInTheDocument();
      expect(readAddress(reloadedPortal.router)).toBe(routes.HOME);
    },
  );

  it.each<NavigationTimingType>(["reload", "back_forward"])(
    "is Home in another open tab that the browser had dropped, and loads again as a %s, though Medplum's client cleared the signed-out session again, as it does for a late unauthorized answer",
    async (navigationType) => {
      const user = userEvent.setup();
      const loadDroppedTab = dropTab(await renderSignedIn([GOALS_PATH]));
      const { medplum: firstMedplum, unmount } = await renderSignedIn([
        routes.TEST_RESULTS,
      ]);
      await user.click(screen.getByTestId("sign-out"));
      await screen.findByTestId("email");
      act(() => firstMedplum.clear());
      unmount();
      const medplum = createPortalClient({ profile: null });
      const loadedPortal = loadDroppedTab(medplum, navigationType);

      await signIn(user, medplum);

      expect(await screen.findByTestId("home-greeting")).toBeInTheDocument();
      expect(readAddress(loadedPortal.router)).toBe(routes.HOME);
    },
  );

  it.each([
    [
      "could not reach Medplum for the profile",
      (medplum: MockClient) =>
        vi.spyOn(medplum, "processCode").mockRejectedValue(networkFailure()),
    ],
    [
      "was refused the profile, and Medplum's client ended the session",
      (medplum: MockClient) =>
        vi.spyOn(medplum, "processCode").mockImplementation(async () => {
          medplum.clear();
          throw new Error(unauthorized.id);
        }),
    ],
  ])(
    "is Home in another open tab that the browser had dropped, though a sign-in in a new tab %s",
    async (_, failSignIn) => {
      const user = userEvent.setup();
      const loadDroppedTab = dropTab(await renderSignedIn([GOALS_PATH]));
      await signOutInAnotherTab();
      loadPageBy("navigate");
      const failingMedplum = createPortalClient({ profile: null });
      const newTab = renderPortal(failingMedplum, [routes.SIGN_IN]);
      answerSignIn(failingMedplum);
      failSignIn(failingMedplum);
      await fillSignInForm(user);
      expect(await screen.findByTestId("sign-in-error")).toBeInTheDocument();
      newTab.unmount();
      const medplum = createPortalClient({ profile: null });
      const loadedPortal = loadDroppedTab(medplum, "back_forward");

      await signIn(user, medplum);

      expect(await screen.findByTestId("home-greeting")).toBeInTheDocument();
      expect(readAddress(loadedPortal.router)).toBe(routes.HOME);
    },
  );

  it("is Home in every open tab though Medplum never answered their Sign out, and they reloaded the page and carried on until the session ended", async () => {
    const user = userEvent.setup();
    const { medplum: firstMedplum, ...firstPortal } = await renderSignedIn([
      GOALS_PATH,
    ]);
    const signOut = vi
      .spyOn(firstMedplum, "signOut")
      .mockReturnValue(new Promise(() => undefined));
    await user.click(screen.getByTestId("sign-out"));
    await waitFor(() => expect(signOut).toHaveBeenCalledOnce());
    const signedInPortal = reloadPage(
      firstPortal,
      createPortalClient({ profile: HomerSimpson }),
    );
    await screen.findByTestId("sign-out");
    const loadReloadedTab = dropTab(signedInPortal);
    const otherPortal = await renderSignedIn([routes.TEST_RESULTS]);
    hearFromAnotherTab("true");
    clearMedplumStorage();
    const { unmount } = reloadPage(otherPortal);
    await screen.findByTestId("email");
    unmount();
    const medplum = createPortalClient({ profile: null });
    const reloadedPortal = loadReloadedTab(medplum, "reload");

    await signIn(user, medplum);

    expect(await screen.findByTestId("home-greeting")).toBeInTheDocument();
    expect(readAddress(reloadedPortal.router)).toBe(routes.HOME);
  });

  it("is the page they were on when a later session ended, though another tab that knew of their Sign out had loaded again as they signed in", async () => {
    const user = userEvent.setup();
    const loadSignedInTab = dropTab(await renderSignedIn([GOALS_PATH]));
    const { medplum: otherMedplum, ...otherPortal } = await renderSignedIn([
      routes.TEST_RESULTS,
    ]);
    hearFromAnotherTab("true");
    endSession(otherMedplum);
    await screen.findByTestId("email");
    localStorage.removeItem(constant.PATIENT_SIGN_OUT_STORAGE_KEY);
    const loadingMedplum = createPortalClient({ profile: null });
    vi.spyOn(loadingMedplum, "isLoading").mockReturnValue(true);
    let finishLoading = () => {};
    vi.spyOn(loadingMedplum, "getProfileAsync").mockReturnValue(
      new Promise((resolve) => {
        finishLoading = () => resolve(HomerSimpson as WithId<Patient>);
      }),
    );
    const loadingPortal = reloadPage(otherPortal, loadingMedplum);
    expect(await screen.findByTestId("session-loading")).toBeInTheDocument();
    await act(async () => {
      loadingMedplum.mock.setProfile(HomerSimpson);
      finishLoading();
    });
    await screen.findByTestId("sign-out");
    loadingPortal.unmount();
    const medplum = createPortalClient({ profile: null });
    const loadedPortal = loadSignedInTab(medplum, "reload");

    await signIn(user, medplum);

    expect(await screen.findByTestId("care-plans")).toBeInTheDocument();
    expect(readAddress(loadedPortal.router)).toBe(GOALS_PATH);
  });

  it("is the page they were on in another open tab when a later session ended, in the tab they had signed out in", async () => {
    const user = userEvent.setup();
    const loadOtherTab = dropTab(await renderSignedIn([GOALS_PATH]));
    const { medplum: firstMedplum, unmount } = await renderSignedIn([
      routes.TEST_RESULTS,
    ]);
    await user.click(screen.getByTestId("sign-out"));
    await signIn(user, firstMedplum);
    endSession(firstMedplum);
    await waitFor(() =>
      expect(screen.queryByTestId("sign-out")).not.toBeInTheDocument(),
    );
    unmount();
    const medplum = createPortalClient({ profile: null });
    const loadedPortal = loadOtherTab(medplum, "reload");

    await signIn(user, medplum);

    expect(await screen.findByTestId("care-plans")).toBeInTheDocument();
    expect(readAddress(loadedPortal.router)).toBe(GOALS_PATH);
  });

  it("is the page they were on when a later session ended, though another open tab could not reach Medplum as they signed in again", async () => {
    const user = userEvent.setup();
    const { unmount } = await renderSignedIn([routes.TEST_RESULTS]);
    await user.click(screen.getByTestId("sign-out"));
    await screen.findByTestId("email");
    unmount();
    const firstMedplum = createPortalClient({ profile: null });
    answerSignIn(firstMedplum);
    const firstTab = renderPortal(firstMedplum, [routes.SIGN_IN]);
    const inFirstTab = within(firstTab.container);
    await user.type(
      await inFirstTab.findByTestId("email"),
      "patient@example.com",
    );
    await user.type(inFirstTab.getByTestId("password"), "password");
    await user.click(inFirstTab.getByTestId("sign-in"));
    await inFirstTab.findByTestId("home-greeting");
    hearFromAnotherTab(null);
    const unreachableMedplum = createPortalClient({ profile: null });
    vi.spyOn(unreachableMedplum, "getProfileAsync").mockRejectedValue(
      networkFailure(),
    );
    loadPageBy("reload");
    const otherTab = renderPortal(unreachableMedplum, [routes.SIGN_IN]);
    await within(otherTab.container).findByTestId("email");
    await act(() => firstTab.router.navigate(GOALS_PATH));
    await inFirstTab.findByTestId("care-plans");
    otherTab.unmount();
    endSession(firstMedplum);

    await signIn(user, firstMedplum);

    expect(await screen.findByTestId("care-plans")).toBeInTheDocument();
    expect(readAddress(firstTab.router)).toBe(GOALS_PATH);
  });

  it("keeps the rest of the sign-in page's history state when it drops the page it had kept", async () => {
    const portal = await renderSignedIn([GOALS_PATH]);
    endSession(portal.medplum);
    await screen.findByTestId("email");
    await act(() =>
      portal.router.navigate(routes.SIGN_IN, {
        replace: true,
        state: {
          ...portal.router.state.location.state,
          ...HEADING_FOCUS_STATE,
        },
      }),
    );

    hearFromAnotherTab("true");

    await waitFor(() =>
      expect(portal.router.state.location.state).toEqual(HEADING_FOCUS_STATE),
    );
  });

  it("is Home in another open tab that was still loading when they signed out", async () => {
    const user = userEvent.setup();
    const portal = await renderSignedIn([GOALS_PATH]);
    const loadingMedplum = createPortalClient({ profile: null });
    vi.spyOn(loadingMedplum, "isLoading").mockReturnValue(true);
    vi.spyOn(loadingMedplum, "getProfileAsync").mockReturnValue(
      new Promise(() => undefined),
    );
    const { hash, pathname, search } = portal.router.state.location;
    const loadingPortal = reloadPage(portal, loadingMedplum);
    expect(await screen.findByTestId("session-loading")).toBeInTheDocument();
    await signOutInAnotherTab();
    loadingPortal.unmount();
    const medplum = createPortalClient({ profile: null });
    const reloadedPortal = renderPortal(medplum, [{ hash, pathname, search }]);

    await signIn(user, medplum);

    expect(await screen.findByTestId("home-greeting")).toBeInTheDocument();
    expect(readAddress(reloadedPortal.router)).toBe(routes.HOME);
  });

  it("is Home in another open tab that was asking Medplum for something as the session ended", async () => {
    const user = userEvent.setup();
    const { medplum, ...portal } = await renderSignedIn([GOALS_PATH]);
    hearFromAnotherTab("true");
    endSession(medplum);
    await screen.findByTestId("email");

    await signIn(user, medplum);

    expect(await screen.findByTestId("home-greeting")).toBeInTheDocument();
    expect(readAddress(portal.router)).toBe(routes.HOME);
  });

  it("is Home in another open tab that reached the sign-in page while its reload was under way, which brings its page back", async () => {
    const user = userEvent.setup();
    const { medplum: firstMedplum, unmount } = await renderSignedIn([
      GOALS_PATH,
    ]);
    hearFromAnotherTab("true");
    endSession(firstMedplum);
    await screen.findByTestId("email");
    unmount();
    loadPageBy("reload");
    const medplum = createPortalClient({ profile: null });
    const reloadedPortal = renderPortal(medplum, [GOALS_PATH]);

    await signIn(user, medplum);

    expect(await screen.findByTestId("home-greeting")).toBeInTheDocument();
    expect(readAddress(reloadedPortal.router)).toBe(routes.HOME);
  });

  it("is Home in another open tab that reached the sign-in page before it heard of their Sign out, and then reloads", async () => {
    const user = userEvent.setup();
    const { medplum: firstMedplum, ...portal } = await renderSignedIn([
      GOALS_PATH,
    ]);
    endSession(firstMedplum);
    await screen.findByTestId("email");
    hearFromAnotherTab("true");
    const medplum = createPortalClient({ profile: null });
    const reloadedPortal = reloadPage(portal, medplum);

    await signIn(user, medplum);

    expect(await screen.findByTestId("home-greeting")).toBeInTheDocument();
    expect(readAddress(reloadedPortal.router)).toBe(routes.HOME);
  });

  it("is Home when another tab ends the session, and this one reloads, before Medplum answers their Sign out", async () => {
    const user = userEvent.setup();
    const { medplum: firstMedplum, ...portal } = await renderSignedIn([
      GOALS_PATH,
    ]);
    const signOut = vi
      .spyOn(firstMedplum, "signOut")
      .mockReturnValue(new Promise(() => undefined));
    await user.click(screen.getByTestId("sign-out"));
    await waitFor(() => expect(signOut).toHaveBeenCalledOnce());
    clearMedplumStorage();
    const medplum = createPortalClient({ profile: null });
    const reloadedPortal = reloadPage(portal, medplum);

    await signIn(user, medplum);

    expect(await screen.findByTestId("home-greeting")).toBeInTheDocument();
    expect(readAddress(reloadedPortal.router)).toBe(routes.HOME);
  });

  it("is the page they were on when the session ended after a sign-in in another tab took the note away", async () => {
    const user = userEvent.setup();
    const { medplum, ...portal } = await renderSignedIn([GOALS_PATH]);
    hearFromAnotherTab("true");
    hearFromAnotherTab(null);
    endSession(medplum);

    await signIn(user, medplum);

    expect(await screen.findByTestId("care-plans")).toBeInTheDocument();
    expect(readAddress(portal.router)).toBe(GOALS_PATH);
  });

  it("is the page they were on in the portal's other open tabs when the session ended instead", async () => {
    const user = userEvent.setup();
    const portal = await renderSignedIn([GOALS_PATH]);
    clearMedplumStorage();
    const medplum = createPortalClient({ profile: null });
    const reloadedPortal = reloadPage(portal, medplum);

    await signIn(user, medplum);

    expect(await screen.findByTestId("care-plans")).toBeInTheDocument();
    expect(readAddress(reloadedPortal.router)).toBe(GOALS_PATH);
  });

  it.each([
    ["the tab they signed out in", () => undefined],
    ["a new tab", () => sessionStorage.clear()],
  ])("is the page they open afterwards in %s", async (_, openTab) => {
    const user = userEvent.setup();
    const portal = await renderSignedIn([GOALS_PATH]);
    await user.click(screen.getByTestId("sign-out"));
    await screen.findByTestId("email");
    portal.unmount();
    openTab();
    loadPageBy("navigate");
    const medplum = createPortalClient({ profile: null });
    const openedPortal = renderPortal(medplum, [routes.TEST_RESULTS]);

    await signIn(user, medplum);

    expect(await screen.findByTestId("test-results")).toBeInTheDocument();
    expect(readAddress(openedPortal.router)).toBe(routes.TEST_RESULTS);
  });

  it("is the page they open afterwards in the tab they signed out in, though they reload the sign-in page first", async () => {
    const user = userEvent.setup();
    const portal = await renderSignedIn([GOALS_PATH]);
    await user.click(screen.getByTestId("sign-out"));
    await screen.findByTestId("email");
    portal.unmount();
    loadPageBy("navigate");
    const openedPortal = renderPortal(createPortalClient({ profile: null }), [
      routes.TEST_RESULTS,
    ]);
    await screen.findByTestId("email");
    const medplum = createPortalClient({ profile: null });
    const reloadedPortal = reloadPage(openedPortal, medplum);

    await signIn(user, medplum);

    expect(await screen.findByTestId("test-results")).toBeInTheDocument();
    expect(readAddress(reloadedPortal.router)).toBe(routes.TEST_RESULTS);
  });

  it("is the page they were on once they signed in again and that session ended", async () => {
    const user = userEvent.setup();
    const { medplum, ...portal } = await renderSignedIn([GOALS_PATH]);
    await user.click(screen.getByTestId("sign-out"));
    await signIn(user, medplum);
    await act(() => portal.router.navigate(routes.TEST_RESULTS));
    await screen.findByTestId("test-results");

    endSession(medplum);
    await signIn(user, medplum);

    expect(await screen.findByTestId("test-results")).toBeInTheDocument();
    expect(readAddress(portal.router)).toBe(routes.TEST_RESULTS);
  });

  it("is the page they were on once they signed in again and a reload could not reach Medplum", async () => {
    const user = userEvent.setup();
    const { medplum: firstMedplum, ...portal } = await renderSignedIn([
      GOALS_PATH,
    ]);
    await user.click(screen.getByTestId("sign-out"));
    await signIn(user, firstMedplum);
    await act(() => portal.router.navigate(routes.TEST_RESULTS));
    await screen.findByTestId("test-results");
    const medplum = createPortalClient({ profile: null });
    vi.spyOn(medplum, "getProfileAsync").mockRejectedValue(networkFailure());
    const reloadedPortal = reloadPage(portal, medplum);

    await signIn(user, medplum);

    expect(await screen.findByTestId("test-results")).toBeInTheDocument();
    expect(readAddress(reloadedPortal.router)).toBe(routes.TEST_RESULTS);
  });
});

const THEO = {
  resourceType: RESOURCE_TYPE.PATIENT,
  id: "synthetic-theo",
  name: [{ given: ["Theo"], family: "Synthetic" }],
} satisfies WithId<Patient>;

const openRecord = async (user: User, patient: WithId<Patient>) => {
  await user.click(await screen.findByTestId("patient-switcher"));
  await user.click(await screen.findByTestId(`patient-option-${patient.id}`));
};

const RECORD_OWNER_TEST_IDENTIFIER = /-record-owner$/;
const TAB_STORAGE_KEYS: string[] = [
  constant.LAST_PATIENT_STORAGE_KEY,
  constant.LAST_RECORD_STORAGE_KEY,
];

const renderFamilyMemberRecord = async (user: User, address: string) => {
  const medplum = createPortalClient({ profile: HomerSimpson });
  answerPatientSearches(medplum, [HomerSimpson as WithId<Patient>, THEO]);
  const portal = renderPortal(medplum, [address]);
  await openRecord(user, THEO);
  await waitFor(() =>
    expect(screen.getByTestId(RECORD_OWNER_TEST_IDENTIFIER)).toHaveTextContent(
      /Theo Synthetic$/,
    ),
  );
  return { medplum, ...portal };
};

describe("The page a patient lands on after a family member's record was on screen", () => {
  beforeEach(() => sessionStorage.clear());

  it("is Home though the browser has no room to remember which record is on screen", async () => {
    const user = userEvent.setup();
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    sessionStorage.setItem(
      constant.LAST_RECORD_STORAGE_KEY,
      `${HomerSimpson.id}`,
    );
    const setItem = Storage.prototype.setItem;
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(function (
      this: Storage,
      key: string,
      value: string,
    ) {
      if (TAB_STORAGE_KEYS.includes(key)) {
        throw new DOMException("No room", "QuotaExceededError");
      }
      setItem.call(this, key, value);
    });

    const { medplum, ...portal } = await renderFamilyMemberRecord(
      user,
      routes.MEDICATIONS,
    );
    expect(sessionStorage.getItem(constant.LAST_RECORD_STORAGE_KEY)).toBeNull();
    endSession(medplum);

    await signIn(user, medplum);

    expect(await screen.findByTestId("home-greeting")).toBeInTheDocument();
    expect(readAddress(portal.router)).toBe(routes.HOME);
  });

  it("is Home when the session ends as the family member's record is chosen, before the page's address could note it", async () => {
    const user = userEvent.setup();
    const medplum = createPortalClient({ profile: HomerSimpson });
    answerPatientSearches(medplum, [HomerSimpson as WithId<Patient>, THEO]);
    const portal = renderPortal(medplum, [routes.TEST_RESULTS]);
    await user.click(await screen.findByTestId("patient-switcher"));
    const theoOption = await screen.findByTestId(`patient-option-${THEO.id}`);

    fireEvent.click(theoOption);
    act(() => {
      medplum.clear();
      medplum.mock.setProfile(undefined);
    });
    expect(portal.router.state.location.state).not.toEqual(
      expect.objectContaining({ recordIdentifier: THEO.id }),
    );
    await signIn(user, medplum);

    expect(await screen.findByTestId("home-greeting")).toBeInTheDocument();
    expect(readAddress(portal.router)).toBe(routes.HOME);
  });

  it.each([
    ["the same patient", HomerSimpson],
    ["another patient", newPatient],
  ])(
    "is Home for %s, whose own record the page would show instead",
    async (_, patient) => {
      const user = userEvent.setup();
      const { medplum, ...portal } = await renderFamilyMemberRecord(
        user,
        routes.MEDICATIONS,
      );
      endSession(medplum);

      await signIn(user, medplum, patient);

      expect(await screen.findByTestId("home-greeting")).toBeInTheDocument();
      expect(readAddress(portal.router)).toBe(routes.HOME);
    },
  );

  it("is Home on a page opened from another once the family member's record was chosen", async () => {
    const user = userEvent.setup();
    const { medplum, ...portal } = await renderFamilyMemberRecord(
      user,
      routes.MEDICATIONS,
    );
    await act(() => portal.router.navigate(routes.TEST_RESULTS));
    await screen.findByTestId("test-results");
    endSession(medplum);

    await signIn(user, medplum);

    expect(await screen.findByTestId("home-greeting")).toBeInTheDocument();
    expect(readAddress(portal.router)).toBe(routes.HOME);
  });

  it("is Home after the tab reloads without a session", async () => {
    const user = userEvent.setup();
    const portal = await renderFamilyMemberRecord(user, routes.MEDICATIONS);
    clearMedplumStorage();
    const medplum = createPortalClient({ profile: null });
    const reloadedPortal = reloadPage(portal, medplum);

    await signIn(user, medplum);

    expect(await screen.findByTestId("home-greeting")).toBeInTheDocument();
    expect(readAddress(reloadedPortal.router)).toBe(routes.HOME);
  });

  it("is the page they were on once they chose their own record again", async () => {
    const user = userEvent.setup();
    const { medplum, ...portal } = await renderFamilyMemberRecord(
      user,
      routes.MEDICATIONS,
    );
    await openRecord(user, HomerSimpson as WithId<Patient>);
    await waitFor(() =>
      expect(screen.getByTestId("patient-switcher")).toHaveAccessibleName(
        /Homer Simpson/,
      ),
    );
    endSession(medplum);

    await signIn(user, medplum);

    expect(await screen.findByTestId("medications")).toBeInTheDocument();
    expect(readAddress(portal.router)).toBe(routes.MEDICATIONS);
  });

  it("is the page they reload while signed in, since the reload opens their own record", async () => {
    const user = userEvent.setup();
    const portal = await renderFamilyMemberRecord(user, routes.MEDICATIONS);
    const medplum = createPortalClient({ profile: HomerSimpson });
    const reloadedPortal = reloadPage(portal, medplum);
    expect(
      await screen.findByTestId(RECORD_OWNER_TEST_IDENTIFIER),
    ).toHaveTextContent(/Homer Simpson$/);
    endSession(medplum);

    await signIn(user, medplum);

    expect(await screen.findByTestId("medications")).toBeInTheDocument();
    expect(readAddress(reloadedPortal.router)).toBe(routes.MEDICATIONS);
  });
});

const RECORD_CHOICES = [
  ["search", routes.HEALTH_RECORDS, ROUTE_SEARCH_PARAMETER.SEARCH],
  ["source", routes.MEDICATIONS, ROUTE_SEARCH_PARAMETER.SOURCE],
  ["plan", routes.CARE_PLANS, ROUTE_SEARCH_PARAMETER.PLAN],
  ["visit", routes.APPOINTMENTS, ROUTE_SEARCH_PARAMETER.VISIT],
] as const;

const LISTS_OF_OPENED_RECORDS = [
  RESOURCE_TYPE.APPOINTMENT,
  RESOURCE_TYPE.CARE_PLAN,
];

describe("What a patient had chosen on the page they return to", () => {
  beforeEach(() => sessionStorage.clear());

  it.each(
    RECORD_CHOICES.flatMap(([choice, path, parameter]) =>
      [
        ["made in the portal", { recordIdentifier: HomerSimpson.id }] as const,
        ["opened from a link", null] as const,
      ].map(
        ([origin, state]) => [choice, origin, path, parameter, state] as const,
      ),
    ),
  )(
    "leaves the %s %s out for another patient who signs in, and asks Medplum for nothing with it",
    async (_choice, _origin, path, parameter, state) => {
      const user = userEvent.setup();
      const { medplum, search, ...portal } = await renderSignedIn(
        [{ pathname: path, search: `?${parameter}=synthetic-choice`, state }],
        LISTS_OF_OPENED_RECORDS,
      );
      await waitFor(() =>
        expect(portal.router.state.location.state).toEqual({
          recordIdentifier: HomerSimpson.id,
        }),
      );
      expect(readAddress(portal.router)).toBe(
        `${path}?${parameter}=synthetic-choice`,
      );
      endSession(medplum);
      await screen.findByTestId("email");
      search.mockClear();

      await signIn(user, medplum, newPatient);

      await waitFor(() => expect(readAddress(portal.router)).toBe(path));
      expect(portal.router.state.location.state).toEqual({
        recordIdentifier: newPatient.id,
      });
      expect(
        search.mock.calls.filter(([, query]) =>
          String(query).includes("synthetic-choice"),
        ),
      ).toEqual([]);
    },
  );

  it.each([
    ["is left out for another patient", newPatient, ""],
    ["stays for the same patient", HomerSimpson, ECZEMA_SEARCH],
  ])(
    "%s when the session ended before the portal had noted the record",
    async (_, patient, expectedSearch) => {
      const user = userEvent.setup();
      const medplum = createPortalClient({ profile: HomerSimpson });
      const router = createRouter([ECZEMA_PATH]);
      const navigate = vi
        .spyOn(router, "navigate")
        .mockResolvedValueOnce(undefined);
      const portal = renderRouter(medplum, router);
      await screen.findByTestId("sign-out");
      expect(navigate).toHaveBeenCalledOnce();
      expect(router.state.location.state).toBeNull();
      endSession(medplum);
      await screen.findByTestId("email");

      await signIn(user, medplum, patient);

      expect(await screen.findByTestId("health-records")).toBeInTheDocument();
      expect(readAddress(portal.router)).toBe(
        `${routes.HEALTH_RECORDS}${expectedSearch}`,
      );
    },
  );

  it.each([
    ["is left out for another patient", "reload", newPatient, ""],
    ["stays for the same patient", "reload", HomerSimpson, ECZEMA_SEARCH],
    [
      "stays for another patient who opened the link themself",
      "navigate",
      newPatient,
      ECZEMA_SEARCH,
    ],
  ] as const)(
    "%s when the page loads again without its history state (%s)",
    async (_, navigationType, patient, expectedSearch) => {
      const user = userEvent.setup();
      const { unmount } = await renderSignedIn([ECZEMA_PATH]);
      clearMedplumStorage();
      unmount();
      loadPageBy(navigationType);
      const medplum = createPortalClient({ profile: null });
      const portal = renderPortal(medplum, [ECZEMA_PATH]);

      await signIn(user, medplum, patient);

      expect(await screen.findByTestId("health-records")).toBeInTheDocument();
      expect(readAddress(portal.router)).toBe(
        `${routes.HEALTH_RECORDS}${expectedSearch}`,
      );
    },
  );

  it("is noted beside the rest of the page's history state", async () => {
    const { router } = await renderSignedIn([
      {
        pathname: routes.HEALTH_RECORDS,
        search: ECZEMA_SEARCH,
        state: HEADING_FOCUS_STATE,
      },
    ]);

    await waitFor(() =>
      expect(router.state.location.state).toEqual({
        ...HEADING_FOCUS_STATE,
        recordIdentifier: HomerSimpson.id,
      }),
    );
  });

  it("stays for the same patient who signs in again, with its history state", async () => {
    const user = userEvent.setup();
    const { medplum, ...portal } = await renderSignedIn([ECZEMA_PATH]);

    endSession(medplum);
    await signIn(user, medplum);

    expect(await screen.findByTestId("health-records")).toBeInTheDocument();
    expect(getSearchBox()).toHaveValue("eczema");
    expect(readAddress(portal.router)).toBe(ECZEMA_PATH);
    expect(portal.router.state.location.state).toEqual({
      recordIdentifier: HomerSimpson.id,
    });
  });

  it("is left out for an earlier patient of the same tab, when the session of a later one ended before the portal had noted the record", async () => {
    const user = userEvent.setup();
    const { medplum, ...portal } = await renderSignedIn([routes.HOME]);
    endSession(medplum);
    await act(() => portal.router.navigate(routes.SIGN_IN));
    await signIn(user, medplum, newPatient);
    const { navigate } = portal.router;
    vi.spyOn(portal.router, "navigate").mockResolvedValueOnce(undefined);
    await act(() => navigate(ECZEMA_PATH));
    expect(portal.router.state.location.state).toBeNull();
    endSession(medplum);

    await signIn(user, medplum);

    expect(await screen.findByTestId("health-records")).toBeInTheDocument();
    expect(readAddress(portal.router)).toBe(routes.HEALTH_RECORDS);
  });

  it("is left out when it belonged to a family member's record, since the account's own record opens at sign-in", async () => {
    const user = userEvent.setup();
    const medplum = createPortalClient({ profile: null });
    const portal = renderPortal(medplum, [
      {
        pathname: routes.HEALTH_RECORDS,
        search: ECZEMA_SEARCH,
        state: { recordIdentifier: "synthetic-dependent" },
      },
    ]);

    await signIn(user, medplum);

    expect(await screen.findByTestId("health-records")).toBeInTheDocument();
    expect(getSearchBox()).toHaveValue("");
    expect(readAddress(portal.router)).toBe(routes.HEALTH_RECORDS);
  });
});
