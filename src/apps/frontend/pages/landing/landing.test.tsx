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
import { createMemoryRouter, type InitialEntry } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import routes from "../../constants/routes";
import { AuthenticationProvider } from "../../providers";
import { ApplicationRoutes } from "../../routes";
import { routeObjects } from "../../routes/route-objects";
import { TestProviders } from "../../test-providers";
import { KEY_CODE } from "../../test-key-code";
import { showDatesInTimeZone } from "../../test-time-zone";
import { FIRST_PAGE_WAIT } from "../../test-timeouts";
import type { DemoPatient } from "../../types";
import { COPIED_STATUS_MILLISECONDS } from "./landing-content";
import { TOUR_STEP_MILLISECONDS } from "./landing-theme";
import "./landing.page";

const DEMO_PATIENTS: DemoPatient[] = [
  {
    name: "Eleanor Walsh",
    journey: "Three clinics · one active plan",
    record: "Eczema care, a care review to come, records of every kind.",
    sources: ["Oak Dermatology", "Harbor Laboratory"],
    email: "eleanor.walsh@example.com",
    password: "synthetic-password",
  },
  {
    name: "Liam Carter",
    journey: "Seen once",
    record: "One urgent care visit, for strep throat.",
    sources: ["Cedar Urgent Care"],
    email: "liam.carter@example.com",
    password: "synthetic-password",
  },
];

const mockedConfiguration = vi.hoisted(() => ({
  medplumServerAddress: "http://localhost:8103/",
  medplumProjectIdentifier: "test-project",
  isSignUpEnabled: true,
  demoPatients: [] as DemoPatient[],
}));

vi.mock("../../configuration", () => ({ configuration: mockedConfiguration }));

const renderPortal = (medplum: MockClient, path: InitialEntry = "/") => {
  const router = createMemoryRouter(routeObjects, { initialEntries: [path] });
  render(
    <TestProviders medplum={medplum}>
      <AuthenticationProvider>
        <ApplicationRoutes router={router} />
      </AuthenticationProvider>
    </TestProviders>,
  );
  return router;
};

const findDemoSignIn = () => screen.findByTestId("demo-patient-sign-in");

const renderLanding = async () => {
  const router = renderPortal(new MockClient({ profile: null }));
  await screen.findByTestId("landing", {}, FIRST_PAGE_WAIT);
  return router;
};

const allowMotion = () => {
  const matchMedia = window.matchMedia;
  vi.spyOn(window, "matchMedia").mockImplementation((query: string) =>
    Object.assign(matchMedia(query), {
      matches: query === "(prefers-reduced-motion: no-preference)",
    }),
  );
};

const MOTION_ALLOWED_QUERY = "(prefers-reduced-motion: no-preference)";

const controlMotion = (isAllowed: boolean) => {
  const motionQuery = Object.assign(new EventTarget(), {
    matches: isAllowed,
    media: MOTION_ALLOWED_QUERY,
    onchange: null,
    addListener: () => undefined,
    removeListener: () => undefined,
  });
  const matchMedia = window.matchMedia;
  vi.spyOn(window, "matchMedia").mockImplementation((query: string) =>
    query === MOTION_ALLOWED_QUERY
      ? (motionQuery as unknown as MediaQueryList)
      : matchMedia(query),
  );
  return (isNowAllowed: boolean) => {
    motionQuery.matches = isNowAllowed;
    motionQuery.dispatchEvent(new Event("change"));
  };
};

const fakeTourTimers = () =>
  vi.useFakeTimers({ toFake: ["setInterval", "clearInterval"] });

const finishTourStep = () =>
  act(() => vi.advanceTimersByTime(TOUR_STEP_MILLISECONDS));

const pressKey = (key: keyof typeof ARROW_KEYS) =>
  fireEvent.keyDown(document.activeElement ?? document.body, {
    key,
    keyCode: ARROW_KEYS[key],
  });

const ARROW_KEYS = {
  ArrowLeft: KEY_CODE.ARROW_LEFT,
  ArrowUp: KEY_CODE.ARROW_UP,
  ArrowRight: KEY_CODE.ARROW_RIGHT,
  ArrowDown: KEY_CODE.ARROW_DOWN,
} as const;

const smallScreenMatchMedia = window.matchMedia;

const matchLaptopWidth = (query: string) =>
  Object.assign(smallScreenMatchMedia(query), {
    matches: query.startsWith("(min-width:"),
  });

const controlTabListView = () => {
  const observedElements: Element[] = [];
  let reportView: (intersectionRatios: number[]) => void = () => undefined;
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      readonly root = null;
      readonly rootMargin = "";
      readonly scrollMargin = "";
      readonly thresholds = [1];
      constructor(callback: IntersectionObserverCallback) {
        reportView = (intersectionRatios) =>
          callback(
            intersectionRatios.map(
              (intersectionRatio) =>
                ({ intersectionRatio }) as IntersectionObserverEntry,
            ),
            this as unknown as IntersectionObserver,
          );
      }
      observe = (element: Element) => observedElements.push(element);
      unobserve = () => undefined;
      disconnect = () => undefined;
      takeRecords = () => [];
    },
  );
  return {
    observedElements,
    reportTabListView: (...intersectionRatios: number[]) =>
      act(() => reportView(intersectionRatios)),
  };
};

const expectTourStillOn = (pageName: string) => {
  finishTourStep();
  expect(readSelectedTab("Pages in the portal")).toHaveTextContent(pageName);
};

const fakeTimers = () =>
  vi.useFakeTimers({
    toFake: ["setTimeout", "clearTimeout"],
    shouldAdvanceTime: true,
  });

