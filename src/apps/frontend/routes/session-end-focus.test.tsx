import { allOk, unauthorized } from "@medplum/core";
import { HomerSimpson, type MockClient } from "@medplum/mock";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { StrictMode } from "react";
import { createMemoryRouter, type InitialEntry } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";

import constant from "../constants";
import { CARE_PLAN_STATUS } from "../constants/fhir";
import routes, { INACTIVITY_SIGN_OUT_STATE } from "../constants/routes";
import "../pages/landing/landing.page";
import { AuthenticationProvider } from "../providers";
import { createCarePlan, interceptSearches } from "../test-medplum";
import { buildLinkPath } from "../test-password-reset";
import { TestProviders } from "../test-providers";
import {
  createPatientWithUnreadableName,
  silenceExpectedRenderError,
  UNREADABLE_NAME_FAILURE,
} from "../test-render-error";
import {
  createPortalClient,
  endSession,
  GOALS_PATH,
  readAddress,
  signIn,
} from "../test-sign-in";
import { FIRST_PAGE_WAIT } from "../test-timeouts";
import { hasRouteState } from "../utilities";
import { ApplicationRoutes } from "./index";
import { routeObjects } from "./route-objects";

type User = ReturnType<typeof userEvent.setup>;

const renderPortal = (medplum: MockClient, path: InitialEntry) => {
  const router = createMemoryRouter(routeObjects, { initialEntries: [path] });
  const { unmount } = render(
    <StrictMode>
      <TestProviders medplum={medplum}>
        <AuthenticationProvider>
          <ApplicationRoutes router={router} />
        </AuthenticationProvider>
      </TestProviders>
    </StrictMode>,
  );
  return { router, unmount };
};

const createSignedInClient = (profile = HomerSimpson) => {
  const medplum = createPortalClient({ profile });
  vi.spyOn(medplum, "signOut").mockImplementation(async () =>
    endSession(medplum),
  );
  return medplum;
};

const renderSignedIn = async (path: InitialEntry) => {
  const medplum = createSignedInClient();
  const portal = renderPortal(medplum, path);
  await screen.findByTestId("sign-out");
  return { medplum, ...portal };
};

const renderSignedOut = (path: InitialEntry) =>
  renderPortal(createPortalClient({ profile: null }), path);

const reloadPage = ({ router, unmount }: ReturnType<typeof renderPortal>) => {
  const { hash, pathname, search, state } = router.state.location;
  unmount();
  return renderSignedOut({ hash, pathname, search, state });
};

const findFirstPageHeading = () =>
  screen.findByTestId("landing-heading", {}, FIRST_PAGE_WAIT);

const findSignInHeading = () => screen.findByTestId("sign-in-heading");

const answerNextRequestAsUnauthorized = (medplum: MockClient) =>
  interceptSearches(medplum, async () => {
    endSession(medplum);
    throw new Error(unauthorized.id);
  });

const openPageFromNavigation = async (user: User, page: string) => {
  const [link] = within(screen.getByTestId("sidebar"))
    .getAllByTestId("navigation-link")
    .filter((element) => element.getAttribute("href") === page);
  await user.click(link);
};

const signOutFromSidebar = (user: User) =>
  user.click(within(screen.getByTestId("sidebar")).getByTestId("sign-out"));

const signOutFromPhoneMenu = async (user: User) => {
  await user.click(screen.getByTestId("open-navigation"));
  const drawer = await screen.findByTestId("navigation-drawer");
  await user.click(within(drawer).getByTestId("sign-out"));
  await waitFor(() =>
    expect(screen.queryByTestId("navigation-drawer")).not.toBeInTheDocument(),
  );
};

const runOutOfTime = (medplum: MockClient) => {
  vi.spyOn(medplum, "post").mockResolvedValue(allOk);
  const clear = medplum.clear.bind(medplum);
  vi.spyOn(medplum, "clear").mockImplementation(() => {
    clear();
    medplum.mock.setProfile(undefined);
  });
  localStorage.setItem(constant.LAST_ACTIVITY_STORAGE_KEY, "1");
  act(() => {
    document.dispatchEvent(new Event("visibilitychange"));
  });
};

