import {
  badRequest,
  createReference,
  forbidden,
  getReferenceString,
  getStatus,
  OperationOutcomeError,
  Operator,
  parseSearchRequest,
} from "@medplum/core";
import type {
  Appointment,
  Bundle,
  CarePlan,
  Condition,
  HumanName,
  List,
  MedicationRequest,
  Resource,
} from "@medplum/fhirtypes";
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
import { MemoryRouter } from "react-router";
import { beforeAll, describe, expect, it, vi } from "vitest";

import constant from "../../constants";
import { DATE_FORMAT } from "../../constants/date-format";
import {
  ALLERGY_INTOLERANCE_CLINICAL_STATUS,
  APPOINTMENT_PARTICIPANT_STATUS,
  APPOINTMENT_STATUS,
  CARE_PLAN_INTENT,
  CARE_PLAN_STATUS,
  CARE_TEAM_STATUS,
  CODE_SYSTEM,
  CONDITION_CLINICAL_STATUS,
  DIAGNOSTIC_REPORT_STATUS,
  FAMILY_MEMBER_HISTORY_STATUS,
  GOAL_LIFECYCLE_STATUS,
  HUMAN_NAME_USE,
  IMMUNIZATION_STATUS,
  LIST_MODE,
  LIST_STATUS,
  MEDICATION_REQUEST_INTENT,
  MEDICATION_REQUEST_STATUS,
  OBSERVATION_STATUS,
  PATIENT_RECORD_SEARCHES,
  PROCEDURE_STATUS,
  RESOURCE_TYPE,
  SEARCH_PARAMETER,
  SEARCH_TOTAL,
  SEARCH_VALUE_SEPARATOR,
  SERVICE_REQUEST_INTENT,
  SERVICE_REQUEST_STATUS,
} from "../../constants/fhir";
import routes, {
  APPOINTMENTS_TAB,
  CARE_PLANS_TAB,
  ROUTE_SEARCH_PARAMETER,
} from "../../constants/routes";
import { STATUS_CHANGE_DELAY_MILLISECONDS } from "../../hooks/settled-status.hook";
import {
  AppointmentProvider,
  BookingAccessProvider,
  CarePlanProvider,
  PatientProvider,
  RecordSourceProvider,
} from "../../providers";
import {
  CARE_PLAN_COUNT_CASES,
  createCarePlans,
} from "../../test-care-plan-count";
import {
  controlAnswers,
  controlTime,
  expectOutsideEveryLiveRegion,
  recordStatuses,
  waitUntilStatusMayChange,
} from "../../test-load-status";
import {
  addListedOrganizations,
  assertValidResource,
  buildPolicyWithout,
  codeFrom,
  createAppointment,
  createCarePlan,
  createRecordSources,
  DAY_IN_MILLISECONDS,
  doctor,
  failSearches as failSearchRequests,
  includeListedOrganizations,
  interceptBatches,
  interceptSearches,
  internalServerErrorResponse,
  leaveOutReceivedRecords,
  mapleDental,
  MINUTE_IN_MILLISECONDS,
  networkFailure,
  newPatient,
  oakDermatology,
  readSearchRequest,
  RECEIVED_AT,
  receiveRecordsAt,
} from "../../test-medplum";
import { TestProviders } from "../../test-providers";
import {
  expectFocusLeftWhereMoved,
  expectNoticeThroughRetries,
  failBehindNotice,
} from "../../test-retry-notice";
import { showDatesInChicago, showDatesInTimeZone } from "../../test-time-zone";
import { VISIT_TIME_CASES } from "../../test-visit-time";
import Home from "./home.page";

const homeInsideProviders = (medplum: MockClient, isHomeShown = true) => (
  <TestProviders medplum={medplum}>
    <PatientProvider>
      <BookingAccessProvider>
        <MemoryRouter>
          <CarePlanProvider>
            <AppointmentProvider>
              <RecordSourceProvider>
                {isHomeShown ? <Home /> : null}
              </RecordSourceProvider>
            </AppointmentProvider>
          </CarePlanProvider>
        </MemoryRouter>
      </BookingAccessProvider>
    </PatientProvider>
  </TestProviders>
);

const renderHome = (medplum: MockClient) =>
  render(homeInsideProviders(medplum));

const createCarePlanFromAnotherClient = (
  medplum: MockClient,
  status: CarePlan["status"],
): Promise<CarePlan> =>
  medplum.repo.createResource<CarePlan>({
    resourceType: RESOURCE_TYPE.CARE_PLAN,
    status,
    intent: CARE_PLAN_INTENT.PLAN,
    subject: createReference(HomerSimpson),
  });

const dentist = { display: "Dr. Lena Synthetic" };

const createPlan = (medplum: MockClient, overrides: Partial<CarePlan>) =>
  medplum.createResource<CarePlan>({
    resourceType: RESOURCE_TYPE.CARE_PLAN,
    status: CARE_PLAN_STATUS.ACTIVE,
    intent: CARE_PLAN_INTENT.PLAN,
    subject: createReference(HomerSimpson),
    ...overrides,
  });

const listCarePlanTexts = () =>
  within(screen.getByTestId("current-care-list"))
    .getAllByTestId("current-care-plan")
    .map((row) => row.textContent);

const failBatches = (medplum: MockClient) =>
  interceptBatches(medplum, () => Promise.reject(networkFailure()));

const readSearchFilters = (resourceType: string, query: unknown) =>
  parseSearchRequest(`${resourceType}${String(query)}`).filters ?? [];

const isOtherCarePlanSearch = (resourceType: string, query: unknown) =>
  readSearchFilters(resourceType, query).some(
    ({ code, operator }) =>
      code === SEARCH_PARAMETER.STATUS && operator === Operator.NOT,
  );

const daysFromNow = (days: number, hours: number, minutes: number) => {
  const date = new Date();
  date.setDate(date.getDate() + days);
  date.setHours(hours, minutes, 0, 0);
  return date;
};

const formatVisitDay = (start: Date) =>
  start.toLocaleDateString(
    constant.LOCALE,
    start.getFullYear() === new Date().getFullYear()
      ? DATE_FORMAT.MONTH_DAY
      : DATE_FORMAT.SHORT_DAY,
  );

const failSearches = (
  medplum: MockClient,
  shouldFail: (resourceType: string) => boolean,
) => {
  const search = medplum.search.bind(medplum);
  return vi
    .spyOn(medplum, "search")
    .mockImplementation(((resourceType, query, options) =>
      shouldFail(resourceType)
        ? Promise.reject(new TypeError("Failed to fetch"))
        : search(resourceType, query, options)) as typeof medplum.search);
};

const OVERVIEW_TEST_IDENTIFIERS = [
  "active-care-plans",
  "available-sources",
  "next-visit",
];

const HOME_PART_TEST_IDENTIFIERS = [
  ...OVERVIEW_TEST_IDENTIFIERS,
  "current-care",
  "last-received",
];

const waitUntilEveryPartHasLoaded = async () => {
  for (const testIdentifier of HOME_PART_TEST_IDENTIFIERS) {
    await screen.findByTestId(testIdentifier);
  }
};

const nameHomeSearch = (resourceType: string, query: unknown): string => {
  if (resourceType === RESOURCE_TYPE.CARE_PLAN) {
    const isPreview = readSearchFilters(resourceType, query).some(
      ({ code }) => code === SEARCH_PARAMETER.DATE,
    );
    return isPreview ? "current-care" : "active-care-plans";
  }
  if (resourceType === RESOURCE_TYPE.LIST) {
    return "available-sources";
  }
  return resourceType === RESOURCE_TYPE.APPOINTMENT
    ? "next-visit"
    : resourceType;
};

const controlHomeAnswers = (medplum: MockClient) => {
  const answers = controlAnswers<string>();
  interceptSearches(medplum, (search, resourceType, query) =>
    answers.answer(nameHomeSearch(resourceType, query), async () =>
      addListedOrganizations(medplum, await search(), resourceType),
    ),
  );
  interceptBatches(medplum, (executeBatch) =>
    answers.answer("last-received", executeBatch),
  );
  return answers;
};

const RECORD_TYPES_WITH_PATIENT_PARAMETER = [
  [RESOURCE_TYPE.ALLERGY_INTOLERANCE, SEARCH_PARAMETER.PATIENT],
  [RESOURCE_TYPE.APPOINTMENT, SEARCH_PARAMETER.PATIENT],
  [RESOURCE_TYPE.CARE_PLAN, SEARCH_PARAMETER.SUBJECT],
  [RESOURCE_TYPE.CARE_TEAM, SEARCH_PARAMETER.PATIENT],
  [RESOURCE_TYPE.CONDITION, SEARCH_PARAMETER.PATIENT],
  [RESOURCE_TYPE.DEVICE, SEARCH_PARAMETER.PATIENT],
  [RESOURCE_TYPE.DIAGNOSTIC_REPORT, SEARCH_PARAMETER.PATIENT],
  [RESOURCE_TYPE.FAMILY_MEMBER_HISTORY, SEARCH_PARAMETER.PATIENT],
  [RESOURCE_TYPE.GOAL, SEARCH_PARAMETER.PATIENT],
  [RESOURCE_TYPE.IMMUNIZATION, SEARCH_PARAMETER.PATIENT],
  [RESOURCE_TYPE.MEDICATION_REQUEST, SEARCH_PARAMETER.PATIENT],
  [RESOURCE_TYPE.OBSERVATION, SEARCH_PARAMETER.PATIENT],
  [RESOURCE_TYPE.PROCEDURE, SEARCH_PARAMETER.PATIENT],
  [RESOURCE_TYPE.SERVICE_REQUEST, SEARCH_PARAMETER.PATIENT],
] as const;

const listBatchSearches = (bundle: Bundle) =>
  (bundle.entry ?? []).map(({ request }) => {
    const { filters, sortRules, count, resourceType } = parseSearchRequest(
      request?.url ?? "",
    );
    return { count, filters, resourceType, sortRules };
  });

const createOverviewRecord = async (medplum: MockClient) => {
  await createCarePlan(medplum, CARE_PLAN_STATUS.ACTIVE);
  await createRecordSources(medplum, [oakDermatology]);
  await createAppointment(
    medplum,
    APPOINTMENT_STATUS.BOOKED,
    daysFromNow(3, 10, 30),
  );
};

const returnToHome = async (medplum: MockClient, whileAway: () => void) => {
  const { rerender } = render(homeInsideProviders(medplum));
  await waitUntilEveryPartHasLoaded();
  rerender(homeInsideProviders(medplum, false));
  whileAway();
  rerender(homeInsideProviders(medplum));
};

const tryAgain = async () =>
  fireEvent.click(
    within(await screen.findByTestId("home-overview-retry")).getByRole(
      "button",
    ),
  );

const listUnavailableFacts = () =>
  OVERVIEW_TEST_IDENTIFIERS.filter((testIdentifier) =>
    screen.queryByTestId(`${testIdentifier}-unavailable`),
  );

const listOutdatedParts = () =>
  HOME_PART_TEST_IDENTIFIERS.filter((testIdentifier) =>
    screen.queryByTestId(`${testIdentifier}-outdated`),
  );

const buildVisitAddress = (visit: Appointment | undefined): string => {
  const search = new URLSearchParams();
  search.set(ROUTE_SEARCH_PARAMETER.TAB, APPOINTMENTS_TAB.UPCOMING.key);
  search.set(ROUTE_SEARCH_PARAMETER.VISIT, visit?.id ?? "");
  return `${routes.APPOINTMENTS}?${search}`;
};

const expectNextVisit = async (
  nextVisitText: string,
  visit: Appointment | undefined,
) => {
  await waitFor(() =>
    expect(screen.getByTestId("next-visit").textContent).toBe(
      `${nextVisitText}View`,
    ),
  );
  expect(screen.getByTestId("next-visit-link")).toHaveAttribute(
    "href",
    buildVisitAddress(visit),
  );
};

