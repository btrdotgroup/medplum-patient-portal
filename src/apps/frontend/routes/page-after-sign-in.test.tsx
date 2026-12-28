import { HomerSimpson, type MockClient } from "@medplum/mock";
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Fragment, StrictMode } from "react";
import { createMemoryRouter, type InitialEntry } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { APPOINTMENT_STATUS } from "../constants/fhir";
import routes, {
  APPOINTMENTS_TAB,
  HEADING_FOCUS_STATE,
  ROUTE_SEARCH_PARAMETER,
} from "../constants/routes";
import "../pages/landing/landing.page";
import { AuthenticationProvider } from "../providers";
import {
  createAppointment,
  DAY_IN_MILLISECONDS,
  newPatient,
} from "../test-medplum";
import { TestProviders } from "../test-providers";
import { getSearchBox } from "../test-record-filter";
import {
  createPrescriptionThatCannotBeDrawn,
  silenceExpectedRenderError,
  UNREADABLE_PRESCRIPTION_FAILURE,
} from "../test-render-error";
import {
  answerSignIn,
  createPortalClient,
  endSession,
  fillSignInForm,
  readAddress,
  signIn,
} from "../test-sign-in";
import { mockSignUp, signUp } from "../test-sign-up";
import { FIRST_PAGE_WAIT } from "../test-timeouts";
import { hasRouteState } from "../utilities";
import { ApplicationRoutes } from "./index";
import { routeObjects } from "./route-objects";

type User = ReturnType<typeof userEvent.setup>;