const readOutlineRules = (element: Element) =>
  Array.from(document.styleSheets)
    .flatMap((styleSheet) => Array.from(styleSheet.cssRules))
    .filter(
      (rule): rule is CSSStyleRule =>
        rule instanceof CSSStyleRule && element.matches(rule.selectorText),
    )
    .map((rule) => rule.style.outline || rule.style.outlineStyle)
    .filter(Boolean);

const readSelectedTab = (tabListName: string) =>
  within(screen.getByRole("tablist", { name: tabListName }))
    .getAllByRole("tab")
    .find((tab) => tab.getAttribute("aria-selected") === "true");

beforeEach(() => {
  window.matchMedia = matchLaptopWidth;
  mockedConfiguration.isSignUpEnabled = false;
  mockedConfiguration.demoPatients = DEMO_PATIENTS;
});

afterEach(() => {
  window.matchMedia = smallScreenMatchMedia;
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("Landing", () => {
  it("says what the portal is and who it is for before any form, with one main landmark and one top heading", async () => {
    await renderLanding();

    expect(screen.getAllByRole("main")).toHaveLength(1);
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(
      "Your health, connected",
    );
    expect(screen.getByRole("main")).toHaveTextContent(
      "One account for the records of every clinic and hospital you visit. Each record shows where it came from.",
    );
    const hero = screen.getByRole("region", {
      name: "Your health, connected",
    });
    expect(
      within(hero).getByTestId("landing-audience-patients"),
    ).toHaveTextContent("For patients");
    expect(
      within(hero).getByTestId("landing-audience-developers"),
    ).toHaveTextContent("For developers");
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
  });

  it("keeps the width limit on the box around the top heading, in the heading's font, not on the heading, which can take focus before its font arrives", async () => {
    await renderLanding();

    const heading = screen.getByTestId("landing-heading");
    expect(heading).toHaveStyle({ maxWidth: "none" });
    const { font, maxWidth } = getComputedStyle(heading.parentElement!);
    expect(maxWidth).not.toBe("none");
    expect(font).toBe(getComputedStyle(heading).font);
  });

  it("gives every section a heading", async () => {
    await renderLanding();

    for (const sectionName of [
      "Your health, connected",
      "What you find inside",
      "Try a demo patient",
      "Open source, built on Medplum",
    ]) {
      expect(
        within(screen.getByRole("region", { name: sectionName })).getByRole(
          "heading",
          { name: sectionName },
        ),
      ).toBeInTheDocument();
    }
  });

  it("calls itself no prototype, in its header or its footer, while the demo setting is on", async () => {
    await renderLanding();

    expect(screen.getByRole("banner")).not.toHaveTextContent(/prototype/i);
    expect(screen.getByRole("contentinfo")).not.toHaveTextContent(
      /prototype|synthetic|medical service|911/i,
    );
    expect(
      screen.getByRole("region", { name: "Try a demo patient" }),
    ).toHaveTextContent("Pick a journey. Every record is synthetic.");
  });

  it("keeps the footer's brand and credit at their own width, so the name stays beside its mark", async () => {
    await renderLanding();

    const footerBrand = screen.getByTestId("landing-footer-brand");
    expect(screen.getByRole("contentinfo")).toContainElement(footerBrand);
    expect(getComputedStyle(footerBrand)).toMatchObject({
      display: "flex",
      flexDirection: "column",
      alignItems: "flex-start",
    });
  });

  it("names each page a patient finds inside, one line each", async () => {
    const user = userEvent.setup();
    await renderLanding();

    const tabs = within(
      screen.getByRole("tablist", { name: "Pages in the portal" }),
    ).getAllByRole("tab");
    expect(tabs.map((tab) => tab.textContent)).toEqual([
      "Home",
      "Health profile",
      "Appointments",
      "Medications",
      "Test results",
      "Health records",
      "Care plans",
      "People & access",
    ]);

    await user.click(screen.getByRole("tab", { name: "Medications" }));

    expect(
      within(
        screen.getByRole("region", { name: "What you find inside" }),
      ).getByRole("tabpanel"),
    ).toHaveTextContent(
      "Medications. Your prescriptions, each with the clinic and the clinician that sent it.",
    );
  });

  it("moves the tour by keyboard", async () => {
    await renderLanding();

    act(() => screen.getByRole("tab", { name: "Home" }).focus());
    pressKey("ArrowDown");

    expect(readSelectedTab("Pages in the portal")).toHaveTextContent(
      "Health profile",
    );
    expect(screen.getByRole("tab", { name: "Health profile" })).toHaveFocus();
  });

  it("moves the tour to the next page on its own when motion is allowed, until the visitor points at it", async () => {
    fakeTourTimers();
    allowMotion();
    await renderLanding();

    finishTourStep();
    expect(readSelectedTab("Pages in the portal")).toHaveTextContent(
      "Health profile",
    );
    expect(
      within(screen.getByTestId("page-tour")).queryByRole("progressbar"),
    ).not.toBeInTheDocument();

    fireEvent.mouseEnter(screen.getByTestId("page-tour"));
    expectTourStillOn("Health profile");
  });

  it("moves the tour on only while its tabs are fully in view, so it never scrolls the page back to them", async () => {
    window.matchMedia = smallScreenMatchMedia;
    fakeTourTimers();
    allowMotion();
    const { observedElements, reportTabListView } = controlTabListView();
    await renderLanding();

    expect(observedElements).toEqual([
      screen.getByRole("tablist", { name: "Pages in the portal" }),
    ]);
    reportTabListView(0.5);
    expectTourStillOn("Home");

    reportTabListView(1);
    finishTourStep();
    expect(readSelectedTab("Pages in the portal")).toHaveTextContent(
      "Health profile",
    );
    expect(screen.getByTestId("tour-pause")).toHaveTextContent("Pause tour");
  });

  it("judges the tour's tabs by the newest of several reports that arrive together", async () => {
    window.matchMedia = smallScreenMatchMedia;
    fakeTourTimers();
    allowMotion();
    const { reportTabListView } = controlTabListView();
    await renderLanding();

    reportTabListView(1, 0.5);
    expectTourStillOn("Home");

    reportTabListView(0.5, 1);
    finishTourStep();
    expect(readSelectedTab("Pages in the portal")).toHaveTextContent(
      "Health profile",
    );
  });

  it("keeps the tour moving while its tabs stand in a column, however little of them is in view", async () => {
    fakeTourTimers();
    controlMotion(true);
    const { reportTabListView } = controlTabListView();
    await renderLanding();

    expect(
      screen.getByRole("tablist", { name: "Pages in the portal" }),
    ).toHaveAttribute("aria-orientation", "vertical");
    reportTabListView(0.5);
    finishTourStep();
    expect(readSelectedTab("Pages in the portal")).toHaveTextContent(
      "Health profile",
    );
  });

  it("moves the tour with the left and right arrows while its tabs sit in a row on a small screen", async () => {
    window.matchMedia = smallScreenMatchMedia;
    await renderLanding();

    expect(
      screen.getByRole("tablist", { name: "Pages in the portal" }),
    ).toHaveAttribute("aria-orientation", "horizontal");
    act(() => screen.getByRole("tab", { name: "Home" }).focus());
    pressKey("ArrowRight");
    expect(readSelectedTab("Pages in the portal")).toHaveTextContent(
      "Health profile",
    );
    expect(screen.getByRole("tab", { name: "Health profile" })).toHaveFocus();

    pressKey("ArrowLeft");
    expect(readSelectedTab("Pages in the portal")).toHaveTextContent("Home");
    expect(screen.getByRole("tab", { name: "Home" })).toHaveFocus();
  });

  it("stops the tour once the visitor moves focus into it", async () => {
    fakeTourTimers();
    allowMotion();
    await renderLanding();

    fireEvent.focus(screen.getByRole("tab", { name: "Home" }));

    expectTourStillOn("Home");
  });

  it("moves the tour on again once the pointer leaves it, but not after focus moved into it", async () => {
    fakeTourTimers();
    allowMotion();
    await renderLanding();
    const tour = screen.getByTestId("page-tour");

    fireEvent.mouseEnter(tour);
    expectTourStillOn("Home");
    expect(screen.getByTestId("tour-pause")).toHaveTextContent("Pause tour");

    fireEvent.mouseLeave(tour);
    finishTourStep();
    expect(readSelectedTab("Pages in the portal")).toHaveTextContent(
      "Health profile",
    );

    fireEvent.mouseEnter(tour);
    fireEvent.focus(screen.getByRole("tab", { name: "Health profile" }));
    fireEvent.mouseLeave(tour);
    expectTourStillOn("Health profile");
    expect(screen.getByTestId("tour-pause")).toHaveTextContent("Play tour");

    fireEvent.click(screen.getByTestId("tour-pause"));
    finishTourStep();
    expect(readSelectedTab("Pages in the portal")).toHaveTextContent(
      "Appointments",
    );
  });

  it("dates the tour's next visit two weeks ahead, in the visitor's own time, worded as Home and Appointments word it", async () => {
    const user = userEvent.setup();
    vi.useFakeTimers({ toFake: ["Date"], shouldAdvanceTime: true });
    vi.setSystemTime(new Date(2026, 11, 11, 9, 0));
    await renderLanding();

    expect(screen.getByTestId("tour-home-next-visit")).toHaveTextContent(
      "Dec 25 · 10:30 AM",
    );

    await user.click(screen.getByRole("tab", { name: "Appointments" }));

    expect(
      screen.getByTestId("tour-appointments-next-visit"),
    ).toHaveTextContent(/^December 25, 2026 · 10:30 AM \S/);
    expect(screen.getByTestId("tour-panel")).toHaveTextContent("Scheduled");
    expect(screen.getByTestId("tour-panel")).not.toHaveTextContent("Booked");
  });

  it.each([
    ["America/Chicago", "2027-01-10T10:30:00Z", "Jan 24", "Jan 10, 2027"],
    ["America/New_York", "2027-01-10T10:30:00Z", "Jan 24", "Jan 10, 2027"],
    ["Asia/Kolkata", "2027-01-10T10:30:00Z", "Jan 24", "Jan 10, 2027"],
    ["Pacific/Kiritimati", "2027-01-10T10:30:00Z", "Jan 25", "Jan 11, 2027"],
    ["Pacific/Pago_Pago", "2027-01-10T10:30:00Z", "Jan 23", "Jan 9, 2027"],
    ["America/Chicago", "2028-01-10T10:30:00Z", "Jan 24", "Jan 10, 2028"],
    ["America/Chicago", "2026-12-24T18:00:00Z", "Jan 7, 2027", "Dec 24, 2026"],
  ])(
    "draws Home for a visitor in %s at %s with the day they are on as Last received",
    async (timeZone, now, nextVisitDay, lastReceived) => {
      showDatesInTimeZone(timeZone);
      vi.useFakeTimers({ toFake: ["Date"], shouldAdvanceTime: true });
      vi.setSystemTime(new Date(now));
      await renderLanding();

      expect(screen.getByTestId("tour-home-next-visit")).toHaveTextContent(
        `${nextVisitDay} · 10:30 AM`,
      );
      expect(screen.getByTestId("tour-home-last-received")).toHaveTextContent(
        `Last received${lastReceived}`,
      );
    },
  );

  it("moves every date in the tour by the days since Eleanor's example data, and keeps the day the visitor opened it on past midnight", async () => {
    showDatesInTimeZone("America/Chicago");
    vi.useFakeTimers({ toFake: ["Date", "setInterval", "clearInterval"] });
    vi.setSystemTime(new Date(2027, 0, 10, 23, 59, 55));
    allowMotion();
    await renderLanding();
    const readTourPanel = () => screen.getByTestId("tour-panel");

    expect(screen.getByTestId("tour-home-last-received")).toHaveTextContent(
      "Last receivedJan 10, 2027",
    );

    finishTourStep();
    finishTourStep();
    expect(new Date().getDate()).toBe(11);
    expect(
      screen.getByTestId("tour-appointments-next-visit"),
    ).toHaveTextContent(/^January 24, 2027 · 10:30 AM \S/);
    expect(readTourPanel()).toHaveTextContent("Eczema visitJan 1, 2027");
    expect(readTourPanel()).toHaveTextContent("Dental checkupJun 20, 2025");

    finishTourStep();
    expect(readTourPanel()).toHaveTextContent(
      "Dr. Mira Chen · prescribed Jan 1, 2027",
    );
    expect(readTourPanel()).toHaveTextContent(
      "Dr. Ruth Alvarez · prescribed Nov 26, 2026",
    );
    expect(readTourPanel()).toHaveTextContent(
      "Dr. Mira Chen · prescribed Aug 15, 2025",
    );

    finishTourStep();
    expect(readTourPanel()).toHaveTextContent(
      "Reference range 30–100 ng/mLDec 30, 2026",
    );
    expect(readTourPanel()).toHaveTextContent(
      "Reference range 4–5.6 %Nov 26, 2026",
    );

    finishTourStep();
    expect(
      screen.getAllByTestId("tour-row").map((row) => row.textContent),
    ).toEqual([
      "EczemaCondition · Jan 1, 2027Oak Dermatology",
      "Blood pressure 118/76 mmHgMeasurement · Jan 1, 2027Oak Dermatology",
      "Seasonal allergic rhinitisCondition · Nov 26, 2026Pine Family Clinic",
      "Grass pollenAllergy · Nov 26, 2026Pine Family Clinic",
      "Body weight 68 kgMeasurement · Nov 26, 2026Pine Family Clinic",
      "Influenza vaccineImmunization · Dec 18, 2025Pine Family Clinic",
      "Skin biopsyProcedure · May 24, 2024Oak Dermatology",
      "Penicillin · unconfirmedAllergy · May 24, 2024Oak Dermatology",
    ]);

    finishTourStep();
    expect(readTourPanel()).toHaveTextContent(
      "Since Jan 1, 2027 · Oak Dermatology",
    );
    expect(readTourPanel()).toHaveTextContent("Jun 20, 2025 · Maple Dental");

    finishTourStep();
    expect(readTourPanel()).toHaveTextContent(
      "Basis: parent of a minor · ends Jun 29, 2037",
    );
  });

  it("draws Health profile with what the page shows: current treatment, medications and allergies", async () => {
    const user = userEvent.setup();
    await renderLanding();

    await user.click(screen.getByRole("tab", { name: "Health profile" }));

    const drawing = screen.getByTestId("tour-health-profile");
    expect(drawing).toHaveTextContent("Current treatment1 ongoing plan");
    expect(drawing).toHaveTextContent("Medications2 active prescriptions");
    expect(drawing).toHaveTextContent(
      "AllergiesPenicillin Verification unconfirmedGrass pollen",
    );
    expect(drawing).not.toHaveTextContent("Measurements");
  });

  it("keeps the tour still when the visitor prefers reduced motion", async () => {
    fakeTourTimers();
    await renderLanding();

    expectTourStillOn("Home");
  });

  it("moves between demo patients with the arrow keys, wrapping at either end", async () => {
    await renderLanding();
    const eleanorTab = screen.getByRole("tab", { name: /Eleanor Walsh/ });

    act(() => eleanorTab.focus());
    pressKey("ArrowDown");
    expect(screen.getByRole("tab", { name: /Liam Carter/ })).toHaveFocus();
    expect(readSelectedTab("Demo patients")).toHaveTextContent("Liam Carter");
    expect(screen.getByTestId("demo-patient-email")).toHaveTextContent(
      "liam.carter@example.com",
    );

    pressKey("ArrowDown");
    expect(eleanorTab).toHaveFocus();
    pressKey("ArrowUp");
    expect(readSelectedTab("Demo patients")).toHaveTextContent("Liam Carter");
    expect(
      screen
        .getAllByRole("tab", { selected: false })
        .map((tab) => tab.tabIndex),
    ).not.toContain(0);
  });

  it("lists every demo patient with their journey and email", async () => {
    await renderLanding();

    const tabs = within(
      screen.getByRole("tablist", { name: "Demo patients" }),
    ).getAllByRole("tab");
    expect(tabs).toHaveLength(DEMO_PATIENTS.length);
    DEMO_PATIENTS.forEach((patient, index) => {
      expect(tabs[index]).toHaveTextContent(patient.name);
      expect(tabs[index]).toHaveTextContent(patient.journey);
      expect(tabs[index]).toHaveTextContent(patient.email);
    });
  });

  it("shows the chosen demo patient's record, and their email and password as plain text that nothing hides from screen readers", async () => {
    const user = userEvent.setup();
    await renderLanding();

    await user.click(screen.getByRole("tab", { name: /Liam Carter/ }));

    const panel = screen.getByTestId("demo-patient-panel");
    expect(within(panel).getByRole("heading", { level: 3 })).toHaveTextContent(
      "Liam Carter",
    );
    expect(panel).toHaveTextContent("One urgent care visit, for strep throat.");
    const email = within(panel).getByTestId("demo-patient-email");
    const password = within(panel).getByTestId("demo-patient-password");
    expect(email).toHaveTextContent("liam.carter@example.com");
    expect(password).toHaveTextContent("synthetic-password");
    expect(email.tagName).toBe("CODE");
    expect(email.closest("[aria-hidden=true]")).toBeNull();
    expect(password.closest("[aria-hidden=true]")).toBeNull();
    expect(panel).toHaveTextContent(
      "Every demo patient uses the same password.",
    );
  });

  it("leaves out the shared password line when there is only one demo patient", async () => {
    mockedConfiguration.demoPatients = [DEMO_PATIENTS[0]];
    await renderLanding();

    expect(screen.getByTestId("demo-patient-panel")).not.toHaveTextContent(
      "Every demo patient uses the same password.",
    );
  });

  it("leaves out the shared password line when demo patients have different passwords", async () => {
    mockedConfiguration.demoPatients = [
      DEMO_PATIENTS[0],
      { ...DEMO_PATIENTS[1], password: "another-synthetic-password" },
    ];
    await renderLanding();

    expect(screen.getByTestId("demo-patient-panel")).not.toHaveTextContent(
      "Every demo patient uses the same password.",
    );
  });

  it("signs in as the chosen demo patient with one click and lands on Home", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: null });
    const startLogin = vi
      .spyOn(medplum, "startLogin")
      .mockResolvedValue({ login: "synthetic-login", code: "synthetic-code" });
    vi.spyOn(medplum, "processCode").mockImplementation(async () => {
      medplum.mock.setProfile(HomerSimpson);
      return HomerSimpson;
    });
    const router = renderPortal(medplum);

    await user.click(await screen.findByRole("tab", { name: /Liam Carter/ }));
    await user.click(screen.getByTestId("demo-patient-sign-in"));

    expect(await screen.findByTestId("home-greeting")).toBeInTheDocument();
    expect(router.state.location.pathname).toBe(routes.HOME);
    expect(startLogin).toHaveBeenCalledWith(
      expect.objectContaining({
        email: "liam.carter@example.com",
        password: "synthetic-password",
      }),
    );
  });

  it("opens Home at its top after a demo sign-in from further down the first page", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: null });
    vi.spyOn(medplum, "startLogin").mockResolvedValue({
      login: "synthetic-login",
      code: "synthetic-code",
    });
    vi.spyOn(medplum, "processCode").mockImplementation(async () => {
      medplum.mock.setProfile(HomerSimpson);
      return HomerSimpson;
    });
    const scrollTo = vi.spyOn(window, "scrollTo");
    renderPortal(medplum);

    await user.click(await findDemoSignIn());

    expect(await screen.findByTestId("home-greeting")).toBeInTheDocument();
    expect(scrollTo).toHaveBeenCalledExactlyOnceWith(0, 0);
  });

  it("opens the first page at its top, at the portal's address, after signing in from the demo patients' section and signing out on Home", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: null });
    vi.spyOn(medplum, "startLogin").mockResolvedValue({
      login: "synthetic-login",
      code: "synthetic-code",
    });
    vi.spyOn(medplum, "processCode").mockImplementation(async () => {
      medplum.mock.setProfile(HomerSimpson);
      return HomerSimpson;
    });
    vi.spyOn(medplum, "signOut").mockImplementation(async () => {
      medplum.mock.setProfile(undefined);
    });
    const router = renderPortal(medplum, "/#demo");
    await user.click(await findDemoSignIn());
    expect(await screen.findByTestId("home-greeting")).toBeInTheDocument();
    expect(router.state.location.hash).toBe("");
    const scrollIntoView = vi.spyOn(Element.prototype, "scrollIntoView");
    const scrollTo = vi.spyOn(window, "scrollTo").mockClear();

    await user.click(screen.getByTestId("sign-out"));

    expect(
      await screen.findByTestId("landing", {}, FIRST_PAGE_WAIT),
    ).toBeInTheDocument();
    expect(router.state.location.pathname).toBe(routes.HOME);
    expect(router.state.location.hash).toBe("");
    expect(scrollTo).toHaveBeenCalledExactlyOnceWith(0, 0);
    expect(scrollIntoView).not.toHaveBeenCalled();
  });

  it("says why a demo sign-in failed and stays on the first page", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: null });
    vi.spyOn(medplum, "startLogin").mockRejectedValue(
      new Error("Email or password is invalid"),
    );
    renderPortal(medplum);

    await user.click(await screen.findByTestId("demo-patient-sign-in"));

    expect(
      await screen.findByTestId("demo-patient-sign-in-error"),
    ).toHaveAttribute("role", "alert");
    expect(screen.getByTestId("landing")).toBeInTheDocument();
  });

  it("copies a demo patient's email and says it did", async () => {
    const user = userEvent.setup();
    const writeText = vi.spyOn(navigator.clipboard, "writeText");
    await renderLanding();

    await user.click(screen.getByTestId("demo-patient-email-copy"));

    expect(writeText).toHaveBeenCalledWith("eleanor.walsh@example.com");
    expect(screen.getByTestId("demo-patient-email-copy")).toHaveTextContent(
      "Copied",
    );
    expect(screen.getAllByRole("status")[0]).toHaveTextContent("Copied");
  });

  it("keeps each credential's copy button and its status inside the value they belong to", async () => {
    await renderLanding();

    const credentials = screen.getByTestId("demo-patient-credentials");
    expect(
      [...credentials.children].map((credential) =>
        [...credential.children].map((part) => part.tagName),
      ),
    ).toEqual([
      ["DT", "DD"],
      ["DT", "DD"],
    ]);
    for (const testIdentifier of [
      "demo-patient-email",
      "demo-patient-password",
    ]) {
      const value = screen.getByTestId(testIdentifier).closest("dd");
      expect(value).toContainElement(
        screen.getByTestId(`${testIdentifier}-copy`),
      );
      expect(value?.querySelector('[role="status"]')).toBeInTheDocument();
    }
  });

  it("says to select the text when the browser refuses to copy it", async () => {
    const user = userEvent.setup();
    vi.spyOn(navigator.clipboard, "writeText").mockRejectedValue(
      new Error("Clipboard blocked"),
    );
    await renderLanding();

    await user.click(screen.getByTestId("demo-patient-password-copy"));

    const copyError = await screen.findByTestId(
      "demo-patient-password-copy-error",
    );
    expect(copyError).toHaveTextContent(
      "Could not copy. Select the text to copy it.",
    );
    expect(
      screen.getByTestId("demo-patient-password").closest("dd"),
    ).toContainElement(copyError);
    expect(screen.getByTestId("demo-patient-password-copy")).toHaveTextContent(
      "Copy",
    );
  });

  it("shows no demo patient, and no way to one, when the demo setting is off", async () => {
    mockedConfiguration.demoPatients = [];
    await renderLanding();

    expect(
      screen.queryByRole("tablist", { name: "Demo patients" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("region", { name: "Try a demo patient" }),
    ).not.toBeInTheDocument();
    expect(screen.queryByTestId("try-demo-patient")).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("landing-header-demo-patients"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("landing-synthetic-demo-data"),
    ).not.toBeInTheDocument();
    expect(screen.getByRole("contentinfo")).not.toHaveTextContent(/synthetic/i);
    expect(screen.getByTestId("landing")).not.toHaveTextContent(/example\.com/);
  });

  it.each([
    { setting: "on", demoPatients: DEMO_PATIENTS },
    { setting: "off", demoPatients: [] },
  ])(
    "credits Better in the footer, opening its site in a new tab, while the demo setting is $setting",
    async ({ demoPatients }) => {
      mockedConfiguration.demoPatients = demoPatients;
      await renderLanding();

      const credit = screen.getByTestId("landing-built-by-better");
      const betterLink = screen.getByTestId("landing-better-link");
      expect(screen.getByRole("contentinfo")).toContainElement(credit);
      expect(credit).toContainElement(betterLink);
      expect(credit).toHaveTextContent(/^Built by Better/);
      expect(betterLink.tagName).toBe("A");
      expect(betterLink).toHaveAccessibleName("Better, opens in a new tab");
      expect(betterLink).toHaveAttribute("href", "https://btr.group");
      expect(betterLink).toHaveAttribute("target", "_blank");
      expect(betterLink).toHaveAttribute("rel", "noopener noreferrer");
    },
  );

  it.each(["demo", "inside", "developers"])(
    "brings a visitor who opens the address of the %s section to that section",
    async (sectionIdentifier) => {
      const scrollIntoView = vi.spyOn(Element.prototype, "scrollIntoView");
      const router = renderPortal(
        new MockClient({ profile: null }),
        `/#${sectionIdentifier}`,
      );
      await screen.findByTestId("landing", {}, FIRST_PAGE_WAIT);

      await waitFor(() =>
        expect(scrollIntoView.mock.contexts).toContain(
          document.getElementById(sectionIdentifier),
        ),
      );
      expect(router.state.location.hash).toBe(`#${sectionIdentifier}`);
    },
  );

  it("leaves a visitor at the top of the first page when its address names no section", async () => {
    const scrollIntoView = vi.spyOn(Element.prototype, "scrollIntoView");
    await renderLanding();

    expect(scrollIntoView).not.toHaveBeenCalled();
  });

  it("takes a visitor to the demo patients from the first screen", async () => {
    await renderLanding();

    expect(screen.getByTestId("try-demo-patient")).toHaveAttribute(
      "href",
      "#demo",
    );
    expect(screen.getByTestId("landing-header-demo-patients")).toHaveAttribute(
      "href",
      "#demo",
    );
    expect(screen.getByTestId("demo-patients")).toHaveAttribute("id", "demo");
  });

  it("offers Create account only when sign-up is on", async () => {
    const user = userEvent.setup();
    mockedConfiguration.isSignUpEnabled = true;
    const router = await renderLanding();

    await user.click(screen.getByTestId("landing-create-account"));

    expect(router.state.location.pathname).toBe(routes.SIGN_UP);
  });

  it("offers no Create account when sign-up is off", async () => {
    await renderLanding();

    expect(
      screen.queryByTestId("landing-create-account"),
    ).not.toBeInTheDocument();
    expect(screen.getByTestId("landing")).not.toHaveTextContent(
      "Create account",
    );
  });

  it.each(["landing-sign-in", "landing-header-sign-in"])(
    "takes a visitor to sign in from %s",
    async (testIdentifier) => {
      const user = userEvent.setup();
      const router = await renderLanding();

      await user.click(screen.getByTestId(testIdentifier));
      expect(await screen.findByTestId("email")).toBeInTheDocument();
      expect(router.state.location.pathname).toBe(routes.SIGN_IN);
    },
  );

  it("takes a visitor from the tour's Book appointment to sign in", async () => {
    const user = userEvent.setup();
    const router = await renderLanding();

    await user.click(screen.getByRole("tab", { name: "Appointments" }));
    await user.click(screen.getByTestId("tour-book-appointment"));

    expect(await screen.findByTestId("email")).toBeInTheDocument();
    expect(router.state.location.pathname).toBe(routes.SIGN_IN);
  });

  it("links the open-source facts for developers", async () => {
    await renderLanding();

    const developers = screen.getByRole("region", {
      name: "Open source, built on Medplum",
    });
    expect(developers).toHaveTextContent("Apache License 2.0");
    expect(
      within(developers).getByRole("link", { name: "The code" }),
    ).toHaveAttribute(
      "href",
      "https://github.com/jalantechnologies/medplum-patient-portal",
    );
    expect(
      within(developers).getByRole("link", { name: "The README's steps" }),
    ).toHaveAttribute(
      "href",
      "https://github.com/jalantechnologies/medplum-patient-portal#getting-started",
    );
  });

  it.each([routes.HOME, routes.MEDICATIONS])(
    "calls %s no prototype while the demo setting is on",
    async (path) => {
      renderPortal(new MockClient({ profile: HomerSimpson }), path);

      expect(await screen.findByTestId("sidebar")).toBeInTheDocument();
      const banner = screen.getByRole("banner");
      expect(banner).toHaveTextContent("Patient portal");
      expect(banner).not.toHaveTextContent(/prototype|synthetic/i);
    },
  );

  it("goes back to the first page from the sign-in page", async () => {
    const user = userEvent.setup();
    renderPortal(new MockClient({ profile: null }), routes.SIGN_IN);

    const backLink = await screen.findByTestId("sign-in-back");
    expect(backLink).toHaveAccessibleName("Back to the first page");
    await user.click(backLink);

    expect(
      await screen.findByTestId("landing", {}, FIRST_PAGE_WAIT),
    ).toBeInTheDocument();
  });

  it.each([routes.SIGN_UP])(
    "names the portal on %s and links back to the first page",
    async (path) => {
      const user = userEvent.setup();
      mockedConfiguration.isSignUpEnabled = true;
      renderPortal(new MockClient({ profile: null }), path);

      const brand = await screen.findByTestId("authentication-brand");
      expect(brand).toHaveTextContent("Patient portal");
      expect(brand).toHaveAccessibleName("Patient portal, first page");

      await user.click(brand);

      expect(
        await screen.findByTestId("landing", {}, FIRST_PAGE_WAIT),
      ).toBeInTheDocument();
    },
  );

  it("sends a signed-in patient who opens the portal's address straight to Home", async () => {
    renderPortal(new MockClient({ profile: HomerSimpson }));

    expect(await screen.findByTestId("home-greeting")).toBeInTheDocument();
    expect(screen.queryByTestId("landing")).not.toBeInTheDocument();
  });

  it("clears an earlier sign-in error once the visitor tries again", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: null });
    vi.spyOn(medplum, "startLogin")
      .mockRejectedValueOnce(new Error("Email or password is invalid"))
      .mockReturnValueOnce(new Promise(() => undefined));
    renderPortal(medplum);

    await user.click(await findDemoSignIn());
    expect(
      await screen.findByTestId("demo-patient-sign-in-error"),
    ).toBeInTheDocument();
    await user.click(screen.getByTestId("demo-patient-sign-in"));

    expect(
      screen.queryByTestId("demo-patient-sign-in-error"),
    ).not.toBeInTheDocument();
  });

  it("ignores Sign in as while the sign-in runs, and keeps it focusable", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: null });
    const startLogin = vi
      .spyOn(medplum, "startLogin")
      .mockReturnValue(new Promise(() => undefined));
    renderPortal(medplum);

    await user.click(await findDemoSignIn());
    await user.click(screen.getByTestId("demo-patient-sign-in"));

    const signInButton = screen.getByTestId("demo-patient-sign-in");
    expect(signInButton).toHaveAttribute("aria-disabled", "true");
    expect(signInButton).toHaveAttribute("aria-busy", "true");
    expect(signInButton).toHaveAccessibleName("Sign in as Eleanor");
    expect(signInButton).toBeEnabled();
    expect(signInButton).toHaveFocus();
    expect(startLogin).toHaveBeenCalledTimes(1);
  });

  it("keeps focus on Sign in as when the sign-in fails, beside its message", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: null });
    vi.spyOn(medplum, "startLogin").mockRejectedValue(
      new Error("Email or password is invalid"),
    );
    renderPortal(medplum);

    await user.click(await findDemoSignIn());

    expect(
      await screen.findByTestId("demo-patient-sign-in-error"),
    ).toBeVisible();
    expect(screen.getByTestId("demo-patient-sign-in")).toHaveFocus();
  });

  it("drops a sign-in error once the visitor chooses another demo patient", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: null });
    vi.spyOn(medplum, "startLogin").mockRejectedValue(
      new Error("Email or password is invalid"),
    );
    renderPortal(medplum);

    await user.click(await findDemoSignIn());
    expect(
      await screen.findByTestId("demo-patient-sign-in-error"),
    ).toBeInTheDocument();
    await user.click(screen.getByRole("tab", { name: /Liam Carter/ }));

    expect(
      screen.queryByTestId("demo-patient-sign-in-error"),
    ).not.toBeInTheDocument();
  });

  it("goes back to Copy a moment after copying", async () => {
    fakeTimers();
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    vi.spyOn(navigator.clipboard, "writeText").mockResolvedValue();
    await renderLanding();

    await user.click(screen.getByTestId("demo-patient-email-copy"));
    expect(screen.getByTestId("demo-patient-email-copy")).toHaveTextContent(
      "Copied",
    );
    await act(async () => undefined);
    act(() => vi.advanceTimersByTime(COPIED_STATUS_MILLISECONDS));

    expect(screen.getByTestId("demo-patient-email-copy")).toHaveTextContent(
      /^Copy$/,
    );
    expect(screen.getAllByRole("status")[0]).toBeEmptyDOMElement();
  });

  it.each(["Pages in the portal", "Demo patients"])(
    "keeps the page from scrolling when the arrow keys move between %s",
    async (tabListName) => {
      await renderLanding();
      const [firstTab] = within(
        screen.getByRole("tablist", { name: tabListName }),
      ).getAllByRole("tab");

      act(() => firstTab.focus());

      expect(pressKey("ArrowDown")).toBe(false);
    },
  );

  it("jumps to the first and last page of the tour with Home and End", async () => {
    const user = userEvent.setup();
    await renderLanding();

    act(() => screen.getByRole("tab", { name: "Health profile" }).focus());
    await user.keyboard("{End}");
    expect(screen.getByRole("tab", { name: "People & access" })).toHaveFocus();
    expect(readSelectedTab("Pages in the portal")).toHaveTextContent(
      "People & access",
    );

    await user.keyboard("{Home}");
    expect(screen.getByRole("tab", { name: "Home" })).toHaveFocus();
    expect(readSelectedTab("Pages in the portal")).toHaveTextContent("Home");
  });

  it("jumps to the first and last demo patient with Home and End", async () => {
    const user = userEvent.setup();
    await renderLanding();

    act(() => screen.getByRole("tab", { name: /Eleanor Walsh/ }).focus());
    await user.keyboard("{End}");
    expect(screen.getByRole("tab", { name: /Liam Carter/ })).toHaveFocus();
    expect(readSelectedTab("Demo patients")).toHaveTextContent("Liam Carter");

    await user.keyboard("{Home}");
    expect(screen.getByRole("tab", { name: /Eleanor Walsh/ })).toHaveFocus();
    expect(readSelectedTab("Demo patients")).toHaveTextContent("Eleanor Walsh");
  });

  it("lets a keyboard reach the tour's page after its tabs, on a part that shows its focus", async () => {
    const user = userEvent.setup();
    await renderLanding();

    screen.getByRole("tab", { name: /Home/ }).focus();
    await user.tab();

    const stage = screen.getByTestId("tour-stage");
    expect(stage).toHaveFocus();
    expect(screen.getByTestId("tour-panel")).toContainElement(stage);
    expect(readOutlineRules(stage)).toEqual([]);
  });

  it("pauses and plays the tour from its button", async () => {
    fakeTourTimers();
    allowMotion();
    await renderLanding();

    fireEvent.click(screen.getByTestId("tour-pause"));
    expect(screen.getByTestId("tour-pause")).toHaveTextContent("Play tour");
    expectTourStillOn("Home");

    fireEvent.click(screen.getByTestId("tour-pause"));
    expect(screen.getByTestId("tour-pause")).toHaveTextContent("Pause tour");
    finishTourStep();
    expect(readSelectedTab("Pages in the portal")).toHaveTextContent(
      "Health profile",
    );
  });

  it("puts the pause button before the tour, so it is reached before the changing page", async () => {
    allowMotion();
    await renderLanding();

    expect(
      screen
        .getByTestId("tour-pause")
        .compareDocumentPosition(screen.getByTestId("page-tour")),
    ).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
  });

  it("offers a keyboard a link past the header to the main content, shown once it has focus", async () => {
    const user = userEvent.setup();
    await renderLanding();
    const skipLink = screen.getByTestId("landing-skip-to-content");

    expect(skipLink).toHaveTextContent("Skip to content");
    expect(skipLink).toHaveAttribute("href", "#main");
    expect(screen.getByRole("main")).toHaveAttribute("id", "main");
    expect(skipLink.parentElement).toHaveClass("visually-hidden");

    await user.tab();
    expect(skipLink).toHaveFocus();
    expect(skipLink.parentElement).not.toHaveClass("visually-hidden");

    await user.tab();
    expect(skipLink.parentElement).toHaveClass("visually-hidden");
  });

  it("offers no pause button when the tour cannot move on its own", async () => {
    await renderLanding();

    expect(screen.queryByTestId("tour-pause")).not.toBeInTheDocument();
  });

  it("stops the tour when the visitor turns on reduced motion while the page is open", async () => {
    fakeTourTimers();
    const setMotionAllowed = controlMotion(true);
    await renderLanding();

    finishTourStep();
    expect(readSelectedTab("Pages in the portal")).toHaveTextContent(
      "Health profile",
    );
    act(() => setMotionAllowed(false));

    expectTourStillOn("Health profile");
    expect(screen.queryByTestId("tour-pause")).not.toBeInTheDocument();
  });

  it("starts the tour when the visitor turns off reduced motion while the page is open", async () => {
    fakeTourTimers();
    const setMotionAllowed = controlMotion(false);
    await renderLanding();

    act(() => setMotionAllowed(true));
    finishTourStep();

    expect(readSelectedTab("Pages in the portal")).toHaveTextContent(
      "Health profile",
    );
  });

  it("names the chosen demo patient's clinics in the drawing on a wider screen, where they fit", async () => {
    await renderLanding();

    expect(
      screen
        .getAllByTestId("demo-patient-network-source")
        .map((name) => name.textContent),
    ).toEqual(["Oak Dermatology", "Harbor Laboratory"]);
    expect(
      screen.queryByTestId("demo-patient-sources"),
    ).not.toBeInTheDocument();
  });

  it("lists the chosen demo patient's clinics below the drawing on a phone, where their names would not fit in it", async () => {
    const user = userEvent.setup();
    window.matchMedia = smallScreenMatchMedia;
    await renderLanding();

    expect(
      screen.queryByTestId("demo-patient-network-source"),
    ).not.toBeInTheDocument();
    expect(
      within(screen.getByTestId("demo-patient-sources"))
        .getAllByRole("listitem")
        .map((item) => item.textContent),
    ).toEqual(["Oak Dermatology", "Harbor Laboratory"]);

    await user.click(screen.getByRole("tab", { name: /Liam Carter/ }));

    expect(
      within(screen.getByTestId("demo-patient-sources"))
        .getAllByRole("listitem")
        .map((item) => item.textContent),
    ).toEqual(["Cedar Urgent Care"]);
  });

  it("draws the chosen demo patient's initials, and keeps the initials in the list from screen readers", async () => {
    const user = userEvent.setup();
    await renderLanding();

    expect(screen.getByTestId("demo-patient-initials")).toHaveTextContent("EW");
    await user.click(screen.getByRole("tab", { name: /Liam Carter/ }));

    expect(screen.getByTestId("demo-patient-initials")).toHaveTextContent("LC");
    expect(
      screen.getByRole("tab", { name: /Liam Carter/ }),
    ).not.toHaveAccessibleName(/^LC/);
  });
});
