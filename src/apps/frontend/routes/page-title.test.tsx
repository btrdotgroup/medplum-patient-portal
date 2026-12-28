import type { WithId } from "@medplum/core";
import type { Patient } from "@medplum/fhirtypes";
import { HomerSimpson, MockClient } from "@medplum/mock";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  createMemoryRouter,
  type InitialEntry,
  type RouteObject,
} from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";

import startingPage from "../../../../index.html?raw";
import { ApplicationErrorBoundary } from "../components";
import { APPOINTMENT_STATUS, RESOURCE_TYPE } from "../constants/fhir";
import routes, {
  APPOINTMENTS_TAB,
  ROUTE_SEARCH_PARAMETER,
} from "../constants/routes";
import "../pages/landing/landing.page";
import { AuthenticationProvider } from "../providers";
import {
  answerPatientPage,
  createAppointment,
  DAY_IN_MILLISECONDS,
  interceptSearches,
} from "../test-medplum";
import { answerPosts, buildLinkPath } from "../test-password-reset";
import { TestProviders } from "../test-providers";
import {
  createPatientWithUnreadableName,
  createPrescriptionThatCannotBeDrawn,
  silenceExpectedRenderError,
  UNREADABLE_NAME_FAILURE,
  UNREADABLE_PRESCRIPTION_FAILURE,
} from "../test-render-error";
import { FIRST_PAGE_WAIT } from "../test-timeouts";
import { ApplicationRoutes } from "./index";
import { routeObjects } from "./route-objects";

const PORTAL_NAME = "Patient portal";
const ANY_OTHER_PATH = "*";

const VISITOR_PAGES = [
  { path: routes.HOME, name: "Your health, connected" },
  { path: routes.SIGN_IN, name: "Sign in" },
  { path: routes.SIGN_UP, name: "Create your account" },
  { path: routes.FORGOT_PASSWORD, name: "Reset your password" },
  { path: routes.RESET_PASSWORD, name: "Open the link in your email" },
];

const NAVIGATION_PAGES = [
  { path: routes.HEALTH_PROFILE, name: "Health profile" },
  { path: routes.APPOINTMENTS, name: "Appointments" },
  { path: routes.MEDICATIONS, name: "Medications" },
  { path: routes.TEST_RESULTS, name: "Test results" },
  { path: routes.HEALTH_RECORDS, name: "Health records" },
  { path: routes.CARE_PLANS, name: "Care plans & referrals" },
  { path: routes.PEOPLE_AND_ACCESS, name: "People & access" },
  { path: routes.HOME, name: "Home" },
];

const PATIENT_PAGES = [
  ...NAVIGATION_PAGES,
  { path: routes.BOOK_APPOINTMENT, name: "Book an appointment" },
  { path: ANY_OTHER_PATH, name: "Page not found" },
];

const theo: WithId<Patient> = {
  resourceType: RESOURCE_TYPE.PATIENT,
  id: "synthetic-theo",
  name: [{ given: ["Theo"], family: "Synthetic" }],
};

const renderPortal = (medplum: MockClient, path: InitialEntry) => {
  const router = createMemoryRouter(routeObjects, { initialEntries: [path] });
  render(
    <TestProviders medplum={medplum}>
      <ApplicationErrorBoundary>
        <AuthenticationProvider>
          <ApplicationRoutes router={router} />
        </AuthenticationProvider>
      </ApplicationErrorBoundary>
    </TestProviders>,
  );
};

const renderVisitor = (path: InitialEntry) =>
  renderPortal(new MockClient({ profile: null }), path);

const renderSignedIn = async (
  path: InitialEntry,
  medplum = new MockClient({ profile: HomerSimpson }),
) => {
  renderPortal(medplum, path);
  await screen.findByTestId("sign-out");
};

const listPaths = (routeList: RouteObject[]): string[] =>
  routeList.flatMap(({ children = [], path }) => [
    ...(path === undefined ? [] : [path]),
    ...listPaths(children),
  ]);

const expectTitle = (name: string) =>
  waitFor(
    () => expect(document.title).toBe(`${name} - ${PORTAL_NAME}`),
    FIRST_PAGE_WAIT,
  );

const getNavigationLink = (path: string) => {
  const [link] = within(screen.getByTestId("sidebar"))
    .getAllByTestId("navigation-link")
    .filter((element) => element.getAttribute("href") === path);
  return link;
};