const SESSION_ENDS = [
  {
    end: "Medplum answers a request with unauthorized",
    endBy: async (user: User, medplum: MockClient, page: string) => {
      answerNextRequestAsUnauthorized(medplum);
      await openPageFromNavigation(user, page);
    },
  },
  {
    end: "the patient signs out from the sidebar",
    endBy: async (user: User, _: MockClient, page: string) => {
      await openPageFromNavigation(user, page);
      await signOutFromSidebar(user);
    },
  },
  {
    end: "the patient signs out from the phone's menu",
    endBy: async (user: User, _: MockClient, page: string) => {
      await openPageFromNavigation(user, page);
      await signOutFromPhoneMenu(user);
    },
  },
];

describe("Keyboard focus when a session ends while the portal is open", () => {
  beforeEach(() => sessionStorage.clear());

  it.each(SESSION_ENDS)(
    "goes to the sign-in page's heading, with no notice about time without activity, when $end on Care plans",
    async ({ endBy }) => {
      const user = userEvent.setup();
      const { medplum, router } = await renderSignedIn(routes.MEDICATIONS);

      await endBy(user, medplum, routes.CARE_PLANS);

      const heading = await findSignInHeading();
      await waitFor(() => expect(heading).toHaveFocus());
      const { pathname, state } = router.state.location;
      expect(pathname).toBe(routes.SIGN_IN);
      expect(hasRouteState(state, INACTIVITY_SIGN_OUT_STATE)).toBe(false);
    },
  );

  it.each(SESSION_ENDS)(
    "goes to the first page's heading when $end on Home",
    async ({ endBy }) => {
      const user = userEvent.setup();
      const { medplum, router } = await renderSignedIn(routes.MEDICATIONS);

      await endBy(user, medplum, routes.HOME);

      const heading = await findFirstPageHeading();
      await waitFor(() => expect(heading).toHaveFocus());
      expect(router.state.location.pathname).toBe(routes.HOME);
    },
  );

  it("goes to the sign-in page's heading when the session ends with a care plan's details open", async () => {
    const user = userEvent.setup();
    const medplum = createSignedInClient();
    await createCarePlan(medplum, CARE_PLAN_STATUS.ACTIVE);
    renderPortal(medplum, routes.CARE_PLANS);
    await user.click(await screen.findByTestId("current-plans-record-view"));
    await waitFor(() =>
      expect(screen.getByTestId("care-plan-dialog")).toContainElement(
        document.activeElement as HTMLElement,
      ),
    );

    endSession(medplum);

    const heading = await findSignInHeading();
    await waitFor(() =>
      expect(screen.queryByTestId("care-plan-dialog")).not.toBeInTheDocument(),
    );
    expect(heading).toHaveFocus();
  });

  it("goes to the sign-in page's heading when the patient signs out from the error screen", async () => {
    silenceExpectedRenderError(UNREADABLE_NAME_FAILURE);
    const user = userEvent.setup();
    const { patient } = createPatientWithUnreadableName();
    renderPortal(createSignedInClient(patient), routes.HOME);

    await user.click(await screen.findByTestId("application-error-sign-out"));

    expect(await findSignInHeading()).toHaveFocus();
  });

  it.each([
    ["sign-in page", routes.CARE_PLANS, findSignInHeading],
    ["first page", routes.HOME, findFirstPageHeading],
  ])(
    "goes to the %s's heading when Back opens that page after the session ended behind the error screen",
    async (_, path, findHeading) => {
      silenceExpectedRenderError(UNREADABLE_NAME_FAILURE);
      const { patient } = createPatientWithUnreadableName();
      const medplum = createSignedInClient(patient);
      const { router } = renderPortal(medplum, path);
      await screen.findByTestId("application-error");
      await act(() => router.navigate(routes.MEDICATIONS));

      endSession(medplum);
      expect(await screen.findByTestId("page-error-retry")).toHaveFocus();
      await act(() => router.navigate(-1));

      expect(await findHeading()).toHaveFocus();
    },
  );

  it("goes to the heading each time, and signing in returns to the page only after a session that ended by itself", async () => {
    const user = userEvent.setup();
    const { medplum, router } = await renderSignedIn(GOALS_PATH);

    endSession(medplum);
    expect(await findSignInHeading()).toHaveFocus();
    await signIn(user, medplum);
    expect(readAddress(router)).toBe(GOALS_PATH);

    await signOutFromSidebar(user);
    expect(await findSignInHeading()).toHaveFocus();
    await signIn(user, medplum);
    expect(readAddress(router)).toBe(routes.HOME);
  });

  it("goes to the first page's heading when the patient signs out on Home, though an earlier session ended after a period without activity", async () => {
    const user = userEvent.setup();
    const { medplum } = await renderSignedIn(routes.HOME);
    runOutOfTime(medplum);
    await findSignInHeading();
    await signIn(user, medplum);

    await signOutFromSidebar(user);

    expect(await findFirstPageHeading()).toHaveFocus();
  });
});