describe("Home", () => {
  it("shows the patient's health profile in a section of its own, worded as in the prototype, with a link to each page", async () => {
    renderHome(new MockClient({ profile: HomerSimpson }));

    const section = screen.getByTestId("health-profile-section");
    expect(section.parentElement).toHaveStyle({ alignContent: "start" });
    expect(section).toHaveRole("region");
    expect(section).toHaveAccessibleName("Your health profile");
    const title = within(section).getByTestId("health-profile-section-title");
    expect(title.tagName).toBe("H2");
    expect(title).toHaveTextContent(/^Your health profile$/);
    expect(section).toHaveTextContent(
      "Conditions, allergies, medicines, and measurements",
    );
    expect(section).toHaveTextContent(
      "A summary of available information, with direct access to each record type.",
    );
    const viewProfile = within(section).getByTestId(
      "health-profile-section-view-profile",
    );
    expect(viewProfile).toHaveRole("link");
    expect(viewProfile).toHaveAccessibleName("View profile");
    expect(viewProfile).toHaveAttribute("href", routes.HEALTH_PROFILE);
    const browseRecords = within(section).getByTestId(
      "health-profile-section-browse-records",
    );
    expect(browseRecords).toHaveRole("link");
    expect(browseRecords).toHaveAccessibleName("Browse records");
    expect(browseRecords).toHaveAttribute("href", routes.HEALTH_RECORDS);
    expect(await screen.findByTestId("active-care-plans")).toBeInTheDocument();
  });

  it("shows whose record it is and greets the patient by their given name", async () => {
    renderHome(new MockClient({ profile: HomerSimpson }));

    expect(screen.getByTestId("home-record-owner")).toHaveTextContent(
      "Your record · Homer Simpson",
    );
    expect(screen.getByTestId("home-greeting")).toHaveTextContent(
      "Hello, Homer",
    );
    expect(await screen.findByTestId("active-care-plans")).toBeInTheDocument();
  });

  it.each<[string, HumanName[] | undefined, string, string]>([
    [
      "the official name when a maiden name is listed first",
      [
        { use: HUMAN_NAME_USE.MAIDEN, given: ["Eleanor"], family: "Hart" },
        { use: HUMAN_NAME_USE.OFFICIAL, given: ["Eleanor"], family: "Walsh" },
      ],
      "Hello, Eleanor",
      "Your record · Eleanor Walsh",
    ],
    [
      "the usual name when there is no official one",
      [
        { use: HUMAN_NAME_USE.OLD, given: ["Daniel"], family: "Synthetic" },
        { use: HUMAN_NAME_USE.USUAL, given: ["Dana"], family: "Synthetic" },
      ],
      "Hello, Dana",
      "Your record · Dana Synthetic",
    ],
    [
      "the official name over a usual one listed before it",
      [
        { use: HUMAN_NAME_USE.USUAL, given: ["Ellie"], family: "Walsh" },
        { use: HUMAN_NAME_USE.OFFICIAL, given: ["Eleanor"], family: "Walsh" },
      ],
      "Hello, Eleanor",
      "Your record · Eleanor Walsh",
    ],
    [
      "the first name not marked old or maiden when none is official or usual",
      [
        { use: HUMAN_NAME_USE.OLD, given: ["Daniel"], family: "Synthetic" },
        { given: ["Dana"], family: "Synthetic" },
      ],
      "Hello, Dana",
      "Your record · Dana Synthetic",
    ],
    [
      "no name when every name is old or maiden",
      [
        { use: HUMAN_NAME_USE.MAIDEN, given: ["Eleanor"], family: "Hart" },
        { use: HUMAN_NAME_USE.OLD, given: ["Ellie"], family: "Hart" },
      ],
      "Hello",
      "Your record",
    ],
    ["no name when the record has none", undefined, "Hello", "Your record"],
  ])("greets the patient by %s", (_, name, greeting, recordOwner) => {
    renderHome(new MockClient({ profile: { ...HomerSimpson, name } }));

    expect(screen.getByTestId("home-greeting")).toHaveTextContent(
      new RegExp(`^${greeting}$`),
    );
    expect(screen.getByTestId("home-record-owner")).toHaveTextContent(
      new RegExp(`^${recordOwner}$`),
    );
  });

  it("shows loading in each fact until the record answers", async () => {
    renderHome(new MockClient({ profile: HomerSimpson }));

    expect(screen.getByTestId("active-care-plans-loading")).toHaveTextContent(
      "Loading…",
    );
    expect(screen.getByTestId("available-sources-loading")).toHaveTextContent(
      "Loading…",
    );
    expect(screen.getByTestId("next-visit-loading")).toHaveTextContent(
      "Loading…",
    );
    expect(await screen.findByTestId("next-visit")).toBeInTheDocument();
  });

  it("lists the facts as terms and values, outside every live region, while they load and once they have", async () => {
    renderHome(new MockClient({ profile: HomerSimpson }));

    const overview = screen.getByTestId("home-overview");
    expect(overview.tagName).toBe("DL");
    expectOutsideEveryLiveRegion(overview);
    expect(await screen.findByTestId("active-care-plans")).toHaveRole(
      "definition",
    );
    expect(screen.getByTestId("next-visit")).toHaveRole("definition");
    expectOutsideEveryLiveRegion(screen.getByTestId("home-overview"));
  });

  it("shows that a patient with no plans, sources or visits has no ongoing plans, no sources, no visit booked and no care plans", async () => {
    renderHome(new MockClient({ profile: HomerSimpson }));

    expect(await screen.findByTestId("active-care-plans")).toHaveTextContent(
      "No ongoing plans",
    );
    expect(await screen.findByTestId("available-sources")).toHaveTextContent(
      "No sources",
    );
    expect(screen.getByTestId("next-visit")).toHaveTextContent("None booked");
    expect(screen.queryByTestId("next-visit-link")).not.toBeInTheDocument();
    expect(await screen.findByTestId("current-care-empty")).toHaveTextContent(
      "No care plans available",
    );
  });

  it("says no records were received when Medplum has none of the patient's records", async () => {
    const medplum = new MockClient({ profile: HomerSimpson });
    interceptBatches(medplum, async (executeBatch) =>
      leaveOutReceivedRecords(await executeBatch()),
    );

    renderHome(medplum);

    expect(await screen.findByTestId("last-received")).toHaveTextContent(
      /^No records received yet\.$/,
    );
  });

  it("keeps saying no records were received when reading it again fails on a return to Home", async () => {
    const medplum = new MockClient({ profile: HomerSimpson });
    let isRecordReachable = true;
    interceptBatches(medplum, async (executeBatch) => {
      if (!isRecordReachable) {
        throw networkFailure();
      }
      return leaveOutReceivedRecords(await executeBatch());
    });

    const { rerender } = render(homeInsideProviders(medplum));
    expect(await screen.findByTestId("last-received")).toHaveTextContent(
      /^No records received yet\.$/,
    );
    rerender(homeInsideProviders(medplum, false));
    isRecordReachable = false;
    rerender(homeInsideProviders(medplum));

    expect(
      await screen.findByTestId("home-overview-error"),
    ).toBeInTheDocument();
    expect(screen.getByTestId("last-received")).toHaveTextContent(
      /^No records received yet\.Could not update$/,
    );
    expect(
      screen.queryByTestId("last-received-unavailable"),
    ).not.toBeInTheDocument();
  });

  it("counts the clinics the patient's records come from, each once", async () => {
    const medplum = new MockClient({ profile: HomerSimpson });
    const { entry = [] } = await createRecordSources(medplum, [
      oakDermatology,
      mapleDental,
    ]);
    await medplum.createResource<List>({
      resourceType: RESOURCE_TYPE.LIST,
      status: LIST_STATUS.CURRENT,
      mode: LIST_MODE.WORKING,
      subject: createReference(HomerSimpson),
      entry: [...entry, ...entry],
    });
    includeListedOrganizations(medplum);

    renderHome(medplum);

    await waitFor(() =>
      expect(screen.getByTestId("available-sources")).toHaveTextContent(
        "2 sources",
      ),
    );
  });

  it("counts a single clinic in the singular", async () => {
    const medplum = new MockClient({ profile: HomerSimpson });
    await createRecordSources(medplum, [oakDermatology]);
    includeListedOrganizations(medplum);

    renderHome(medplum);

    await waitFor(() =>
      expect(screen.getByTestId("available-sources")).toHaveTextContent(
        "1 source",
      ),
    );
  });

  it("lists the patient's ongoing care plans first and then the others, each newest first, with its clinic, date, author and status, none entered in error, at most three", async () => {
    const medplum = new MockClient({ profile: HomerSimpson });
    await createRecordSources(medplum, [oakDermatology, mapleDental]);
    includeListedOrganizations(medplum);
    await createPlan(medplum, {
      title: "Dental checkup",
      status: CARE_PLAN_STATUS.COMPLETED,
      period: { start: "2025-04-08", end: "2025-04-08" },
      author: dentist,
      meta: { source: mapleDental.address },
    });
    await createPlan(medplum, {
      title: "Eczema care",
      period: { start: "2026-10-20" },
      author: doctor,
      meta: { source: oakDermatology.address },
    });
    await createPlan(medplum, {
      category: [{ text: "Weight management" }],
      status: CARE_PLAN_STATUS.ON_HOLD,
    });
    await createPlan(medplum, {
      title: "Mistaken plan",
      status: CARE_PLAN_STATUS.ENTERED_IN_ERROR,
      period: { start: "2026-10-25" },
    });
    await createPlan(medplum, {
      title: "Flu season care",
      period: { start: "2019-10-01" },
    });

    renderHome(medplum);

    await waitFor(() =>
      expect(listCarePlanTexts()).toEqual([
        "Eczema careOak Synthetic Dermatology · October 20, 2026Dr. Mira SyntheticOngoing in sourceView record",
        "Flu season careOctober 1, 2019Ongoing in sourceView record",
        "Dental checkupMaple Synthetic Dental · April 8, 2025Dr. Lena SyntheticCompletedView record",
      ]),
    );
    const currentCare = screen.getByTestId("current-care-section");
    expect(currentCare).toHaveRole("region");
    expect(currentCare).toHaveAccessibleName("Current care");
    expect(screen.getByTestId("current-care-list").tagName).toBe("UL");
  });

  it("opens each plan on the Care plans page, under Current plans when it is ongoing and Past plans when it has ended", async () => {
    const medplum = new MockClient({ profile: HomerSimpson });
    const eczemaCare = await createPlan(medplum, {
      title: "Eczema care",
      period: { start: "2026-10-20" },
    });
    const dentalCheckup = await createPlan(medplum, {
      title: "Dental checkup",
      status: CARE_PLAN_STATUS.COMPLETED,
      period: { start: "2025-04-08" },
    });

    renderHome(medplum);

    await waitFor(() =>
      expect(screen.getAllByTestId("current-care-plan-view")).toHaveLength(2),
    );
    expect(
      screen
        .getAllByTestId("current-care-plan-view")
        .map((link) => link.getAttribute("href")),
    ).toEqual([
      `${routes.CARE_PLANS}?tab=${CARE_PLANS_TAB.CURRENT.key}&plan=${eczemaCare.id}`,
      `${routes.CARE_PLANS}?tab=${CARE_PLANS_TAB.PAST.key}&plan=${dentalCheckup.id}`,
    ]);
  });

  it("never hides an ongoing plan behind newer plans that are done or stopped, and gives no place to a draft", async () => {
    const medplum = new MockClient({ profile: HomerSimpson });
    await createPlan(medplum, {
      title: "Eczema care",
      period: { start: "2024-01-15" },
    });
    for (const [title, status, start] of [
      ["Dental checkup", CARE_PLAN_STATUS.COMPLETED, "2025-04-08"],
      ["Physiotherapy", CARE_PLAN_STATUS.REVOKED, "2025-06-02"],
      ["Diet", CARE_PLAN_STATUS.DRAFT, "2026-01-10"],
    ] as const) {
      await createPlan(medplum, { title, status, period: { start } });
    }

    renderHome(medplum);

    await waitFor(() =>
      expect(listCarePlanTexts()).toEqual([
        "Eczema careJanuary 15, 2024Ongoing in sourceView record",
        "PhysiotherapyJune 2, 2025Stopped earlyView record",
        "Dental checkupApril 8, 2025CompletedView record",
      ]),
    );
  });

  it("lists only the plans agreed with the patient: none only proposed or offered as an option, and no draft", async () => {
    const medplum = new MockClient({ profile: HomerSimpson });
    for (const [title, intent, status] of [
      ["Eczema care", CARE_PLAN_INTENT.ORDER, CARE_PLAN_STATUS.ACTIVE],
      ["Skin biopsy", CARE_PLAN_INTENT.PROPOSAL, CARE_PLAN_STATUS.ACTIVE],
      ["Light therapy", CARE_PLAN_INTENT.OPTION, CARE_PLAN_STATUS.ACTIVE],
      [
        "Allergy testing",
        CARE_PLAN_INTENT.PROPOSAL,
        CARE_PLAN_STATUS.COMPLETED,
      ],
      ["Diet", CARE_PLAN_INTENT.PLAN, CARE_PLAN_STATUS.DRAFT],
    ] as const) {
      await createPlan(medplum, {
        title,
        intent,
        status,
        period: { start: "2026-10-20" },
      });
    }

    renderHome(medplum);

    await waitFor(() =>
      expect(listCarePlanTexts()).toEqual([
        "Eczema careOctober 20, 2026Ongoing in sourceView record",
      ]),
    );
  });

  it("lists a plan once when its clinic completes it while Home asks for the patient's plans", async () => {
    const medplum = new MockClient({ profile: HomerSimpson });
    const eczemaCare = await createPlan(medplum, {
      title: "Eczema care",
      period: { start: "2026-10-20" },
    });
    interceptSearches(medplum, async (search, resourceType, query) => {
      if (isOtherCarePlanSearch(resourceType, query)) {
        await medplum.updateResource<CarePlan>({
          ...eczemaCare,
          status: CARE_PLAN_STATUS.COMPLETED,
        });
      }
      return search();
    });

    renderHome(medplum);

    await waitFor(() =>
      expect(listCarePlanTexts()).toEqual([
        "Eczema careOctober 20, 2026Ongoing in sourceView record",
      ]),
    );
  });

  it("asks for no other plans when the ongoing ones fill Current care", async () => {
    const medplum = new MockClient({ profile: HomerSimpson });
    for (const [title, start] of [
      ["Eczema care", "2026-10-20"],
      ["Physiotherapy", "2026-09-01"],
      ["Diet", "2026-08-15"],
    ] as const) {
      await createPlan(medplum, { title, period: { start } });
    }
    const search = vi.spyOn(medplum, "search");

    renderHome(medplum);

    await waitFor(() =>
      expect(listCarePlanTexts()).toEqual([
        "Eczema careOctober 20, 2026Ongoing in sourceView record",
        "PhysiotherapySeptember 1, 2026Ongoing in sourceView record",
        "DietAugust 15, 2026Ongoing in sourceView record",
      ]),
    );
    expect(
      search.mock.calls.filter(([resourceType, query]) =>
        isOtherCarePlanSearch(resourceType, query),
      ),
    ).toEqual([]);
  });

  it("asks for the patient's ongoing plans agreed with them and then the others, newest first and the undated after, without counting them", async () => {
    const medplum = new MockClient({ profile: HomerSimpson });
    const search = vi.spyOn(medplum, "search");

    renderHome(medplum);
    await screen.findByTestId("current-care-empty");

    const previewSearches = search.mock.calls
      .filter(([resourceType]) => resourceType === RESOURCE_TYPE.CARE_PLAN)
      .map(([resourceType, query]) =>
        parseSearchRequest(`${resourceType}${String(query)}`),
      )
      .filter(({ filters }) =>
        filters?.some(({ code }) => code === SEARCH_PARAMETER.DATE),
      );
    expect(
      previewSearches.map(({ filters, sortRules, count, total }) => ({
        count,
        filters,
        sortRules,
        total,
      })),
    ).toEqual(
      [
        [Operator.EQUALS, CARE_PLAN_STATUS.ACTIVE],
        [
          Operator.NOT,
          [
            CARE_PLAN_STATUS.ACTIVE,
            CARE_PLAN_STATUS.DRAFT,
            CARE_PLAN_STATUS.ENTERED_IN_ERROR,
          ].join(SEARCH_VALUE_SEPARATOR),
        ],
      ].flatMap(([operator, statuses]) =>
        [true, false].map((hasDate) => ({
          count: constant.SEARCH_PREVIEW_SIZE,
          filters: [
            {
              code: SEARCH_PARAMETER.DATE,
              operator: Operator.MISSING,
              value: String(!hasDate),
            },
            {
              code: SEARCH_PARAMETER.INTENT,
              operator: Operator.EQUALS,
              value: [CARE_PLAN_INTENT.PLAN, CARE_PLAN_INTENT.ORDER].join(
                SEARCH_VALUE_SEPARATOR,
              ),
            },
            { code: SEARCH_PARAMETER.STATUS, operator, value: statuses },
            {
              code: SEARCH_PARAMETER.SUBJECT,
              operator: Operator.EQUALS,
              value: getReferenceString(HomerSimpson),
            },
          ],
          sortRules: hasDate
            ? [{ code: SEARCH_PARAMETER.DATE, descending: true }]
            : [{ code: SEARCH_PARAMETER.ID, descending: false }],
          total: SEARCH_TOTAL.NONE,
        })),
      ),
    );
  });

  it("shows an error and marks the sources when only they cannot be read, and still lists the care plans", async () => {
    const medplum = new MockClient({ profile: HomerSimpson });
    await createPlan(medplum, {
      title: "Eczema care",
      period: { start: "2026-10-20" },
    });
    interceptSearches(medplum, async (search, resourceType) => {
      if (resourceType === RESOURCE_TYPE.LIST) {
        throw networkFailure();
      }
      return search();
    });

    renderHome(medplum);

    expect(await screen.findByTestId("home-overview-error")).toHaveTextContent(
      constant.DEFAULT_ERROR_MESSAGE,
    );
    expect(
      await screen.findByTestId("available-sources-unavailable"),
    ).toHaveTextContent("Could not load");
    await waitFor(() =>
      expect(listCarePlanTexts()).toEqual([
        "Eczema careOctober 20, 2026Ongoing in sourceView record",
      ]),
    );
    expect(await screen.findByTestId("active-care-plans")).toHaveTextContent(
      "1 ongoing plan",
    );
    expect(await screen.findByTestId("last-received")).toBeInTheDocument();
  });

  it.each([
    ["the ongoing plans with a date", Operator.EQUALS, true],
    ["the ongoing plans with no date", Operator.EQUALS, false],
    ["the other plans with a date", Operator.NOT, true],
    ["the other plans with no date", Operator.NOT, false],
  ] as const)(
    "shows an error and marks the care plans when only the search for %s fails, and still counts the ongoing ones",
    async (_, failedStatusOperator, isFailedSearchDated) => {
      const medplum = new MockClient({ profile: HomerSimpson });
      await createPlan(medplum, {
        title: "Eczema care",
        period: { start: "2026-10-20" },
      });
      interceptSearches(medplum, async (search, resourceType, query) => {
        const filters = readSearchFilters(resourceType, query);
        const isFailedSearch =
          filters.some(
            ({ code, operator }) =>
              code === SEARCH_PARAMETER.STATUS &&
              operator === failedStatusOperator,
          ) &&
          filters.some(
            ({ code, value }) =>
              code === SEARCH_PARAMETER.DATE &&
              value === String(!isFailedSearchDated),
          );
        if (isFailedSearch) {
          throw networkFailure();
        }
        return search();
      });

      renderHome(medplum);

      expect(
        await screen.findByTestId("current-care-unavailable"),
      ).toHaveTextContent("Could not load");
      expect(screen.getByTestId("home-overview-error")).toBeInTheDocument();
      expect(await screen.findByTestId("active-care-plans")).toHaveTextContent(
        "1 ongoing plan",
      );
      expect(
        await screen.findByTestId("available-sources"),
      ).toBeInTheDocument();
    },
  );

  it("keeps the sources, the care plans and when records were received on screen when reading them again fails on a return to Home", async () => {
    const medplum = new MockClient({ profile: HomerSimpson });
    await createRecordSources(medplum, [oakDermatology]);
    await createPlan(medplum, {
      title: "Eczema care",
      period: { start: "2026-10-20" },
      meta: { source: oakDermatology.address },
    });
    let isRecordReachable = true;
    interceptSearches(medplum, async (search, resourceType) => {
      if (!isRecordReachable) {
        throw networkFailure();
      }
      return addListedOrganizations(medplum, await search(), resourceType);
    });
    interceptBatches(medplum, (executeBatch) =>
      isRecordReachable ? executeBatch() : Promise.reject(networkFailure()),
    );

    const { rerender } = render(homeInsideProviders(medplum));
    await waitFor(() =>
      expect(screen.getByTestId("available-sources")).toHaveTextContent(
        "1 source",
      ),
    );
    await screen.findByTestId("current-care-list");
    const received = (await screen.findByTestId("last-received")).textContent;
    rerender(homeInsideProviders(medplum, false));
    isRecordReachable = false;
    rerender(homeInsideProviders(medplum));

    expect(
      await screen.findByTestId("home-overview-error"),
    ).toBeInTheDocument();
    expect(screen.getByTestId("available-sources")).toHaveTextContent(
      "1 source",
    );
    expect(listCarePlanTexts()).toEqual([
      "Eczema careOak Synthetic Dermatology · October 20, 2026Ongoing in sourceView record",
    ]);
    expect(screen.getByTestId("last-received")).toHaveTextContent(
      received ?? "",
    );
    for (const testIdentifier of [
      "available-sources",
      "current-care",
      "last-received",
    ]) {
      expect(
        screen.queryByTestId(`${testIdentifier}-unavailable`),
      ).not.toBeInTheDocument();
    }
  });

  it("names a plan with no title by its category, else as a care plan, and lists it after the dated ones", async () => {
    const medplum = new MockClient({ profile: HomerSimpson });
    await createPlan(medplum, { category: [{ text: "Weight management" }] });
    await createPlan(medplum, {
      title: "Eczema care",
      period: { start: "2026-10-20" },
    });

    renderHome(medplum);

    await waitFor(() =>
      expect(listCarePlanTexts()).toEqual([
        "Eczema careOctober 20, 2026Ongoing in sourceView record",
        "Weight managementOngoing in sourceView record",
      ]),
    );
  });

  it("says when the portal last received any of the patient's records, in their time zone, and not another patient's or a visit the patient booked", async () => {
    receiveRecordsAt(RECEIVED_AT);
    showDatesInChicago();
    const medplum = new MockClient({ profile: HomerSimpson });
    await medplum.createResource<Condition>({
      resourceType: RESOURCE_TYPE.CONDITION,
      meta: { source: oakDermatology.address },
      subject: createReference(HomerSimpson),
      code: { text: "Eczema" },
    });
    vi.setSystemTime("2026-10-30T03:00:00.000Z");
    await medplum.createResource<MedicationRequest>({
      resourceType: RESOURCE_TYPE.MEDICATION_REQUEST,
      status: MEDICATION_REQUEST_STATUS.ACTIVE,
      intent: MEDICATION_REQUEST_INTENT.ORDER,
      meta: { source: oakDermatology.address },
      subject: createReference(HomerSimpson),
      medicationCodeableConcept: { text: "Triamcinolone 0.1% cream" },
    });
    vi.setSystemTime("2026-11-02T15:00:00.000Z");
    await createAppointment(
      medplum,
      APPOINTMENT_STATUS.BOOKED,
      new Date("2026-11-20T15:00:00.000Z"),
    );
    vi.setSystemTime("2026-11-05T12:00:00.000Z");
    await medplum.createResource<Condition>({
      resourceType: RESOURCE_TYPE.CONDITION,
      meta: { source: oakDermatology.address },
      subject: {
        reference: getReferenceString({
          resourceType: RESOURCE_TYPE.PATIENT,
          id: "another-patient",
        }),
      },
      code: { text: "Asthma" },
    });

    renderHome(medplum);

    expect(await screen.findByTestId("last-received")).toHaveTextContent(
      "Received Oct 29, 2026. This may not be a complete or current record.",
    );
    const connectedRecords = screen.getByTestId("connected-records-section");
    expect(connectedRecords).toHaveRole("region");
    expect(connectedRecords).toHaveAccessibleName("Connected records");
    expect(connectedRecords).toHaveTextContent(
      "Available records from participating sources.",
    );
  });

  it("asks for the newest record of each type the patient may read, in one batch, limited to the patient", async () => {
    const medplum = new MockClient({ profile: HomerSimpson });
    await createPlan(medplum, { meta: { source: oakDermatology.address } });
    const executeBatch = vi.spyOn(medplum, "executeBatch");

    renderHome(medplum);
    await screen.findByTestId("last-received");

    expect(executeBatch).toHaveBeenCalledTimes(1);
    const [[bundle]] = executeBatch.mock.calls;
    expect(listBatchSearches(bundle)).toEqual(
      RECORD_TYPES_WITH_PATIENT_PARAMETER.map(([resourceType, code]) => ({
        count: 1,
        filters: [
          {
            code: SEARCH_PARAMETER.SOURCE,
            operator: Operator.MISSING,
            value: String(false),
          },
          {
            code,
            operator: Operator.EQUALS,
            value: getReferenceString(HomerSimpson),
          },
        ],
        resourceType,
        sortRules: [{ code: SEARCH_PARAMETER.LAST_UPDATED, descending: true }],
      })),
    );
  });

  it.each([RESOURCE_TYPE.DEVICE, RESOURCE_TYPE.FAMILY_MEMBER_HISTORY])(
    "leaves %s out of the batch when the account's access policy does not let it be searched, which Medplum would refuse",
    async (leftOutResourceType) => {
      const medplum = new MockClient({ profile: HomerSimpson });
      vi.spyOn(medplum, "getAccessPolicy").mockReturnValue(
        buildPolicyWithout(leftOutResourceType),
      );
      const executeBatch = vi.spyOn(medplum, "executeBatch");

      renderHome(medplum);
      await screen.findByTestId("last-received");
      await waitFor(() => expect(executeBatch).toHaveBeenCalledTimes(2));

      for (const [bundle] of executeBatch.mock.calls) {
        expect(
          listBatchSearches(bundle).map(({ resourceType }) => resourceType),
        ).toEqual(
          PATIENT_RECORD_SEARCHES.map(
            ({ resourceType }) => resourceType,
          ).filter((resourceType) => resourceType !== leftOutResourceType),
        );
      }
    },
  );

  it.each(
    PATIENT_RECORD_SEARCHES.map(({ resourceType }, index) => [
      resourceType,
      index,
    ]),
  )(
    "shows an error when Medplum refuses the %s search in the batch, and marks when records were received",
    async (_, refusedIndex) => {
      const medplum = new MockClient({ profile: HomerSimpson });
      interceptBatches(medplum, async (executeBatch) => {
        const response = await executeBatch();
        return {
          ...response,
          entry: (response.entry ?? []).map((entry, index) =>
            index === refusedIndex
              ? {
                  response: {
                    status: String(getStatus(forbidden)),
                    outcome: forbidden,
                  },
                }
              : entry,
          ),
        };
      });

      renderHome(medplum);

      expect(
        await screen.findByTestId("home-overview-error"),
      ).toHaveTextContent("Forbidden");
      expect(screen.getByTestId("last-received-unavailable")).toHaveTextContent(
        "Could not load",
      );
      expect(screen.getByTestId("available-sources")).toBeInTheDocument();
    },
  );

  it("counts only active care plans", async () => {
    const medplum = new MockClient({ profile: HomerSimpson });
    await createCarePlan(medplum, CARE_PLAN_STATUS.ACTIVE);
    await createCarePlan(medplum, CARE_PLAN_STATUS.COMPLETED);
    await createCarePlan(medplum, CARE_PLAN_STATUS.DRAFT);

    renderHome(medplum);

    expect(await screen.findByTestId("active-care-plans")).toHaveTextContent(
      "1 ongoing plan",
    );
  });

  it.each(CARE_PLAN_COUNT_CASES)(
    "counts the ongoing plans Current care lists from: $description",
    async ({ carePlans, countText, currentCareTexts }) => {
      const medplum = new MockClient({ profile: HomerSimpson });
      await createCarePlans(medplum, carePlans);

      renderHome(medplum);

      const currentCare = await screen.findByTestId("current-care");
      expect(
        within(currentCare)
          .queryAllByTestId("current-care-plan")
          .map(({ textContent }) => textContent),
      ).toEqual(currentCareTexts);
      expect(await screen.findByTestId("active-care-plans")).toHaveTextContent(
        new RegExp(`^${countText}$`),
      );
    },
  );

  it("shows an error and marks the count when only the count of ongoing plans fails, and still lists the plans", async () => {
    const medplum = new MockClient({ profile: HomerSimpson });
    await createPlan(medplum, {
      title: "Eczema care",
      period: { start: "2026-10-20" },
    });
    interceptSearches(medplum, async (search, resourceType, query) => {
      const isCount =
        resourceType === RESOURCE_TYPE.CARE_PLAN &&
        readSearchFilters(resourceType, query).every(
          ({ code }) => code !== SEARCH_PARAMETER.DATE,
        );
      if (isCount) {
        throw networkFailure();
      }
      return search();
    });

    renderHome(medplum);

    expect(
      await screen.findByTestId("active-care-plans-unavailable"),
    ).toHaveTextContent("Could not load");
    expect(screen.getByTestId("home-overview-error")).toHaveTextContent(
      constant.DEFAULT_ERROR_MESSAGE,
    );
    await waitFor(() =>
      expect(listCarePlanTexts()).toEqual([
        "Eczema careOctober 20, 2026Ongoing in sourceView record",
      ]),
    );
  });

  it("counts several active care plans in the plural", async () => {
    const medplum = new MockClient({ profile: HomerSimpson });
    await createCarePlan(medplum, CARE_PLAN_STATUS.ACTIVE);
    await createCarePlan(medplum, CARE_PLAN_STATUS.ACTIVE);

    renderHome(medplum);

    expect(await screen.findByTestId("active-care-plans")).toHaveTextContent(
      "2 ongoing plans",
    );
  });

  it("shows the earliest booked visit from now, skipping past and cancelled ones", async () => {
    const medplum = new MockClient({ profile: HomerSimpson });
    await createAppointment(
      medplum,
      APPOINTMENT_STATUS.BOOKED,
      daysFromNow(-2, 9, 0),
    );
    await createAppointment(
      medplum,
      APPOINTMENT_STATUS.CANCELLED,
      daysFromNow(1, 8, 0),
    );
    await createAppointment(
      medplum,
      APPOINTMENT_STATUS.BOOKED,
      daysFromNow(9, 15, 0),
    );
    const nextVisitStart = daysFromNow(3, 10, 30);
    await createAppointment(medplum, APPOINTMENT_STATUS.BOOKED, nextVisitStart);

    renderHome(medplum);

    expect(await screen.findByTestId("next-visit")).toHaveTextContent(
      `${formatVisitDay(nextVisitStart)} · 10:30 AM`,
    );
  });

  it("links the next visit to that visit on the Appointments page, under Upcoming", async () => {
    const medplum = new MockClient({ profile: HomerSimpson });
    const nextVisit = await createAppointment(
      medplum,
      APPOINTMENT_STATUS.BOOKED,
      daysFromNow(3, 10, 30),
    );

    renderHome(medplum);

    const link = await screen.findByTestId("next-visit-link");
    expect(link).toHaveRole("link");
    expect(link).toHaveAccessibleName("View next visit");
    expect(link).toHaveAttribute(
      "href",
      `${routes.APPOINTMENTS}?tab=upcoming&visit=${nextVisit.id}`,
    );
  });

  it.each([
    {
      moment: "10:10",
      nextVisitDescription: "Care review",
      nextVisitText: "Nov 3 · 10:00 AM",
      now: "2026-11-03T16:10:00.000Z",
    },
    {
      moment: "10:31",
      nextVisitDescription: "Skin check",
      nextVisitText: "Nov 4 · 9:00 AM",
      now: "2026-11-03T16:31:00.000Z",
    },
  ])(
    "shows a visit from 10:00 to 10:30 as the next visit until it ends, and links to the visit it shows, seen at $moment",
    async ({ nextVisitDescription, nextVisitText, now }) => {
      receiveRecordsAt(now);
      showDatesInChicago();
      const medplum = new MockClient({ profile: HomerSimpson });
      const visits = await Promise.all(
        [
          ["Skin check", "2026-11-04T15:00:00.000Z"],
          ["Eczema visit", "2026-11-02T21:00:00.000Z"],
          ["Care review", "2026-11-03T16:00:00.000Z"],
        ].map(([description, start]) =>
          createAppointment(
            medplum,
            APPOINTMENT_STATUS.BOOKED,
            new Date(start),
            {
              description,
            },
          ),
        ),
      );
      const nextVisit = visits.find(
        ({ description }) => description === nextVisitDescription,
      );

      renderHome(medplum);

      await expectNextVisit(nextVisitText, nextVisit);
    },
  );

  it.each(VISIT_TIME_CASES)(
    "shows a visit $visitTime.description in $visitTime.timeZone as the next visit until it ends, in the patient's time zone, seen $moment",
    async ({ hasEnded, nextVisitText, now, visitTime }) => {
      receiveRecordsAt(now);
      showDatesInTimeZone(visitTime.timeZone);
      const medplum = new MockClient({ profile: HomerSimpson });
      await createAppointment(
        medplum,
        APPOINTMENT_STATUS.BOOKED,
        new Date(visitTime.start),
        { end: visitTime.end },
      );

      renderHome(medplum);

      expect(await screen.findByTestId("next-visit")).toHaveTextContent(
        hasEnded ? "None booked" : `${nextVisitText}View`,
      );
    },
  );

  it.each([
    {
      nextVisitText: "Mar 5, 2027 · 9:00 AM",
      now: "2026-03-02T16:00:00.000Z",
      start: "2027-03-05T15:00:00.000Z",
      timeZone: "America/Chicago",
      visit: "more than a year away",
    },
    ...[
      ["America/Chicago", "Jan 2, 2027 · 10:30 AM"],
      ["Asia/Kolkata", "Jan 2, 2027 · 10:00 PM"],
      ["Pacific/Auckland", "Jan 3 · 5:30 AM"],
      ["Pacific/Kiritimati", "Jan 3 · 6:30 AM"],
      ["Pacific/Pago_Pago", "Jan 2, 2027 · 5:30 AM"],
    ].map(([timeZone, nextVisitText]) => ({
      nextVisitText,
      now: "2026-12-31T18:00:00.000Z",
      start: "2027-01-02T16:30:00.000Z",
      timeZone,
      visit: "two days away around New Year",
    })),
  ])(
    "gives the year of a next visit $visit only when it is not the year the patient is in, in $timeZone",
    async ({ nextVisitText, now, start, timeZone }) => {
      receiveRecordsAt(now);
      showDatesInTimeZone(timeZone);
      const medplum = new MockClient({ profile: HomerSimpson });
      await createAppointment(
        medplum,
        APPOINTMENT_STATUS.BOOKED,
        new Date(start),
      );

      renderHome(medplum);

      expect((await screen.findByTestId("next-visit")).textContent).toBe(
        `${nextVisitText}View`,
      );
    },
  );

  it("shows the visit that starts first as the next visit, though another that starts later ends sooner", async () => {
    receiveRecordsAt(RECEIVED_AT);
    showDatesInChicago();
    const medplum = new MockClient({ profile: HomerSimpson });
    await createAppointment(
      medplum,
      APPOINTMENT_STATUS.BOOKED,
      new Date("2026-10-29T15:30:00.000Z"),
      { end: "2026-10-29T15:45:00.000Z" },
    );
    await createAppointment(
      medplum,
      APPOINTMENT_STATUS.BOOKED,
      new Date("2026-10-29T15:00:00.000Z"),
      { end: "2026-10-29T17:00:00.000Z" },
    );

    renderHome(medplum);

    expect(await screen.findByTestId("next-visit")).toHaveTextContent(
      "Oct 29 · 10:00 AMView",
    );
  });

  it("never shows a canceled visit as the next visit, even while its time runs", async () => {
    receiveRecordsAt(RECEIVED_AT);
    showDatesInChicago();
    const medplum = new MockClient({ profile: HomerSimpson });
    await createAppointment(
      medplum,
      APPOINTMENT_STATUS.CANCELLED,
      new Date("2026-10-28T21:00:00.000Z"),
    );
    await createAppointment(
      medplum,
      APPOINTMENT_STATUS.BOOKED,
      new Date("2026-10-29T15:00:00.000Z"),
    );

    renderHome(medplum);

    expect(await screen.findByTestId("next-visit")).toHaveTextContent(
      "Oct 29 · 10:00 AMView",
    );
  });

  it("shows the following visit on a return to Home once the next visit has ended", async () => {
    receiveRecordsAt("2026-11-03T16:10:00.000Z");
    showDatesInChicago();
    const medplum = new MockClient({ profile: HomerSimpson });
    await createAppointment(
      medplum,
      APPOINTMENT_STATUS.BOOKED,
      new Date("2026-11-03T16:00:00.000Z"),
    );
    await createAppointment(
      medplum,
      APPOINTMENT_STATUS.BOOKED,
      new Date("2026-11-04T15:00:00.000Z"),
    );

    const { rerender } = render(homeInsideProviders(medplum));
    expect(await screen.findByTestId("next-visit")).toHaveTextContent(
      "Nov 3 · 10:00 AMView",
    );
    rerender(homeInsideProviders(medplum, false));
    vi.setSystemTime("2026-11-03T16:31:00.000Z");
    rerender(homeInsideProviders(medplum));

    await waitFor(() =>
      expect(screen.getByTestId("next-visit")).toHaveTextContent(
        "Nov 4 · 9:00 AMView",
      ),
    );
  });

  it("shows an error and marks every part when the record cannot be read", async () => {
    const medplum = new MockClient({ profile: HomerSimpson });
    failSearches(medplum, () => true);
    failBatches(medplum);

    renderHome(medplum);

    expect(await screen.findByTestId("home-overview-error")).toHaveTextContent(
      constant.DEFAULT_ERROR_MESSAGE,
    );
    for (const testIdentifier of [
      "active-care-plans",
      "available-sources",
      "next-visit",
      "current-care",
      "last-received",
    ]) {
      expect(
        await screen.findByTestId(`${testIdentifier}-unavailable`),
      ).toHaveTextContent("Could not load");
    }
  });

  it("keeps the fact that loaded when the other cannot be read", async () => {
    const medplum = new MockClient({ profile: HomerSimpson });
    await createCarePlan(medplum, CARE_PLAN_STATUS.ACTIVE);
    failSearches(
      medplum,
      (resourceType) => resourceType === RESOURCE_TYPE.APPOINTMENT,
    );

    renderHome(medplum);

    expect(
      await screen.findByTestId("home-overview-error"),
    ).toBeInTheDocument();
    expect(screen.getByTestId("active-care-plans")).toHaveTextContent(
      "1 ongoing plan",
    );
    expect(screen.getByTestId("next-visit-unavailable")).toBeInTheDocument();
  });

  it("reads the record again when the patient chooses to try again", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    await createCarePlan(medplum, CARE_PLAN_STATUS.ACTIVE);
    await createRecordSources(medplum, [oakDermatology]);
    let isRecordReachable = false;
    interceptSearches(medplum, async (search, resourceType) => {
      if (!isRecordReachable) {
        throw networkFailure();
      }
      return addListedOrganizations(medplum, await search(), resourceType);
    });
    interceptBatches(medplum, (executeBatch) =>
      isRecordReachable ? executeBatch() : Promise.reject(networkFailure()),
    );

    renderHome(medplum);
    const error = await screen.findByTestId("home-overview-error");
    isRecordReachable = true;
    await user.click(within(error).getByRole("button"));

    expect(await screen.findByTestId("active-care-plans")).toHaveTextContent(
      "1 ongoing plan",
    );
    expect(await screen.findByTestId("available-sources")).toHaveTextContent(
      "1 source",
    );
    expect(screen.getByTestId("next-visit")).toHaveTextContent("None booked");
    expect(await screen.findByTestId("current-care-list")).toBeInTheDocument();
    expect(await screen.findByTestId("last-received")).toBeInTheDocument();
    expect(screen.queryByTestId("home-overview-error")).not.toBeInTheDocument();
  });

  it("asks Medplum for the facts without its cache", async () => {
    const medplum = new MockClient({ profile: HomerSimpson });
    const search = vi.spyOn(medplum, "search");

    renderHome(medplum);

    expect(await screen.findByTestId("next-visit")).toBeInTheDocument();
    expect(search).toHaveBeenCalledWith(
      RESOURCE_TYPE.CARE_PLAN,
      expect.any(String),
      expect.objectContaining({ cache: "reload" }),
    );
    expect(search).toHaveBeenCalledWith(
      RESOURCE_TYPE.APPOINTMENT,
      expect.anything(),
      expect.objectContaining({ cache: "reload" }),
    );
  });

  it("keeps the last facts on screen while it reads them again on a return to Home", async () => {
    const medplum = new MockClient({ profile: HomerSimpson });
    await createCarePlan(medplum, CARE_PLAN_STATUS.ACTIVE);

    const { rerender } = render(homeInsideProviders(medplum));
    expect(await screen.findByTestId("active-care-plans")).toHaveTextContent(
      "1 ongoing plan",
    );
    rerender(homeInsideProviders(medplum, false));
    await createCarePlanFromAnotherClient(medplum, CARE_PLAN_STATUS.ACTIVE);
    rerender(homeInsideProviders(medplum));

    expect(screen.getByTestId("active-care-plans")).toHaveTextContent(
      "1 ongoing plan",
    );
    expect(
      screen.queryByTestId("active-care-plans-loading"),
    ).not.toBeInTheDocument();
    await waitFor(() =>
      expect(screen.getByTestId("active-care-plans")).toHaveTextContent(
        "2 ongoing plans",
      ),
    );
  });

  it("keeps an empty next visit on screen while it reads it again on a return to Home", async () => {
    const medplum = new MockClient({ profile: HomerSimpson });

    const { rerender } = render(homeInsideProviders(medplum));
    expect(await screen.findByTestId("next-visit")).toHaveTextContent(
      "None booked",
    );
    rerender(homeInsideProviders(medplum, false));
    const nextVisitStart = daysFromNow(3, 10, 30);
    await createAppointment(medplum, APPOINTMENT_STATUS.BOOKED, nextVisitStart);
    rerender(homeInsideProviders(medplum));

    expect(screen.getByTestId("next-visit")).toHaveTextContent("None booked");
    expect(screen.queryByTestId("next-visit-loading")).not.toBeInTheDocument();
    await waitFor(() =>
      expect(screen.getByTestId("next-visit")).toHaveTextContent(
        `${formatVisitDay(nextVisitStart)} · 10:30 AM`,
      ),
    );
  });
});