describe("The title of the browser's tab", () => {
  beforeEach(() => {
    document.title = "";
  });

  it("is checked below for every route of the portal, each with a name of its own", () => {
    const pages = [...VISITOR_PAGES, ...PATIENT_PAGES];

    expect(new Set(listPaths(routeObjects))).toEqual(
      new Set(pages.map(({ path }) => path)),
    );
    expect(new Set(pages.map(({ name }) => name)).size).toBe(pages.length);
  });

  it.each(VISITOR_PAGES)(
    "is $name for a visitor at $path",
    async ({ name, path }) => {
      renderVisitor(path);

      await expectTitle(name);
    },
  );

  it.each(PATIENT_PAGES)(
    "is $name for a signed-in patient at $path",
    async ({ name, path }) => {
      await renderSignedIn(path === ANY_OTHER_PATH ? "/no-such-page" : path);

      await expectTitle(name);
    },
  );

  it("follows the patient from page to page through the navigation", async () => {
    const user = userEvent.setup();
    await renderSignedIn(routes.HOME);
    await expectTitle("Home");

    for (const { name, path } of NAVIGATION_PAGES) {
      await user.click(getNavigationLink(path));
      await expectTitle(name);
    }
  });

  it("names no patient and no visit when a visit's details are open", async () => {
    const medplum = new MockClient({ profile: HomerSimpson });
    const visit = await createAppointment(
      medplum,
      APPOINTMENT_STATUS.BOOKED,
      new Date(Date.now() + DAY_IN_MILLISECONDS),
    );

    await renderSignedIn(
      `${routes.APPOINTMENTS}?${ROUTE_SEARCH_PARAMETER.TAB}=${APPOINTMENTS_TAB.UPCOMING.key}&${ROUTE_SEARCH_PARAMETER.VISIT}=${visit.id}`,
      medplum,
    );

    expect(await screen.findByTestId("appointment-dialog")).toBeInTheDocument();
    await expectTitle("Appointments");
  });

  it.each([
    { path: routes.HOME, name: "Home", owner: "home-record-owner" },
    {
      path: routes.MEDICATIONS,
      name: "Medications",
      owner: "medications-record-owner",
    },
  ])(
    "stays $name when the patient opens a family member's record",
    async ({ name, owner, path }) => {
      const user = userEvent.setup();
      const medplum = new MockClient({ profile: HomerSimpson });
      interceptSearches(medplum, async (search, resourceType, query) =>
        resourceType === RESOURCE_TYPE.PATIENT
          ? answerPatientPage(medplum, query, [theo], 1)
          : search(),
      );
      await renderSignedIn(path, medplum);

      await user.click(screen.getByTestId("patient-switcher"));
      await user.click(await screen.findByTestId(`patient-option-${theo.id}`));

      await waitFor(() =>
        expect(screen.getByTestId(owner)).toHaveTextContent("Theo Synthetic"),
      );
      await expectTitle(name);
    },
  );

  it("changes with the step of a password reset", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: null });
    answerPosts(medplum);
    renderPortal(medplum, routes.FORGOT_PASSWORD);

    await user.type(await screen.findByTestId("email"), "riley@example.com");
    await user.click(screen.getByTestId("send-link"));

    await expectTitle("Check your email");
  });

  it("is the heading's words, and nothing from the link, where a new password is chosen", async () => {
    renderVisitor(buildLinkPath());

    await expectTitle("Choose a new password");
  });

  it("goes to the page that replaces the portal when the patient signs out", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    vi.spyOn(medplum, "signOut").mockImplementation(async () => {
      medplum.mock.setProfile(undefined);
    });
    await renderSignedIn(routes.MEDICATIONS, medplum);

    await user.click(screen.getByTestId("sign-out"));

    await expectTitle("Sign in");
  });

  it("says that something went wrong while a page that failed is on screen, and names the next page", async () => {
    silenceExpectedRenderError(UNREADABLE_PRESCRIPTION_FAILURE);
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    await createPrescriptionThatCannotBeDrawn(medplum);
    await renderSignedIn(routes.MEDICATIONS, medplum);
    await screen.findByTestId("page-error");
    await expectTitle("Something went wrong");

    await user.click(getNavigationLink(routes.TEST_RESULTS));

    await expectTitle("Test results");
  });

  it("says that something went wrong when the app around the page fails", async () => {
    silenceExpectedRenderError(UNREADABLE_NAME_FAILURE);
    const { patient } = createPatientWithUnreadableName();

    renderPortal(new MockClient({ profile: patient }), routes.HOME);

    await screen.findByTestId("application-error");
    await expectTitle("Something went wrong");
  });

  it("is the portal's name alone while the session is restored, whatever it was before", async () => {
    document.title = `Home - ${PORTAL_NAME}`;
    const medplum = new MockClient({ profile: HomerSimpson });
    vi.spyOn(medplum, "isLoading").mockReturnValue(true);
    vi.spyOn(medplum, "getProfileAsync").mockReturnValue(
      new Promise(() => undefined),
    );

    renderPortal(medplum, routes.HOME);

    expect(await screen.findByTestId("session-loading")).toBeInTheDocument();
    expect(document.title).toBe(PORTAL_NAME);
  });

  it("is the portal's name alone before the portal starts", () => {
    expect(startingPage).toContain(`<title>${PORTAL_NAME}</title>`);
  });
});