describe("Keyboard focus when no session has just ended", () => {
  beforeEach(() => sessionStorage.clear());

  it.each([
    ["the first page", routes.HOME, findFirstPageHeading],
    ["a bookmark to Care plans", routes.CARE_PLANS, findSignInHeading],
  ])(
    "stays where the browser puts it for a visitor who opens %s",
    async (_, path, findHeading) => {
      renderSignedOut(path);

      expect(await findHeading()).toBeInTheDocument();
      expect(document.body).toHaveFocus();
    },
  );

  it.each([
    ["first page", routes.HOME, findFirstPageHeading],
    ["sign-in page", routes.CARE_PLANS, findSignInHeading],
  ])(
    "stays where the browser puts it when the patient reloads the %s after signing out",
    async (_, path, findHeading) => {
      const user = userEvent.setup();
      const portal = await renderSignedIn(path);
      await signOutFromSidebar(user);
      expect(await findHeading()).toHaveFocus();

      reloadPage(portal);

      expect(await findHeading()).toBeInTheDocument();
      expect(document.body).toHaveFocus();
    },
  );

  it("does not go to the first page's heading when the patient opens that page from the sign-in page", async () => {
    const user = userEvent.setup();
    await renderSignedIn(routes.CARE_PLANS);
    await signOutFromSidebar(user);
    expect(await findSignInHeading()).toHaveFocus();

    await user.click(screen.getByTestId("sign-in-back"));

    expect(await findFirstPageHeading()).not.toHaveFocus();
  });

  it("stays in the new password's field when the session ends behind it, and is not taken by the first page later", async () => {
    const user = userEvent.setup();
    const medplum = createSignedInClient();
    renderPortal(medplum, buildLinkPath());
    const passwordField = await screen.findByTestId("password");
    await user.click(passwordField);

    endSession(medplum);

    expect(passwordField).toHaveFocus();
    await user.click(screen.getByTestId("authentication-brand"));
    expect(await findFirstPageHeading()).not.toHaveFocus();
  });

  it("does not pass through the heading of the page left behind when the patient signs out from a reset link that cannot be used", async () => {
    const user = userEvent.setup();
    renderPortal(createSignedInClient(), routes.RESET_PASSWORD);
    const signOut = await screen.findByTestId("sign-out-and-sign-in");
    const focusOnLeftHeading = vi.spyOn(
      screen.getByTestId("authentication-heading"),
      "focus",
    );

    await user.click(signOut);

    expect(await findSignInHeading()).toHaveFocus();
    expect(focusOnLeftHeading).not.toHaveBeenCalled();
  });

  it("does not pass through the first page's heading when the sign-out after a period without activity starts on Home", async () => {
    const focus = vi.spyOn(HTMLElement.prototype, "focus");
    const { medplum, router } = await renderSignedIn(routes.HOME);
    focus.mockClear();

    runOutOfTime(medplum);

    const heading = await findSignInHeading();
    await waitFor(() => expect(heading).toHaveFocus());
    expect(
      hasRouteState(router.state.location.state, INACTIVITY_SIGN_OUT_STATE),
    ).toBe(true);
    expect(new Set(focus.mock.contexts)).toEqual(new Set([heading]));
  });
});