describe("Home, the next visit beside a stay of several days", () => {
  const NOW = "2026-12-26T18:00:00.000Z";
  const DAY_BEFORE = "2026-12-25T18:00:00.000Z";
  const STAY = {
    end: "2027-01-06T20:16:00.000Z",
    start: "2026-12-23T20:16:00.000Z",
  };
  const RUNNING_VISIT_START = "2026-12-26T17:45:00.000Z";
  const TOMORROW_VISIT_START = "2026-12-27T15:00:00.000Z";
  const VISIT_TEXTS = [
    {
      midnightVisitStart: "2026-12-27T05:50:00.000Z",
      runningVisitText: "Dec 26 · 11:45 AM",
      stayText: "Dec 23 · 2:16 PM",
      stayTextAsItEnds: "Dec 23, 2026 · 2:16 PM",
      timeZone: "America/Chicago",
      tomorrowVisitText: "Dec 27 · 9:00 AM",
    },
    {
      midnightVisitStart: "2026-12-26T18:20:00.000Z",
      runningVisitText: "Dec 26 · 11:15 PM",
      stayText: "Dec 24 · 1:46 AM",
      stayTextAsItEnds: "Dec 24, 2026 · 1:46 AM",
      timeZone: "Asia/Kolkata",
      tomorrowVisitText: "Dec 27 · 8:30 PM",
    },
    {
      midnightVisitStart: "2026-12-26T10:50:00.000Z",
      runningVisitText: "Dec 27 · 6:45 AM",
      stayText: "Dec 24 · 9:16 AM",
      stayTextAsItEnds: "Dec 24, 2026 · 9:16 AM",
      timeZone: "Pacific/Auckland",
      tomorrowVisitText: "Dec 28 · 4:00 AM",
    },
    {
      midnightVisitStart: "2026-12-26T09:50:00.000Z",
      runningVisitText: "Dec 27 · 7:45 AM",
      stayText: "Dec 24 · 10:16 AM",
      stayTextAsItEnds: "Dec 24, 2026 · 10:16 AM",
      timeZone: "Pacific/Kiritimati",
      tomorrowVisitText: "Dec 28 · 5:00 AM",
    },
    {
      midnightVisitStart: "2026-12-27T10:50:00.000Z",
      runningVisitText: "Dec 26 · 6:45 AM",
      stayText: "Dec 23 · 9:16 AM",
      stayTextAsItEnds: "Dec 23, 2026 · 9:16 AM",
      timeZone: "Pacific/Pago_Pago",
      tomorrowVisitText: "Dec 27 · 4:00 AM",
    },
  ];

  const createStay = (
    medplum: MockClient,
    overrides: Partial<Appointment> = {},
  ) =>
    createAppointment(
      medplum,
      APPOINTMENT_STATUS.BOOKED,
      new Date(STAY.start),
      { end: STAY.end, ...overrides },
    );

  const createVisit = (medplum: MockClient, start: string) =>
    createAppointment(medplum, APPOINTMENT_STATUS.BOOKED, new Date(start));

  const listVisitSearches = (
    medplum: MockClient,
    calls: Parameters<MockClient["search"]>[],
  ) =>
    calls
      .filter(([resourceType]) => resourceType === RESOURCE_TYPE.APPOINTMENT)
      .map(([resourceType, query, options]) => ({
        filters: readSearchRequest(medplum, resourceType, query).filters,
        options,
      }));

  it.each(VISIT_TEXTS)(
    "shows tomorrow's visit, not the booked stay that began three days ago, in $timeZone",
    async ({ timeZone, tomorrowVisitText }) => {
      receiveRecordsAt(NOW);
      showDatesInTimeZone(timeZone);
      const medplum = new MockClient({ profile: HomerSimpson });
      await createStay(medplum);
      const tomorrowVisit = await createVisit(medplum, TOMORROW_VISIT_START);

      renderHome(medplum);

      await expectNextVisit(tomorrowVisitText, tomorrowVisit);
    },
  );

  it.each(VISIT_TEXTS)(
    "shows the visit running now, not the booked stay that began three days ago or tomorrow's visit, in $timeZone",
    async ({ runningVisitText, timeZone }) => {
      receiveRecordsAt(NOW);
      showDatesInTimeZone(timeZone);
      const medplum = new MockClient({ profile: HomerSimpson });
      await createStay(medplum);
      await createVisit(medplum, TOMORROW_VISIT_START);
      const runningVisit = await createVisit(medplum, RUNNING_VISIT_START);

      renderHome(medplum);

      await expectNextVisit(runningVisitText, runningVisit);
    },
  );

  it.each(VISIT_TEXTS)(
    "still shows a visit from 11:50 PM to 12:20 AM at 12:05 AM, not the booked stay or the visit after it, in $timeZone",
    async ({ midnightVisitStart, timeZone }) => {
      receiveRecordsAt(
        new Date(
          Date.parse(midnightVisitStart) + 15 * MINUTE_IN_MILLISECONDS,
        ).toISOString(),
      );
      showDatesInTimeZone(timeZone);
      const medplum = new MockClient({ profile: HomerSimpson });
      await createStay(medplum);
      await createVisit(medplum, "2026-12-28T15:00:00.000Z");
      const midnightVisit = await createVisit(medplum, midnightVisitStart);

      renderHome(medplum);

      await expectNextVisit("Dec 26 · 11:50 PM", midnightVisit);
    },
  );

  it.each(VISIT_TEXTS)(
    "shows the stay that began three days ago when it is the only booked visit, in $timeZone",
    async ({ stayText, timeZone }) => {
      receiveRecordsAt(NOW);
      showDatesInTimeZone(timeZone);
      const medplum = new MockClient({ profile: HomerSimpson });
      const stay = await createStay(medplum);

      renderHome(medplum);

      await expectNextVisit(stayText, stay);
    },
  );

  it.each(VISIT_TEXTS)(
    "shows a stay that is the only booked visit until it ends, with the year it began once that is last year, in $timeZone",
    async ({ stayTextAsItEnds, timeZone }) => {
      receiveRecordsAt(STAY.end);
      showDatesInTimeZone(timeZone);
      const medplum = new MockClient({ profile: HomerSimpson });
      const stay = await createStay(medplum);

      const { rerender } = render(homeInsideProviders(medplum));
      await expectNextVisit(stayTextAsItEnds, stay);
      rerender(homeInsideProviders(medplum, false));
      vi.setSystemTime(Date.parse(STAY.end) + 1);
      rerender(homeInsideProviders(medplum));

      await waitFor(() =>
        expect(screen.getByTestId("next-visit").textContent).toBe(
          "None booked",
        ),
      );
      expect(screen.queryByTestId("next-visit-link")).not.toBeInTheDocument();
    },
  );

  it.each(
    [
      {
        clocks: "as the clocks go back an hour",
        start: "2026-10-31T15:00:00.000Z",
        stayText: "Oct 31 · 10:00 AM",
        timeZone: "America/Chicago",
        visitText: "Nov 5 · 9:00 AM",
        visitStart: "2026-11-05T15:00:00.000Z",
      },
      {
        clocks: "as the clocks go forward an hour",
        start: "2026-03-07T16:00:00.000Z",
        stayText: "Mar 7 · 10:00 AM",
        timeZone: "America/Chicago",
        visitText: "Mar 12 · 10:00 AM",
        visitStart: "2026-03-12T15:00:00.000Z",
      },
      {
        clocks: "with no change of the clocks",
        start: "2026-10-31T15:00:00.000Z",
        stayText: "Oct 31 · 8:30 PM",
        timeZone: "Asia/Kolkata",
        visitText: "Nov 5 · 8:30 PM",
        visitStart: "2026-11-05T15:00:00.000Z",
      },
      {
        clocks: "as the clocks go forward an hour",
        start: "2026-09-25T22:00:00.000Z",
        stayText: "Sep 26 · 10:00 AM",
        timeZone: "Pacific/Auckland",
        visitText: "Oct 1 · 11:00 AM",
        visitStart: "2026-09-30T22:00:00.000Z",
      },
      {
        clocks: "with no change of the clocks",
        start: "2026-10-31T15:00:00.000Z",
        stayText: "Nov 1 · 5:00 AM",
        timeZone: "Pacific/Kiritimati",
        visitText: "Nov 6 · 5:00 AM",
        visitStart: "2026-11-05T15:00:00.000Z",
      },
      {
        clocks: "with no change of the clocks",
        start: "2026-10-31T15:00:00.000Z",
        stayText: "Oct 31 · 4:00 AM",
        timeZone: "Pacific/Pago_Pago",
        visitText: "Nov 5 · 4:00 AM",
        visitStart: "2026-11-05T15:00:00.000Z",
      },
    ].flatMap((stayTime) =>
      [
        { isStayNext: true, length: "just under", offsetInMilliseconds: -1 },
        { isStayNext: true, length: "exactly", offsetInMilliseconds: 0 },
        { isStayNext: false, length: "just over", offsetInMilliseconds: 1 },
      ].map((stayLength) => ({ ...stayTime, ...stayLength })),
    ),
  )(
    "counts 24 hours from the start of a stay of $length 24 hours, seen as it ends beside a later visit, $clocks, in $timeZone",
    async ({
      isStayNext,
      offsetInMilliseconds,
      start,
      stayText,
      timeZone,
      visitStart,
      visitText,
    }) => {
      const end = new Date(
        Date.parse(start) + DAY_IN_MILLISECONDS + offsetInMilliseconds,
      ).toISOString();
      receiveRecordsAt(end);
      showDatesInTimeZone(timeZone);
      const medplum = new MockClient({ profile: HomerSimpson });
      const stay = await createStay(medplum, { end, start });
      const laterVisit = await createVisit(medplum, visitStart);

      renderHome(medplum);

      await expectNextVisit(
        isStayNext ? stayText : visitText,
        isStayNext ? stay : laterVisit,
      );
    },
  );

  it("shows the booking that began last when each one still running began more than a day ago", async () => {
    receiveRecordsAt(NOW);
    showDatesInChicago();
    const medplum = new MockClient({ profile: HomerSimpson });
    await createStay(medplum, {
      end: "2036-11-03T16:30:00.000Z",
      start: "2026-11-03T16:00:00.000Z",
    });
    const stay = await createStay(medplum);
    await createStay(medplum, { start: "2026-12-20T16:00:00.000Z" });

    renderHome(medplum);

    await expectNextVisit("Dec 23 · 2:16 PM", stay);
  });

  it("shows no visit for a stay that is canceled, that the clinic marked as arrived, or that is another patient's", async () => {
    receiveRecordsAt(NOW);
    showDatesInChicago();
    const medplum = new MockClient({ profile: HomerSimpson });
    await createStay(medplum, { status: APPOINTMENT_STATUS.CANCELLED });
    await createStay(medplum, { status: APPOINTMENT_STATUS.ARRIVED });
    await createStay(medplum, {
      participant: [
        {
          actor: createReference(newPatient),
          status: APPOINTMENT_PARTICIPANT_STATUS.ACCEPTED,
        },
      ],
    });

    renderHome(medplum);

    expect((await screen.findByTestId("next-visit")).textContent).toBe(
      "None booked",
    );
  });

  it("gives way to the following visit on a return to Home once the stay began more than a day ago", async () => {
    receiveRecordsAt("2026-12-24T20:15:00.000Z");
    showDatesInChicago();
    const medplum = new MockClient({ profile: HomerSimpson });
    const stay = await createStay(medplum);
    const tomorrowVisit = await createVisit(medplum, TOMORROW_VISIT_START);

    const { rerender } = render(homeInsideProviders(medplum));
    await expectNextVisit("Dec 23 · 2:16 PM", stay);
    rerender(homeInsideProviders(medplum, false));
    vi.setSystemTime("2026-12-24T20:17:00.000Z");
    rerender(homeInsideProviders(medplum));

    await expectNextVisit("Dec 27 · 9:00 AM", tomorrowVisit);
  });

  it("asks for a visit that began more than a day ago only when there is no other, for the patient's booked visits, and without Medplum's cache", async () => {
    receiveRecordsAt(NOW);
    const medplum = new MockClient({ profile: HomerSimpson });
    await createStay(medplum);
    const search = vi.spyOn(medplum, "search");
    const describeSearch = (startOperator: Operator) => ({
      filters: [
        {
          code: SEARCH_PARAMETER.DATE,
          operator: startOperator,
          value: DAY_BEFORE,
        },
        {
          code: SEARCH_PARAMETER.END,
          operator: Operator.GREATER_THAN_OR_EQUALS,
          value: NOW,
        },
        {
          code: SEARCH_PARAMETER.PATIENT,
          operator: Operator.EQUALS,
          value: getReferenceString(HomerSimpson),
        },
        {
          code: SEARCH_PARAMETER.STATUS,
          operator: Operator.EQUALS,
          value: APPOINTMENT_STATUS.BOOKED,
        },
      ],
      options: expect.objectContaining({ cache: "reload" }),
    });

    const { rerender } = render(homeInsideProviders(medplum));
    await screen.findByTestId("next-visit-link");
    expect(listVisitSearches(medplum, search.mock.calls)).toEqual([
      describeSearch(Operator.GREATER_THAN_OR_EQUALS),
      describeSearch(Operator.LESS_THAN),
    ]);
    rerender(homeInsideProviders(medplum, false));
    const tomorrowVisit = await createVisit(medplum, TOMORROW_VISIT_START);
    search.mockClear();
    rerender(homeInsideProviders(medplum));

    await waitFor(() =>
      expect(screen.getByTestId("next-visit-link")).toHaveAttribute(
        "href",
        buildVisitAddress(tomorrowVisit),
      ),
    );
    expect(listVisitSearches(medplum, search.mock.calls)).toEqual([
      describeSearch(Operator.GREATER_THAN_OR_EQUALS),
    ]);
  });

  it("asks both questions as of the moment Home asked the first, though the clock moves on before the second", async () => {
    receiveRecordsAt(NOW);
    const medplum = new MockClient({ profile: HomerSimpson });
    await createStay(medplum);
    const search = interceptSearches(medplum, async (answer) => {
      const bundle = await answer();
      vi.setSystemTime(Date.now() + MINUTE_IN_MILLISECONDS);
      return bundle;
    });

    renderHome(medplum);

    await screen.findByTestId("next-visit-link");
    const moments = [
      expect.objectContaining({
        code: SEARCH_PARAMETER.DATE,
        value: DAY_BEFORE,
      }),
      expect.objectContaining({ code: SEARCH_PARAMETER.END, value: NOW }),
    ];
    expect(
      listVisitSearches(medplum, search.mock.calls).map(
        ({ filters }) => filters,
      ),
    ).toEqual([
      expect.arrayContaining(moments),
      expect.arrayContaining(moments),
    ]);
  });

  it("says the next visit could not load, not that none is booked, when Home cannot learn whether an older stay is booked, until the patient tries again", async () => {
    receiveRecordsAt(NOW);
    showDatesInChicago();
    const medplum = new MockClient({ profile: HomerSimpson });
    const stay = await createStay(medplum);
    let isOlderVisitReadable = false;
    failSearchRequests(
      medplum,
      ({ filters = [], resourceType }) =>
        !isOlderVisitReadable &&
        resourceType === RESOURCE_TYPE.APPOINTMENT &&
        filters.some(
          ({ code, operator }) =>
            code === SEARCH_PARAMETER.DATE && operator === Operator.LESS_THAN,
        ),
    );
    renderHome(medplum);
    await screen.findByTestId("home-overview-error");
    expect(listUnavailableFacts()).toEqual(["next-visit"]);
    expect(screen.queryByTestId("next-visit")).not.toBeInTheDocument();
    isOlderVisitReadable = true;

    await tryAgain();

    await screen.findByTestId("next-visit");
    await expectNextVisit("Dec 23 · 2:16 PM", stay);
    expect(screen.queryByTestId("home-overview-error")).not.toBeInTheDocument();
  });
});

