import {
  createReference,
  formatSearchQuery,
  getReferenceString,
  Operator,
  parseSearchRequest,
  type Filter,
  type SearchRequest,
} from "@medplum/core";
import type {
  AllergyIntolerance,
  Bundle,
  CodeableConcept,
  Condition,
  HumanName,
  MedicationRequest,
  Patient,
  ResourceType,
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
import {
  createMemoryRouter,
  Outlet,
  RouterProvider,
  type RouteObject,
} from "react-router";
import { describe, expect, it, vi, type MockInstance } from "vitest";

import constant from "../../constants";
import {
  ALLERGY_INTOLERANCE_CLINICAL_STATUS,
  ALLERGY_INTOLERANCE_VERIFICATION_STATUS,
  BUNDLE_LINK_RELATION,
  CARE_PLAN_STATUS,
  CODE_SYSTEM,
  HUMAN_NAME_USE,
  MEDICATION_REQUEST_ELEMENT,
  MEDICATION_REQUEST_INTENT,
  MEDICATION_REQUEST_STATUS,
  RESOURCE_TYPE,
  SEARCH_PARAMETER,
  SEARCH_TOTAL,
  SEARCH_VALUE_SEPARATOR,
} from "../../constants/fhir";
import { RECORD_SOURCE_TEXT } from "../../constants/record-source-text";
import routes, { HEALTH_RECORDS_TAB } from "../../constants/routes";
import { STATUS_CHANGE_DELAY_MILLISECONDS } from "../../hooks/settled-status.hook";
import {
  AllergyIntoleranceProvider,
  AppointmentProvider,
  BookingAccessProvider,
  CarePlanProvider,
  HealthRecordAccessProvider,
  MedicationRequestProvider,
  PatientProvider,
  RecordSourceProvider,
} from "../../providers";
import {
  CARE_PLAN_COUNT_CASES,
  createCarePlans,
} from "../../test-care-plan-count";
import { KEY_CODE } from "../../test-key-code";
import {
  controlAnswers,
  controlTime,
  expectOutsideEveryLiveRegion,
  recordStatuses,
  waitUntilStatusMayChange,
} from "../../test-load-status";
import {
  addListedOrganizations,
  buildPolicyWithout,
  codeFrom,
  createAllergyIntolerance,
  createCarePlan,
  createMedicationRequest,
  createRecordSources,
  harborLaboratory,
  includeListedOrganizations,
  interceptBatches,
  interceptSearches,
  internalServerErrorResponse,
  leaveOutReceivedRecords,
  mapleDental,
  networkFailure,
  oakDermatology,
  portalPolicy,
  RECEIVED_AT,
  receiveRecordsAt,
} from "../../test-medplum";
import { TestProviders } from "../../test-providers";
import {
  controlSearches,
  expectFocusLeftWhereMoved,
  expectNoticeThroughRetries,
  failBehindNotice,
  WAYS_TO_MOVE_ON,
} from "../../test-retry-notice";
import { showDatesInChicago, showDatesInTimeZone } from "../../test-time-zone";
import Home from "../home/home.page";
import HealthProfile from "./health-profile.page";

const homer = createReference(HomerSimpson);

const clinicVerification = {
  system: "http://example.org/clinic-verification",
  code: "awaiting-challenge",
};

const createConfirmedAllergyIntolerance = (
  medplum: MockClient,
  code: CodeableConcept | undefined,
  recordedDate: string | undefined,
): Promise<AllergyIntolerance> =>
  createAllergyIntolerance(medplum, code, recordedDate, {
    verificationStatus: codeFrom(
      CODE_SYSTEM.ALLERGY_INTOLERANCE_VERIFICATION,
      ALLERGY_INTOLERANCE_VERIFICATION_STATUS.CONFIRMED,
    ),
  });

const healthProfileWithItsProviders = (
  <HealthRecordAccessProvider>
    <MedicationRequestProvider>
      <AllergyIntoleranceProvider>
        <HealthProfile />
      </AllergyIntoleranceProvider>
    </MedicationRequestProvider>
  </HealthRecordAccessProvider>
);

const renderRoutes = (
  medplum: MockClient,
  routeObjects: RouteObject[],
  firstPath: string,
) => {
  const router = createMemoryRouter(routeObjects, {
    initialEntries: [firstPath],
  });
  render(
    <TestProviders medplum={medplum}>
      <PatientProvider>
        <RouterProvider router={router} />
      </PatientProvider>
    </TestProviders>,
  );
  return router;
};

const renderHealthProfile = (medplum: MockClient) =>
  renderRoutes(
    medplum,
    [
      {
        path: routes.HEALTH_PROFILE,
        element: (
          <CarePlanProvider>
            <RecordSourceProvider>
              {healthProfileWithItsProviders}
            </RecordSourceProvider>
          </CarePlanProvider>
        ),
      },
    ],
    routes.HEALTH_PROFILE,
  );

const renderHomeBesideHealthProfile = (
  medplum: MockClient,
  firstPath: string = routes.HOME,
) =>
  renderRoutes(
    medplum,
    [
      {
        element: (
          <BookingAccessProvider>
            <CarePlanProvider>
              <AppointmentProvider>
                <RecordSourceProvider>
                  <Outlet />
                </RecordSourceProvider>
              </AppointmentProvider>
            </CarePlanProvider>
          </BookingAccessProvider>
        ),
        children: [
          { path: routes.HOME, element: <Home /> },
          {
            path: routes.HEALTH_PROFILE,
            element: healthProfileWithItsProviders,
          },
        ],
      },
    ],
    firstPath,
  );

const createAnotherPatient = (medplum: MockClient): Promise<Patient> =>
  medplum.createResource<Patient>({
    resourceType: RESOURCE_TYPE.PATIENT,
    name: [{ given: ["Rowan"], family: "Synthetic" }],
  });

const parseSearchQuery = (
  resourceType: string,
  query: Parameters<MockClient["search"]>[1],
) =>
  parseSearchRequest(
    `${resourceType}?${new URLSearchParams(query as string | URLSearchParams)}`,
  );

const failSearchesMatching = (
  medplum: MockClient,
  shouldFail: (searchRequest: SearchRequest) => boolean,
) =>
  interceptSearches(medplum, (search, resourceType, query) =>
    shouldFail(parseSearchQuery(resourceType, query))
      ? Promise.reject(networkFailure())
      : search(),
  );

const isSearchOf =
  (searchedResourceType: ResourceType) =>
  ({ resourceType }: SearchRequest) =>
    resourceType === searchedResourceType;

const answerOneRecordPerPage = (
  medplum: MockClient,
  pagedResourceType: ResourceType,
  failingOffset?: number,
) =>
  interceptSearches(medplum, async (search, resourceType, query) => {
    if (resourceType !== pagedResourceType) {
      return search();
    }
    const searchRequest = parseSearchQuery(resourceType, query);
    const offset = searchRequest.offset ?? 0;
    if (offset === failingOffset) {
      throw networkFailure();
    }
    const bundle = await search();
    const [firstEntry, ...laterEntries] = bundle.entry ?? [];
    const nextPage = medplum.fhirSearchUrl(
      pagedResourceType,
      formatSearchQuery({ ...searchRequest, offset: offset + 1 }),
    );
    return {
      ...bundle,
      entry: firstEntry ? [firstEntry] : [],
      link: laterEntries.length
        ? [{ relation: BUNDLE_LINK_RELATION.NEXT, url: nextPage.toString() }]
        : [],
    };
  });

const sortFilters = (filters: Filter[] = []) =>
  filters.toSorted((first, second) =>
    JSON.stringify(first).localeCompare(JSON.stringify(second)),
  );

const listSearches = (
  search: MockInstance<MockClient["search"]>,
  resourceType: ResourceType,
) =>
  search.mock.calls
    .filter(([calledResourceType]) => calledResourceType === resourceType)
    .map(([, query, options]) => {
      expect(options).toEqual(expect.objectContaining({ cache: "reload" }));
      const { count, fields, filters, sortRules, total } = parseSearchQuery(
        resourceType,
        query,
      );
      return { count, fields, filters: sortFilters(filters), sortRules, total };
    });

const patientFilter = {
  code: SEARCH_PARAMETER.PATIENT,
  operator: Operator.EQUALS,
  value: getReferenceString(homer),
};

const activeAllergyFilters = [
  patientFilter,
  {
    code: SEARCH_PARAMETER.CLINICAL_STATUS,
    operator: Operator.EQUALS,
    value: ALLERGY_INTOLERANCE_CLINICAL_STATUS.ACTIVE,
  },
  {
    code: SEARCH_PARAMETER.VERIFICATION_STATUS,
    operator: Operator.NOT,
    value: [
      ALLERGY_INTOLERANCE_VERIFICATION_STATUS.REFUTED,
      ALLERGY_INTOLERANCE_VERIFICATION_STATUS.ENTERED_IN_ERROR,
    ].join(SEARCH_VALUE_SEPARATOR),
  },
];

const dateMissingFilter = (hasDate: boolean) => ({
  code: SEARCH_PARAMETER.DATE,
  operator: Operator.MISSING,
  value: String(!hasDate),
});

const activeAllergySearch = (hasDate: boolean) => ({
  count: constant.SEARCH_PREVIEW_SIZE,
  filters: sortFilters([...activeAllergyFilters, dateMissingFilter(hasDate)]),
  sortRules: [
    hasDate
      ? { code: SEARCH_PARAMETER.DATE, descending: true }
      : { code: SEARCH_PARAMETER.ID, descending: false },
  ],
  total: SEARCH_TOTAL.ACCURATE,
});

const recordedAllergyCount = {
  count: 0,
  filters: sortFilters([
    patientFilter,
    {
      code: SEARCH_PARAMETER.VERIFICATION_STATUS,
      operator: Operator.NOT,
      value: ALLERGY_INTOLERANCE_VERIFICATION_STATUS.ENTERED_IN_ERROR,
    },
  ]),
  total: SEARCH_TOTAL.ACCURATE,
};

const isActiveAllergySearch =
  (hasDate: boolean) =>
  ({ filters, resourceType }: SearchRequest) =>
    resourceType === RESOURCE_TYPE.ALLERGY_INTOLERANCE &&
    JSON.stringify(sortFilters(filters)) ===
      JSON.stringify(activeAllergySearch(hasDate).filters);

const isRecordedAllergyCount = ({ count, resourceType }: SearchRequest) =>
  resourceType === RESOURCE_TYPE.ALLERGY_INTOLERANCE && count === 0;

const SECTION_RESOURCE_TYPES: ResourceType[] = [
  RESOURCE_TYPE.CARE_PLAN,
  RESOURCE_TYPE.MEDICATION_REQUEST,
  RESOURCE_TYPE.ALLERGY_INTOLERANCE,
];

const holdSearches = (medplum: MockClient) => {
  const { answer, failingNames, holdAnswers, releaseAnswers } =
    controlAnswers<string>();
  interceptSearches(medplum, (search, resourceType) =>
    answer(resourceType, search),
  );
  return {
    answerSearches: releaseAnswers,
    failingResourceTypes: failingNames,
    holdNextSearches: holdAnswers,
  };
};

const CLINICAL_SOURCES_TEST_IDENTIFIER = "health-profile-clinical-sources";
const RECORD_FRESHNESS_TEST_IDENTIFIER = "health-profile-record-freshness";

const RECORD_SOURCE_TEST_IDENTIFIERS = [
  CLINICAL_SOURCES_TEST_IDENTIFIER,
  RECORD_FRESHNESS_TEST_IDENTIFIER,
];

const controlRecordSourceReads = (medplum: MockClient) => {
  const failingTestIdentifiers = new Set<string>();
  const releases: (() => void)[] = [];
  let isHolding = false;

  const answer = async (
    testIdentifier: string,
    read: () => Promise<Bundle>,
  ) => {
    if (isHolding) {
      await new Promise<void>((resolve) => releases.push(resolve));
    }
    if (failingTestIdentifiers.has(testIdentifier)) {
      throw networkFailure();
    }
    return read();
  };
  const search = interceptSearches(medplum, (searchMedplum, resourceType) =>
    resourceType === RESOURCE_TYPE.LIST
      ? answer(CLINICAL_SOURCES_TEST_IDENTIFIER, async () =>
          addListedOrganizations(medplum, await searchMedplum(), resourceType),
        )
      : searchMedplum(),
  );
  const executeBatch = interceptBatches(medplum, (executeMedplumBatch) =>
    answer(RECORD_FRESHNESS_TEST_IDENTIFIER, executeMedplumBatch),
  );

  return {
    answerHeldReads: () =>
      act(async () => {
        isHolding = false;
        releases.splice(0).forEach((release) => release());
      }),
    countReads: () => ({
      [CLINICAL_SOURCES_TEST_IDENTIFIER]: listSearches(
        search,
        RESOURCE_TYPE.LIST,
      ).length,
      [RECORD_FRESHNESS_TEST_IDENTIFIER]: executeBatch.mock.calls.length,
    }),
    failingTestIdentifiers,
    holdReads: () => {
      isHolding = true;
    },
  };
};

const RECEIVED_ON_OCTOBER_28 = `Last received October 28, 2026. ${RECORD_SOURCE_TEXT.MAY_BE_INCOMPLETE}`;

const createReceivedCondition = (medplum: MockClient) =>
  medplum.createResource<Condition>({
    resourceType: RESOURCE_TYPE.CONDITION,
    meta: { source: oakDermatology.address },
    subject: homer,
    code: { text: "Eczema" },
  });

const tryAgain = async () =>
  fireEvent.click(
    within(await screen.findByTestId("health-profile-retry")).getByRole(
      "button",
    ),
  );

const ROW_TEST_IDENTIFIERS = [
  "health-profile-active-care-plans",
  "health-profile-active-prescriptions",
  "health-profile-active-allergies",
];

describe("Health profile", () => {
  it("shows whose record it is, the title, and who the patient is", async () => {
    const medplum = new MockClient({ profile: HomerSimpson });
    interceptBatches(medplum, async (executeBatch) =>
      leaveOutReceivedRecords(await executeBatch()),
    );
    renderHealthProfile(medplum);

    expect(
      await screen.findByTestId("health-profile-record-owner"),
    ).toHaveTextContent("Your record · Homer Simpson");
    const title = screen.getByTestId("health-profile-title");
    expect(title.tagName).toBe("H1");
    expect(title).toHaveTextContent("Health profile");
    const aboutYou = screen.getByTestId("about-you");
    expect(aboutYou.tagName).toBe("DL");
    await screen.findByTestId(CLINICAL_SOURCES_TEST_IDENTIFIER);
    await screen.findByTestId(RECORD_FRESHNESS_TEST_IDENTIFIER);
    expect(
      Array.from(aboutYou.children, ({ tagName, textContent }) => [
        tagName,
        textContent,
      ]),
    ).toEqual([
      ["DT", "Patient"],
      ["DD", "Homer Simpson"],
      ["DT", "Record access"],
      ["DD", "Your own record"],
      ["DT", "Clinical sources"],
      ["DD", "No sources"],
      ["DT", "Record freshness"],
      ["DD", "No records received yet."],
    ]);
    expect(
      await screen.findByTestId("health-profile-active-allergies"),
    ).toBeInTheDocument();
  });

  it("shows loading in each row until the record answers, in a list outside every live region", async () => {
    renderHealthProfile(new MockClient({ profile: HomerSimpson }));

    const atAGlance = screen.getByTestId("at-a-glance");
    expectOutsideEveryLiveRegion(atAGlance);
    for (const testIdentifier of ROW_TEST_IDENTIFIERS) {
      expect(within(atAGlance).getByTestId(`${testIdentifier}-row`)).toHaveRole(
        "listitem",
      );
      expect(screen.getByTestId(`${testIdentifier}-loading`)).toHaveTextContent(
        "Loading…",
      );
    }
    expect(
      await screen.findByTestId("health-profile-active-allergies"),
    ).toBeInTheDocument();
    expectOutsideEveryLiveRegion(screen.getByTestId("at-a-glance"));
  });

  it("says what an empty record holds", async () => {
    renderHealthProfile(new MockClient({ profile: HomerSimpson }));

    expect(
      await screen.findByTestId("health-profile-active-care-plans"),
    ).toHaveTextContent("No ongoing plans");
    expect(
      await screen.findByTestId("health-profile-active-prescriptions"),
    ).toHaveTextContent("No active prescriptions");
    expect(
      await screen.findByTestId("health-profile-active-allergies"),
    ).toHaveTextContent("Not yet recorded");
  });

  it("counts only active care plans, in the same words as Home", async () => {
    const medplum = new MockClient({ profile: HomerSimpson });
    await createCarePlan(medplum, CARE_PLAN_STATUS.ACTIVE);
    await createCarePlan(medplum, CARE_PLAN_STATUS.ACTIVE);
    await createCarePlan(medplum, CARE_PLAN_STATUS.COMPLETED);

    renderHealthProfile(medplum);

    expect(
      await screen.findByTestId("health-profile-active-care-plans"),
    ).toHaveTextContent("2 ongoing plans");
  });

  it.each(CARE_PLAN_COUNT_CASES)(
    "counts the ongoing plans Home lists from: $description",
    async ({ carePlans, countText, currentCareTexts }) => {
      const medplum = new MockClient({ profile: HomerSimpson });
      await createCarePlans(medplum, carePlans);
      const router = renderHomeBesideHealthProfile(
        medplum,
        routes.HEALTH_PROFILE,
      );
      expect(
        await screen.findByTestId("health-profile-active-care-plans"),
      ).toHaveTextContent(new RegExp(`^${countText}$`));

      await act(() => router.navigate(routes.HOME));

      const currentCare = await screen.findByTestId("current-care");
      expect(
        within(currentCare)
          .queryAllByTestId("current-care-plan")
          .map(({ textContent }) => textContent),
      ).toEqual(currentCareTexts);
    },
  );

  it("counts only active prescription orders, leaving out proposals, repeated orders and other statuses", async () => {
    const medplum = new MockClient({ profile: HomerSimpson });
    const orders: Partial<MedicationRequest>[] = [
      {},
      { intent: MEDICATION_REQUEST_INTENT.ORIGINAL_ORDER },
      { intent: MEDICATION_REQUEST_INTENT.PROPOSAL },
      { intent: MEDICATION_REQUEST_INTENT.FILLER_ORDER },
      { status: MEDICATION_REQUEST_STATUS.ON_HOLD },
      { status: MEDICATION_REQUEST_STATUS.COMPLETED },
      { status: MEDICATION_REQUEST_STATUS.DRAFT },
      { status: MEDICATION_REQUEST_STATUS.ENTERED_IN_ERROR },
    ];
    for (const order of orders) {
      await createMedicationRequest(
        medplum,
        "Cetirizine 10 mg tablet",
        "2026-10-20",
        order,
      );
    }

    renderHealthProfile(medplum);

    expect(
      await screen.findByTestId("health-profile-active-prescriptions"),
    ).toHaveTextContent("2 active prescriptions");
  });

  it("counts one active prescription in the singular", async () => {
    const medplum = new MockClient({ profile: HomerSimpson });
    await createMedicationRequest(
      medplum,
      "Cetirizine 10 mg tablet",
      "2026-10-20",
    );

    renderHealthProfile(medplum);

    expect(
      await screen.findByTestId("health-profile-active-prescriptions"),
    ).toHaveTextContent("1 active prescription");
  });

  it("leaves out active orders not to take a medicine", async () => {
    const medplum = new MockClient({ profile: HomerSimpson });
    await createMedicationRequest(
      medplum,
      "Cetirizine 10 mg tablet",
      "2026-10-20",
    );
    await createMedicationRequest(
      medplum,
      "Cetirizine 10 mg tablet",
      "2026-10-20",
      { doNotPerform: true },
    );

    renderHealthProfile(medplum);

    expect(
      await screen.findByTestId("health-profile-active-prescriptions"),
    ).toHaveTextContent("1 active prescription");
  });

  it("counts the active prescriptions on every page Medplum answers with", async () => {
    const medplum = new MockClient({ profile: HomerSimpson });
    for (const doNotPerform of [false, true, false]) {
      await createMedicationRequest(
        medplum,
        "Cetirizine 10 mg tablet",
        "2026-10-20",
        { doNotPerform },
      );
    }
    answerOneRecordPerPage(medplum, RESOURCE_TYPE.MEDICATION_REQUEST);

    renderHealthProfile(medplum);

    expect(
      await screen.findByTestId("health-profile-active-prescriptions"),
    ).toHaveTextContent("2 active prescriptions");
  });

  it("names only active allergies, leaving out inactive, resolved, ruled-out and mistaken ones", async () => {
    const medplum = new MockClient({ profile: HomerSimpson });
    await createConfirmedAllergyIntolerance(
      medplum,
      { text: "Penicillin" },
      "2026-10-20",
    );
    await createAllergyIntolerance(medplum, { text: "Latex" }, "2026-10-20", {
      clinicalStatus: codeFrom(
        CODE_SYSTEM.ALLERGY_INTOLERANCE_CLINICAL,
        ALLERGY_INTOLERANCE_CLINICAL_STATUS.INACTIVE,
      ),
    });
    await createAllergyIntolerance(medplum, { text: "Peanuts" }, "2026-10-20", {
      clinicalStatus: codeFrom(
        CODE_SYSTEM.ALLERGY_INTOLERANCE_CLINICAL,
        ALLERGY_INTOLERANCE_CLINICAL_STATUS.RESOLVED,
      ),
    });
    await createAllergyIntolerance(
      medplum,
      { text: "Sulfa drugs" },
      "2026-10-20",
      {
        verificationStatus: codeFrom(
          CODE_SYSTEM.ALLERGY_INTOLERANCE_VERIFICATION,
          ALLERGY_INTOLERANCE_VERIFICATION_STATUS.REFUTED,
        ),
      },
    );
    await createAllergyIntolerance(
      medplum,
      { text: "Shellfish" },
      "2026-10-20",
      {
        clinicalStatus: undefined,
        verificationStatus: codeFrom(
          CODE_SYSTEM.ALLERGY_INTOLERANCE_VERIFICATION,
          ALLERGY_INTOLERANCE_VERIFICATION_STATUS.ENTERED_IN_ERROR,
        ),
      },
    );

    renderHealthProfile(medplum);

    expect(
      await screen.findByTestId("health-profile-active-allergies"),
    ).toHaveTextContent(/^Penicillin$/);
  });

  it("names an active allergy that has no verification status", async () => {
    const medplum = new MockClient({ profile: HomerSimpson });
    await createAllergyIntolerance(
      medplum,
      { text: "Bee venom" },
      "2026-10-20",
      { verificationStatus: undefined },
    );

    renderHealthProfile(medplum);

    expect(
      await screen.findByTestId("health-profile-active-allergies"),
    ).toHaveTextContent(/^Bee venom$/);
  });

  it("marks an unconfirmed allergy, as the prototype does", async () => {
    const medplum = new MockClient({ profile: HomerSimpson });
    await createAllergyIntolerance(
      medplum,
      { text: "Penicillin" },
      "2026-10-20",
    );

    renderHealthProfile(medplum);

    expect(
      await screen.findByTestId("health-profile-active-allergies"),
    ).toHaveTextContent(/^Penicillin · Verification unconfirmed$/);
  });

  it("marks only the unconfirmed allergy when another is confirmed", async () => {
    const medplum = new MockClient({ profile: HomerSimpson });
    await createAllergyIntolerance(
      medplum,
      { text: "Penicillin" },
      "2026-10-20",
    );
    await createConfirmedAllergyIntolerance(
      medplum,
      { text: "Latex" },
      "2026-10-01",
    );

    renderHealthProfile(medplum);

    expect(
      await screen.findByTestId("health-profile-active-allergies"),
    ).toHaveTextContent(/^Penicillin · Verification unconfirmed, Latex$/);
  });

  it("marks an allergy whose clinic also codes its verification its own way", async () => {
    const medplum = new MockClient({ profile: HomerSimpson });
    await createAllergyIntolerance(
      medplum,
      { text: "Penicillin" },
      "2026-10-20",
      {
        verificationStatus: {
          coding: [
            clinicVerification,
            {
              system: CODE_SYSTEM.ALLERGY_INTOLERANCE_VERIFICATION,
              code: ALLERGY_INTOLERANCE_VERIFICATION_STATUS.UNCONFIRMED,
            },
          ],
        },
      },
    );

    renderHealthProfile(medplum);

    expect(
      await screen.findByTestId("health-profile-active-allergies"),
    ).toHaveTextContent(/^Penicillin · Verification unconfirmed$/);
  });

  it("leaves an allergy unmarked when only the clinic's own coding says it is unconfirmed", async () => {
    const medplum = new MockClient({ profile: HomerSimpson });
    await createAllergyIntolerance(
      medplum,
      { text: "Penicillin" },
      "2026-10-20",
      {
        verificationStatus: {
          coding: [
            {
              system: clinicVerification.system,
              code: ALLERGY_INTOLERANCE_VERIFICATION_STATUS.UNCONFIRMED,
            },
          ],
        },
      },
    );

    renderHealthProfile(medplum);

    expect(
      await screen.findByTestId("health-profile-active-allergies"),
    ).toHaveTextContent(/^Penicillin$/);
  });

  it("marks each unconfirmed allergy when there are several", async () => {
    const medplum = new MockClient({ profile: HomerSimpson });
    await createAllergyIntolerance(
      medplum,
      { text: "Penicillin" },
      "2026-10-20",
    );
    await createAllergyIntolerance(medplum, { text: "Latex" }, "2026-10-01");

    renderHealthProfile(medplum);

    expect(
      await screen.findByTestId("health-profile-active-allergies"),
    ).toHaveTextContent(
      /^Penicillin · Verification unconfirmed, Latex · Verification unconfirmed$/,
    );
  });

  it("marks an unconfirmed allergy among the three named and still counts the rest", async () => {
    const medplum = new MockClient({ profile: HomerSimpson });
    await createConfirmedAllergyIntolerance(
      medplum,
      { text: "Oldest" },
      "2026-01-01",
    );
    await createAllergyIntolerance(
      medplum,
      { text: "Penicillin" },
      "2026-10-01",
    );
    await createConfirmedAllergyIntolerance(
      medplum,
      { text: "Older" },
      "2026-02-01",
    );
    await createConfirmedAllergyIntolerance(
      medplum,
      { text: "Peanuts" },
      "2026-09-01",
    );
    await createConfirmedAllergyIntolerance(
      medplum,
      { text: "Latex" },
      "2026-08-01",
    );

    renderHealthProfile(medplum);

    expect(
      await screen.findByTestId("health-profile-active-allergies"),
    ).toHaveTextContent(
      /^Penicillin · Verification unconfirmed, Peanuts, Latex and 2 more$/,
    );
  });

  it("says no allergy is active when every recorded allergy is inactive, resolved or ruled out", async () => {
    const medplum = new MockClient({ profile: HomerSimpson });
    await createAllergyIntolerance(medplum, { text: "Latex" }, "2026-10-20", {
      clinicalStatus: codeFrom(
        CODE_SYSTEM.ALLERGY_INTOLERANCE_CLINICAL,
        ALLERGY_INTOLERANCE_CLINICAL_STATUS.RESOLVED,
      ),
    });
    await createAllergyIntolerance(
      medplum,
      { text: "Sulfa drugs" },
      "2026-10-20",
      {
        verificationStatus: codeFrom(
          CODE_SYSTEM.ALLERGY_INTOLERANCE_VERIFICATION,
          ALLERGY_INTOLERANCE_VERIFICATION_STATUS.REFUTED,
        ),
      },
    );

    renderHealthProfile(medplum);

    expect(
      await screen.findByTestId("health-profile-active-allergies"),
    ).toHaveTextContent("No active allergies recorded");
  });

  it("says allergies are not yet recorded when the only allergy record was entered in error", async () => {
    const medplum = new MockClient({ profile: HomerSimpson });
    await createAllergyIntolerance(
      medplum,
      { text: "Shellfish" },
      "2026-10-20",
      {
        clinicalStatus: undefined,
        verificationStatus: codeFrom(
          CODE_SYSTEM.ALLERGY_INTOLERANCE_VERIFICATION,
          ALLERGY_INTOLERANCE_VERIFICATION_STATUS.ENTERED_IN_ERROR,
        ),
      },
    );

    renderHealthProfile(medplum);

    expect(
      await screen.findByTestId("health-profile-active-allergies"),
    ).toHaveTextContent("Not yet recorded");
  });

  it("names the three newest active allergies and counts the rest", async () => {
    const medplum = new MockClient({ profile: HomerSimpson });
    await createConfirmedAllergyIntolerance(
      medplum,
      { text: "Oldest" },
      "2026-01-01",
    );
    await createConfirmedAllergyIntolerance(
      medplum,
      { text: "Penicillin" },
      "2026-10-01",
    );
    await createConfirmedAllergyIntolerance(
      medplum,
      { text: "Older" },
      "2026-02-01",
    );
    await createConfirmedAllergyIntolerance(
      medplum,
      { text: "Peanuts" },
      "2026-09-01",
    );
    await createConfirmedAllergyIntolerance(
      medplum,
      { text: "Latex" },
      "2026-08-01",
    );

    renderHealthProfile(medplum);

    expect(
      await screen.findByTestId("health-profile-active-allergies"),
    ).toHaveTextContent("Penicillin, Peanuts, Latex and 2 more");
  });

  it("names undated active allergies after every dated one, as the Allergies tab lists them", async () => {
    const medplum = new MockClient({ profile: HomerSimpson });
    await createConfirmedAllergyIntolerance(
      medplum,
      { text: "Undated" },
      undefined,
    );
    await createConfirmedAllergyIntolerance(
      medplum,
      { text: "Penicillin" },
      "2026-10-01",
    );
    await createConfirmedAllergyIntolerance(
      medplum,
      { text: "Peanuts" },
      "2026-09-01",
    );
    await createConfirmedAllergyIntolerance(
      medplum,
      { text: "Latex" },
      "2026-01-01",
    );

    renderHealthProfile(medplum);

    expect(
      await screen.findByTestId("health-profile-active-allergies"),
    ).toHaveTextContent("Penicillin, Peanuts, Latex and 1 more");
  });

  it("names an undated active allergy when fewer than three are dated", async () => {
    const medplum = new MockClient({ profile: HomerSimpson });
    await createConfirmedAllergyIntolerance(
      medplum,
      { text: "Undated" },
      undefined,
    );
    await createConfirmedAllergyIntolerance(
      medplum,
      { text: "Penicillin" },
      "2026-10-01",
    );

    renderHealthProfile(medplum);

    expect(
      await screen.findByTestId("health-profile-active-allergies"),
    ).toHaveTextContent(/^Penicillin, Undated$/);
  });

  it("names an allergy coded several ways by its first named coding, and one with no name as an allergy", async () => {
    const medplum = new MockClient({ profile: HomerSimpson });
    await createConfirmedAllergyIntolerance(
      medplum,
      {
        coding: [
          { code: "91935009" },
          { code: "91935009", display: "Peanut allergy" },
          { code: "Z91.010" },
        ],
      },
      "2026-10-02",
    );
    await createConfirmedAllergyIntolerance(medplum, undefined, "2026-10-01");

    renderHealthProfile(medplum);

    expect(
      await screen.findByTestId("health-profile-active-allergies"),
    ).toHaveTextContent("Peanut allergy, Allergy");
  });

  it("leaves out another patient's prescriptions and allergies", async () => {
    const medplum = new MockClient({ profile: HomerSimpson });
    const rowan = createReference(await createAnotherPatient(medplum));
    await createMedicationRequest(
      medplum,
      "Cetirizine 10 mg tablet",
      "2026-10-20",
      { subject: rowan },
    );
    await createAllergyIntolerance(
      medplum,
      { text: "Penicillin" },
      "2026-10-20",
      { patient: rowan },
    );

    renderHealthProfile(medplum);

    expect(
      await screen.findByTestId("health-profile-active-prescriptions"),
    ).toHaveTextContent("No active prescriptions");
    expect(
      await screen.findByTestId("health-profile-active-allergies"),
    ).toHaveTextContent("Not yet recorded");
  });

  it("asks Medplum, without its cache, for the active orders' doNotPerform only, and for the newest dated and undated active allergies", async () => {
    const medplum = new MockClient({ profile: HomerSimpson });
    await createAllergyIntolerance(
      medplum,
      { text: "Penicillin" },
      "2026-10-20",
    );
    const search = vi.spyOn(medplum, "search");

    renderHealthProfile(medplum);
    await screen.findByTestId("health-profile-active-allergies");
    await screen.findByTestId("health-profile-active-prescriptions");

    expect(listSearches(search, RESOURCE_TYPE.MEDICATION_REQUEST)).toEqual([
      expect.objectContaining({
        fields: [MEDICATION_REQUEST_ELEMENT.DO_NOT_PERFORM],
        filters: sortFilters([
          patientFilter,
          {
            code: SEARCH_PARAMETER.INTENT,
            operator: Operator.EQUALS,
            value: [
              MEDICATION_REQUEST_INTENT.ORDER,
              MEDICATION_REQUEST_INTENT.ORIGINAL_ORDER,
              MEDICATION_REQUEST_INTENT.REFLEX_ORDER,
            ].join(SEARCH_VALUE_SEPARATOR),
          },
          {
            code: SEARCH_PARAMETER.STATUS,
            operator: Operator.EQUALS,
            value: MEDICATION_REQUEST_STATUS.ACTIVE,
          },
        ]),
      }),
    ]);
    expect(listSearches(search, RESOURCE_TYPE.ALLERGY_INTOLERANCE)).toEqual([
      activeAllergySearch(true),
      activeAllergySearch(false),
    ]);
  });

  it("asks whether any allergy is recorded only when none is active", async () => {
    const medplum = new MockClient({ profile: HomerSimpson });
    const search = vi.spyOn(medplum, "search");

    renderHealthProfile(medplum);
    await screen.findByTestId("health-profile-active-allergies");

    expect(listSearches(search, RESOURCE_TYPE.ALLERGY_INTOLERANCE)).toEqual([
      activeAllergySearch(true),
      activeAllergySearch(false),
      recordedAllergyCount,
    ]);
  });

  it("shows an error and marks every row when the record cannot be read", async () => {
    const medplum = new MockClient({ profile: HomerSimpson });
    failSearchesMatching(medplum, () => true);

    renderHealthProfile(medplum);

    expect(await screen.findByTestId("health-profile-error")).toHaveTextContent(
      constant.DEFAULT_ERROR_MESSAGE,
    );
    for (const testIdentifier of ROW_TEST_IDENTIFIERS) {
      expect(
        await screen.findByTestId(`${testIdentifier}-unavailable`),
      ).toHaveTextContent("Could not load");
    }
  });

  it.each([
    [RESOURCE_TYPE.CARE_PLAN, "health-profile-active-care-plans"],
    [RESOURCE_TYPE.MEDICATION_REQUEST, "health-profile-active-prescriptions"],
    [RESOURCE_TYPE.ALLERGY_INTOLERANCE, "health-profile-active-allergies"],
  ])(
    "keeps the other rows when %s cannot be read",
    async (failingResourceType, failingTestIdentifier) => {
      const medplum = new MockClient({ profile: HomerSimpson });
      failSearchesMatching(medplum, isSearchOf(failingResourceType));

      renderHealthProfile(medplum);

      expect(
        await screen.findByTestId("health-profile-error"),
      ).toBeInTheDocument();
      expect(
        await screen.findByTestId(`${failingTestIdentifier}-unavailable`),
      ).toBeInTheDocument();
      for (const testIdentifier of ROW_TEST_IDENTIFIERS.filter(
        (identifier) => identifier !== failingTestIdentifier,
      )) {
        expect(await screen.findByTestId(testIdentifier)).toBeInTheDocument();
      }
    },
  );

  it.each([
    ["the newest dated active allergies", isActiveAllergySearch(true)],
    ["the undated active allergies", isActiveAllergySearch(false)],
    ["whether any allergy is recorded", isRecordedAllergyCount],
  ])(
    "marks the allergy row as unavailable when only the search for %s fails",
    async (_, isFailingSearch) => {
      const medplum = new MockClient({ profile: HomerSimpson });
      const search = failSearchesMatching(medplum, isFailingSearch);

      renderHealthProfile(medplum);

      expect(
        await screen.findByTestId(
          "health-profile-active-allergies-unavailable",
        ),
      ).toHaveTextContent("Could not load");
      expect(
        await screen.findByTestId("health-profile-error"),
      ).toHaveTextContent(constant.DEFAULT_ERROR_MESSAGE);
      expect(
        search.mock.calls.some(([resourceType, query]) =>
          isFailingSearch(parseSearchQuery(resourceType, query)),
        ),
      ).toBe(true);
      expect(
        screen.getByTestId("health-profile-active-care-plans"),
      ).toBeInTheDocument();
      expect(
        screen.getByTestId("health-profile-active-prescriptions"),
      ).toBeInTheDocument();
    },
  );

  it("marks the prescription row as unavailable when a later page of active orders cannot be read", async () => {
    const medplum = new MockClient({ profile: HomerSimpson });
    await createMedicationRequest(
      medplum,
      "Cetirizine 10 mg tablet",
      "2026-10-20",
    );
    await createMedicationRequest(
      medplum,
      "Cetirizine 10 mg tablet",
      "2026-10-20",
    );
    answerOneRecordPerPage(medplum, RESOURCE_TYPE.MEDICATION_REQUEST, 1);

    renderHealthProfile(medplum);

    expect(
      await screen.findByTestId(
        "health-profile-active-prescriptions-unavailable",
      ),
    ).toHaveTextContent("Could not load");
    expect(await screen.findByTestId("health-profile-error")).toHaveTextContent(
      constant.DEFAULT_ERROR_MESSAGE,
    );
  });

  it.each([
    [RESOURCE_TYPE.CARE_PLAN, "health-profile-active-care-plans"],
    [RESOURCE_TYPE.ALLERGY_INTOLERANCE, "health-profile-active-allergies"],
  ])(
    "marks a row as unavailable when Medplum answers the %s search without a total",
    async (answeredResourceType, answeredTestIdentifier) => {
      const medplum = new MockClient({ profile: HomerSimpson });
      interceptSearches(medplum, async (search, resourceType) => {
        const bundle = await search();
        return resourceType === answeredResourceType
          ? { ...bundle, total: undefined }
          : bundle;
      });

      renderHealthProfile(medplum);

      expect(
        await screen.findByTestId(`${answeredTestIdentifier}-unavailable`),
      ).toHaveTextContent("Could not load");
      expect(
        await screen.findByTestId("health-profile-error"),
      ).toHaveTextContent(constant.DEFAULT_ERROR_MESSAGE);
    },
  );

  it("reads the record again when the patient chooses to try again", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    await createAllergyIntolerance(
      medplum,
      { text: "Penicillin" },
      "2026-10-20",
    );
    let isRecordReachable = false;
    failSearchesMatching(medplum, () => !isRecordReachable);

    renderHealthProfile(medplum);
    const retry = await screen.findByTestId("health-profile-retry");
    isRecordReachable = true;
    await user.click(within(retry).getByRole("button"));

    expect(
      await screen.findByTestId("health-profile-active-allergies"),
    ).toHaveTextContent("Penicillin");
    expect(
      screen.getByTestId("health-profile-active-care-plans"),
    ).toHaveTextContent("No ongoing plans");
    expect(
      screen.getByTestId("health-profile-active-prescriptions"),
    ).toHaveTextContent("No active prescriptions");
    expect(
      screen.queryByTestId("health-profile-error"),
    ).not.toBeInTheDocument();
  });

  it("reads again only the rows that could not be read", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    await createAllergyIntolerance(
      medplum,
      { text: "Penicillin" },
      "2026-10-20",
    );
    let isAllergyReachable = false;
    const search = failSearchesMatching(
      medplum,
      (searchRequest) =>
        isSearchOf(RESOURCE_TYPE.ALLERGY_INTOLERANCE)(searchRequest) &&
        !isAllergyReachable,
    );

    renderHealthProfile(medplum);
    const retry = await screen.findByTestId("health-profile-retry");
    await screen.findByTestId("health-profile-active-care-plans");
    await screen.findByTestId("health-profile-active-prescriptions");
    search.mockClear();
    isAllergyReachable = true;
    await user.click(within(retry).getByRole("button"));

    expect(
      await screen.findByTestId("health-profile-active-allergies"),
    ).toHaveTextContent("Penicillin");
    expect(
      new Set(search.mock.calls.map(([resourceType]) => resourceType)),
    ).toEqual(new Set([RESOURCE_TYPE.ALLERGY_INTOLERANCE]));
  });

  it("links Medications and Allergies to their lists, named for screen readers, and leaves Current treatment without a link", async () => {
    renderHealthProfile(new MockClient({ profile: HomerSimpson }));

    const medicationsLink = await screen.findByTestId(
      "health-profile-active-prescriptions-link",
    );
    expect(medicationsLink).toHaveRole("link");
    expect(medicationsLink).toHaveAccessibleName("View medications");
    expect(medicationsLink).toHaveTextContent("View");
    expect(medicationsLink).toHaveAttribute("href", routes.MEDICATIONS);
    const allergiesLink = screen.getByTestId(
      "health-profile-active-allergies-link",
    );
    expect(allergiesLink).toHaveAccessibleName("View allergies");
    expect(allergiesLink).toHaveAttribute(
      "href",
      "/health-records?tab=allergies",
    );
    expect(
      screen.queryByTestId("health-profile-active-care-plans-link"),
    ).not.toBeInTheDocument();
  });

  it("links each kind of health history to its Health records tab, in the tabs' order", async () => {
    renderHealthProfile(new MockClient({ profile: HomerSimpson }));

    const healthHistory = await screen.findByTestId("health-history");
    expect(
      Array.from(healthHistory.children, ({ textContent }) => textContent),
    ).toEqual([
      "Conditions",
      "Allergies",
      "Procedures",
      "Immunizations",
      "Measurements",
      "Family history",
      "Devices",
    ]);
    for (const tabKey of [
      "conditions",
      "allergies",
      "procedures",
      "immunizations",
      "measurements",
      HEALTH_RECORDS_TAB.FAMILY_HISTORY.key,
      HEALTH_RECORDS_TAB.DEVICES.key,
    ]) {
      const link = within(healthHistory).getByTestId(
        `health-history-${tabKey}`,
      );
      expect(link).toHaveRole("link");
      expect(link).toHaveAttribute("href", `/health-records?tab=${tabKey}`);
    }
    expect(
      await screen.findByTestId("health-profile-active-allergies"),
    ).toBeInTheDocument();
  });

  it.each([
    [HEALTH_RECORDS_TAB.DEVICES, RESOURCE_TYPE.DEVICE],
    [HEALTH_RECORDS_TAB.FAMILY_HISTORY, RESOURCE_TYPE.FAMILY_MEMBER_HISTORY],
  ])(
    "links to $title only while the account's access policy lets it be searched",
    async ({ key }, resourceType) => {
      const medplum = new MockClient({ profile: HomerSimpson });
      const getAccessPolicy = vi
        .spyOn(medplum, "getAccessPolicy")
        .mockReturnValue(buildPolicyWithout(resourceType));

      renderHealthProfile(medplum);

      const healthHistory = await screen.findByTestId("health-history");
      const kindCount = Object.keys(HEALTH_RECORDS_TAB).length;
      expect(healthHistory.children).toHaveLength(kindCount - 1);
      expect(
        screen.queryByTestId(`health-history-${key}`),
      ).not.toBeInTheDocument();

      getAccessPolicy.mockReturnValue(portalPolicy);
      act(() => medplum.dispatchEvent({ type: "profileRefreshed" }));

      expect(healthHistory.children).toHaveLength(kindCount);
      expect(screen.getByTestId(`health-history-${key}`)).toBeInTheDocument();
    },
  );
});