vi.mock("../configuration", () => ({
  configuration: {
    medplumServerAddress: "http://localhost:8103/",
    medplumProjectIdentifier: "test-project",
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

const HOME_PAGE = { title: "Home - Patient portal", heading: "home-greeting" };

const PAGES = [
  {
    path: routes.HEALTH_PROFILE,
    title: "Health profile - Patient portal",
    heading: "health-profile-title",
  },
  {
    path: routes.APPOINTMENTS,
    title: "Appointments - Patient portal",
    heading: "appointments-title",
  },
  {
    path: routes.BOOK_APPOINTMENT,
    title: "Book an appointment - Patient portal",
    heading: "book-appointment-title",
  },
  {
    path: routes.MEDICATIONS,
    title: "Medications - Patient portal",
    heading: "medications-title",
  },
  {
    path: routes.TEST_RESULTS,
    title: "Test results - Patient portal",
    heading: "test-results-title",
  },
  {
    path: routes.HEALTH_RECORDS,
    title: "Health records - Patient portal",
    heading: "health-records-title",
  },
  {
    path: routes.CARE_PLANS,
    title: "Care plans & referrals - Patient portal",
    heading: "care-plans-title",
  },
  {
    path: routes.PEOPLE_AND_ACCESS,
    title: "People & access - Patient portal",
    heading: "people-and-access-title",
  },
  { path: routes.SIGN_IN, ...HOME_PAGE },
];

const renderPortal = (
  medplum: MockClient,
  initialEntries: InitialEntry[],
  Wrapper: typeof StrictMode = StrictMode,
) => {
  const router = createMemoryRouter(routeObjects, { initialEntries });
  const { unmount } = render(
    <Wrapper>
      <TestProviders medplum={medplum}>
        <AuthenticationProvider>
          <ApplicationRoutes router={router} />
        </AuthenticationProvider>
      </TestProviders>
    </Wrapper>,
  );
  return { router, unmount };
};

const renderVisitor = (path: InitialEntry, Wrapper?: typeof StrictMode) => {
  const medplum = createPortalClient({ profile: null });
  return { medplum, ...renderPortal(medplum, [path], Wrapper) };
};

const reloadSignedIn = ({
  router,
  unmount,
}: Pick<ReturnType<typeof renderPortal>, "router" | "unmount">) => {
  const { hash, pathname, search, state } = router.state.location;
  unmount();
  return renderPortal(createPortalClient({ profile: HomerSimpson }), [
    { hash, pathname, search, state },
  ]);
};

const expectFocusOnPage = async ({
  heading,
  title,
}: {
  heading: string;
  title: string;
}) => {
  const headingElement = await screen.findByTestId(heading);
  await waitFor(() => expect(headingElement).toHaveFocus());
  expect(headingElement.tagName).toBe("H1");
  expect(document.title).toBe(title);
};

const signInAsDemoPatient = async (user: User, medplum: MockClient) => {
  answerSignIn(medplum);
  await user.click(
    await screen.findByTestId("demo-patient-sign-in", {}, FIRST_PAGE_WAIT),
  );
};

const createVisitPath = async (medplum: MockClient) => {
  const visit = await createAppointment(
    medplum,
    APPOINTMENT_STATUS.BOOKED,
    new Date(Date.now() + DAY_IN_MILLISECONDS),
  );
  return `${routes.APPOINTMENTS}?${ROUTE_SEARCH_PARAMETER.TAB}=${APPOINTMENTS_TAB.UPCOMING.key}&${ROUTE_SEARCH_PARAMETER.VISIT}=${visit.id}`;
};

describe("The page that opens after signing in", () => {
  beforeEach(() => {
    sessionStorage.clear();
    document.title = "";
  });

  it.each(PAGES)(
    "has focus on its heading and its name in the tab, $title, for a visitor who had opened $path",
    async ({ path, ...page }) => {
      const user = userEvent.setup();
      const { medplum } = renderVisitor(path);

      await signIn(user, medplum);

      await expectFocusOnPage(page);
    },
  );

  it.each([
    ["the first page", "once", routes.HOME, Fragment],
    ["the first page", "twice", routes.HOME, StrictMode],
    ["its demo patients", "once", `${routes.HOME}#demo`, Fragment],
    ["its demo patients", "twice", `${routes.HOME}#demo`, StrictMode],
    ["the sign-in page", "once", routes.SIGN_IN, Fragment],
    ["the sign-in page", "twice", routes.SIGN_IN, StrictMode],
  ])(
    "is Home, with focus on its heading, for a demo patient who signs in from %s, where React runs effects %s",
    async (_origin, _effects, address, Wrapper) => {
      const user = userEvent.setup();
      const { medplum, router } = renderVisitor(address, Wrapper);

      await signInAsDemoPatient(user, medplum);

      await expectFocusOnPage(HOME_PAGE);
      expect(readAddress(router)).toBe(routes.HOME);
    },
  );

  it("is Home with the search of the first page's address, and without its section, for a demo patient who signs in there", async () => {
    const user = userEvent.setup();
    const { medplum, router } = renderVisitor(
      `${routes.HOME}?campaign=synthetic#demo`,
      Fragment,
    );

    await signInAsDemoPatient(user, medplum);

    await expectFocusOnPage(HOME_PAGE);
    expect(readAddress(router)).toBe(`${routes.HOME}?campaign=synthetic`);
  });

  it("is Home, with focus on its heading, for a person who has just created an account", async () => {
    const user = userEvent.setup();
    const { medplum } = renderVisitor(routes.SIGN_UP);
    mockSignUp(medplum);

    await signUp(user);

    await expectFocusOnPage(HOME_PAGE);
  });

  it("gives focus to its heading before it opens the visit in the address", async () => {
    const user = userEvent.setup();
    const medplum = createPortalClient({ profile: HomerSimpson });
    const visitPath = await createVisitPath(medplum);
    medplum.mock.setProfile(undefined);
    const { router } = renderPortal(medplum, [visitPath]);
    const focus = vi.spyOn(HTMLElement.prototype, "focus");

    await signIn(user, medplum);

    await waitFor(() =>
      expect(screen.getByTestId("appointment-dialog")).toBeInTheDocument(),
    );
    expect(focus.mock.contexts).toContain(
      screen.getByTestId("appointments-title"),
    );
    expect(document.title).toBe("Appointments - Patient portal");
    expect(readAddress(router)).toBe(visitPath);
  });

  it("has focus on its heading for another patient, without the choice the last one had made on it", async () => {
    const user = userEvent.setup();
    const { medplum, router } = renderVisitor({
      pathname: routes.HEALTH_RECORDS,
      search: `?${ROUTE_SEARCH_PARAMETER.SEARCH}=eczema`,
      state: { recordIdentifier: HomerSimpson.id },
    });

    await signIn(user, medplum, newPatient);

    await expectFocusOnPage({
      title: "Health records - Patient portal",
      heading: "health-records-title",
    });
    expect(readAddress(router)).toBe(routes.HEALTH_RECORDS);
  });

  it("has focus on its heading again when the patient signs in again after their session ended", async () => {
    const user = userEvent.setup();
    const { medplum } = renderVisitor(routes.CARE_PLANS);
    const page = {
      title: "Care plans & referrals - Patient portal",
      heading: "care-plans-title",
    };
    await signIn(user, medplum);
    await expectFocusOnPage(page);
    endSession(medplum);

    await signIn(user, medplum);

    await expectFocusOnPage(page);
  });

  it("has focus on the error's heading when the page fails as its records arrive", async () => {
    silenceExpectedRenderError(UNREADABLE_PRESCRIPTION_FAILURE);
    const user = userEvent.setup();
    const medplum = createPortalClient({ profile: HomerSimpson });
    await createPrescriptionThatCannotBeDrawn(medplum);
    medplum.mock.setProfile(undefined);
    renderPortal(medplum, [routes.MEDICATIONS]);

    await signIn(user, medplum);

    await expectFocusOnPage({
      title: "Something went wrong - Patient portal",
      heading: "page-error-title",
    });
  });

  it("leaves focus where the patient has moved it when a page they open next fails", async () => {
    silenceExpectedRenderError(UNREADABLE_PRESCRIPTION_FAILURE);
    const user = userEvent.setup();
    const medplum = createPortalClient({ profile: HomerSimpson });
    await createPrescriptionThatCannotBeDrawn(medplum);
    medplum.mock.setProfile(undefined);
    const { router } = renderPortal(medplum, [routes.SIGN_IN]);
    await signIn(user, medplum);
    const menuButton = screen.getByTestId("open-navigation");
    menuButton.focus();

    await act(() => router.navigate(routes.MEDICATIONS));

    expect(await screen.findByTestId("page-error-title")).toBeInTheDocument();
    expect(menuButton).toHaveFocus();
  });

  it("stays the sign-in page, with its title, focus on the button and the reason announced, when the sign-in fails", async () => {
    const user = userEvent.setup();
    const { medplum } = renderVisitor(routes.TEST_RESULTS);
    vi.spyOn(medplum, "startLogin").mockRejectedValue(
      new Error("Email or password is invalid"),
    );

    await fillSignInForm(user);

    expect(await screen.findByTestId("sign-in-error")).toHaveAttribute(
      "role",
      "alert",
    );
    expect(screen.getByTestId("sign-in")).toHaveFocus();
    expect(document.title).toBe("Sign in - Patient portal");
  });
});

describe("Focus on the heading of the page that opens after signing in", () => {
  beforeEach(() => sessionStorage.clear());

  it("moves once: Back to the page leaves focus where the patient has moved it", async () => {
    const user = userEvent.setup();
    const { medplum, router } = renderVisitor(routes.SIGN_IN);
    await signIn(user, medplum);
    await expectFocusOnPage(HOME_PAGE);
    const menuButton = screen.getByTestId("open-navigation");
    menuButton.focus();
    await act(() => router.navigate(routes.MEDICATIONS));
    await screen.findByTestId("medications");

    await act(() => router.navigate(-1));

    expect(await screen.findByTestId("home-greeting")).toBeInTheDocument();
    expect(menuButton).toHaveFocus();
  });

  it.each([
    ["the first page", routes.HOME, signInAsDemoPatient],
    ["the sign-in page", routes.SIGN_IN, signIn],
  ])(
    "moves once: a reload after signing in from %s leaves focus where the browser puts it",
    async (_, path, signInFromPage) => {
      const user = userEvent.setup();
      const portal = renderVisitor(path);
      await signInFromPage(user, portal.medplum);
      await expectFocusOnPage(HOME_PAGE);

      reloadSignedIn(portal);

      expect(await screen.findByTestId("home-greeting")).toBeInTheDocument();
      expect(document.body).toHaveFocus();
    },
  );

  it("stays in the search box while the patient types there, since the page's history state holds no more note of it", async () => {
    const user = userEvent.setup();
    const { medplum, router } = renderVisitor(routes.HEALTH_RECORDS);
    await signIn(user, medplum);
    await screen.findByTestId("health-records-title");
    await waitFor(() =>
      expect(
        hasRouteState(router.state.location.state, HEADING_FOCUS_STATE),
      ).toBe(false),
    );

    await user.type(getSearchBox(), "eczema");

    await waitFor(() =>
      expect(readAddress(router)).toBe(
        `${routes.HEALTH_RECORDS}?${ROUTE_SEARCH_PARAMETER.SEARCH}=eczema`,
      ),
    );
    expect(getSearchBox()).toHaveFocus();
  });

  it.each([
    ["the sign-in page's address", routes.SIGN_IN, "home-greeting"],
    ["Home", routes.HOME, "home-greeting"],
    ["a bookmark to Test results", routes.TEST_RESULTS, "test-results-title"],
  ])(
    "does not move for a patient who is already signed in and opens %s",
    async (_, path, heading) => {
      renderPortal(createPortalClient({ profile: HomerSimpson }), [path]);

      expect(await screen.findByTestId(heading)).toBeInTheDocument();
      expect(document.body).toHaveFocus();
    },
  );
});