describe("Home, the status of the overview", () => {
  const LOADING_STATUS = "The overview is loading.";
  const LOADED_STATUS = "The overview has loaded.";
  const FAILED_STATUS = "The overview could not load.";
  const CURRENT_CARE_FAILED_STATUS =
    "The overview could not load Current care.";
  const NEXT_VISIT_FAILED_STATUS = "The overview could not load Next visit.";
  const CURRENT_CARE_AND_NEXT_VISIT_FAILED_STATUS =
    "The overview could not load Current care and Next visit.";
  const SINGLE_FAILURES = [
    ["active-care-plans", CURRENT_CARE_FAILED_STATUS],
    ["available-sources", "The overview could not load Available sources."],
    ["next-visit", NEXT_VISIT_FAILED_STATUS],
  ];

  it("holds the loading status from the first, then says once that the overview has loaded, when its last answer arrives, and names no plan, source or visit", async () => {
    const medplum = new MockClient({ profile: HomerSimpson });
    await createOverviewRecord(medplum);
    const { holdAnswers, releaseAnswers } = controlHomeAnswers(medplum);
    holdAnswers(...OVERVIEW_TEST_IDENTIFIERS);

    renderHome(medplum);
    const status = screen.getByTestId("home-overview-status");
    const statuses = recordStatuses(status);

    expect(status).toHaveAttribute("role", "status");
    expect(status).toHaveClass("visually-hidden");
    await waitUntilStatusMayChange();
    for (const testIdentifier of OVERVIEW_TEST_IDENTIFIERS) {
      expect(status.textContent).toBe(LOADING_STATUS);
      await releaseAnswers(testIdentifier);
      expect(await screen.findByTestId(testIdentifier)).toBeInTheDocument();
    }

    expect(screen.getByTestId("home-overview-status")).toBe(status);
    expect(screen.getByTestId("active-care-plans")).toHaveTextContent(
      /^1 ongoing plan$/,
    );
    expect(screen.getByTestId("available-sources")).toHaveTextContent(
      /^1 source$/,
    );
    expect(screen.getByTestId("next-visit")).toHaveTextContent("10:30 AM");
    expect(statuses).toEqual([LOADING_STATUS, LOADED_STATUS]);
  });

  it("keeps the loading status for half a second when the answers arrive at once, so a screen reader knows the status before it changes", async () => {
    const passTime = controlTime();

    renderHome(new MockClient({ profile: HomerSimpson }));
    const statuses = recordStatuses(screen.getByTestId("home-overview-status"));
    await passTime(STATUS_CHANGE_DELAY_MILLISECONDS - 1);

    for (const testIdentifier of OVERVIEW_TEST_IDENTIFIERS) {
      expect(screen.getByTestId(testIdentifier)).toBeInTheDocument();
    }
    expect(statuses).toEqual([LOADING_STATUS]);
    await passTime(1);

    expect(statuses).toEqual([LOADING_STATUS, LOADED_STATUS]);
  });

  it.each(SINGLE_FAILURES)(
    "leaves the failure to the error message until every answer is in, then says once which summary could not load, when only %s cannot be read",
    async (failingTestIdentifier, failedStatus) => {
      const medplum = new MockClient({ profile: HomerSimpson });
      const { failingNames, holdAnswers, releaseAnswers } =
        controlHomeAnswers(medplum);
      holdAnswers(...OVERVIEW_TEST_IDENTIFIERS);
      failingNames.add(failingTestIdentifier);

      renderHome(medplum);
      const status = screen.getByTestId("home-overview-status");
      const statuses = recordStatuses(status);
      await waitUntilStatusMayChange();
      await releaseAnswers(failingTestIdentifier);

      const error = await screen.findByTestId("home-overview-error");
      expect(error).toHaveAttribute("role", "alert");
      expect(error).not.toContainElement(status);
      expect(status).toBeEmptyDOMElement();
      for (const testIdentifier of OVERVIEW_TEST_IDENTIFIERS) {
        await releaseAnswers(testIdentifier);
      }

      await waitFor(() => expect(status.textContent).toBe(failedStatus));
      expect(statuses).toEqual([LOADING_STATUS, "", failedStatus]);
      expect(listUnavailableFacts()).toEqual([failingTestIdentifier]);
      expectOutsideEveryLiveRegion(screen.getByTestId("home-overview"));
    },
  );

  it.each([
    [
      ["active-care-plans", "available-sources"],
      "The overview could not load Current care and Available sources.",
    ],
    [
      ["active-care-plans", "next-visit"],
      CURRENT_CARE_AND_NEXT_VISIT_FAILED_STATUS,
    ],
    [
      ["available-sources", "next-visit"],
      "The overview could not load Available sources and Next visit.",
    ],
  ])(
    "names both summaries, and no other, when %s cannot be read",
    async (failingTestIdentifiers, failedStatus) => {
      const medplum = new MockClient({ profile: HomerSimpson });
      const { failingNames } = controlHomeAnswers(medplum);
      failingTestIdentifiers.forEach((testIdentifier) =>
        failingNames.add(testIdentifier),
      );

      renderHome(medplum);
      const status = screen.getByTestId("home-overview-status");
      const statuses = recordStatuses(status);

      await waitFor(() => expect(status.textContent).toBe(failedStatus));
      expect(statuses.filter(Boolean)).toEqual([LOADING_STATUS, failedStatus]);
      expect(listUnavailableFacts()).toEqual(failingTestIdentifiers);
    },
  );

  it("says that the overview could not load, that each retry is loading, and what came of it", async () => {
    const medplum = new MockClient({ profile: HomerSimpson });
    const { failingNames, holdAnswers, releaseAnswers } =
      controlHomeAnswers(medplum);
    OVERVIEW_TEST_IDENTIFIERS.forEach((testIdentifier) =>
      failingNames.add(testIdentifier),
    );

    renderHome(medplum);
    const status = screen.getByTestId("home-overview-status");
    await waitFor(() => expect(status.textContent).toBe(FAILED_STATUS));
    const statuses = recordStatuses(status);
    holdAnswers(...OVERVIEW_TEST_IDENTIFIERS);
    await tryAgain();
    expect(status.textContent).toBe(LOADING_STATUS);
    for (const testIdentifier of OVERVIEW_TEST_IDENTIFIERS) {
      await releaseAnswers(testIdentifier);
    }
    await waitFor(() => expect(status.textContent).toBe(FAILED_STATUS));
    failingNames.clear();
    holdAnswers("next-visit");
    await tryAgain();

    expect(await screen.findByTestId("available-sources")).toBeInTheDocument();
    expect(status.textContent).toBe(LOADING_STATUS);
    await releaseAnswers("next-visit");
    await waitFor(() => expect(status.textContent).toBe(LOADED_STATUS));
    expect(statuses).toEqual([
      FAILED_STATUS,
      LOADING_STATUS,
      "",
      FAILED_STATUS,
      LOADING_STATUS,
      LOADED_STATUS,
    ]);
  });

  it.each(SINGLE_FAILURES)(
    "says that the overview is loading, then what came of it, when a retry of %s fails again and when one succeeds",
    async (failingTestIdentifier, failedStatus) => {
      const medplum = new MockClient({ profile: HomerSimpson });
      const { failingNames } = controlHomeAnswers(medplum);
      failingNames.add(failingTestIdentifier);

      renderHome(medplum);
      const status = screen.getByTestId("home-overview-status");
      await waitFor(() => expect(status.textContent).toBe(failedStatus));
      const statuses = recordStatuses(status);
      await tryAgain();
      await waitFor(() =>
        expect(statuses.filter(Boolean)).toEqual([
          failedStatus,
          LOADING_STATUS,
          failedStatus,
        ]),
      );
      failingNames.clear();
      await tryAgain();

      await waitFor(() => expect(status.textContent).toBe(LOADED_STATUS));
      expect(statuses.filter(Boolean)).toEqual([
        failedStatus,
        LOADING_STATUS,
        failedStatus,
        LOADING_STATUS,
        LOADED_STATUS,
      ]);
    },
  );

  it.each(SINGLE_FAILURES)(
    "says that the overview is loading when the patient tries again after %s failed while the other summaries are still on their way",
    async (failingTestIdentifier) => {
      const medplum = new MockClient({ profile: HomerSimpson });
      const { failingNames, holdAnswers, releaseAnswers } =
        controlHomeAnswers(medplum);
      holdAnswers(...OVERVIEW_TEST_IDENTIFIERS);
      failingNames.add(failingTestIdentifier);

      renderHome(medplum);
      const status = screen.getByTestId("home-overview-status");
      const statuses = recordStatuses(status);
      await waitUntilStatusMayChange();
      await releaseAnswers(failingTestIdentifier);
      await waitFor(() => expect(status).toBeEmptyDOMElement());
      failingNames.clear();
      holdAnswers(failingTestIdentifier);
      await tryAgain();

      expect(status.textContent).toBe(LOADING_STATUS);
      for (const testIdentifier of OVERVIEW_TEST_IDENTIFIERS) {
        await releaseAnswers(testIdentifier);
      }
      await waitFor(() => expect(status.textContent).toBe(LOADED_STATUS));
      expect(statuses).toEqual([
        LOADING_STATUS,
        "",
        LOADING_STATUS,
        LOADED_STATUS,
      ]);
    },
  );

  it.each(OVERVIEW_TEST_IDENTIFIERS)(
    "says on a return to Home that the overview is loading, beside the answers it still shows, until all three new ones arrive, %s last",
    async (lastTestIdentifier) => {
      const medplum = new MockClient({ profile: HomerSimpson });
      await createOverviewRecord(medplum);
      const { holdAnswers, releaseAnswers } = controlHomeAnswers(medplum);

      await returnToHome(medplum, () =>
        holdAnswers(...OVERVIEW_TEST_IDENTIFIERS),
      );
      const status = screen.getByTestId("home-overview-status");
      const statuses = recordStatuses(status);
      await waitUntilStatusMayChange();
      for (const testIdentifier of OVERVIEW_TEST_IDENTIFIERS) {
        expect(screen.getByTestId(testIdentifier)).toBeInTheDocument();
        if (testIdentifier !== lastTestIdentifier) {
          await releaseAnswers(testIdentifier);
        }
      }
      expect(statuses).toEqual([LOADING_STATUS]);
      await releaseAnswers(lastTestIdentifier);

      await waitFor(() => expect(status.textContent).toBe(LOADED_STATUS));
      expect(statuses).toEqual([LOADING_STATUS, LOADED_STATUS]);
    },
  );

  it.each([
    [["active-care-plans"], "The overview could not update Current care."],
    [["available-sources"], "The overview could not update Available sources."],
    [["next-visit"], "The overview could not update Next visit."],
    [
      OVERVIEW_TEST_IDENTIFIERS,
      "The overview could not update Current care, Available sources, and Next visit.",
    ],
  ])(
    "keeps every last answer on a return to Home, with the error above them, and says what it could not update, when %s cannot be read again, until a retry succeeds",
    async (failingTestIdentifiers, failedStatus) => {
      const medplum = new MockClient({ profile: HomerSimpson });
      await createOverviewRecord(medplum);
      const { failingNames } = controlHomeAnswers(medplum);

      await returnToHome(medplum, () =>
        failingTestIdentifiers.forEach((testIdentifier) =>
          failingNames.add(testIdentifier),
        ),
      );
      const status = screen.getByTestId("home-overview-status");
      const statuses = recordStatuses(status);

      expect(
        await screen.findByTestId("home-overview-error"),
      ).toBeInTheDocument();
      await waitFor(() => expect(status.textContent).toBe(failedStatus));
      expect(screen.getByTestId("active-care-plans")).toHaveTextContent(
        /^1 ongoing plan/,
      );
      expect(screen.getByTestId("available-sources")).toHaveTextContent(
        /^1 source/,
      );
      expect(screen.getByTestId("next-visit")).toHaveTextContent("10:30 AM");
      expect(screen.getByTestId("next-visit-link")).toBeInTheDocument();
      expect(listOutdatedParts()).toEqual(failingTestIdentifiers);
      failingNames.clear();
      await tryAgain();

      await waitFor(() => expect(status.textContent).toBe(LOADED_STATUS));
      expect(statuses.filter(Boolean)).toEqual([
        LOADING_STATUS,
        failedStatus,
        LOADING_STATUS,
        LOADED_STATUS,
      ]);
    },
  );

  it.each(["available-sources", "current-care", "last-received"])(
    "says that the overview is loading when the patient tries again on a return to Home after %s failed, though its last answer stays on screen, while a summary is still on its way",
    async (failingTestIdentifier) => {
      const medplum = new MockClient({ profile: HomerSimpson });
      const { failingNames, holdAnswers, releaseAnswers } =
        controlHomeAnswers(medplum);

      await returnToHome(medplum, () => {
        holdAnswers("next-visit");
        failingNames.add(failingTestIdentifier);
      });
      const status = screen.getByTestId("home-overview-status");
      const statuses = recordStatuses(status);
      expect(
        await screen.findByTestId("home-overview-error"),
      ).toBeInTheDocument();
      await waitFor(() => expect(status).toBeEmptyDOMElement());
      expect(screen.getByTestId(failingTestIdentifier)).toBeInTheDocument();
      failingNames.clear();
      await tryAgain();

      expect(status.textContent).toBe(LOADING_STATUS);
      await releaseAnswers("next-visit");
      await waitFor(() => expect(status.textContent).toBe(LOADED_STATUS));
      expect(statuses).toEqual([
        LOADING_STATUS,
        "",
        LOADING_STATUS,
        LOADED_STATUS,
      ]);
    },
  );

  it.each(["current-care", "last-received"])(
    "says that the overview has loaded when only %s, which is not part of it, cannot be read",
    async (failingTestIdentifier) => {
      const medplum = new MockClient({ profile: HomerSimpson });
      const { failingNames } = controlHomeAnswers(medplum);
      failingNames.add(failingTestIdentifier);

      renderHome(medplum);
      const status = screen.getByTestId("home-overview-status");
      const statuses = recordStatuses(status);

      expect(
        await screen.findByTestId("home-overview-error"),
      ).toHaveTextContent(constant.DEFAULT_ERROR_MESSAGE);
      expect(
        await screen.findByTestId(`${failingTestIdentifier}-unavailable`),
      ).toBeInTheDocument();
      await waitFor(() => expect(status.textContent).toBe(LOADED_STATUS));
      expect(statuses).toEqual([LOADING_STATUS, LOADED_STATUS]);
    },
  );

  it("shows the general message and Try again when Medplum fails unexpectedly", async () => {
    renderHome(
      new MockClient({
        profile: HomerSimpson,
        fetch: async () => internalServerErrorResponse(),
      }),
    );

    expect(
      await screen.findByTestId("home-overview-error", {}, { timeout: 5000 }),
    ).toHaveTextContent(constant.DEFAULT_ERROR_MESSAGE);
    expect(
      within(screen.getByTestId("home-overview-retry")).getByRole("button"),
    ).toBeInTheDocument();
  }, 15000);
});