describe("Health profile, where the record comes from", () => {
  it("counts the clinics the record comes from, as Home counts them", async () => {
    const medplum = new MockClient({ profile: HomerSimpson });
    await createRecordSources(medplum, [
      oakDermatology,
      mapleDental,
      harborLaboratory,
      { address: "https://fhir.pine.example", name: "Pine Synthetic Clinic" },
    ]);
    includeListedOrganizations(medplum);

    const router = renderHomeBesideHealthProfile(medplum);
    expect(await screen.findByTestId("available-sources")).toHaveTextContent(
      /^4 sources$/,
    );
    await act(() => router.navigate(routes.HEALTH_PROFILE));

    expect(
      await screen.findByTestId(CLINICAL_SOURCES_TEST_IDENTIFIER),
    ).toHaveTextContent(/^4 available sources$/);
  });

  it("counts a single clinic in the singular", async () => {
    const medplum = new MockClient({ profile: HomerSimpson });
    await createRecordSources(medplum, [oakDermatology]);
    includeListedOrganizations(medplum);

    renderHealthProfile(medplum);

    expect(
      await screen.findByTestId(CLINICAL_SOURCES_TEST_IDENTIFIER),
    ).toHaveTextContent(/^1 available source$/);
  });

  it("says that a patient has no sources and no records yet in the words Home uses, though another patient has a source", async () => {
    const medplum = new MockClient({ profile: HomerSimpson });
    await createRecordSources(
      medplum,
      [oakDermatology],
      createReference(await createAnotherPatient(medplum)),
    );
    includeListedOrganizations(medplum);
    interceptBatches(medplum, async (executeBatch) =>
      leaveOutReceivedRecords(await executeBatch()),
    );

    const router = renderHomeBesideHealthProfile(medplum);
    const homeSources = (await screen.findByTestId("available-sources"))
      .textContent;
    const homeLastReceived = (await screen.findByTestId("last-received"))
      .textContent;
    await act(() => router.navigate(routes.HEALTH_PROFILE));

    const clinicalSources = await screen.findByTestId(
      CLINICAL_SOURCES_TEST_IDENTIFIER,
    );
    const recordFreshness = await screen.findByTestId(
      RECORD_FRESHNESS_TEST_IDENTIFIER,
    );
    expect(clinicalSources).toHaveTextContent(/^No sources$/);
    expect(clinicalSources.textContent).toBe(homeSources);
    expect(recordFreshness).toHaveTextContent(/^No records received yet\.$/);
    expect(recordFreshness.textContent).toBe(homeLastReceived);
    expect(screen.getByTestId("health-profile")).not.toHaveTextContent(
      RECORD_SOURCE_TEXT.MAY_BE_INCOMPLETE,
    );
  });

  it("says that no records were received yet, and not that the record may be incomplete, when a clinic is connected but has sent nothing", async () => {
    const medplum = new MockClient({ profile: HomerSimpson });
    await createRecordSources(medplum, [oakDermatology]);
    includeListedOrganizations(medplum);
    interceptBatches(medplum, async (executeBatch) =>
      leaveOutReceivedRecords(await executeBatch()),
    );

    renderHealthProfile(medplum);

    expect(
      await screen.findByTestId(CLINICAL_SOURCES_TEST_IDENTIFIER),
    ).toHaveTextContent(/^1 available source$/);
    expect(
      await screen.findByTestId(RECORD_FRESHNESS_TEST_IDENTIFIER),
    ).toHaveTextContent(/^No records received yet\.$/);
    expect(screen.getByTestId("health-profile")).not.toHaveTextContent(
      RECORD_SOURCE_TEXT.MAY_BE_INCOMPLETE,
    );
  });

  it.each([
    ["America/Chicago", "October 29, 2026", "Oct 29, 2026"],
    ["Asia/Kolkata", "October 29, 2026", "Oct 29, 2026"],
    ["Pacific/Auckland", "October 29, 2026", "Oct 29, 2026"],
    ["Pacific/Kiritimati", "October 30, 2026", "Oct 30, 2026"],
    ["Pacific/Pago_Pago", "October 28, 2026", "Oct 28, 2026"],
  ])(
    "says when records were last received on the calendar of a patient in %s, the day Home shows, and that the record may be incomplete, in the words Home uses",
    async (timeZone, profileDay, homeDay) => {
      receiveRecordsAt("2026-10-29T10:30:00.000Z");
      showDatesInTimeZone(timeZone);
      const medplum = new MockClient({ profile: HomerSimpson });
      await createReceivedCondition(medplum);

      const router = renderHomeBesideHealthProfile(medplum);
      expect(await screen.findByTestId("last-received")).toHaveTextContent(
        `Received ${homeDay}. This may not be a complete or current record.`,
      );
      await act(() => router.navigate(routes.HEALTH_PROFILE));

      expect(
        (await screen.findByTestId(RECORD_FRESHNESS_TEST_IDENTIFIER))
          .textContent,
      ).toBe(
        `Last received ${profileDay}. This may not be a complete or current record.`,
      );
    },
  );

  it("shows loading in both rows until Medplum answers, when the patient opens the page first, and asks for each once", async () => {
    receiveRecordsAt(RECEIVED_AT);
    showDatesInChicago();
    const medplum = new MockClient({ profile: HomerSimpson });
    await createRecordSources(medplum, [oakDermatology, mapleDental]);
    await createReceivedCondition(medplum);
    const { answerHeldReads, countReads, holdReads } =
      controlRecordSourceReads(medplum);
    holdReads();

    renderHealthProfile(medplum);

    for (const testIdentifier of RECORD_SOURCE_TEST_IDENTIFIERS) {
      const loading = screen.getByTestId(`${testIdentifier}-loading`);
      expect(loading).toHaveTextContent(/^Loading…$/);
      expect(loading).toHaveRole("definition");
    }
    expect(screen.getByTestId("health-profile")).not.toHaveTextContent(
      RECORD_SOURCE_TEXT.MAY_BE_INCOMPLETE,
    );
    await answerHeldReads();
    expect(
      await screen.findByTestId(CLINICAL_SOURCES_TEST_IDENTIFIER),
    ).toHaveTextContent(/^2 available sources$/);
    expect(
      (await screen.findByTestId(RECORD_FRESHNESS_TEST_IDENTIFIER)).textContent,
    ).toBe(RECEIVED_ON_OCTOBER_28);
    expect(countReads()).toEqual({
      [CLINICAL_SOURCES_TEST_IDENTIFIER]: 1,
      [RECORD_FRESHNESS_TEST_IDENTIFIER]: 1,
    });
  });

  it("shows what Home already read while it asks again, and keeps it, beside the error, when that fails", async () => {
    receiveRecordsAt(RECEIVED_AT);
    showDatesInChicago();
    const medplum = new MockClient({ profile: HomerSimpson });
    await createRecordSources(medplum, [oakDermatology]);
    await createReceivedCondition(medplum);
    const { answerHeldReads, countReads, failingTestIdentifiers, holdReads } =
      controlRecordSourceReads(medplum);
    const expectWhatHomeRead = (note = "") => {
      expect(
        screen.getByTestId(CLINICAL_SOURCES_TEST_IDENTIFIER),
      ).toHaveTextContent(`1 available source${note}`);
      expect(
        screen.getByTestId(RECORD_FRESHNESS_TEST_IDENTIFIER).textContent,
      ).toBe(`${RECEIVED_ON_OCTOBER_28}${note}`);
    };

    const router = renderHomeBesideHealthProfile(medplum);
    await screen.findByTestId("available-sources");
    await screen.findByTestId("last-received");
    holdReads();
    RECORD_SOURCE_TEST_IDENTIFIERS.forEach((testIdentifier) =>
      failingTestIdentifiers.add(testIdentifier),
    );
    await act(() => router.navigate(routes.HEALTH_PROFILE));

    expectWhatHomeRead();
    expect(
      screen.queryByTestId("health-profile-error"),
    ).not.toBeInTheDocument();
    await answerHeldReads();
    expect(await screen.findByTestId("health-profile-error")).toHaveTextContent(
      constant.DEFAULT_ERROR_MESSAGE,
    );
    expectWhatHomeRead("Could not update");
    expect(countReads()).toEqual({
      [CLINICAL_SOURCES_TEST_IDENTIFIER]: 2,
      [RECORD_FRESHNESS_TEST_IDENTIFIER]: 2,
    });
  });

  it("says that both rows could not load when neither can be read, still shows the rest of the page, and reads both when the patient tries again", async () => {
    const medplum = new MockClient({ profile: HomerSimpson });
    await createReceivedCondition(medplum);
    const { failingTestIdentifiers } = controlRecordSourceReads(medplum);
    RECORD_SOURCE_TEST_IDENTIFIERS.forEach((testIdentifier) =>
      failingTestIdentifiers.add(testIdentifier),
    );

    renderHealthProfile(medplum);

    for (const testIdentifier of RECORD_SOURCE_TEST_IDENTIFIERS) {
      const unavailable = await screen.findByTestId(
        `${testIdentifier}-unavailable`,
      );
      expect(unavailable).toHaveTextContent(/^Could not load$/);
      expect(unavailable).toHaveRole("definition");
    }
    expect(screen.getByTestId("health-profile-error")).toHaveTextContent(
      constant.DEFAULT_ERROR_MESSAGE,
    );
    for (const testIdentifier of ROW_TEST_IDENTIFIERS) {
      expect(await screen.findByTestId(testIdentifier)).toBeInTheDocument();
    }
    expect(screen.getByTestId("health-profile")).not.toHaveTextContent(
      RECORD_SOURCE_TEXT.MAY_BE_INCOMPLETE,
    );
    failingTestIdentifiers.clear();
    await tryAgain();
    for (const testIdentifier of RECORD_SOURCE_TEST_IDENTIFIERS) {
      expect(await screen.findByTestId(testIdentifier)).toBeInTheDocument();
    }
    expect(
      screen.getByTestId(RECORD_FRESHNESS_TEST_IDENTIFIER),
    ).toHaveTextContent(RECORD_SOURCE_TEXT.MAY_BE_INCOMPLETE);
    expect(
      screen.queryByTestId("health-profile-error"),
    ).not.toBeInTheDocument();
  });

  it("says that the sources could not load when a later page of the list cannot be read", async () => {
    const medplum = new MockClient({ profile: HomerSimpson });
    await createRecordSources(medplum, [oakDermatology]);
    await createRecordSources(medplum, [mapleDental]);
    answerOneRecordPerPage(medplum, RESOURCE_TYPE.LIST, 1);

    renderHealthProfile(medplum);

    expect(
      await screen.findByTestId(
        `${CLINICAL_SOURCES_TEST_IDENTIFIER}-unavailable`,
      ),
    ).toHaveTextContent(/^Could not load$/);
    expect(screen.getByTestId("health-profile-error")).toBeInTheDocument();
  });

  it.each([
    [CLINICAL_SOURCES_TEST_IDENTIFIER, RECORD_FRESHNESS_TEST_IDENTIFIER],
    [RECORD_FRESHNESS_TEST_IDENTIFIER, CLINICAL_SOURCES_TEST_IDENTIFIER],
  ])(
    "marks only %s when only it cannot be read, and reads only it again when the patient tries again, until it answers",
    async (failingTestIdentifier, readTestIdentifier) => {
      const medplum = new MockClient({ profile: HomerSimpson });
      await createRecordSources(medplum, [oakDermatology]);
      const { countReads, failingTestIdentifiers } =
        controlRecordSourceReads(medplum);
      failingTestIdentifiers.add(failingTestIdentifier);

      renderHealthProfile(medplum);

      expect(
        await screen.findByTestId(`${failingTestIdentifier}-unavailable`),
      ).toHaveTextContent(/^Could not load$/);
      expect(await screen.findByTestId(readTestIdentifier)).toBeInTheDocument();
      await tryAgain();
      expect(
        await screen.findByTestId(`${failingTestIdentifier}-unavailable`),
      ).toHaveTextContent(/^Could not load$/);
      failingTestIdentifiers.clear();
      await tryAgain();

      expect(
        await screen.findByTestId(failingTestIdentifier),
      ).toBeInTheDocument();
      expect(
        screen.queryByTestId("health-profile-error"),
      ).not.toBeInTheDocument();
      expect(countReads()).toEqual({
        [failingTestIdentifier]: 3,
        [readTestIdentifier]: 1,
      });
    },
  );

  it("ends the page with what the summary means, under a heading of its own", async () => {
    renderHealthProfile(new MockClient({ profile: HomerSimpson }));

    const summaryMeaning = await screen.findByTestId("summary-meaning");
    expect(summaryMeaning.tagName).toBe("SECTION");
    expect(screen.getByTestId("health-profile").lastElementChild).toBe(
      summaryMeaning,
    );
    const heading = screen.getByTestId("summary-meaning-heading");
    expect(heading.tagName).toBe("H2");
    expect(heading).toHaveTextContent(/^What this summary means$/);
    expect(screen.getByTestId("summary-meaning-text")).toHaveTextContent(
      /^Recorded clinical status, patient-reported changes, and unavailable information are different\.$/,
    );
    expect(
      await screen.findByTestId("health-profile-active-allergies"),
    ).toBeInTheDocument();
  });
});