describe("Home, the welcome while the record is empty", () => {
  type PatientRecordType =
    (typeof PATIENT_RECORD_SEARCHES)[number]["resourceType"];

  const riley = createReference(newPatient);

  const RECORD_NOT_SHOWN_ON_HOME: Record<PatientRecordType, Resource> = {
    [RESOURCE_TYPE.ALLERGY_INTOLERANCE]: {
      resourceType: RESOURCE_TYPE.ALLERGY_INTOLERANCE,
      patient: riley,
      clinicalStatus: codeFrom(
        CODE_SYSTEM.ALLERGY_INTOLERANCE_CLINICAL,
        ALLERGY_INTOLERANCE_CLINICAL_STATUS.ACTIVE,
      ),
      code: { text: "Penicillin" },
    },
    [RESOURCE_TYPE.APPOINTMENT]: {
      resourceType: RESOURCE_TYPE.APPOINTMENT,
      status: APPOINTMENT_STATUS.CANCELLED,
      participant: [
        { actor: riley, status: APPOINTMENT_PARTICIPANT_STATUS.ACCEPTED },
      ],
    },
    [RESOURCE_TYPE.CARE_PLAN]: {
      resourceType: RESOURCE_TYPE.CARE_PLAN,
      status: CARE_PLAN_STATUS.DRAFT,
      intent: CARE_PLAN_INTENT.PLAN,
      subject: riley,
    },
    [RESOURCE_TYPE.CARE_TEAM]: {
      resourceType: RESOURCE_TYPE.CARE_TEAM,
      status: CARE_TEAM_STATUS.ACTIVE,
      subject: riley,
      participant: [{ member: doctor }],
    },
    [RESOURCE_TYPE.CONDITION]: {
      resourceType: RESOURCE_TYPE.CONDITION,
      subject: riley,
      clinicalStatus: codeFrom(
        CODE_SYSTEM.CONDITION_CLINICAL,
        CONDITION_CLINICAL_STATUS.ACTIVE,
      ),
      code: { text: "Eczema" },
    },
    [RESOURCE_TYPE.DEVICE]: {
      resourceType: RESOURCE_TYPE.DEVICE,
      patient: riley,
      type: { text: "Insulin pump" },
    },
    [RESOURCE_TYPE.DIAGNOSTIC_REPORT]: {
      resourceType: RESOURCE_TYPE.DIAGNOSTIC_REPORT,
      status: DIAGNOSTIC_REPORT_STATUS.FINAL,
      code: { text: "Vitamin D" },
      subject: riley,
    },
    [RESOURCE_TYPE.FAMILY_MEMBER_HISTORY]: {
      resourceType: RESOURCE_TYPE.FAMILY_MEMBER_HISTORY,
      status: FAMILY_MEMBER_HISTORY_STATUS.COMPLETED,
      patient: riley,
      relationship: { text: "Mother" },
    },
    [RESOURCE_TYPE.GOAL]: {
      resourceType: RESOURCE_TYPE.GOAL,
      lifecycleStatus: GOAL_LIFECYCLE_STATUS.ACTIVE,
      description: { text: "Fewer eczema flare-ups" },
      subject: riley,
    },
    [RESOURCE_TYPE.IMMUNIZATION]: {
      resourceType: RESOURCE_TYPE.IMMUNIZATION,
      status: IMMUNIZATION_STATUS.COMPLETED,
      vaccineCode: { text: "Influenza vaccine" },
      patient: riley,
      occurrenceDateTime: "2025-10-06",
    },
    [RESOURCE_TYPE.MEDICATION_REQUEST]: {
      resourceType: RESOURCE_TYPE.MEDICATION_REQUEST,
      status: MEDICATION_REQUEST_STATUS.ACTIVE,
      intent: MEDICATION_REQUEST_INTENT.ORDER,
      medicationCodeableConcept: { text: "Triamcinolone 0.1% cream" },
      subject: riley,
    },
    [RESOURCE_TYPE.OBSERVATION]: {
      resourceType: RESOURCE_TYPE.OBSERVATION,
      status: OBSERVATION_STATUS.FINAL,
      code: { text: "Body weight" },
      subject: riley,
    },
    [RESOURCE_TYPE.PROCEDURE]: {
      resourceType: RESOURCE_TYPE.PROCEDURE,
      status: PROCEDURE_STATUS.COMPLETED,
      code: { text: "Skin biopsy" },
      subject: riley,
    },
    [RESOURCE_TYPE.SERVICE_REQUEST]: {
      resourceType: RESOURCE_TYPE.SERVICE_REQUEST,
      status: SERVICE_REQUEST_STATUS.ACTIVE,
      intent: SERVICE_REQUEST_INTENT.ORDER,
      code: { text: "Patch testing" },
      subject: riley,
    },
  };

  const WHAT_COMES_NEXT =
    "Your records appear here as the clinics and hospitals you visit are connected. Each record names its source.";

  const bookVisit = (medplum: MockClient) =>
    createAppointment(
      medplum,
      APPOINTMENT_STATUS.BOOKED,
      daysFromNow(3, 10, 30),
      {
        participant: [
          { actor: riley, status: APPOINTMENT_PARTICIPANT_STATUS.ACCEPTED },
        ],
      },
    );

  const expectNoWelcomeOnceRecordsAreChecked = async (
    executeBatch: ReturnType<typeof interceptBatches>,
    expectedBatchCount: number,
  ) => {
    await waitUntilEveryPartHasLoaded();
    expect(executeBatch).toHaveBeenCalledTimes(expectedBatchCount);
    await act(async () => {
      await Promise.all(executeBatch.mock.results.map(({ value }) => value));
    });
    expect(screen.queryByTestId("home-welcome")).not.toBeInTheDocument();
  };

  beforeAll(() => {
    Object.values(RECORD_NOT_SHOWN_ON_HOME).forEach(assertValidResource);
  });

  it("opens with a heading and a text that welcome the patient by name and say what comes next, read after the greeting and before the overview, outside every live region", async () => {
    renderHome(new MockClient({ profile: newPatient }));

    const welcome = await screen.findByTestId("home-welcome");
    expect(welcome).toHaveRole("region");
    expect(welcome).toHaveAccessibleName("Your account is ready");
    expect(screen.getByTestId("home-welcome-heading").tagName).toBe("H2");
    expect(screen.getByTestId("home-welcome-text").textContent).toBe(
      `Welcome, Riley. ${WHAT_COMES_NEXT}`,
    );
    expect(
      within(screen.getByTestId("home"))
        .getAllByRole("heading")
        .map(({ textContent }) => textContent),
    ).toEqual([
      "Hello, Riley",
      "Your account is ready",
      "Current care",
      "Your health profile",
      "Connected records",
    ]);
    expect(
      welcome.compareDocumentPosition(screen.getByTestId("home-overview")),
    ).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    expectOutsideEveryLiveRegion(welcome);
  });

  it("leaves what Home says of an empty record as it is below the welcome", async () => {
    renderHome(new MockClient({ profile: newPatient }));

    await screen.findByTestId("home-welcome");
    expect(
      HOME_PART_TEST_IDENTIFIERS.map(
        (testIdentifier) => screen.getByTestId(testIdentifier).textContent,
      ),
    ).toEqual([
      "No ongoing plans",
      "No sources",
      "None booked",
      "No care plans available",
      "No records received yet.",
    ]);
  });

  it("welcomes a patient whose record has no name without one", async () => {
    renderHome(new MockClient({ profile: { ...newPatient, name: undefined } }));

    expect((await screen.findByTestId("home-welcome-text")).textContent).toBe(
      `Welcome. ${WHAT_COMES_NEXT}`,
    );
  });

  it.each(
    PATIENT_RECORD_SEARCHES.flatMap(({ resourceType }) => [
      { origin: "with no source", resourceType, source: undefined },
      {
        origin: "from a clinic",
        resourceType,
        source: oakDermatology.address,
      },
    ]),
  )(
    "shows no welcome to a patient whose only record is of type $resourceType, $origin",
    async ({ resourceType, source }) => {
      const medplum = new MockClient({ profile: newPatient });
      await medplum.createResource<Resource>({
        ...RECORD_NOT_SHOWN_ON_HOME[resourceType],
        meta: { source },
      });
      const executeBatch = vi.spyOn(medplum, "executeBatch");

      renderHome(medplum);

      await expectNoWelcomeOnceRecordsAreChecked(executeBatch, source ? 1 : 2);
    },
  );

  it("shows no welcome to a patient whose only record is a visit they booked, though no clinic has sent a record yet", async () => {
    const medplum = new MockClient({ profile: newPatient });
    await bookVisit(medplum);
    const executeBatch = vi.spyOn(medplum, "executeBatch");

    renderHome(medplum);

    await expectNoWelcomeOnceRecordsAreChecked(executeBatch, 2);
    expect(screen.getByTestId("last-received")).toHaveTextContent(
      /^No records received yet\.$/,
    );
  });

  it("welcomes a patient with a connected source and no record yet, though another patient has one", async () => {
    const medplum = new MockClient({ profile: newPatient });
    await createRecordSources(medplum, [oakDermatology], riley);
    includeListedOrganizations(medplum);
    await createPlan(medplum, { subject: createReference(HomerSimpson) });

    renderHome(medplum);

    expect(await screen.findByTestId("home-welcome")).toBeInTheDocument();
    expect(screen.getByTestId("available-sources")).toHaveTextContent(
      /^1 source$/,
    );
  });

  it("asks for the newest record of each type again, whatever its source, only once it finds that no source sent one", async () => {
    const medplum = new MockClient({ profile: newPatient });
    const executeBatch = vi.spyOn(medplum, "executeBatch");

    renderHome(medplum);
    await screen.findByTestId("home-welcome");

    expect(executeBatch).toHaveBeenCalledTimes(2);
    const [, [bundle]] = executeBatch.mock.calls;
    expect(listBatchSearches(bundle)).toEqual(
      RECORD_TYPES_WITH_PATIENT_PARAMETER.map(([resourceType, code]) => ({
        count: 1,
        filters: [
          {
            code,
            operator: Operator.EQUALS,
            value: getReferenceString(newPatient),
          },
        ],
        resourceType,
        sortRules: [{ code: SEARCH_PARAMETER.LAST_UPDATED, descending: true }],
      })),
    );
  });

  it.each(HOME_PART_TEST_IDENTIFIERS)(
    "shows no welcome while only %s is still loading, and welcomes the patient once it has loaded",
    async (lastTestIdentifier) => {
      const medplum = new MockClient({ profile: newPatient });
      const { holdAnswers, releaseAnswers } = controlHomeAnswers(medplum);
      holdAnswers(lastTestIdentifier);

      renderHome(medplum);
      for (const testIdentifier of HOME_PART_TEST_IDENTIFIERS) {
        await screen.findByTestId(
          testIdentifier === lastTestIdentifier
            ? `${testIdentifier}-loading`
            : testIdentifier,
        );
      }
      await waitUntilStatusMayChange();

      expect(screen.queryByTestId("home-welcome")).not.toBeInTheDocument();
      await releaseAnswers(lastTestIdentifier);
      expect(await screen.findByTestId("home-welcome")).toBeInTheDocument();
    },
  );

  it.each(HOME_PART_TEST_IDENTIFIERS)(
    "shows no welcome when only %s cannot be read, and welcomes the patient once a retry reads it",
    async (failingTestIdentifier) => {
      const medplum = new MockClient({ profile: newPatient });
      const { failingNames, holdAnswers, releaseAnswers } =
        controlHomeAnswers(medplum);
      failingNames.add(failingTestIdentifier);

      renderHome(medplum);
      for (const testIdentifier of HOME_PART_TEST_IDENTIFIERS) {
        await screen.findByTestId(
          testIdentifier === failingTestIdentifier
            ? `${testIdentifier}-unavailable`
            : testIdentifier,
        );
      }
      await waitUntilStatusMayChange();

      expect(screen.queryByTestId("home-welcome")).not.toBeInTheDocument();
      failingNames.clear();
      holdAnswers(failingTestIdentifier);
      await tryAgain();
      await waitUntilStatusMayChange();
      expect(screen.getByTestId("home-overview-error")).toBeInTheDocument();
      expect(screen.queryByTestId("home-welcome")).not.toBeInTheDocument();
      await releaseAnswers(failingTestIdentifier);
      expect(await screen.findByTestId("home-welcome")).toBeInTheDocument();
      expect(
        screen.queryByTestId("home-overview-error"),
      ).not.toBeInTheDocument();
    },
  );

  it("shows an error and no welcome, and still says that no records were received, when Home cannot learn whether there is any other record, until a retry tells it", async () => {
    const medplum = new MockClient({ profile: newPatient });
    const { answer, failingNames, holdAnswers, releaseAnswers } =
      controlAnswers<string>();
    let batchCount = 0;
    interceptBatches(medplum, (executeBatch) => {
      batchCount += 1;
      return answer(
        batchCount % 2 === 0 ? "record-check" : "last-received",
        executeBatch,
      );
    });
    failingNames.add("record-check");

    renderHome(medplum);

    expect(await screen.findByTestId("home-overview-error")).toHaveTextContent(
      constant.DEFAULT_ERROR_MESSAGE,
    );
    expect(screen.getByTestId("last-received")).toHaveTextContent(
      /^No records received yet\.$/,
    );
    expect(screen.queryByTestId("home-welcome")).not.toBeInTheDocument();
    failingNames.clear();
    holdAnswers("last-received", "record-check");
    await tryAgain();
    expect(screen.getByTestId("home-overview-error")).toBeInTheDocument();
    expect(screen.queryByTestId("home-welcome")).not.toBeInTheDocument();
    await releaseAnswers("last-received");
    expect(screen.getByTestId("home-overview-error")).toBeInTheDocument();
    expect(screen.queryByTestId("home-welcome")).not.toBeInTheDocument();
    await releaseAnswers("record-check");
    expect(await screen.findByTestId("home-welcome")).toBeInTheDocument();
  });

  it("shows no error from asking whether there is any other record once a retry finds that a clinic has sent one", async () => {
    const medplum = new MockClient({ profile: newPatient });
    let batchCount = 0;
    interceptBatches(medplum, (executeBatch) => {
      batchCount += 1;
      return batchCount === 2
        ? Promise.reject(networkFailure())
        : executeBatch();
    });

    renderHome(medplum);
    await screen.findByTestId("home-overview-error");
    await medplum.createResource<Resource>({
      ...RECORD_NOT_SHOWN_ON_HOME[RESOURCE_TYPE.OBSERVATION],
      meta: { source: oakDermatology.address },
    });
    await tryAgain();

    await waitFor(() =>
      expect(screen.getByTestId("last-received")).toHaveTextContent("Received"),
    );
    await waitUntilStatusMayChange();
    expect(screen.queryByTestId("home-overview-error")).not.toBeInTheDocument();
    expect(screen.queryByTestId("home-welcome")).not.toBeInTheDocument();
  });

  it("shows no welcome until every read that a retry asks again has answered", async () => {
    const medplum = new MockClient({ profile: newPatient });
    const { failingNames, holdAnswers, releaseAnswers } =
      controlHomeAnswers(medplum);
    await returnToHome(medplum, () => {
      failingNames.add("active-care-plans");
      failingNames.add("next-visit");
    });
    await screen.findByTestId("home-overview-error");
    failingNames.clear();
    holdAnswers("active-care-plans", "next-visit");
    await tryAgain();
    await releaseAnswers("next-visit");
    await waitUntilStatusMayChange();

    expect(screen.getByTestId("home-overview-error")).toBeInTheDocument();
    expect(screen.queryByTestId("home-welcome")).not.toBeInTheDocument();
    await releaseAnswers("active-care-plans");
    expect(await screen.findByTestId("home-welcome")).toBeInTheDocument();
  });

  it("keeps the welcome on a return to Home until the patient's first record arrives", async () => {
    const medplum = new MockClient({ profile: newPatient });
    const { holdAnswers, releaseAnswers } = controlHomeAnswers(medplum);
    const { rerender } = render(homeInsideProviders(medplum));
    await screen.findByTestId("home-welcome");
    rerender(homeInsideProviders(medplum, false));
    await medplum.createResource<Resource>({
      ...RECORD_NOT_SHOWN_ON_HOME[RESOURCE_TYPE.OBSERVATION],
      meta: { source: oakDermatology.address },
    });
    holdAnswers("last-received");
    rerender(homeInsideProviders(medplum));

    expect(screen.getByTestId("home-welcome")).toBeInTheDocument();
    await releaseAnswers("last-received");

    await waitFor(() =>
      expect(screen.queryByTestId("home-welcome")).not.toBeInTheDocument(),
    );
    expect(screen.getByTestId("last-received")).toHaveTextContent("Received");
  });

  it.each([
    {
      heldTestIdentifiers: ["active-care-plans", "current-care"],
      recordName: "a booked visit",
      createShownRecord: bookVisit,
    },
    {
      heldTestIdentifiers: ["next-visit", "current-care"],
      recordName: "a count of ongoing plans",
      createShownRecord: (medplum: MockClient) =>
        createCarePlan(medplum, CARE_PLAN_STATUS.ACTIVE, { subject: riley }),
    },
    {
      heldTestIdentifiers: ["next-visit", "active-care-plans"],
      recordName: "a plan under Current care",
      createShownRecord: (medplum: MockClient) =>
        createCarePlan(medplum, CARE_PLAN_STATUS.COMPLETED, { subject: riley }),
    },
  ])(
    "takes the welcome away on a return to Home as soon as Home shows $recordName, before the other answers arrive",
    async ({ createShownRecord, heldTestIdentifiers }) => {
      const medplum = new MockClient({ profile: newPatient });
      const { holdAnswers } = controlHomeAnswers(medplum);
      const { rerender } = render(homeInsideProviders(medplum));
      await screen.findByTestId("home-welcome");
      rerender(homeInsideProviders(medplum, false));
      await createShownRecord(medplum);
      holdAnswers("last-received", ...heldTestIdentifiers);
      rerender(homeInsideProviders(medplum));

      expect(screen.getByTestId("home-welcome")).toBeInTheDocument();
      await waitFor(() =>
        expect(screen.queryByTestId("home-welcome")).not.toBeInTheDocument(),
      );
      expect(screen.getByTestId("last-received")).toHaveTextContent(
        /^No records received yet\.$/,
      );
    },
  );

  it.each(HOME_PART_TEST_IDENTIFIERS)(
    "takes the welcome away on a return to Home when %s cannot be read again, and brings it back once a retry reads it",
    async (failingTestIdentifier) => {
      const medplum = new MockClient({ profile: newPatient });
      const { failingNames, holdAnswers, releaseAnswers } =
        controlHomeAnswers(medplum);

      const { rerender } = render(homeInsideProviders(medplum));
      await screen.findByTestId("home-welcome");
      rerender(homeInsideProviders(medplum, false));
      failingNames.add(failingTestIdentifier);
      rerender(homeInsideProviders(medplum));

      expect(screen.getByTestId("home-welcome")).toBeInTheDocument();
      expect(
        await screen.findByTestId("home-overview-error"),
      ).toBeInTheDocument();
      expect(screen.queryByTestId("home-welcome")).not.toBeInTheDocument();
      failingNames.clear();
      holdAnswers(failingTestIdentifier);
      await tryAgain();
      await waitUntilStatusMayChange();
      expect(screen.getByTestId("home-overview-error")).toBeInTheDocument();
      expect(screen.queryByTestId("home-welcome")).not.toBeInTheDocument();
      await releaseAnswers(failingTestIdentifier);
      expect(await screen.findByTestId("home-welcome")).toBeInTheDocument();
      expect(
        screen.queryByTestId("home-overview-error"),
      ).not.toBeInTheDocument();
    },
  );
});

describe("Home, trying again", () => {
  const controlNamedAnswers = (medplum: MockClient) => {
    const answers = controlHomeAnswers(medplum);
    const search = vi.mocked(medplum.search);
    const executeBatch = vi.mocked(medplum.executeBatch);
    const listReads = () => [
      ...search.mock.calls.map(([resourceType, query]) =>
        nameHomeSearch(resourceType, query),
      ),
      ...executeBatch.mock.calls.map(() => "last-received"),
    ];
    const forgetReads = () => {
      search.mockClear();
      executeBatch.mockClear();
    };
    return { ...answers, forgetReads, listReads };
  };

  const failReadBehindNotice = (medplum: MockClient, failingName: string) =>
    failBehindNotice({
      answers: controlHomeAnswers(medplum),
      errorTestIdentifier: "home-overview-error",
      failingName,
      focusTargetTestIdentifier: "home-greeting",
      retryTestIdentifier: "home-overview-retry",
    });

  it.each(HOME_PART_TEST_IDENTIFIERS)(
    "asks again for %s alone when nothing else failed",
    async (failingTestIdentifier) => {
      const medplum = new MockClient({ profile: HomerSimpson });
      await createOverviewRecord(medplum);
      const { failingNames, forgetReads, listReads } =
        controlNamedAnswers(medplum);
      failingNames.add(failingTestIdentifier);
      renderHome(medplum);
      await screen.findByTestId(`${failingTestIdentifier}-unavailable`);
      expect(new Set(listReads())).toEqual(new Set(HOME_PART_TEST_IDENTIFIERS));
      await waitUntilStatusMayChange();
      failingNames.clear();
      forgetReads();

      await tryAgain();

      expect(
        await screen.findByTestId(failingTestIdentifier),
      ).toBeInTheDocument();
      await waitFor(() =>
        expect(
          screen.queryByTestId("home-overview-error"),
        ).not.toBeInTheDocument(),
      );
      expect(new Set(listReads())).toEqual(new Set([failingTestIdentifier]));
    },
  );

  it("asks again next for the one of two reads that failed a second time, and keeps the error until it answers", async () => {
    const medplum = new MockClient({ profile: HomerSimpson });
    await createOverviewRecord(medplum);
    const { failingNames, forgetReads, listReads } =
      controlNamedAnswers(medplum);
    failingNames.add("active-care-plans").add("next-visit");
    renderHome(medplum);
    await screen.findByTestId("next-visit-unavailable");
    await screen.findByTestId("active-care-plans-unavailable");
    failingNames.delete("active-care-plans");
    forgetReads();

    await tryAgain();
    await waitFor(() =>
      expect(
        screen.getByTestId("home-overview-retry-status"),
      ).not.toBeEmptyDOMElement(),
    );
    expect(listReads().sort()).toEqual(["active-care-plans", "next-visit"]);
    expect(screen.getByTestId("active-care-plans")).toBeInTheDocument();
    expect(screen.getByTestId("home-overview-error")).toBeInTheDocument();
    failingNames.clear();
    forgetReads();
    await tryAgain();

    expect(await screen.findByTestId("next-visit")).toBeInTheDocument();
    expect(new Set(listReads())).toEqual(new Set(["next-visit"]));
    await waitFor(() =>
      expect(
        screen.queryByTestId("home-overview-error"),
      ).not.toBeInTheDocument(),
    );
  });

  it("asks once when Try again is pressed twice while it asks", async () => {
    const medplum = new MockClient({ profile: HomerSimpson });
    const { failingNames, forgetReads, holdAnswers, listReads } =
      controlNamedAnswers(medplum);
    failingNames.add("available-sources");
    renderHome(medplum);
    await screen.findByTestId("home-overview-error");
    forgetReads();
    holdAnswers("available-sources");

    await tryAgain();
    await tryAgain();
    await waitUntilStatusMayChange();

    expect(listReads()).toEqual(["available-sources"]);
    expect(screen.getByTestId("home-overview-error")).toHaveTextContent(
      constant.DEFAULT_ERROR_MESSAGE,
    );
  });

  it.each(HOME_PART_TEST_IDENTIFIERS)(
    "keeps the error and focus on Try again while it asks again for %s, says each time that it failed again, and moves focus to the heading once it answers",
    async (failingTestIdentifier) => {
      const medplum = new MockClient({ profile: HomerSimpson });
      const retryNotice = failReadBehindNotice(medplum, failingTestIdentifier);
      renderHome(medplum);

      await expectNoticeThroughRetries(retryNotice);
    },
  );

  it("leaves focus on another control, where the patient moved it while Try again asked again", async () => {
    const medplum = new MockClient({ profile: HomerSimpson });
    const retryNotice = failReadBehindNotice(medplum, "available-sources");
    renderHome(medplum);

    await expectFocusLeftWhereMoved(retryNotice);
  });

  it.each([
    ["does not say that the retry failed when it worked", false, ""],
    [
      "says that the retry failed when it did",
      true,
      "Tried again. It did not work.",
    ],
  ])(
    "%s, while another read, which nobody retried, failed for the first time",
    async (_, isVisitFailingAgain, expectedStatus) => {
      const medplum = new MockClient({ profile: HomerSimpson });
      const { failingNames, holdAnswers, releaseAnswers } =
        controlHomeAnswers(medplum);
      failingNames.add("active-care-plans").add("next-visit");
      holdAnswers("active-care-plans");
      renderHome(medplum);
      const error = await screen.findByTestId("home-overview-error");
      holdAnswers("next-visit");
      await tryAgain();
      await releaseAnswers("active-care-plans");
      const status = screen.getByTestId("home-overview-retry-status");
      expect(status.textContent).toBe("Trying again…");
      if (!isVisitFailingAgain) {
        failingNames.delete("next-visit");
      }

      await releaseAnswers("next-visit");

      await waitFor(() => expect(status.textContent).toBe(expectedStatus));
      expect(screen.getByTestId("home-overview-error")).toBe(error);
      expect(
        screen.getByTestId("active-care-plans-unavailable"),
      ).toBeInTheDocument();
    },
  );

  it.each(HOME_PART_TEST_IDENTIFIERS)(
    "marks %s alone as not updated when it is the only answer that could not be read again, until a retry reads it",
    async (failingTestIdentifier) => {
      const medplum = new MockClient({ profile: HomerSimpson });
      await createOverviewRecord(medplum);
      const { failingNames } = controlHomeAnswers(medplum);
      await returnToHome(medplum, () =>
        failingNames.add(failingTestIdentifier),
      );

      const outdated = await screen.findByTestId(
        `${failingTestIdentifier}-outdated`,
      );
      expect(outdated).toHaveTextContent(/^Could not update$/);
      expect(outdated).toBeVisible();
      expect(listOutdatedParts()).toEqual([failingTestIdentifier]);
      failingNames.clear();
      await tryAgain();

      await waitFor(() => expect(listOutdatedParts()).toEqual([]));
    },
  );

  it("shows the message of the first read that failed, in the order of the page, and once a retry reads that one, the message of the other", async () => {
    const medplum = new MockClient({ profile: HomerSimpson });
    const messages = new Map([
      ["available-sources", "The sources did not answer."],
      ["next-visit", "The visits did not answer."],
    ]);
    interceptSearches(medplum, (search, resourceType, query) => {
      const message = messages.get(nameHomeSearch(resourceType, query));
      return message
        ? Promise.reject(new OperationOutcomeError(badRequest(message)))
        : search();
    });
    renderHome(medplum);
    await screen.findByTestId("next-visit-unavailable");
    await screen.findByTestId("available-sources-unavailable");

    expect(screen.getByTestId("home-overview-error")).toHaveTextContent(
      "The sources did not answer.",
    );
    messages.delete("available-sources");
    await tryAgain();

    await waitFor(() =>
      expect(screen.getByTestId("home-overview-error")).toHaveTextContent(
        "The visits did not answer.",
      ),
    );
    expect(screen.getByTestId("available-sources")).toBeInTheDocument();
  });
});