describe("Health profile, the status of At a glance", () => {
  const LOADING_STATUS = "The At a glance section is loading.";
  const LOADED_STATUS = "The At a glance section has loaded.";
  const FAILED_STATUS = "The At a glance section could not load.";
  const CURRENT_TREATMENT_FAILED_STATUS =
    "The At a glance section could not load Current treatment.";
  const CURRENT_TREATMENT_OUTDATED_STATUS =
    "The At a glance section could not update Current treatment.";
  const MEDICATIONS_FAILED_STATUS =
    "The At a glance section could not load Medications.";
  const ALLERGIES_FAILED_STATUS =
    "The At a glance section could not load Allergies.";
  const SINGLE_FAILURES: [ResourceType, string][] = [
    [RESOURCE_TYPE.CARE_PLAN, CURRENT_TREATMENT_FAILED_STATUS],
    [RESOURCE_TYPE.MEDICATION_REQUEST, MEDICATIONS_FAILED_STATUS],
    [RESOURCE_TYPE.ALLERGY_INTOLERANCE, ALLERGIES_FAILED_STATUS],
  ];

  it("holds the loading status from the first, then says once that the section has loaded, when its last answer arrives, and names no plan, prescription or allergy", async () => {
    const medplum = new MockClient({ profile: HomerSimpson });
    await createCarePlan(medplum, CARE_PLAN_STATUS.ACTIVE);
    await createMedicationRequest(
      medplum,
      "Cetirizine 10 mg tablet",
      "2026-10-20",
    );
    await createAllergyIntolerance(
      medplum,
      { text: "Penicillin" },
      "2026-10-20",
    );
    const { answerSearches, holdNextSearches } = holdSearches(medplum);
    holdNextSearches(...SECTION_RESOURCE_TYPES);

    renderHealthProfile(medplum);
    const status = screen.getByTestId("at-a-glance-status");
    const statuses = recordStatuses(status);

    expect(status).toHaveAttribute("role", "status");
    expect(status).toHaveClass("visually-hidden");
    await waitUntilStatusMayChange();
    for (const [index, resourceType] of SECTION_RESOURCE_TYPES.entries()) {
      expect(status.textContent).toBe(LOADING_STATUS);
      await answerSearches(resourceType);
      expect(
        await screen.findByTestId(ROW_TEST_IDENTIFIERS[index]),
      ).toBeInTheDocument();
    }

    expect(screen.getByTestId("at-a-glance-status")).toBe(status);
    expect(
      screen.getByTestId("health-profile-active-allergies"),
    ).toHaveTextContent(/^Penicillin · Verification unconfirmed$/);
    expect(statuses).toEqual([LOADING_STATUS, LOADED_STATUS]);
  });

  it("keeps the loading status for half a second when the answers arrive at once, so a screen reader knows the status before it changes", async () => {
    const passTime = controlTime();

    renderHealthProfile(new MockClient({ profile: HomerSimpson }));
    const status = screen.getByTestId("at-a-glance-status");
    const statuses = recordStatuses(status);
    await passTime(STATUS_CHANGE_DELAY_MILLISECONDS - 1);

    for (const testIdentifier of ROW_TEST_IDENTIFIERS) {
      expect(screen.getByTestId(testIdentifier)).toBeInTheDocument();
    }
    expect(statuses).toEqual([LOADING_STATUS]);
    await passTime(1);

    expect(statuses).toEqual([LOADING_STATUS, LOADED_STATUS]);
  });

  it.each(SINGLE_FAILURES)(
    "leaves the failure to the error message until every answer is in, then says once which part could not load, when only %s cannot be read",
    async (failingResourceType, failedStatus) => {
      const medplum = new MockClient({ profile: HomerSimpson });
      const { answerSearches, failingResourceTypes, holdNextSearches } =
        holdSearches(medplum);
      holdNextSearches(...SECTION_RESOURCE_TYPES);
      failingResourceTypes.add(failingResourceType);

      renderHealthProfile(medplum);
      const status = screen.getByTestId("at-a-glance-status");
      const statuses = recordStatuses(status);
      await waitUntilStatusMayChange();
      await answerSearches(failingResourceType);

      const error = await screen.findByTestId("health-profile-error");
      expect(error).toHaveAttribute("role", "alert");
      expect(error).not.toContainElement(status);
      expect(status).toBeEmptyDOMElement();
      for (const resourceType of SECTION_RESOURCE_TYPES) {
        await answerSearches(resourceType);
      }

      await waitFor(() => expect(status.textContent).toBe(failedStatus));
      expect(statuses).toEqual([LOADING_STATUS, "", failedStatus]);
      expect(error).toBeInTheDocument();
      expectOutsideEveryLiveRegion(screen.getByTestId("at-a-glance"));
    },
  );

  it("names both parts when two of the three answers fail", async () => {
    const medplum = new MockClient({ profile: HomerSimpson });
    failSearchesMatching(
      medplum,
      ({ resourceType }) => resourceType !== RESOURCE_TYPE.CARE_PLAN,
    );

    renderHealthProfile(medplum);

    await waitFor(() =>
      expect(screen.getByTestId("at-a-glance-status").textContent).toBe(
        "The At a glance section could not load Medications and Allergies.",
      ),
    );
  });

  it("says that the section could not load, that each retry is loading, and what came of it", async () => {
    const medplum = new MockClient({ profile: HomerSimpson });
    const { answerSearches, failingResourceTypes, holdNextSearches } =
      holdSearches(medplum);
    SECTION_RESOURCE_TYPES.forEach((resourceType) =>
      failingResourceTypes.add(resourceType),
    );

    renderHealthProfile(medplum);
    const status = screen.getByTestId("at-a-glance-status");
    await waitFor(() => expect(status.textContent).toBe(FAILED_STATUS));
    const statuses = recordStatuses(status);
    holdNextSearches(...SECTION_RESOURCE_TYPES);
    await tryAgain();
    expect(status.textContent).toBe(LOADING_STATUS);
    for (const resourceType of SECTION_RESOURCE_TYPES) {
      await answerSearches(resourceType);
    }
    await waitFor(() => expect(status.textContent).toBe(FAILED_STATUS));
    failingResourceTypes.clear();
    holdNextSearches(RESOURCE_TYPE.ALLERGY_INTOLERANCE);
    await tryAgain();

    expect(
      await screen.findByTestId("health-profile-active-prescriptions"),
    ).toBeInTheDocument();
    expect(status.textContent).toBe(LOADING_STATUS);
    await answerSearches(RESOURCE_TYPE.ALLERGY_INTOLERANCE);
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
    "says that the section is loading, then that it has loaded, when a retry of %s alone succeeds",
    async (failingResourceType, failedStatus) => {
      const medplum = new MockClient({ profile: HomerSimpson });
      const { failingResourceTypes } = holdSearches(medplum);
      failingResourceTypes.add(failingResourceType);

      renderHealthProfile(medplum);
      const status = screen.getByTestId("at-a-glance-status");
      await waitFor(() => expect(status.textContent).toBe(failedStatus));
      const statuses = recordStatuses(status);
      failingResourceTypes.clear();
      await tryAgain();

      await waitFor(() => expect(status.textContent).toBe(LOADED_STATUS));
      expect(statuses).toEqual([failedStatus, LOADING_STATUS, LOADED_STATUS]);
    },
  );

  it("says that the section is loading when the patient tries again while another answer is still on its way", async () => {
    const medplum = new MockClient({ profile: HomerSimpson });
    const { answerSearches, failingResourceTypes, holdNextSearches } =
      holdSearches(medplum);
    holdNextSearches(...SECTION_RESOURCE_TYPES);
    failingResourceTypes.add(RESOURCE_TYPE.MEDICATION_REQUEST);

    renderHealthProfile(medplum);
    const status = screen.getByTestId("at-a-glance-status");
    const statuses = recordStatuses(status);
    await waitUntilStatusMayChange();
    await answerSearches(RESOURCE_TYPE.MEDICATION_REQUEST);
    await waitFor(() => expect(status).toBeEmptyDOMElement());
    failingResourceTypes.clear();
    holdNextSearches(RESOURCE_TYPE.MEDICATION_REQUEST);
    await tryAgain();

    expect(status.textContent).toBe(LOADING_STATUS);
    for (const resourceType of SECTION_RESOURCE_TYPES) {
      await answerSearches(resourceType);
    }
    await waitFor(() => expect(status.textContent).toBe(LOADED_STATUS));
    expect(statuses).toEqual([
      LOADING_STATUS,
      "",
      LOADING_STATUS,
      LOADED_STATUS,
    ]);
  });

  it("waits for the new answer when the portal still holds the care plan count from Home, on arrival and on a retry, and keeps that count when it cannot be read again", async () => {
    const medplum = new MockClient({ profile: HomerSimpson });
    const { answerSearches, failingResourceTypes, holdNextSearches } =
      holdSearches(medplum);
    const router = renderHomeBesideHealthProfile(medplum);
    await screen.findByTestId("active-care-plans");
    holdNextSearches(RESOURCE_TYPE.CARE_PLAN);
    failingResourceTypes.add(RESOURCE_TYPE.CARE_PLAN);

    await act(() => router.navigate(routes.HEALTH_PROFILE));
    const status = screen.getByTestId("at-a-glance-status");
    const statuses = recordStatuses(status);
    await waitUntilStatusMayChange();
    for (const testIdentifier of ROW_TEST_IDENTIFIERS) {
      expect(await screen.findByTestId(testIdentifier)).toBeInTheDocument();
    }
    expect(status.textContent).toBe(LOADING_STATUS);
    await answerSearches(RESOURCE_TYPE.CARE_PLAN);
    expect(await screen.findByTestId("health-profile-error")).toHaveTextContent(
      constant.DEFAULT_ERROR_MESSAGE,
    );
    await waitFor(() =>
      expect(status.textContent).toBe(CURRENT_TREATMENT_OUTDATED_STATUS),
    );
    expect(
      screen.getByTestId("health-profile-active-care-plans").textContent,
    ).toBe("No ongoing plansCould not update");
    holdNextSearches(RESOURCE_TYPE.CARE_PLAN);
    failingResourceTypes.clear();
    await tryAgain();

    expect(
      await screen.findByTestId("health-profile-active-care-plans"),
    ).toBeInTheDocument();
    expect(status.textContent).toBe(LOADING_STATUS);
    await answerSearches(RESOURCE_TYPE.CARE_PLAN);
    await waitFor(() => expect(status.textContent).toBe(LOADED_STATUS));
    expect(statuses).toEqual([
      LOADING_STATUS,
      CURRENT_TREATMENT_OUTDATED_STATUS,
      LOADING_STATUS,
      LOADED_STATUS,
    ]);
  });
});

describe("Health profile, the status of About you", () => {
  const LOADING_STATUS = "The About you section is loading.";
  const LOADED_STATUS = "The About you section has loaded.";
  const SOURCES_FAILED_STATUS =
    "The About you section could not load Clinical sources.";
  const FRESHNESS_FAILED_STATUS =
    "The About you section could not load Record freshness.";
  const BOTH_FAILED_STATUS =
    "The About you section could not load Clinical sources and Record freshness.";

  it("holds the loading status from the first, then says once that the section has loaded, outside the list, and names no count or date, nor that the record may be incomplete", async () => {
    const medplum = new MockClient({ profile: HomerSimpson });
    await createRecordSources(medplum, [oakDermatology]);
    await createReceivedCondition(medplum);
    const { answerHeldReads, holdReads } = controlRecordSourceReads(medplum);
    holdReads();

    renderHealthProfile(medplum);
    const status = screen.getByTestId("about-you-status");
    const statuses = recordStatuses(status);

    expect(status).toHaveAttribute("role", "status");
    expect(status).toHaveClass("visually-hidden");
    expectOutsideEveryLiveRegion(screen.getByTestId("about-you"));
    await waitUntilStatusMayChange();
    expect(status.textContent).toBe(LOADING_STATUS);
    await answerHeldReads();

    await waitFor(() => expect(status.textContent).toBe(LOADED_STATUS));
    expect(
      screen.getByTestId(RECORD_FRESHNESS_TEST_IDENTIFIER),
    ).toHaveTextContent(RECORD_SOURCE_TEXT.MAY_BE_INCOMPLETE);
    expect(statuses).toEqual([LOADING_STATUS, LOADED_STATUS]);
    expectOutsideEveryLiveRegion(screen.getByTestId("about-you"));
  });

  it("keeps the loading status for half a second when the answers arrive at once", async () => {
    const passTime = controlTime();

    renderHealthProfile(new MockClient({ profile: HomerSimpson }));
    const statuses = recordStatuses(screen.getByTestId("about-you-status"));
    await passTime(STATUS_CHANGE_DELAY_MILLISECONDS - 1);

    for (const testIdentifier of RECORD_SOURCE_TEST_IDENTIFIERS) {
      expect(screen.getByTestId(testIdentifier)).toBeInTheDocument();
    }
    expect(statuses).toEqual([LOADING_STATUS]);
    await passTime(1);

    expect(statuses).toEqual([LOADING_STATUS, LOADED_STATUS]);
  });

  it.each([
    [[CLINICAL_SOURCES_TEST_IDENTIFIER], SOURCES_FAILED_STATUS],
    [[RECORD_FRESHNESS_TEST_IDENTIFIER], FRESHNESS_FAILED_STATUS],
    [RECORD_SOURCE_TEST_IDENTIFIERS, BOTH_FAILED_STATUS],
  ])(
    "names what could not load when %s cannot be read, again when a retry fails, and says that the section has loaded when one succeeds",
    async (unreadableTestIdentifiers, failedStatus) => {
      const medplum = new MockClient({ profile: HomerSimpson });
      const { failingTestIdentifiers } = controlRecordSourceReads(medplum);
      unreadableTestIdentifiers.forEach((testIdentifier) =>
        failingTestIdentifiers.add(testIdentifier),
      );

      renderHealthProfile(medplum);
      const status = screen.getByTestId("about-you-status");
      await waitFor(() => expect(status.textContent).toBe(failedStatus));
      expect(screen.getByTestId("health-profile-error")).not.toContainElement(
        status,
      );
      const statuses = recordStatuses(status);
      await tryAgain();
      await waitFor(() =>
        expect(statuses.filter(Boolean)).toEqual([
          failedStatus,
          LOADING_STATUS,
          failedStatus,
        ]),
      );
      failingTestIdentifiers.clear();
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

  it.each([
    [
      CLINICAL_SOURCES_TEST_IDENTIFIER,
      "The About you section could not update Clinical sources.",
    ],
    [
      RECORD_FRESHNESS_TEST_IDENTIFIER,
      "The About you section could not update Record freshness.",
    ],
  ])(
    "says that %s could not be updated, and not that it could not load, while it shows what Home read, and says when a retry of it alone has answered",
    async (failingTestIdentifier, outdatedStatus) => {
      const medplum = new MockClient({ profile: HomerSimpson });
      await createRecordSources(medplum, [oakDermatology]);
      const { answerHeldReads, failingTestIdentifiers, holdReads } =
        controlRecordSourceReads(medplum);
      const router = renderHomeBesideHealthProfile(medplum);
      await screen.findByTestId("available-sources");
      await screen.findByTestId("last-received");
      failingTestIdentifiers.add(failingTestIdentifier);

      await act(() => router.navigate(routes.HEALTH_PROFILE));
      const status = screen.getByTestId("about-you-status");
      const statuses = recordStatuses(status);
      expect(
        await screen.findByTestId("health-profile-error"),
      ).toHaveTextContent(constant.DEFAULT_ERROR_MESSAGE);
      await waitUntilStatusMayChange();
      expect(statuses).toEqual([LOADED_STATUS, outdatedStatus]);
      expect(
        screen.getByTestId(`${failingTestIdentifier}-outdated`),
      ).toHaveTextContent(/^Could not update$/);
      failingTestIdentifiers.clear();
      holdReads();
      await tryAgain();
      expect(status.textContent).toBe(LOADING_STATUS);
      await answerHeldReads();

      await waitFor(() => expect(status.textContent).toBe(LOADED_STATUS));
      expect(statuses).toEqual([
        LOADED_STATUS,
        outdatedStatus,
        LOADING_STATUS,
        LOADED_STATUS,
      ]);
    },
  );
});

describe("Health profile, other names on the record", () => {
  const eleanorWalsh: HumanName = {
    use: HUMAN_NAME_USE.OFFICIAL,
    given: ["Eleanor"],
    family: "Walsh",
  };

  const renderWithNames = (name: HumanName[]) =>
    renderHealthProfile(new MockClient({ profile: { ...HomerSimpson, name } }));

  const openOtherNames = async (user: ReturnType<typeof userEvent.setup>) => {
    await user.click(await screen.findByTestId("other-names-toggle"));
    return screen.findByTestId("other-names");
  };

  const listOtherNames = (otherNames: HTMLElement) =>
    within(otherNames)
      .getAllByTestId("other-name")
      .map(({ textContent }) => textContent);

  it("lists each name the record marks as maiden or old, with the years it was used, in a section closed until the patient opens it", async () => {
    const user = userEvent.setup();
    renderWithNames([
      {
        use: HUMAN_NAME_USE.MAIDEN,
        given: ["Eleanor"],
        family: "Hart",
        period: { end: "2019-06-30" },
      },
      eleanorWalsh,
      {
        use: HUMAN_NAME_USE.OLD,
        given: ["Eleanor"],
        family: "Walsh-Hart",
        period: { start: "2019-07-01", end: "2021-02-14" },
      },
      {
        use: HUMAN_NAME_USE.OLD,
        given: ["Ellie"],
        family: "Walsh",
        period: { start: "2021" },
      },
      { use: HUMAN_NAME_USE.OLD, given: ["Nell"], family: "Hart" },
    ]);

    const toggle = await screen.findByTestId("other-names-toggle");
    expect(toggle).toHaveTextContent("Other names on your record");
    expect(toggle).toHaveRole("button");
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByTestId("other-name")).not.toBeInTheDocument();
    expect(screen.getByTestId("other-names")).toBeEmptyDOMElement();
    const otherNames = await openOtherNames(user);

    expect(toggle).toHaveAttribute("aria-expanded", "true");
    expect(otherNames).toHaveTextContent(
      "Some of your clinics recorded you under these names.",
    );
    expect(listOtherNames(otherNames)).toEqual([
      "Eleanor Hart · Maiden name · until 2019",
      "Eleanor Walsh-Hart · Former name · 2019 - 2021",
      "Ellie Walsh · Former name · from 2021",
      "Nell Hart · Former name",
    ]);
    expect(
      within(within(otherNames).getByRole("list")).getAllByRole("listitem"),
    ).toHaveLength(4);
  });

  it("lists only names marked maiden or old, never the patient's current name or one marked usual, nickname, temporary, anonymous or with no use", async () => {
    const user = userEvent.setup();
    renderWithNames([
      eleanorWalsh,
      { use: HUMAN_NAME_USE.USUAL, given: ["Ellie"], family: "Walsh" },
      { use: HUMAN_NAME_USE.NICKNAME, given: ["Nell"] },
      { use: HUMAN_NAME_USE.TEMPORARY, given: ["Patient"], family: "Unknown" },
      { use: HUMAN_NAME_USE.ANONYMOUS, given: ["Jane"], family: "Doe" },
      { given: ["Eleanor"], family: "May" },
      { use: HUMAN_NAME_USE.MAIDEN, given: ["Eleanor"], family: "Hart" },
    ]);

    expect(listOtherNames(await openOtherNames(user))).toEqual([
      "Eleanor Hart · Maiden name",
    ]);
  });

  it("shows no section when the record has no maiden or old name", async () => {
    renderWithNames([
      eleanorWalsh,
      { use: HUMAN_NAME_USE.NICKNAME, given: ["Nell"] },
    ]);

    expect(
      await screen.findByTestId("health-profile-active-allergies"),
    ).toBeInTheDocument();
    expect(screen.queryByTestId("other-names-toggle")).not.toBeInTheDocument();
  });

  it("reads a year from a moment in the patient's own time zone, a year alone as written, and a single year once", async () => {
    showDatesInChicago();
    const user = userEvent.setup();
    renderWithNames([
      eleanorWalsh,
      {
        use: HUMAN_NAME_USE.MAIDEN,
        given: ["Eleanor"],
        family: "Hart",
        period: { end: "2020-01-01T03:00:00Z" },
      },
      {
        use: HUMAN_NAME_USE.OLD,
        given: ["Ellie"],
        family: "Hart",
        period: { start: "2019", end: "2019-11" },
      },
    ]);

    expect(listOtherNames(await openOtherNames(user))).toEqual([
      "Eleanor Hart · Maiden name · until 2019",
      "Ellie Hart · Former name · 2019",
    ]);
  });

  it("names a name written only as text, lists a name recorded twice once, and leaves out one with no words", async () => {
    const user = userEvent.setup();
    renderWithNames([
      eleanorWalsh,
      { use: HUMAN_NAME_USE.OLD, text: "Ellie Hart" },
      { use: HUMAN_NAME_USE.MAIDEN, given: ["Eleanor"], family: "Hart" },
      { use: HUMAN_NAME_USE.MAIDEN, given: ["Eleanor"], family: "Hart" },
      { use: HUMAN_NAME_USE.OLD },
    ]);

    expect(listOtherNames(await openOtherNames(user))).toEqual([
      "Ellie Hart · Former name",
      "Eleanor Hart · Maiden name",
    ]);
  });

  it("leaves out a copy of a name with no years when another copy of the same name and kind has them, and lists copies with different years each", async () => {
    const user = userEvent.setup();
    renderWithNames([
      eleanorWalsh,
      { use: HUMAN_NAME_USE.MAIDEN, given: ["Eleanor"], family: "Hart" },
      {
        use: HUMAN_NAME_USE.MAIDEN,
        given: ["Eleanor"],
        family: "Hart",
        period: { end: "2019-06-15" },
      },
      {
        use: HUMAN_NAME_USE.MAIDEN,
        given: ["Eleanor"],
        family: "Hart",
        period: { end: "2018-03-01" },
      },
      { use: HUMAN_NAME_USE.OLD, given: ["Eleanor"], family: "Hart" },
      { use: HUMAN_NAME_USE.OLD, given: ["Ellie"], family: "Hart" },
    ]);

    expect(listOtherNames(await openOtherNames(user))).toEqual([
      "Eleanor Hart · Maiden name · until 2019",
      "Eleanor Hart · Maiden name · until 2018",
      "Eleanor Hart · Former name",
      "Ellie Hart · Former name",
    ]);
  });

  it("opens with Enter and closes with Space, from the keyboard", async () => {
    renderWithNames([
      eleanorWalsh,
      { use: HUMAN_NAME_USE.MAIDEN, given: ["Eleanor"], family: "Hart" },
    ]);
    const toggle = await screen.findByTestId("other-names-toggle");

    expect(toggle).toHaveAttribute("tabindex", "0");
    fireEvent.keyDown(toggle, { key: "Enter", keyCode: KEY_CODE.ENTER });
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    expect(
      within(screen.getByTestId("other-names")).getByTestId("other-name")
        .textContent,
    ).toBe("Eleanor Hart · Maiden name");
    fireEvent.keyDown(toggle, { key: " ", keyCode: KEY_CODE.SPACE });

    expect(toggle).toHaveAttribute("aria-expanded", "false");
  });

  it("keeps naming the patient by their current name everywhere else on the page", async () => {
    const user = userEvent.setup();
    renderWithNames([
      { use: HUMAN_NAME_USE.MAIDEN, given: ["Eleanor"], family: "Hart" },
      eleanorWalsh,
    ]);

    await openOtherNames(user);

    expect(screen.getByTestId("health-profile-record-owner").textContent).toBe(
      "Your record · Eleanor Walsh",
    );
    expect(
      within(screen.getByTestId("about-you")).getAllByRole("definition")[0]
        .textContent,
    ).toBe("Eleanor Walsh");
  });

  it("shows the general message and Try again when Medplum fails unexpectedly", async () => {
    renderHealthProfile(
      new MockClient({
        profile: HomerSimpson,
        fetch: async () => internalServerErrorResponse(),
      }),
    );

    expect(
      await screen.findByTestId("health-profile-error", {}, { timeout: 5000 }),
    ).toHaveTextContent(constant.DEFAULT_ERROR_MESSAGE);
    expect(
      within(screen.getByTestId("health-profile-retry")).getByRole("button"),
    ).toBeInTheDocument();
  }, 15000);
});

describe("Health profile, trying again", () => {
  const failReadBehindNotice = (medplum: MockClient, failingName: string) => {
    const answers = controlSearches(medplum);
    interceptBatches(medplum, (executeBatch) =>
      answers.answer("last-received", executeBatch),
    );
    return failBehindNotice({
      answers,
      errorTestIdentifier: "health-profile-error",
      failingName,
      focusTargetTestIdentifier: "health-profile-title",
      retryTestIdentifier: "health-profile-retry",
    });
  };

  it.each([
    RESOURCE_TYPE.CARE_PLAN,
    RESOURCE_TYPE.MEDICATION_REQUEST,
    RESOURCE_TYPE.ALLERGY_INTOLERANCE,
    RESOURCE_TYPE.LIST,
    "last-received",
  ])(
    "keeps the error and focus on Try again while it asks again for %s, says each time that it failed again, and moves focus to the heading once it answers",
    async (failingName) => {
      const medplum = new MockClient({ profile: HomerSimpson });
      const retryNotice = failReadBehindNotice(medplum, failingName);
      renderHealthProfile(medplum);

      await expectNoticeThroughRetries(retryNotice);
    },
  );

  it.each(WAYS_TO_MOVE_ON)(
    "leaves focus on %s, where the patient moved it while Try again asked again",
    async (_, moveOn) => {
      const medplum = new MockClient({ profile: HomerSimpson });
      const retryNotice = failReadBehindNotice(
        medplum,
        RESOURCE_TYPE.MEDICATION_REQUEST,
      );
      renderHealthProfile(medplum);

      await expectFocusLeftWhereMoved(retryNotice, moveOn);
    },
  );
});
