import {
  badRequest,
  createReference,
  escapeSearchValue,
  formatSearchQuery,
  getReferenceString,
  getSearchParameter,
  OperationOutcomeError,
  Operator,
  parseSearchRequest,
  type SearchRequest,
} from "@medplum/core";
import type {
  AllergyIntoleranceReaction,
  Annotation,
  Bundle,
  Condition,
  Device,
  FamilyMemberHistory,
  FamilyMemberHistoryCondition,
  Immunization,
  List,
  Observation,
  Organization,
  Patient,
  Procedure,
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
import { LightTheme } from "baseui";
import {
  createMemoryRouter,
  RouterProvider,
  type InitialEntry,
} from "react-router";
import { describe, expect, it, onTestFinished, vi } from "vitest";

import constant from "../../constants";
import {
  ALLERGY_INTOLERANCE_CLINICAL_STATUS,
  ALLERGY_INTOLERANCE_REACTION_SEVERITY,
  ALLERGY_INTOLERANCE_VERIFICATION_STATUS,
  BUNDLE_LINK_RELATION,
  BUNDLE_TYPE,
  CODE_SYSTEM,
  CONDITION_CLINICAL_STATUS,
  CONDITION_VERIFICATION_STATUS,
  DEVICE_NAME_TYPE,
  DEVICE_STATUS,
  FAMILY_MEMBER_HISTORY_STATUS,
  IDENTIFIER_SYSTEM,
  IMMUNIZATION_STATUS,
  IMMUNIZATION_SUBPOTENT_REASON,
  LIST_MODE,
  LIST_STATUS,
  OBSERVATION_CATEGORY,
  OBSERVATION_STATUS,
  PROCEDURE_STATUS,
  RELATIVE,
  RESOURCE_TYPE,
  SEARCH_ENTRY_MODE,
  SEARCH_PARAMETER,
  SEARCH_VALUE_SEPARATOR,
  TIMING_PERIOD_UNIT,
} from "../../constants/fhir";
import routes, {
  ALL_HEALTH_RECORDS_TAB,
  HEALTH_RECORDS_TAB,
  ROUTE_SEARCH_PARAMETER,
} from "../../constants/routes";
import {
  AllergyIntoleranceProvider,
  ConditionProvider,
  DeviceProvider,
  FamilyMemberHistoryProvider,
  HealthRecordAccessProvider,
  ImmunizationProvider,
  ObservationProvider,
  PatientProvider,
  ProcedureProvider,
  RecordSourceProvider,
} from "../../providers";
import { expectFocusOnRecord } from "../../test-added-record-focus";
import { holdAnswer } from "../../test-late-answer";
import {
  addListedOrganizations,
  buildPolicyWithout,
  codeFrom,
  createAllergyIntolerance,
  createRecordSources,
  doctor,
  harborLaboratory,
  includeListedOrganizations,
  interceptSearches,
  internalServerErrorResponse,
  mapleDental,
  networkFailure,
  oakDermatology,
  portalPolicy,
  readSearchRequest,
  RECEIVED_AT,
  receiveRecordsAt,
  searchAsServer,
} from "../../test-medplum";
import { TestProviders } from "../../test-providers";
import {
  ALL_SOURCES,
  answerAsServer,
  chooseNextRecordSourceByKeyboard,
  chooseRecordSource,
  getSearchBox,
  getSourceMenu,
  isSourceFilter,
  isTextFilter,
  isVaccineCodeTextFilter,
  listFilterValues,
  listSourceOptionNames,
  searchRecords,
} from "../../test-record-filter";
import {
  controlSearches,
  expectFocusLeftWhereMoved,
  expectNoticeThroughRetries,
  failBehindNotice,
  findRetryButton,
} from "../../test-retry-notice";
import {
  EVERY_PAGE_TEST_TIME_LIMIT,
  FIRST_PAGE_WAIT,
} from "../../test-timeouts";
import HealthRecords from "./health-records.page";

const homer = createReference(HomerSimpson);
const conditionsSearch = `?${ROUTE_SEARCH_PARAMETER.TAB}=${HEALTH_RECORDS_TAB.CONDITIONS.key}`;
const conditionsPath = `${routes.HEALTH_RECORDS}${conditionsSearch}`;
const renderHealthRecords = (
  medplum: MockClient,
  path: InitialEntry = conditionsPath,
) => {
  const router = createMemoryRouter(
    [
      {
        path: routes.HEALTH_RECORDS,
        element: (
          <ConditionProvider>
            <AllergyIntoleranceProvider>
              <ProcedureProvider>
                <ImmunizationProvider>
                  <ObservationProvider>
                    <HealthRecordAccessProvider>
                      <FamilyMemberHistoryProvider>
                        <DeviceProvider>
                          <HealthRecords />
                        </DeviceProvider>
                      </FamilyMemberHistoryProvider>
                    </HealthRecordAccessProvider>
                  </ObservationProvider>
                </ImmunizationProvider>
              </ProcedureProvider>
            </AllergyIntoleranceProvider>
          </ConditionProvider>
        ),
      },
    ],
    { initialEntries: [path] },
  );
  const result = render(
    <TestProviders medplum={medplum}>
      <PatientProvider>
        <RecordSourceProvider>
          <RouterProvider router={router} />
        </RecordSourceProvider>
      </PatientProvider>
    </TestProviders>,
  );
  return { ...result, router };
};

const pineFamilyClinic = {
  address: "https://fhir.pine-family-clinic.example",
  name: "Pine Synthetic Family Clinic",
};

const cedarCardiology = {
  address: "https://fhir.cedar-cardiology.example",
  name: "Cedar Synthetic Cardiology",
};

const createClinic = (
  medplum: MockClient,
  { address, name }: typeof oakDermatology,
  overrides: Partial<Organization> = {},
) =>
  medplum.createResource<Organization>({
    resourceType: RESOURCE_TYPE.ORGANIZATION,
    identifier: [{ system: IDENTIFIER_SYSTEM.URI, value: address }],
    name,
    ...overrides,
  });

const createSourceList = (medplum: MockClient, overrides: Partial<List>) =>
  medplum.createResource<List>({
    resourceType: RESOURCE_TYPE.LIST,
    status: LIST_STATUS.CURRENT,
    mode: LIST_MODE.WORKING,
    subject: homer,
    ...overrides,
  });

const serveListPages = (
  medplum: MockClient,
  lists: List[],
  isPageReachable: (pageIndex: number) => boolean,
) =>
  interceptSearches(medplum, async (search, resourceType, query) => {
    if (resourceType !== RESOURCE_TYPE.LIST) {
      return search();
    }
    const searchRequest = readSearchRequest(medplum, resourceType, query);
    const pageIndex = (searchRequest.offset ?? 0) / constant.SEARCH_PAGE_SIZE;
    if (!isPageReachable(pageIndex)) {
      throw networkFailure();
    }
    const nextPageIndex = pageIndex + 1;
    const listPage: Bundle = {
      resourceType: RESOURCE_TYPE.BUNDLE,
      type: BUNDLE_TYPE.SEARCHSET,
      entry: [
        {
          resource: lists[pageIndex],
          search: { mode: SEARCH_ENTRY_MODE.MATCH },
        },
      ],
      link:
        nextPageIndex < lists.length
          ? [
              {
                relation: BUNDLE_LINK_RELATION.NEXT,
                url: medplum
                  .fhirSearchUrl(
                    resourceType,
                    formatSearchQuery({
                      ...searchRequest,
                      offset: nextPageIndex * constant.SEARCH_PAGE_SIZE,
                    }),
                  )
                  .toString(),
              },
            ]
          : [],
    };
    return addListedOrganizations(medplum, listPage, resourceType);
  });

const createCondition = (
  medplum: MockClient,
  name: string,
  recordedDate: string | undefined,
  overrides: Partial<Condition> = {},
): Promise<Condition> =>
  medplum.createResource<Condition>({
    resourceType: RESOURCE_TYPE.CONDITION,
    subject: homer,
    code: { text: name },
    recordedDate,
    recorder: doctor,
    clinicalStatus: codeFrom(
      CODE_SYSTEM.CONDITION_CLINICAL,
      CONDITION_CLINICAL_STATUS.ACTIVE,
    ),
    ...overrides,
  });

const createObservation = (
  medplum: MockClient,
  category: string,
  name: string,
  overrides: Partial<Observation>,
): Promise<Observation> =>
  medplum.createResource<Observation>({
    resourceType: RESOURCE_TYPE.OBSERVATION,
    status: OBSERVATION_STATUS.FINAL,
    subject: homer,
    category: [codeFrom(CODE_SYSTEM.OBSERVATION_CATEGORY, category)],
    code: { text: name },
    performer: [doctor],
    component: [
      {
        code: { text: "Systolic" },
        valueQuantity: { value: 118, unit: "mmHg" },
      },
      {
        code: { text: "Diastolic" },
        valueQuantity: { value: 76, unit: "mmHg" },
      },
    ],
    ...overrides,
  });

const createProcedure = (
  medplum: MockClient,
  name: string,
  performedDateTime: string | undefined,
  overrides: Partial<Procedure> = {},
): Promise<Procedure> =>
  medplum.createResource<Procedure>({
    resourceType: RESOURCE_TYPE.PROCEDURE,
    status: PROCEDURE_STATUS.COMPLETED,
    subject: homer,
    code: { text: name },
    performedDateTime,
    performer: [{ actor: doctor }],
    ...overrides,
  });

const createImmunization = (
  medplum: MockClient,
  name: string,
  occurrenceDateTime: string | undefined,
  overrides: Partial<Immunization> = {},
): Promise<Immunization> =>
  medplum.createResource<Immunization>({
    resourceType: RESOURCE_TYPE.IMMUNIZATION,
    status: IMMUNIZATION_STATUS.COMPLETED,
    patient: homer,
    vaccineCode: { text: name },
    occurrenceDateTime,
    performer: [{ actor: doctor }],
    ...overrides,
  });

const createFamilyMemberHistory = (
  medplum: MockClient,
  relationship: string,
  date: string | undefined,
  overrides: Partial<FamilyMemberHistory> = {},
): Promise<FamilyMemberHistory> =>
  medplum.createResource<FamilyMemberHistory>({
    resourceType: RESOURCE_TYPE.FAMILY_MEMBER_HISTORY,
    status: FAMILY_MEMBER_HISTORY_STATUS.COMPLETED,
    patient: homer,
    relationship: { text: relationship },
    date,
    ...overrides,
  });

const createDevice = (
  medplum: MockClient,
  type: string,
  overrides: Partial<Device> = {},
): Promise<Device> =>
  medplum.createResource<Device>({
    resourceType: RESOURCE_TYPE.DEVICE,
    status: DEVICE_STATUS.ACTIVE,
    patient: homer,
    type: { text: type },
    ...overrides,
  });

const showDatesInChicago = () => {
  vi.stubEnv("TZ", "America/Chicago");
  onTestFinished(() => {
    vi.unstubAllEnvs();
  });
};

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

const openTab = async (
  user: ReturnType<typeof userEvent.setup>,
  tabKey: string,
) => {
  await user.click(screen.getByTestId(`${tabKey}-tab`));
  return screen.getByTestId(`${tabKey}-panel`);
};

const openConfirmedAllergyRecord = async (
  note: Annotation[] | undefined,
  reaction?: AllergyIntoleranceReaction[],
) => {
  const user = userEvent.setup();
  const medplum = new MockClient({ profile: HomerSimpson });
  await createAllergyIntolerance(
    medplum,
    { text: "Penicillin" },
    "2024-03-12",
    {
      verificationStatus: codeFrom(
        CODE_SYSTEM.ALLERGY_INTOLERANCE_VERIFICATION,
        ALLERGY_INTOLERANCE_VERIFICATION_STATUS.CONFIRMED,
      ),
      note,
      reaction,
    },
  );
  renderHealthRecords(medplum);
  await screen.findByTestId("conditions-empty");
  const panel = await openTab(user, "allergies");
  await user.click(
    await within(panel).findByRole("button", {
      name: "View record: Penicillin",
    }),
  );
  return screen.findByTestId("health-record-dialog");
};

const listNoteTexts = (dialog: HTMLElement) =>
  within(dialog)
    .queryAllByTestId("health-record-note")
    .map((note) => note.textContent);

const listStatusReasons = (dialog: HTMLElement) =>
  within(dialog)
    .queryAllByTestId("health-record-status-reason")
    .map((statusReason) => statusReason.textContent);

const listRecordTitles = (panel: HTMLElement, tabKey: string) =>
  within(panel)
    .getAllByTestId(`${tabKey}-record`)
    .map((row) => within(row).getAllByText(/./)[0].textContent);

const listRecordTexts = (panel: HTMLElement, tabKey: string) =>
  within(panel)
    .getAllByTestId(`${tabKey}-record`)
    .map((row) => row.textContent);

describe("Health records", () => {
  it("shows whose record it is, the title, and a tab for all records, then one for each kind of record, with All records open", async () => {
    renderHealthRecords(
      new MockClient({ profile: HomerSimpson }),
      routes.HEALTH_RECORDS,
    );

    expect(screen.getByTestId("health-records-record-owner")).toHaveTextContent(
      "Your record · Homer Simpson",
    );
    expect(
      screen.getByRole("heading", { level: 1, name: "Health records" }),
    ).toBeInTheDocument();
    expect(screen.getAllByRole("tab").map((tab) => tab.textContent)).toEqual([
      "All records",
      "Conditions",
      "Allergies",
      "Procedures",
      "Immunizations",
      "Measurements",
      "Family history",
      "Devices",
    ]);
    expect(
      screen.getByTestId(`${ALL_HEALTH_RECORDS_TAB.key}-tab`),
    ).toHaveAttribute("aria-selected", "true");
    expect(
      await screen.findByTestId(`${ALL_HEALTH_RECORDS_TAB.key}-empty`),
    ).toHaveTextContent("No records available");
  });

  it("shows loading in a tab until the record answers", async () => {
    renderHealthRecords(new MockClient({ profile: HomerSimpson }));

    expect(screen.getByTestId("conditions-loading")).toHaveTextContent(
      "Loading…",
    );
    expect(await screen.findByTestId("conditions-empty")).toBeInTheDocument();
  });

  it("lists the patient's conditions newest first, with when, by whom and their status", async () => {
    const medplum = new MockClient({ profile: HomerSimpson });
    await createCondition(medplum, "Seasonal rhinitis", "2024-03-12", {
      clinicalStatus: codeFrom(
        CODE_SYSTEM.CONDITION_CLINICAL,
        CONDITION_CLINICAL_STATUS.RESOLVED,
      ),
    });
    await createCondition(medplum, "Eczema", "2026-10-20");

    renderHealthRecords(medplum);

    const list = await screen.findByTestId("conditions-list");
    const rows = within(list).getAllByTestId("conditions-record");
    expect(rows.map((row) => row.textContent)).toEqual([
      "EczemaOctober 20, 2026Dr. Mira SyntheticActiveView record",
      "Seasonal rhinitisMarch 12, 2024Dr. Mira SyntheticResolvedView record",
    ]);
    expect(list.tagName).toBe("UL");
    expect(rows[0].tagName).toBe("LI");
  });

  it("names the clinic each record came from, and in the record when the portal received it", async () => {
    receiveRecordsAt(RECEIVED_AT);
    showDatesInChicago();
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    await createRecordSources(medplum, [oakDermatology, mapleDental]);
    includeListedOrganizations(medplum);
    await createCondition(medplum, "Eczema", "2026-10-20", {
      meta: { source: oakDermatology.address },
    });
    await createCondition(medplum, "Tooth decay", "2025-04-08", {
      meta: { source: mapleDental.address },
    });

    renderHealthRecords(medplum);

    const list = await screen.findByTestId("conditions-list");
    await waitFor(() =>
      expect(listRecordTexts(list, "conditions")).toEqual([
        "EczemaOak Synthetic Dermatology · October 20, 2026Dr. Mira SyntheticActiveView record",
        "Tooth decayMaple Synthetic Dental · April 8, 2025Dr. Mira SyntheticActiveView record",
      ]),
    );
    await user.click(
      within(list).getByRole("button", { name: "View record: Eczema" }),
    );
    expect(
      within(await screen.findByTestId("health-record-dialog")).getByTestId(
        "health-record-details",
      ),
    ).toHaveTextContent(
      "PatientHomer SimpsonSourceOak Synthetic DermatologyDateOctober 20, 2026ReceivedOctober 28, 2026 · 4:10 PM Central TimeAuthorDr. Mira Synthetic",
      { normalizeWhitespace: false },
    );
  });

  it("names the clinic once when the clinic itself recorded the measurement", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    await createRecordSources(medplum, [oakDermatology]);
    includeListedOrganizations(medplum);
    await createObservation(
      medplum,
      OBSERVATION_CATEGORY.VITAL_SIGNS,
      "Blood pressure",
      {
        effectiveDateTime: "2026-10-20",
        meta: { source: oakDermatology.address },
        performer: [{ display: oakDermatology.name }],
      },
    );

    renderHealthRecords(medplum);
    await screen.findByTestId("conditions-empty");
    const panel = await openTab(user, "measurements");

    await waitFor(() =>
      expect(listRecordTexts(panel, "measurements")).toEqual([
        "Blood pressureOak Synthetic Dermatology · October 20, 2026FinalView record",
      ]),
    );
  });

  it("names no clinic for a record whose source the patient's list does not name, or that names no source", async () => {
    const medplum = new MockClient({ profile: HomerSimpson });
    await createRecordSources(medplum, [oakDermatology]);
    includeListedOrganizations(medplum);
    await createCondition(medplum, "Eczema", "2026-10-20", {
      meta: { source: mapleDental.address },
    });
    await createCondition(medplum, "Asthma", "2026-10-19");
    const search = vi.spyOn(medplum, "search");

    renderHealthRecords(medplum);

    const list = await screen.findByTestId("conditions-list");
    await waitFor(() =>
      expect(search.mock.calls.map(([resourceType]) => resourceType)).toContain(
        RESOURCE_TYPE.LIST,
      ),
    );
    await waitFor(() =>
      expect(listRecordTexts(list, "conditions")).toEqual([
        "EczemaOctober 20, 2026Dr. Mira SyntheticActiveView record",
        "AsthmaOctober 19, 2026Dr. Mira SyntheticActiveView record",
      ]),
    );
  });

  it("reads the clinics from the patient's own lists in use, with the clinics those lists name, once and without Medplum's cache", async () => {
    const medplum = new MockClient({ profile: HomerSimpson });
    const search = vi.spyOn(medplum, "search");

    renderHealthRecords(medplum);
    await screen.findByTestId("conditions-empty");

    const listSearches = search.mock.calls.filter(
      ([resourceType]) => resourceType === RESOURCE_TYPE.LIST,
    );
    expect(listSearches).toHaveLength(1);
    const [[resourceType, query, options]] = listSearches;
    expect(readSearchRequest(medplum, resourceType, query)).toEqual({
      resourceType: RESOURCE_TYPE.LIST,
      filters: [
        {
          code: SEARCH_PARAMETER.STATUS,
          operator: Operator.EQUALS,
          value: LIST_STATUS.CURRENT,
        },
        {
          code: SEARCH_PARAMETER.SUBJECT,
          operator: Operator.EQUALS,
          value: getReferenceString(HomerSimpson),
        },
      ],
      include: [
        {
          resourceType: RESOURCE_TYPE.LIST,
          searchParam: SEARCH_PARAMETER.ITEM,
          targetType: RESOURCE_TYPE.ORGANIZATION,
        },
      ],
      count: constant.SEARCH_PAGE_SIZE,
    });
    expect(options).toEqual(expect.objectContaining({ cache: "reload" }));
  });

  it("names the clinics listed on every page of the patient's lists", async () => {
    const medplum = new MockClient({ profile: HomerSimpson });
    const oakList = await createRecordSources(medplum, [oakDermatology]);
    const mapleList = await createRecordSources(medplum, [mapleDental]);
    await createCondition(medplum, "Tooth decay", "2025-04-08", {
      meta: { source: mapleDental.address },
    });
    serveListPages(medplum, [oakList, mapleList], () => true);

    renderHealthRecords(medplum);

    const list = await screen.findByTestId("conditions-list");
    await waitFor(() =>
      expect(listRecordTexts(list, "conditions")).toEqual([
        "Tooth decayMaple Synthetic Dental · April 8, 2025Dr. Mira SyntheticActiveView record",
      ]),
    );
  });

  it("shows an error when a later page of the patient's lists could not be read, and names every clinic once the patient tries again", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    const oakList = await createRecordSources(medplum, [oakDermatology]);
    const mapleList = await createRecordSources(medplum, [mapleDental]);
    await createCondition(medplum, "Eczema", "2026-10-20", {
      meta: { source: oakDermatology.address },
    });
    await createCondition(medplum, "Tooth decay", "2025-04-08", {
      meta: { source: mapleDental.address },
    });
    let isLaterPageReachable = false;
    serveListPages(
      medplum,
      [oakList, mapleList],
      (pageIndex) => pageIndex === 0 || isLaterPageReachable,
    );

    renderHealthRecords(medplum);

    const error = await screen.findByTestId("health-records-error");
    const list = screen.getByTestId("conditions-list");
    expect(listRecordTexts(list, "conditions")).toEqual([
      "EczemaOctober 20, 2026Dr. Mira SyntheticActiveView record",
      "Tooth decayApril 8, 2025Dr. Mira SyntheticActiveView record",
    ]);
    isLaterPageReachable = true;
    await user.click(
      within(screen.getByTestId("health-records-error-retry")).getByRole(
        "button",
      ),
    );

    await waitFor(() =>
      expect(listRecordTexts(list, "conditions")).toEqual([
        "EczemaOak Synthetic Dermatology · October 20, 2026Dr. Mira SyntheticActiveView record",
        "Tooth decayMaple Synthetic Dental · April 8, 2025Dr. Mira SyntheticActiveView record",
      ]),
    );
    expect(error).not.toBeInTheDocument();
  });

  it("shows an error with a way to try again when the clinics could not be read, and lists the records meanwhile", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    await createRecordSources(medplum, [oakDermatology]);
    await createCondition(medplum, "Eczema", "2026-10-20", {
      meta: { source: oakDermatology.address },
    });
    let areSourcesReachable = false;
    const search = interceptSearches(
      medplum,
      async (searchAgain, resourceType) => {
        if (resourceType === RESOURCE_TYPE.LIST && !areSourcesReachable) {
          throw networkFailure();
        }
        return addListedOrganizations(
          medplum,
          await searchAgain(),
          resourceType,
        );
      },
    );

    renderHealthRecords(medplum);

    expect(await screen.findByTestId("health-records-error")).toHaveTextContent(
      constant.DEFAULT_ERROR_MESSAGE,
    );
    const list = await screen.findByTestId("conditions-list");
    expect(listRecordTexts(list, "conditions")).toEqual([
      "EczemaOctober 20, 2026Dr. Mira SyntheticActiveView record",
    ]);
    const conditionSearchCount = search.mock.calls.filter(
      ([resourceType]) => resourceType === RESOURCE_TYPE.CONDITION,
    ).length;
    areSourcesReachable = true;
    await user.click(
      within(screen.getByTestId("health-records-error-retry")).getByRole(
        "button",
      ),
    );

    await waitFor(() =>
      expect(listRecordTexts(list, "conditions")).toEqual([
        "EczemaOak Synthetic Dermatology · October 20, 2026Dr. Mira SyntheticActiveView record",
      ]),
    );
    expect(
      screen.queryByTestId("health-records-error"),
    ).not.toBeInTheDocument();
    expect(
      search.mock.calls.filter(
        ([resourceType]) => resourceType === RESOURCE_TYPE.CONDITION,
      ),
    ).toHaveLength(conditionSearchCount);
  });

  it("names only the clinics on a list in use: not one that a list of changes removes, nor one on a retired, mistaken or snapshot list, though it names a clinic no longer active", async () => {
    const medplum = new MockClient({ profile: HomerSimpson });
    const [oak, maple, harbor, pine, cedar] = await Promise.all([
      createClinic(medplum, oakDermatology),
      createClinic(medplum, mapleDental),
      createClinic(medplum, harborLaboratory, { active: false }),
      createClinic(medplum, pineFamilyClinic),
      createClinic(medplum, cedarCardiology),
    ]);
    await createSourceList(medplum, {
      entry: [
        { item: createReference(oak) },
        { item: createReference(harbor) },
      ],
    });
    await createSourceList(medplum, {
      mode: LIST_MODE.CHANGES,
      entry: [{ item: createReference(maple), deleted: true }],
    });
    await createSourceList(medplum, {
      status: LIST_STATUS.RETIRED,
      entry: [{ item: createReference(pine) }],
    });
    await createSourceList(medplum, {
      status: LIST_STATUS.ENTERED_IN_ERROR,
      entry: [{ item: createReference(pine) }],
    });
    await createSourceList(medplum, {
      mode: LIST_MODE.SNAPSHOT,
      entry: [{ item: createReference(cedar) }],
    });
    const search = includeListedOrganizations(medplum);
    for (const [name, source] of [
      ["Eczema", oakDermatology],
      ["Tooth decay", mapleDental],
      ["Anemia", harborLaboratory],
      ["Asthma", pineFamilyClinic],
      ["Hypertension", cedarCardiology],
    ] as const) {
      await createCondition(medplum, name, "2026-10-20", {
        meta: { source: source.address },
      });
    }

    renderHealthRecords(medplum);

    const list = await screen.findByTestId("conditions-list");
    await waitFor(() =>
      expect(listRecordTexts(list, "conditions")).toEqual(
        expect.arrayContaining([
          "EczemaOak Synthetic Dermatology · October 20, 2026Dr. Mira SyntheticActiveView record",
          "AnemiaHarbor Synthetic Laboratory · October 20, 2026Dr. Mira SyntheticActiveView record",
        ]),
      ),
    );
    expect(listRecordTexts(list, "conditions")).toEqual(
      expect.arrayContaining([
        "Tooth decayOctober 20, 2026Dr. Mira SyntheticActiveView record",
        "AsthmaOctober 20, 2026Dr. Mira SyntheticActiveView record",
        "HypertensionOctober 20, 2026Dr. Mira SyntheticActiveView record",
      ]),
    );
    const [[resourceType, query]] = search.mock.calls.filter(
      ([searchedType]) => searchedType === RESOURCE_TYPE.LIST,
    );
    expect(readSearchRequest(medplum, resourceType, query).filters).toEqual(
      expect.arrayContaining([
        {
          code: SEARCH_PARAMETER.STATUS,
          operator: Operator.EQUALS,
          value: LIST_STATUS.CURRENT,
        },
      ]),
    );
  });

  it("names a clinic at each of its addresses, and no clinic on a record whose address carries the request after a '#', which choosing the clinic would not list", async () => {
    const medplum = new MockClient({ profile: HomerSimpson });
    const formerAddress = "https://fhir.oak-dermatology-former.example";
    const oak = await createClinic(medplum, oakDermatology, {
      identifier: [
        { system: IDENTIFIER_SYSTEM.URI, value: formerAddress },
        { system: IDENTIFIER_SYSTEM.URI, value: oakDermatology.address },
      ],
    });
    await createSourceList(medplum, {
      entry: [{ item: createReference(oak) }],
    });
    includeListedOrganizations(medplum);
    await createCondition(medplum, "Eczema", "2026-10-20", {
      meta: { source: oakDermatology.address },
    });
    await createCondition(medplum, "Rosacea", "2024-03-12", {
      meta: { source: formerAddress },
    });
    await createCondition(medplum, "Acne", "2023-05-01", {
      meta: {
        source: `${oakDermatology.address}#4f6b8a71-2c3d-4e5f-9a0b-1c2d3e4f5a6b`,
      },
    });

    renderHealthRecords(medplum);

    const list = await screen.findByTestId("conditions-list");
    await waitFor(() =>
      expect(listRecordTexts(list, "conditions")).toEqual([
        "EczemaOak Synthetic Dermatology · October 20, 2026Dr. Mira SyntheticActiveView record",
        "RosaceaOak Synthetic Dermatology · March 12, 2024Dr. Mira SyntheticActiveView record",
        "AcneMay 1, 2023Dr. Mira SyntheticActiveView record",
      ]),
    );
  });

  it("names the clinic in a record opened before the clinics arrived, once they arrive", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    await createRecordSources(medplum, [oakDermatology]);
    await createCondition(medplum, "Eczema", "2026-10-20", {
      meta: { source: oakDermatology.address },
    });
    let sendSources = () => {};
    const sourcesSent = new Promise<void>((resolve) => {
      sendSources = resolve;
    });
    interceptSearches(medplum, async (search, resourceType) => {
      if (resourceType === RESOURCE_TYPE.LIST) {
        await sourcesSent;
      }
      return addListedOrganizations(medplum, await search(), resourceType);
    });

    renderHealthRecords(medplum);
    const list = await screen.findByTestId("conditions-list");
    await user.click(
      within(list).getByRole("button", { name: "View record: Eczema" }),
    );
    const details = within(
      await screen.findByTestId("health-record-dialog"),
    ).getByTestId("health-record-details");
    expect(details).not.toHaveTextContent("Source");
    sendSources();

    await waitFor(() =>
      expect(details).toHaveTextContent("SourceOak Synthetic Dermatology"),
    );
  });

  it("still names the clinic in an open record once the patient goes to a tab that does not list it, though it was opened before the clinics arrived", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    await createRecordSources(medplum, [oakDermatology]);
    await createCondition(medplum, "Eczema", "2026-10-20", {
      meta: { source: oakDermatology.address },
    });
    const sourcesAnswer = createDeferred();
    answerAsServer(medplum, (resourceType) =>
      resourceType === RESOURCE_TYPE.LIST
        ? sourcesAnswer.promise
        : Promise.resolve(),
    );
    const { router } = renderHealthRecords(medplum);
    await user.click(await screen.findByTestId("conditions-record-view"));
    const details = within(
      await screen.findByTestId("health-record-dialog"),
    ).getByTestId("health-record-details");
    sourcesAnswer.resolve();
    await waitFor(() => expect(details).toHaveTextContent(oakDermatology.name));

    await act(() =>
      router.navigate(
        `${routes.HEALTH_RECORDS}?${ROUTE_SEARCH_PARAMETER.TAB}=${HEALTH_RECORDS_TAB.ALLERGIES.key}`,
      ),
    );

    expect(
      await screen.findByTestId(`${HEALTH_RECORDS_TAB.ALLERGIES.key}-empty`),
    ).toBeInTheDocument();
    expect(details).toBeInTheDocument();
    expect(details).toHaveTextContent(oakDermatology.name);
  });

  it("lists conditions with no recorded date after the dated ones", async () => {
    const medplum = new MockClient({ profile: HomerSimpson });
    await createCondition(medplum, "Seasonal rhinitis", "2024-03-12");
    await createCondition(medplum, "Childhood asthma", undefined);
    await createCondition(medplum, "Eczema", "2026-10-20");

    renderHealthRecords(medplum);

    const list = await screen.findByTestId("conditions-list");
    expect(listRecordTitles(list, "conditions")).toEqual([
      "Eczema",
      "Seasonal rhinitis",
      "Childhood asthma",
    ]);
  });

  it("shows only the signed-in patient's conditions", async () => {
    const medplum = new MockClient({ profile: HomerSimpson });
    const otherPatient = await medplum.createResource<Patient>({
      resourceType: RESOURCE_TYPE.PATIENT,
      name: [{ given: ["Harper"], family: "Synthetic" }],
    });
    await createCondition(medplum, "Another patient's asthma", "2026-10-21", {
      subject: createReference(otherPatient),
    });
    await createCondition(medplum, "Eczema", "2026-10-20");

    renderHealthRecords(medplum);

    const list = await screen.findByTestId("conditions-list");
    expect(listRecordTitles(list, "conditions")).toEqual(["Eczema"]);
  });

  it("shows each date on the patient's own calendar day, and a partial date only as precisely as it is known", async () => {
    showDatesInChicago();
    const medplum = new MockClient({ profile: HomerSimpson });
    await createCondition(
      medplum,
      "Recorded at an evening visit",
      "2026-10-20T22:30:00-05:00",
    );
    await createCondition(medplum, "Recorded on a day", "2025-06-01");
    await createCondition(medplum, "Recorded in a month", "2024-03");
    await createCondition(medplum, "Recorded in a year", "2023");

    renderHealthRecords(medplum);

    const list = await screen.findByTestId("conditions-list");
    expect(listRecordTexts(list, "conditions")).toEqual([
      "Recorded at an evening visitOctober 20, 2026Dr. Mira SyntheticActiveView record",
      "Recorded on a dayJune 1, 2025Dr. Mira SyntheticActiveView record",
      "Recorded in a monthMarch 2024Dr. Mira SyntheticActiveView record",
      "Recorded in a year2023Dr. Mira SyntheticActiveView record",
    ]);
  });

  it("shows whether each allergy is still current, and how sure the clinic is of it in the record", async () => {
    receiveRecordsAt(RECEIVED_AT);
    showDatesInChicago();
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    await createAllergyIntolerance(
      medplum,
      { text: "Penicillin" },
      "2024-03-12",
      {
        verificationStatus: codeFrom(
          CODE_SYSTEM.ALLERGY_INTOLERANCE_VERIFICATION,
          ALLERGY_INTOLERANCE_VERIFICATION_STATUS.CONFIRMED,
        ),
      },
    );
    await createAllergyIntolerance(medplum, { text: "Latex" }, "2022-05-02", {
      clinicalStatus: codeFrom(
        CODE_SYSTEM.ALLERGY_INTOLERANCE_CLINICAL,
        ALLERGY_INTOLERANCE_CLINICAL_STATUS.RESOLVED,
      ),
      verificationStatus: codeFrom(
        CODE_SYSTEM.ALLERGY_INTOLERANCE_VERIFICATION,
        ALLERGY_INTOLERANCE_VERIFICATION_STATUS.CONFIRMED,
      ),
    });

    renderHealthRecords(medplum);
    await screen.findByTestId("conditions-empty");
    const panel = await openTab(user, "allergies");

    expect(screen.getByTestId("allergies-tab")).toHaveAttribute(
      "aria-selected",
      "true",
    );
    expect(
      await within(panel).findAllByTestId("allergies-record"),
    ).toHaveLength(2);
    expect(listRecordTexts(panel, "allergies")).toEqual([
      "PenicillinMarch 12, 2024Dr. Mira SyntheticActiveView record",
      "LatexMay 2, 2022Dr. Mira SyntheticResolvedView record",
    ]);

    await user.click(
      within(panel).getByRole("button", { name: "View record: Latex" }),
    );
    expect(
      within(await screen.findByTestId("health-record-dialog")).getByTestId(
        "health-record-details",
      ),
    ).toHaveTextContent(
      "PatientHomer SimpsonDateMay 2, 2022VerificationConfirmedReceivedOctober 28, 2026 · 4:10 PM Central TimeAuthorDr. Mira Synthetic",
    );
  });

  it("marks an allergy the clinician ruled out as ruled out, in the list and in its record, though it is still coded active", async () => {
    receiveRecordsAt(RECEIVED_AT);
    showDatesInChicago();
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    await createAllergyIntolerance(
      medplum,
      { text: "Penicillin" },
      "2024-03-12",
    );
    await createAllergyIntolerance(
      medplum,
      { text: "Amoxicillin" },
      "2024-03-13",
      {
        verificationStatus: codeFrom(
          CODE_SYSTEM.ALLERGY_INTOLERANCE_VERIFICATION,
          ALLERGY_INTOLERANCE_VERIFICATION_STATUS.REFUTED,
        ),
      },
    );

    renderHealthRecords(medplum);
    await screen.findByTestId("conditions-empty");
    const panel = await openTab(user, "allergies");

    const rows = await within(panel).findAllByTestId("allergies-record");
    expect(rows.map((row) => row.textContent)).toEqual([
      "AmoxicillinMarch 13, 2024Dr. Mira SyntheticRuled outView record",
      "PenicillinMarch 12, 2024Dr. Mira SyntheticUnconfirmedView record",
    ]);

    await user.click(within(rows[0]).getByTestId("allergies-record-view"));
    const dialog = await screen.findByTestId("health-record-dialog");
    expect(dialog).toHaveTextContent("Ruled out");
    expect(dialog).not.toHaveTextContent("Active");
    expect(
      within(dialog).getByTestId("health-record-details"),
    ).toHaveTextContent(
      "PatientHomer SimpsonDateMarch 13, 2024VerificationRefutedReceivedOctober 28, 2026 · 4:10 PM Central TimeAuthorDr. Mira Synthetic",
    );
  });

  it("tags an active allergy the clinic has not confirmed as unconfirmed, in the list and in its record", async () => {
    receiveRecordsAt(RECEIVED_AT);
    showDatesInChicago();
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    await createAllergyIntolerance(
      medplum,
      { text: "Penicillin" },
      "2024-03-12",
    );

    renderHealthRecords(medplum);
    await screen.findByTestId("conditions-empty");
    const panel = await openTab(user, "allergies");

    const [row] = await within(panel).findAllByTestId("allergies-record");
    expect(row).toHaveTextContent(
      /^PenicillinMarch 12, 2024Dr\. Mira SyntheticUnconfirmedView record$/,
    );
    await user.click(within(row).getByTestId("allergies-record-view"));
    const dialog = await screen.findByTestId("health-record-dialog");
    expect(dialog).toHaveTextContent("PenicillinUnconfirmed");
    expect(dialog).not.toHaveTextContent("PenicillinActive");
    expect(
      within(dialog).getByTestId("health-record-details"),
    ).toHaveTextContent(
      "PatientHomer SimpsonDateMarch 12, 2024VerificationUnconfirmedReceivedOctober 28, 2026 · 4:10 PM Central TimeAuthorDr. Mira Synthetic",
    );
  });

  it("keeps the clinical status in the tag of an unconfirmed allergy that has ended, with Unconfirmed on its Verification line", async () => {
    receiveRecordsAt(RECEIVED_AT);
    showDatesInChicago();
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    await createAllergyIntolerance(medplum, { text: "Latex" }, "2022-05-02", {
      clinicalStatus: codeFrom(
        CODE_SYSTEM.ALLERGY_INTOLERANCE_CLINICAL,
        ALLERGY_INTOLERANCE_CLINICAL_STATUS.RESOLVED,
      ),
    });

    renderHealthRecords(medplum);
    await screen.findByTestId("conditions-empty");
    const panel = await openTab(user, "allergies");

    const [row] = await within(panel).findAllByTestId("allergies-record");
    expect(row).toHaveTextContent(
      /^LatexMay 2, 2022Dr\. Mira SyntheticResolvedView record$/,
    );
    await user.click(within(row).getByTestId("allergies-record-view"));
    const dialog = await screen.findByTestId("health-record-dialog");
    expect(dialog).toHaveTextContent("LatexResolved");
    expect(
      within(dialog).getByTestId("health-record-details"),
    ).toHaveTextContent(
      "PatientHomer SimpsonDateMay 2, 2022VerificationUnconfirmedReceivedOctober 28, 2026 · 4:10 PM Central TimeAuthorDr. Mira Synthetic",
    );
  });

  it.each([
    CONDITION_VERIFICATION_STATUS.UNCONFIRMED,
    CONDITION_VERIFICATION_STATUS.PROVISIONAL,
    CONDITION_VERIFICATION_STATUS.DIFFERENTIAL,
  ])(
    "tags an active condition whose verification is %s as unconfirmed in the list",
    async (verificationCode) => {
      const medplum = new MockClient({ profile: HomerSimpson });
      await createCondition(medplum, "Asthma", "2026-10-19", {
        verificationStatus: codeFrom(
          CODE_SYSTEM.CONDITION_VERIFICATION,
          verificationCode,
        ),
      });

      renderHealthRecords(medplum);

      const [row] = within(
        await screen.findByTestId("conditions-list"),
      ).getAllByTestId("conditions-record");
      expect(row).toHaveTextContent(
        /^AsthmaOctober 19, 2026Dr\. Mira SyntheticUnconfirmedView record$/,
      );
    },
  );

  it("shows the note the clinic wrote on an allergy in its record, under its status", async () => {
    const note =
      "Rash recorded after penicillin. Recorded allergy status remains relevant despite its age. Reaction and verification need clinical review.";

    const dialog = await openConfirmedAllergyRecord([{ text: note }]);

    expect(listNoteTexts(dialog)).toEqual([note]);
    expect(dialog).toHaveTextContent(`Active${note}Patient`);
  });

  it("shows each note the clinic wrote on an allergy, in the order it wrote them", async () => {
    const dialog = await openConfirmedAllergyRecord([
      { text: "Rash recorded after penicillin." },
      { text: "Reaction and verification need clinical review." },
    ]);

    expect(listNoteTexts(dialog)).toEqual([
      "Rash recorded after penicillin.",
      "Reaction and verification need clinical review.",
    ]);
  });

  it("shows nothing in place of a note when the clinic wrote none on an allergy", async () => {
    const dialog = await openConfirmedAllergyRecord(undefined);

    expect(listNoteTexts(dialog)).toEqual([]);
    expect(dialog).toHaveTextContent("ActivePatient");
  });

  it("keeps the line breaks in a note the clinic wrote over several lines", async () => {
    const note = "Reactions:\n- Rash\n- Swelling of the lips";

    const dialog = await openConfirmedAllergyRecord([{ text: note }]);

    const [paragraph] = within(dialog).getAllByTestId("health-record-note");
    expect(paragraph.textContent).toBe(note);
    expect(paragraph).toHaveStyle({ whiteSpace: "pre-line" });
  });

  it("shows under a note, in smaller text, who wrote it and when", async () => {
    showDatesInChicago();
    const note = "Reaction and verification need clinical review.";

    const dialog = await openConfirmedAllergyRecord([
      {
        authorString: "Nurse Ana Synthetic",
        time: "2025-03-12T15:00:00Z",
        text: note,
      },
    ]);

    const writer = within(dialog).getByTestId("health-record-note-writer");
    expect(writer).toHaveTextContent(
      /^By Nurse Ana Synthetic, March 12, 2025$/,
    );
    expect(writer).toHaveAttribute("data-baseweb", "typo-paragraphsmall");
    expect(dialog).toHaveTextContent(
      `${note}By Nurse Ana Synthetic, March 12, 2025Patient`,
    );
  });

  it.each([
    [
      "only who wrote it",
      { authorString: "Nurse Ana Synthetic" },
      "By Nurse Ana Synthetic",
    ],
    [
      "only when it was written",
      { time: "2025-03-12T15:00:00Z" },
      "March 12, 2025",
    ],
  ])(
    "shows under a note that records %s just that",
    async (_, writtenBy, writer) => {
      showDatesInChicago();

      const dialog = await openConfirmedAllergyRecord([
        {
          ...writtenBy,
          text: "Reaction and verification need clinical review.",
        },
      ]);

      expect(
        within(dialog).getByTestId("health-record-note-writer"),
      ).toHaveTextContent(new RegExp(`^${writer}$`));
    },
  );

  it("shows nothing under a note that records neither who wrote it nor when", async () => {
    const dialog = await openConfirmedAllergyRecord([
      { text: "Rash recorded after penicillin." },
    ]);

    expect(
      within(dialog).queryByTestId("health-record-note-writer"),
    ).not.toBeInTheDocument();
  });

  it("shows each reaction the clinic recorded on an allergy under Reactions, after the allergy's own notes, with when it started, how severe it was, its description and its notes", async () => {
    showDatesInChicago();

    const dialog = await openConfirmedAllergyRecord(
      [{ text: "Rash recorded after penicillin." }],
      [
        {
          manifestation: [{ text: "Rash" }, { text: "Hives" }],
          onset: "2024-03-12",
          severity: ALLERGY_INTOLERANCE_REACTION_SEVERITY.SEVERE,
          description: "Hives on both arms after the second dose.",
          note: [
            {
              authorString: "Nurse Ana Synthetic",
              time: "2025-03-12T15:00:00Z",
              text: "Seen again a year later.",
            },
          ],
        },
        { manifestation: [{ text: "Swelling of the lips" }] },
      ],
    );

    const reactions = within(dialog).getByTestId("health-record-reactions");
    expect(reactions).toHaveRole("region");
    expect(reactions).toHaveAccessibleName("Reactions");
    expect(
      within(reactions).getByRole("heading", { level: 2 }).textContent,
    ).toBe("Reactions");
    const [rash, swelling] = within(reactions).getAllByTestId(
      "health-record-reaction",
    );
    expect(
      within(within(reactions).getByRole("list")).getAllByRole("listitem"),
    ).toEqual([rash, swelling]);
    expect(
      within(rash).getByTestId("health-record-reaction-name").textContent,
    ).toBe("Rash, Hives");
    expect(
      within(rash).getByTestId("health-record-reaction-details").textContent,
    ).toBe("Started March 12, 2024 · Severe");
    expect(
      within(rash).getByTestId("health-record-reaction-description")
        .textContent,
    ).toBe("Hives on both arms after the second dose.");
    expect(listNoteTexts(rash)).toEqual(["Seen again a year later."]);
    expect(
      within(rash).getByTestId("health-record-note-writer").textContent,
    ).toBe("By Nurse Ana Synthetic, March 12, 2025");
    expect(swelling.textContent).toBe("Swelling of the lips");
    expect(listNoteTexts(dialog)).toEqual([
      "Rash recorded after penicillin.",
      "Seen again a year later.",
    ]);
    expect(dialog).toHaveTextContent(
      "Rash recorded after penicillin.ReactionsRash, Hives",
    );
    expect(dialog).toHaveTextContent("Swelling of the lipsPatient");
  });

  it("keeps the line breaks in a reaction's description written over several lines", async () => {
    const description = "Hives on both arms.\nSpread to the chest.";

    const dialog = await openConfirmedAllergyRecord(undefined, [
      { manifestation: [{ text: "Rash" }], description },
    ]);

    const paragraph = within(dialog).getByTestId(
      "health-record-reaction-description",
    );
    expect(paragraph.textContent).toBe(description);
    expect(paragraph).toHaveStyle({ whiteSpace: "pre-line" });
  });

  it("shows no Reactions section for an allergy with no recorded reaction", async () => {
    const dialog = await openConfirmedAllergyRecord(undefined);

    expect(
      within(dialog).queryByTestId("health-record-reactions"),
    ).not.toBeInTheDocument();
    expect(dialog).toHaveTextContent("ActivePatient");
  });

  it("marks a condition the clinician ruled out as ruled out, in the list and in its record, though it is still coded active", async () => {
    receiveRecordsAt(RECEIVED_AT);
    showDatesInChicago();
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    await createCondition(medplum, "Eczema", "2026-10-20");
    await createCondition(medplum, "Asthma", "2026-10-21", {
      verificationStatus: codeFrom(
        CODE_SYSTEM.CONDITION_VERIFICATION,
        CONDITION_VERIFICATION_STATUS.REFUTED,
      ),
    });

    renderHealthRecords(medplum);

    const rows = within(
      await screen.findByTestId("conditions-list"),
    ).getAllByTestId("conditions-record");
    expect(rows.map((row) => row.textContent)).toEqual([
      "AsthmaOctober 21, 2026Dr. Mira SyntheticRuled outView record",
      "EczemaOctober 20, 2026Dr. Mira SyntheticActiveView record",
    ]);

    await user.click(within(rows[0]).getByTestId("conditions-record-view"));
    const dialog = await screen.findByTestId("health-record-dialog");
    expect(dialog).toHaveTextContent("Ruled out");
    expect(dialog).not.toHaveTextContent("Active");
    expect(
      within(dialog).getByTestId("health-record-details"),
    ).toHaveTextContent(
      "PatientHomer SimpsonDateOctober 21, 2026VerificationRefutedReceivedOctober 28, 2026 · 4:10 PM Central TimeAuthorDr. Mira Synthetic",
    );
  });

  it("lists vital signs as measurements and leaves out laboratory results", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    await createObservation(
      medplum,
      OBSERVATION_CATEGORY.LABORATORY,
      "Vitamin D",
      {
        effectiveDateTime: "2026-10-18",
      },
    );
    await createObservation(
      medplum,
      OBSERVATION_CATEGORY.VITAL_SIGNS,
      "Blood pressure",
      { effectiveDateTime: "2026-10-20" },
    );

    renderHealthRecords(medplum);
    await screen.findByTestId("conditions-empty");
    const panel = await openTab(user, "measurements");

    expect(
      listRecordTitles(
        await within(panel).findByTestId("measurements-list"),
        "measurements",
      ),
    ).toEqual(["Blood pressure"]);
    expect(within(panel).getByTestId("measurements-record")).toHaveTextContent(
      "Final",
    );
  });

  it("dates a measurement taken over a period by its start, and one taken at an instant by that instant", async () => {
    showDatesInChicago();
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    await createObservation(
      medplum,
      OBSERVATION_CATEGORY.VITAL_SIGNS,
      "Blood pressure over a day",
      {
        effectivePeriod: {
          start: "2026-10-19T08:00:00-05:00",
          end: "2026-10-20T08:00:00-05:00",
        },
      },
    );
    await createObservation(
      medplum,
      OBSERVATION_CATEGORY.VITAL_SIGNS,
      "Heart rate",
      { effectiveInstant: "2026-10-18T15:00:00Z" },
    );

    renderHealthRecords(medplum);
    await screen.findByTestId("conditions-empty");
    const panel = await openTab(user, "measurements");
    await within(panel).findByTestId("measurements-list");

    expect(listRecordTexts(panel, "measurements").toSorted()).toEqual([
      "Blood pressure over a dayOctober 19, 2026Dr. Mira SyntheticFinalView record",
      "Heart rateOctober 18, 2026Dr. Mira SyntheticFinalView record",
    ]);
  });

  it("leaves out records entered in error", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    await createCondition(medplum, "Eczema", "2026-10-20");
    await createCondition(
      medplum,
      "Diabetes, entered by mistake",
      "2026-10-21",
      {
        clinicalStatus: undefined,
        verificationStatus: codeFrom(
          CODE_SYSTEM.CONDITION_VERIFICATION,
          CONDITION_VERIFICATION_STATUS.ENTERED_IN_ERROR,
        ),
      },
    );
    await createAllergyIntolerance(
      medplum,
      { text: "Penicillin" },
      "2024-03-12",
    );
    await createAllergyIntolerance(
      medplum,
      { text: "Peanuts, entered by mistake" },
      "2024-03-13",
      {
        clinicalStatus: undefined,
        verificationStatus: codeFrom(
          CODE_SYSTEM.ALLERGY_INTOLERANCE_VERIFICATION,
          ALLERGY_INTOLERANCE_VERIFICATION_STATUS.ENTERED_IN_ERROR,
        ),
      },
    );
    await createObservation(
      medplum,
      OBSERVATION_CATEGORY.VITAL_SIGNS,
      "Blood pressure",
      { effectiveDateTime: "2026-10-20" },
    );
    await createObservation(
      medplum,
      OBSERVATION_CATEGORY.VITAL_SIGNS,
      "Blood pressure, entered by mistake",
      {
        effectiveDateTime: "2026-10-21",
        status: OBSERVATION_STATUS.ENTERED_IN_ERROR,
      },
    );
    await createProcedure(medplum, "Skin biopsy", "2024-03-12");
    await createProcedure(
      medplum,
      "Mole removal, entered by mistake",
      "2024-03-13",
      { status: PROCEDURE_STATUS.ENTERED_IN_ERROR },
    );
    await createImmunization(medplum, "Influenza vaccine", "2025-10-06");
    await createImmunization(
      medplum,
      "Tetanus vaccine, entered by mistake",
      "2025-10-07",
      { status: IMMUNIZATION_STATUS.ENTERED_IN_ERROR },
    );

    renderHealthRecords(medplum);

    expect(
      listRecordTitles(
        await screen.findByTestId("conditions-list"),
        "conditions",
      ),
    ).toEqual(["Eczema"]);
    const allergies = await openTab(user, "allergies");
    expect(
      listRecordTitles(
        await within(allergies).findByTestId("allergies-list"),
        "allergies",
      ),
    ).toEqual(["Penicillin"]);
    const procedures = await openTab(user, "procedures");
    expect(
      listRecordTitles(
        await within(procedures).findByTestId("procedures-list"),
        "procedures",
      ),
    ).toEqual(["Skin biopsy"]);
    const immunizations = await openTab(user, "immunizations");
    expect(
      listRecordTitles(
        await within(immunizations).findByTestId("immunizations-list"),
        "immunizations",
      ),
    ).toEqual(["Influenza vaccine"]);
    const measurements = await openTab(user, "measurements");
    expect(
      listRecordTitles(
        await within(measurements).findByTestId("measurements-list"),
        "measurements",
      ),
    ).toEqual(["Blood pressure"]);
  });

  it("says so when a kind of record has nothing in it", async () => {
    const user = userEvent.setup();
    renderHealthRecords(new MockClient({ profile: HomerSimpson }));

    expect(await screen.findByTestId("conditions-empty")).toHaveTextContent(
      "No conditions availableNo condition information has been shared.",
    );
    expect(
      await within(await openTab(user, "allergies")).findByTestId(
        "allergies-empty",
      ),
    ).toHaveTextContent(
      "No allergies availableNo allergy information has been shared.",
    );
    expect(
      await within(await openTab(user, "procedures")).findByTestId(
        "procedures-empty",
      ),
    ).toHaveTextContent(
      "No procedures availableNo procedure information has been shared.",
    );
    expect(
      await within(await openTab(user, "immunizations")).findByTestId(
        "immunizations-empty",
      ),
    ).toHaveTextContent(
      "No immunizations availableNo immunization information has been shared.",
    );
    expect(
      await within(await openTab(user, "measurements")).findByTestId(
        "measurements-empty",
      ),
    ).toHaveTextContent(
      "No measurements availableNo measurement information has been shared.",
    );
    expect(
      await within(
        await openTab(user, HEALTH_RECORDS_TAB.FAMILY_HISTORY.key),
      ).findByTestId(`${HEALTH_RECORDS_TAB.FAMILY_HISTORY.key}-empty`),
    ).toHaveTextContent(
      "No family history availableFamily health history is separate from the people authorized to use your account. No family history information has been shared.",
    );
    expect(
      await within(
        await openTab(user, HEALTH_RECORDS_TAB.DEVICES.key),
      ).findByTestId(`${HEALTH_RECORDS_TAB.DEVICES.key}-empty`),
    ).toHaveTextContent(
      "No devices availableNo implanted or prescribed device information has been shared.",
    );
  });

  it("titles each empty tab with a level 2 heading under the page's title, inside the status a screen reader announces", async () => {
    const user = userEvent.setup();
    renderHealthRecords(new MockClient({ profile: HomerSimpson }));

    for (const [tabKey, emptyTitle] of [
      [ALL_HEALTH_RECORDS_TAB.key, "No records available"],
      ["conditions", "No conditions available"],
      ["allergies", "No allergies available"],
      ["procedures", "No procedures available"],
      ["immunizations", "No immunizations available"],
      ["measurements", "No measurements available"],
      [HEALTH_RECORDS_TAB.FAMILY_HISTORY.key, "No family history available"],
      [HEALTH_RECORDS_TAB.DEVICES.key, "No devices available"],
    ]) {
      const panel = await openTab(user, tabKey);
      const status = within(panel).getByTestId(`${tabKey}-status`);
      expect(status).toHaveAttribute("role", "status");
      const title = await within(status).findByTestId(`${tabKey}-empty-title`);
      expect(title.tagName).toBe("H2");
      expect(title.textContent).toBe(emptyTitle);
      expect(title).toHaveStyle({
        fontSize: LightTheme.typography.HeadingSmall.fontSize,
        fontWeight: String(LightTheme.typography.HeadingSmall.fontWeight),
      });
      expect(
        screen.getAllByRole("heading").map(({ tagName }) => tagName),
      ).toEqual(["H1", "H2"]);
    }
  });

  it("shows the newest page of records first, and the older ones when the patient asks for more", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    const conditionCount = constant.SEARCH_PAGE_SIZE + 1;
    for (let index = 0; index < conditionCount; index += 1) {
      await createCondition(
        medplum,
        `Condition ${index + 1}`,
        new Date(Date.UTC(2020, 0, 1 + index)).toISOString().slice(0, 10),
      );
    }

    renderHealthRecords(medplum);

    const list = await screen.findByTestId("conditions-list");
    expect(within(list).getAllByTestId("conditions-record")).toHaveLength(
      constant.SEARCH_PAGE_SIZE,
    );
    await user.click(screen.getByTestId("conditions-more"));

    await waitFor(() =>
      expect(within(list).getAllByTestId("conditions-record")).toHaveLength(
        conditionCount,
      ),
    );
    expect(listRecordTitles(list, "conditions").at(-1)).toBe("Condition 1");
    expect(screen.queryByTestId("conditions-more")).not.toBeInTheDocument();
    await expectFocusOnRecord("conditions");
  });

  it("lists every dated record before the undated ones, even when the undated ones fill a page", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    for (let index = 0; index < constant.SEARCH_PAGE_SIZE; index += 1) {
      await createCondition(
        medplum,
        `Undated condition ${index + 1}`,
        undefined,
      );
    }
    await createCondition(medplum, "Eczema", "2026-10-20");

    renderHealthRecords(medplum);

    const list = await screen.findByTestId("conditions-list");
    expect(listRecordTitles(list, "conditions")[0]).toBe("Eczema");
    await user.click(screen.getByTestId("conditions-more"));
    await waitFor(() =>
      expect(within(list).getAllByTestId("conditions-record")).toHaveLength(
        constant.SEARCH_PAGE_SIZE + 1,
      ),
    );
    expect(listRecordTitles(list, "conditions")[0]).toBe("Eczema");
    expect(screen.queryByTestId("conditions-more")).not.toBeInTheDocument();
  });

  it("reads the dated records newest first, then the undated ones in a search of their own", async () => {
    const medplum = new MockClient({ profile: HomerSimpson });
    const search = vi.spyOn(medplum, "search");

    renderHealthRecords(medplum);
    await screen.findByTestId("conditions-empty");

    expect(
      search.mock.calls
        .filter(([resourceType]) => resourceType === RESOURCE_TYPE.CONDITION)
        .map(([resourceType, query]) => {
          const { filters, sortRules } = parseSearchRequest(
            `${resourceType}${String(query)}`,
          );
          return {
            dateFilter: filters?.find(
              ({ code }) => code === SEARCH_PARAMETER.RECORDED_DATE,
            ),
            sortRules,
          };
        }),
    ).toEqual([
      {
        dateFilter: {
          code: SEARCH_PARAMETER.RECORDED_DATE,
          operator: Operator.MISSING,
          value: "false",
        },
        sortRules: [{ code: SEARCH_PARAMETER.RECORDED_DATE, descending: true }],
      },
      {
        dateFilter: {
          code: SEARCH_PARAMETER.RECORDED_DATE,
          operator: Operator.MISSING,
          value: "true",
        },
        sortRules: [{ code: SEARCH_PARAMETER.ID, descending: false }],
      },
    ]);
  });

  it("opens a record in a dialog with its value, and closes it back onto the record", async () => {
    receiveRecordsAt(RECEIVED_AT);
    showDatesInChicago();
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    await createObservation(
      medplum,
      OBSERVATION_CATEGORY.VITAL_SIGNS,
      "Blood pressure",
      { effectiveDateTime: "2026-10-20" },
    );

    renderHealthRecords(medplum);
    await screen.findByTestId("conditions-empty");
    const panel = await openTab(user, "measurements");
    const viewRecord = await within(panel).findByRole("button", {
      name: "View record: Blood pressure",
    });
    await user.click(viewRecord);

    const dialog = await screen.findByTestId("health-record-dialog");
    expect(dialog).toHaveRole("dialog");
    expect(dialog).toHaveAccessibleName("Blood pressure");
    expect(within(dialog).getByTestId("health-record-value").textContent).toBe(
      "Systolic: 118 mmHg / Diastolic: 76 mmHg",
    );
    expect(
      within(dialog).getByTestId("health-record-details"),
    ).toHaveTextContent(
      "PatientHomer SimpsonDateOctober 20, 2026ReceivedOctober 28, 2026 · 4:10 PM Central TimeAuthorDr. Mira Synthetic",
    );

    await user.click(within(dialog).getByTestId("health-record-close"));
    await waitFor(() =>
      expect(
        screen.queryByTestId("health-record-dialog"),
      ).not.toBeInTheDocument(),
    );
    expect(viewRecord).toHaveFocus();
  });

  it.each([
    [
      "a whole number",
      "Pain score",
      { valueInteger: 4, component: undefined },
      "4",
    ],
    [
      "parts of several kinds",
      "Blood pressure",
      {
        component: [
          {
            code: { text: "Systolic" },
            valueQuantity: { value: 118, unit: "mmHg" },
          },
          { code: { text: "Readings taken" }, valueInteger: 3 },
          { code: { text: "Irregular heartbeat" }, valueBoolean: false },
        ],
      },
      "Systolic: 118 mmHg / Readings taken: 3 / Irregular heartbeat: No",
    ],
  ])(
    "shows the value of a measurement recorded as %s in its record, under the title that names it",
    async (_, name, overrides, value) => {
      const user = userEvent.setup();
      const medplum = new MockClient({ profile: HomerSimpson });
      await createObservation(medplum, OBSERVATION_CATEGORY.VITAL_SIGNS, name, {
        effectiveDateTime: "2026-10-20",
        ...overrides,
      });

      renderHealthRecords(medplum);
      await screen.findByTestId("conditions-empty");
      const panel = await openTab(user, "measurements");
      await user.click(
        await within(panel).findByRole("button", {
          name: `View record: ${name}`,
        }),
      );

      const dialog = await screen.findByTestId("health-record-dialog");
      expect(
        within(dialog).getByTestId("health-record-value").textContent,
      ).toBe(value);
    },
  );

  it("shows no value in the record of a measurement recorded as a ratio with no number on either side", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    await createObservation(
      medplum,
      OBSERVATION_CATEGORY.VITAL_SIGNS,
      "Titer",
      {
        effectiveDateTime: "2026-10-20",
        component: undefined,
        valueRatio: {
          extension: [
            {
              url: "http://example.org/titer-note",
              valueString: "Below detection",
            },
          ],
        },
      },
    );

    renderHealthRecords(medplum);
    await screen.findByTestId("conditions-empty");
    const panel = await openTab(user, "measurements");
    await user.click(
      await within(panel).findByRole("button", { name: "View record: Titer" }),
    );

    const dialog = await screen.findByTestId("health-record-dialog");
    expect(
      within(dialog).queryByTestId("health-record-value"),
    ).not.toBeInTheDocument();
    expect(
      within(dialog).getByTestId("health-record-details"),
    ).toBeInTheDocument();
  });

  it("shows an error and marks the kind of record that could not be read, keeping the others", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    await createAllergyIntolerance(
      medplum,
      { text: "Penicillin" },
      "2024-03-12",
    );
    failSearches(
      medplum,
      (resourceType) => resourceType === RESOURCE_TYPE.CONDITION,
    );

    renderHealthRecords(medplum);

    expect(await screen.findByTestId("health-records-error")).toHaveTextContent(
      constant.DEFAULT_ERROR_MESSAGE,
    );
    expect(screen.getByTestId("conditions-unavailable")).toHaveTextContent(
      "Could not load",
    );
    expect(
      await within(await openTab(user, "allergies")).findByTestId(
        "allergies-record",
      ),
    ).toHaveTextContent("Penicillin");
  });

  it("keeps the records already listed when the next page cannot be read, and reads that page when the patient tries again", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    const conditionCount = constant.SEARCH_PAGE_SIZE + 1;
    for (let index = 0; index < conditionCount; index += 1) {
      await createCondition(
        medplum,
        `Condition ${index + 1}`,
        new Date(Date.UTC(2020, 0, 1 + index)).toISOString().slice(0, 10),
      );
    }
    let isRecordReachable = true;
    failSearches(medplum, () => !isRecordReachable);

    renderHealthRecords(medplum);
    const list = await screen.findByTestId("conditions-list");
    isRecordReachable = false;
    await user.click(screen.getByTestId("conditions-more"));

    const error = await screen.findByTestId("health-records-error");
    expect(within(list).getAllByTestId("conditions-record")).toHaveLength(
      constant.SEARCH_PAGE_SIZE,
    );
    expect(
      screen.queryByTestId("conditions-unavailable"),
    ).not.toBeInTheDocument();
    isRecordReachable = true;
    await user.click(within(error).getByRole("button"));

    await waitFor(() =>
      expect(within(list).getAllByTestId("conditions-record")).toHaveLength(
        conditionCount,
      ),
    );
    expect(
      screen.queryByTestId("health-records-error"),
    ).not.toBeInTheDocument();
  });

  it("reads the records again when the patient chooses to try again", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    await createCondition(medplum, "Eczema", "2026-10-20");
    let isRecordReachable = false;
    failSearches(medplum, () => !isRecordReachable);

    renderHealthRecords(medplum);
    const error = await screen.findByTestId("health-records-error");
    isRecordReachable = true;
    await user.click(within(error).getByRole("button"));

    const list = await screen.findByTestId("conditions-list");
    expect(listRecordTitles(list, "conditions")).toEqual(["Eczema"]);
    expect(
      screen.queryByTestId("health-records-error"),
    ).not.toBeInTheDocument();
  });

  it("moves between the tabs with the arrow keys", async () => {
    const user = userEvent.setup();
    renderHealthRecords(new MockClient({ profile: HomerSimpson }));

    await screen.findByTestId("conditions-empty");
    await user.click(screen.getByTestId("conditions-tab"));
    // Base Web reads the deprecated keyCode, which user-event leaves at 0; browsers set it.
    fireEvent.keyDown(screen.getByTestId("conditions-tab"), {
      key: "ArrowRight",
      keyCode: 39,
    });

    expect(screen.getByTestId("allergies-tab")).toHaveFocus();
    expect(screen.getByTestId("allergies-tab")).toHaveAttribute(
      "aria-selected",
      "true",
    );

    fireEvent.keyDown(screen.getByTestId("allergies-tab"), {
      key: "ArrowRight",
      keyCode: 39,
    });

    expect(screen.getByTestId("procedures-tab")).toHaveFocus();
    expect(screen.getByTestId("procedures-tab")).toHaveAttribute(
      "aria-selected",
      "true",
    );

    fireEvent.keyDown(screen.getByTestId("procedures-tab"), {
      key: "ArrowRight",
      keyCode: 39,
    });

    expect(screen.getByTestId("immunizations-tab")).toHaveFocus();
    expect(screen.getByTestId("immunizations-tab")).toHaveAttribute(
      "aria-selected",
      "true",
    );
  });

  it("reads a kind of record only once its tab is opened", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    const search = vi.spyOn(medplum, "search");
    const listSearchedResourceTypes = () => [
      ...new Set(search.mock.calls.map(([resourceType]) => resourceType)),
    ];

    renderHealthRecords(medplum);
    await screen.findByTestId("conditions-empty");
    expect(listSearchedResourceTypes()).toEqual([
      RESOURCE_TYPE.LIST,
      RESOURCE_TYPE.CONDITION,
    ]);

    await within(await openTab(user, "allergies")).findByTestId(
      "allergies-empty",
    );
    await openTab(user, "conditions");
    expect(listSearchedResourceTypes()).toEqual([
      RESOURCE_TYPE.LIST,
      RESOURCE_TYPE.CONDITION,
      RESOURCE_TYPE.ALLERGY_INTOLERANCE,
    ]);
  });

  it("asks Medplum without its cache, and only with search parameters that each resource type defines", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    const search = vi.spyOn(medplum, "search");

    renderHealthRecords(medplum);
    await screen.findByTestId("conditions-empty");
    await within(await openTab(user, "allergies")).findByTestId(
      "allergies-empty",
    );
    await within(await openTab(user, "procedures")).findByTestId(
      "procedures-empty",
    );
    await within(await openTab(user, "immunizations")).findByTestId(
      "immunizations-empty",
    );
    await within(await openTab(user, "measurements")).findByTestId(
      "measurements-empty",
    );
    await within(
      await openTab(user, HEALTH_RECORDS_TAB.FAMILY_HISTORY.key),
    ).findByTestId(`${HEALTH_RECORDS_TAB.FAMILY_HISTORY.key}-empty`);
    await within(
      await openTab(user, HEALTH_RECORDS_TAB.DEVICES.key),
    ).findByTestId(`${HEALTH_RECORDS_TAB.DEVICES.key}-empty`);

    expect(
      new Set(search.mock.calls.map(([resourceType]) => resourceType)),
    ).toEqual(
      new Set([
        RESOURCE_TYPE.CONDITION,
        RESOURCE_TYPE.ALLERGY_INTOLERANCE,
        RESOURCE_TYPE.PROCEDURE,
        RESOURCE_TYPE.IMMUNIZATION,
        RESOURCE_TYPE.OBSERVATION,
        RESOURCE_TYPE.FAMILY_MEMBER_HISTORY,
        RESOURCE_TYPE.DEVICE,
        RESOURCE_TYPE.LIST,
      ]),
    );
    for (const [resourceType, query, options] of search.mock.calls) {
      expect(options).toEqual(expect.objectContaining({ cache: "reload" }));
      const searchRequest = readSearchRequest(medplum, resourceType, query);
      const searchParameterNames = [
        ...(searchRequest.filters ?? []).map(({ code }) => code),
        ...(searchRequest.sortRules ?? []).map(({ code }) => code),
      ];
      for (const searchParameterName of searchParameterNames) {
        expect(
          getSearchParameter(resourceType, searchParameterName),
          `${resourceType} ${searchParameterName}`,
        ).toBeDefined();
      }
    }
  });

  it("searches each kind of record by the coded element its own resource type names", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    const search = vi.spyOn(medplum, "search");

    renderHealthRecords(medplum, `${conditionsPath}&search=influenza`);
    await screen.findByTestId("conditions-no-match");
    for (const tabKey of [
      "allergies",
      "procedures",
      "immunizations",
      "measurements",
    ]) {
      await within(await openTab(user, tabKey)).findByTestId(
        `${tabKey}-no-match`,
      );
    }

    const textSearches = search.mock.calls
      .filter(([resourceType]) => resourceType !== RESOURCE_TYPE.LIST)
      .map(([resourceType, query]) => ({
        resourceType,
        textFilters: (
          parseSearchRequest(`${resourceType}${String(query)}`).filters ?? []
        ).filter(({ operator }) => operator === Operator.TEXT),
      }));
    const textSearchParameters: Record<string, string> = {
      [RESOURCE_TYPE.CONDITION]: SEARCH_PARAMETER.CODE,
      [RESOURCE_TYPE.ALLERGY_INTOLERANCE]: SEARCH_PARAMETER.CODE,
      [RESOURCE_TYPE.PROCEDURE]: SEARCH_PARAMETER.CODE,
      [RESOURCE_TYPE.IMMUNIZATION]: SEARCH_PARAMETER.VACCINE_CODE,
      [RESOURCE_TYPE.OBSERVATION]: SEARCH_PARAMETER.CODE,
    };
    expect(
      new Set(textSearches.map(({ resourceType }) => resourceType)),
    ).toEqual(new Set(Object.keys(textSearchParameters)));
    for (const { resourceType, textFilters } of textSearches) {
      expect(
        textFilters.map(({ code, value }) => [code, value]),
        resourceType,
      ).toEqual([[textSearchParameters[resourceType], "influenza"]]);
    }
    for (const { resourceType, textFilters } of textSearches) {
      for (const { code } of textFilters) {
        expect(
          getSearchParameter(resourceType, code),
          `${resourceType} ${code}`,
        ).toBeDefined();
      }
    }
  });

  it("tells a screen reader how many records arrived, without reading the records out", async () => {
    const medplum = new MockClient({ profile: HomerSimpson });
    await createCondition(medplum, "Eczema", "2026-10-20");

    renderHealthRecords(medplum);

    const status = screen.getByTestId("conditions-status");
    expect(status).toHaveAttribute("role", "status");
    expect(status).toHaveTextContent("Loading…");
    const list = await screen.findByTestId("conditions-list");
    expect(screen.getByTestId("conditions-status")).toBe(status);
    expect(status.textContent).toBe("1 record shown");
    expect(status).not.toContainElement(list);
    expect(list).toBeVisible();
  });

  it("tells a screen reader how many records are shown after the patient asks for more, and keeps the count when the next page cannot be read", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    const conditionCount = constant.SEARCH_PAGE_SIZE + 1;
    for (let index = 0; index < conditionCount; index += 1) {
      await createCondition(
        medplum,
        `Condition ${index + 1}`,
        new Date(Date.UTC(2020, 0, 1 + index)).toISOString().slice(0, 10),
      );
    }
    let isRecordReachable = true;
    failSearches(medplum, () => !isRecordReachable);

    renderHealthRecords(medplum);
    const list = await screen.findByTestId("conditions-list");
    const status = screen.getByTestId("conditions-status");
    expect(status.textContent).toBe(
      `${constant.SEARCH_PAGE_SIZE} records shown`,
    );
    isRecordReachable = false;
    await user.click(screen.getByTestId("conditions-more"));

    const error = await screen.findByTestId("health-records-error");
    expect(error).toHaveAttribute("role", "alert");
    expect(status.textContent).toBe(
      `${constant.SEARCH_PAGE_SIZE} records shown`,
    );
    isRecordReachable = true;
    await user.click(
      within(screen.getByTestId("health-records-error-retry")).getByRole(
        "button",
      ),
    );

    await waitFor(() =>
      expect(status.textContent).toBe(`${conditionCount} records shown`),
    );
    expect(status).not.toContainElement(list);
  });

  it("tells a screen reader that a tab could not be read, or has nothing in it", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    failSearches(
      medplum,
      (resourceType) => resourceType === RESOURCE_TYPE.CONDITION,
    );

    renderHealthRecords(medplum);

    expect(
      await within(screen.getByTestId("conditions-status")).findByTestId(
        "conditions-unavailable",
      ),
    ).toHaveTextContent("Could not load");
    const panel = await openTab(user, "allergies");
    expect(
      await within(within(panel).getByTestId("allergies-status")).findByTestId(
        "allergies-empty",
      ),
    ).toHaveTextContent("No allergies available");
  });

  it("shows the status with its count already in it when the patient comes back to a tab that was read, so a screen reader hears nothing new", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    await createCondition(medplum, "Eczema", "2026-10-20");

    renderHealthRecords(medplum);
    await screen.findByTestId("conditions-list");
    await within(await openTab(user, "allergies")).findByTestId(
      "allergies-empty",
    );
    const panel = screen.getByTestId("conditions-panel");
    const changes: MutationRecord[] = [];
    const observer = new MutationObserver((records) =>
      changes.push(...records),
    );
    observer.observe(panel, {
      characterData: true,
      childList: true,
      subtree: true,
    });
    await openTab(user, "conditions");
    changes.push(...observer.takeRecords());
    observer.disconnect();

    const status = within(panel).getByTestId("conditions-status");
    expect(status.textContent).toBe("1 record shown");
    expect(changes.filter(({ target }) => status.contains(target))).toEqual([]);
    expect(within(panel).getByTestId("conditions-list")).toBeVisible();
  });

  it("opens the tab named in the address and reads only that tab's records", async () => {
    const medplum = new MockClient({ profile: HomerSimpson });
    await createAllergyIntolerance(
      medplum,
      { text: "Penicillin" },
      "2026-10-20",
    );
    const search = vi.spyOn(medplum, "search");

    renderHealthRecords(medplum, "/health-records?tab=allergies");

    expect(screen.getByTestId("allergies-tab")).toHaveAttribute(
      "aria-selected",
      "true",
    );
    const panel = screen.getByTestId("allergies-panel");
    expect(
      await within(panel).findAllByTestId("allergies-record"),
    ).toHaveLength(1);
    expect(
      new Set(search.mock.calls.map(([resourceType]) => resourceType)),
    ).toEqual(new Set([RESOURCE_TYPE.ALLERGY_INTOLERANCE, RESOURCE_TYPE.LIST]));
  });

  it.each([
    ["names no tab", "/health-records"],
    ["names a tab that does not exist", "/health-records?tab=not-a-tab"],
  ])("opens All records when the address %s", async (_, path) => {
    renderHealthRecords(new MockClient({ profile: HomerSimpson }), path);

    expect(
      screen.getByTestId(`${ALL_HEALTH_RECORDS_TAB.key}-tab`),
    ).toHaveAttribute("aria-selected", "true");
    expect(
      await screen.findByTestId(`${ALL_HEALTH_RECORDS_TAB.key}-empty`),
    ).toBeInTheDocument();
  });

  it("keeps the open tab in the address, beside the rest of the address and its history state, without adding a history entry", async () => {
    const user = userEvent.setup();
    const historyState = { openedFrom: routes.HEALTH_PROFILE };
    const { router } = renderHealthRecords(
      new MockClient({ profile: HomerSimpson }),
      {
        pathname: routes.HEALTH_RECORDS,
        search: "?utm_source=reminder",
        hash: "#records",
        state: historyState,
      },
    );
    await screen.findByTestId(`${ALL_HEALTH_RECORDS_TAB.key}-empty`);

    await openTab(user, "measurements");

    expect(router.state.location.pathname).toBe(routes.HEALTH_RECORDS);
    expect(router.state.location.search).toBe(
      "?utm_source=reminder&tab=measurements",
    );
    expect(router.state.location.hash).toBe("#records");
    expect(router.state.location.state).toEqual(historyState);
    expect(router.state.historyAction).toBe("REPLACE");
    expect(screen.getByTestId("measurements-tab")).toHaveAttribute(
      "aria-selected",
      "true",
    );
  });
});

const listClinics = (medplum: MockClient, clinics: Organization[]) =>
  createSourceList(medplum, {
    entry: clinics.map((clinic) => ({ item: createReference(clinic) })),
  });

const readSourceFilter = (searchRequest: SearchRequest) =>
  searchRequest.filters?.find(isSourceFilter)?.value;

const createDeferred = () => {
  let resolve = () => {};
  const promise = new Promise<void>((settle) => {
    resolve = settle;
  });
  return { promise, resolve };
};

const createClinics = async (medplum: MockClient) => {
  const oak = await createClinic(medplum, oakDermatology);
  const maple = await createClinic(medplum, mapleDental);
  await listClinics(medplum, [oak, maple]);
  return { maple, oak };
};

const createMoreOakConditionsThanOnePage = async (medplum: MockClient) => {
  const conditionCount = constant.SEARCH_PAGE_SIZE + 1;
  for (let index = 0; index < conditionCount; index += 1) {
    await createCondition(
      medplum,
      `Eczema ${index + 1}`,
      new Date(Date.UTC(2020, 0, 1 + index)).toISOString().slice(0, 10),
      { meta: { source: oakDermatology.address } },
    );
  }
  await createCondition(medplum, "Tooth decay", "2026-10-20", {
    meta: { source: mapleDental.address },
  });
  return conditionCount;
};

const countConditionRequests = (
  medplum: MockClient,
  search: ReturnType<typeof answerAsServer>,
  sourceAddress: string,
) =>
  search.mock.calls.filter(
    ([resourceType, query]) =>
      resourceType === RESOURCE_TYPE.CONDITION &&
      readSourceFilter(
        readSearchRequest(medplum, RESOURCE_TYPE.CONDITION, query as string),
      ) === sourceAddress,
  ).length;

const showEveryOakCondition = async (
  user: ReturnType<typeof userEvent.setup>,
  panel: HTMLElement,
  conditionCount: number,
) => {
  await waitFor(() =>
    expect(within(panel).getAllByTestId("conditions-record")).toHaveLength(
      constant.SEARCH_PAGE_SIZE,
    ),
  );
  await user.click(within(panel).getByTestId("conditions-more"));
  await waitFor(() =>
    expect(within(panel).getAllByTestId("conditions-record")).toHaveLength(
      conditionCount,
    ),
  );
};

describe("Health records, narrowed to a source or a search", () => {
  it("lists every named source on the patient's list after All sources, in the order of her list", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    const oak = await createClinic(medplum, oakDermatology);
    const maple = await createClinic(medplum, mapleDental);
    const unnamedClinic = await createClinic(medplum, cedarCardiology, {
      name: undefined,
    });
    const clinicWithNoAddress = await createClinic(medplum, pineFamilyClinic, {
      identifier: [],
    });
    await listClinics(medplum, [
      maple,
      oak,
      unnamedClinic,
      clinicWithNoAddress,
    ]);
    answerAsServer(medplum);

    renderHealthRecords(medplum);
    await screen.findByTestId("conditions-empty");
    await user.click(getSourceMenu());

    await waitFor(() =>
      expect(listSourceOptionNames()).toEqual([
        ALL_SOURCES,
        mapleDental.name,
        oakDermatology.name,
      ]),
    );
  });

  it("narrows every tab to the chosen source at each of its addresses, keeps it in the address beside the tab without a history entry, and lists every record again for All sources", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    const oakAddresses = [
      oakDermatology.address,
      `${oakDermatology.address}/v2`,
    ];
    const oak = await createClinic(medplum, oakDermatology, {
      identifier: oakAddresses.map((value) => ({
        system: IDENTIFIER_SYSTEM.URI,
        value,
      })),
    });
    const maple = await createClinic(medplum, mapleDental);
    await listClinics(medplum, [oak, maple]);
    await createCondition(medplum, "Eczema", "2026-10-20", {
      meta: { source: oakAddresses[0] },
    });
    await createCondition(medplum, "Rosacea", "2026-09-01", {
      meta: { source: oakAddresses[1] },
    });
    await createCondition(medplum, "Tooth decay", "2025-04-08", {
      meta: { source: mapleDental.address },
    });
    await createAllergyIntolerance(
      medplum,
      { text: "Penicillin" },
      "2024-03-12",
      {
        meta: { source: oakDermatology.address },
      },
    );
    await createAllergyIntolerance(medplum, { text: "Latex" }, "2025-04-08", {
      meta: { source: mapleDental.address },
    });
    const search = answerAsServer(medplum);
    const { router } = renderHealthRecords(medplum);
    const conditions = screen.getByTestId("conditions-panel");
    await within(conditions).findByTestId("conditions-list");

    await chooseRecordSource(user, oakDermatology.name);

    await waitFor(() =>
      expect(listRecordTitles(conditions, "conditions")).toEqual([
        "Eczema",
        "Rosacea",
      ]),
    );
    expect(router.state.location.search).toBe(
      `${conditionsSearch}&source=${oak.id}`,
    );
    expect(router.state.historyAction).toBe("REPLACE");
    expect(
      listFilterValues(
        medplum,
        search,
        RESOURCE_TYPE.CONDITION,
        isSourceFilter,
      ).at(-1),
    ).toBe(oakAddresses.join(SEARCH_VALUE_SEPARATOR));
    expect(
      getSearchParameter(RESOURCE_TYPE.CONDITION, SEARCH_PARAMETER.SOURCE),
    ).toBeDefined();
    const allergies = await openTab(user, "allergies");
    await waitFor(() =>
      expect(listRecordTitles(allergies, "allergies")).toEqual(["Penicillin"]),
    );
    expect(router.state.location.search).toBe(
      `?${ROUTE_SEARCH_PARAMETER.TAB}=${HEALTH_RECORDS_TAB.ALLERGIES.key}&source=${oak.id}`,
    );

    await chooseRecordSource(user, ALL_SOURCES);

    await waitFor(() =>
      expect(listRecordTitles(allergies, "allergies")).toEqual([
        "Latex",
        "Penicillin",
      ]),
    );
    expect(router.state.location.search).toBe("?tab=allergies");
    expect(getSourceMenu()).toHaveAccessibleName(
      `Selected ${ALL_SOURCES}. Source`,
    );
  });

  it("chooses a source with the keyboard alone", async () => {
    const medplum = new MockClient({ profile: HomerSimpson });
    const { oak } = await createClinics(medplum);
    await createCondition(medplum, "Eczema", "2026-10-20", {
      meta: { source: oakDermatology.address },
    });
    await createCondition(medplum, "Tooth decay", "2025-04-08", {
      meta: { source: mapleDental.address },
    });
    answerAsServer(medplum);
    const { router } = renderHealthRecords(medplum);
    const conditions = screen.getByTestId("conditions-panel");
    await within(conditions).findByTestId("conditions-list");
    await waitFor(() =>
      expect(listRecordTexts(conditions, "conditions")[0]).toContain(
        oakDermatology.name,
      ),
    );

    chooseNextRecordSourceByKeyboard(2);

    await waitFor(() =>
      expect(router.state.location.search).toBe(
        `${conditionsSearch}&source=${oak.id}`,
      ),
    );
    await waitFor(() =>
      expect(listRecordTitles(conditions, "conditions")).toEqual(["Eczema"]),
    );
    expect(getSourceMenu()).toHaveFocus();
  });

  it("opens with the source and search named in the address, and asks for no records until the patient's sources say which addresses the source has", async () => {
    const medplum = new MockClient({ profile: HomerSimpson });
    const { oak } = await createClinics(medplum);
    await createAllergyIntolerance(
      medplum,
      { text: "Penicillin" },
      "2024-03-12",
      {
        meta: { source: oakDermatology.address },
      },
    );
    await createAllergyIntolerance(medplum, { text: "Peanut" }, "2024-05-01", {
      meta: { source: oakDermatology.address },
    });
    await createAllergyIntolerance(
      medplum,
      { text: "Penicillin" },
      "2025-04-08",
      {
        meta: { source: mapleDental.address },
      },
    );
    const sourcesArrive = createDeferred();
    const search = answerAsServer(medplum, async (resourceType) => {
      if (resourceType === RESOURCE_TYPE.LIST) {
        await sourcesArrive.promise;
      }
    });

    renderHealthRecords(
      medplum,
      `/health-records?tab=allergies&source=${oak.id}&search=penic`,
    );

    const panel = screen.getByTestId("allergies-panel");
    expect(within(panel).getByTestId("allergies-loading")).toBeInTheDocument();
    await waitFor(() =>
      expect(search).toHaveBeenCalledWith(
        RESOURCE_TYPE.LIST,
        expect.anything(),
        expect.anything(),
      ),
    );
    expect(
      search.mock.calls.filter(
        ([resourceType]) => resourceType === RESOURCE_TYPE.ALLERGY_INTOLERANCE,
      ),
    ).toEqual([]);
    expect(getSearchBox()).toHaveValue("penic");
    expect(getSourceMenu()).toHaveAccessibleName("Loading sources. Source");
    sourcesArrive.resolve();

    await waitFor(() =>
      expect(listRecordTitles(panel, "allergies")).toEqual(["Penicillin"]),
    );
    expect(listRecordTexts(panel, "allergies")[0]).toContain(
      oakDermatology.name,
    );
    expect(
      new Set(
        listFilterValues(
          medplum,
          search,
          RESOURCE_TYPE.ALLERGY_INTOLERANCE,
          isSourceFilter,
        ),
      ),
    ).toEqual(new Set([oakDermatology.address]));
    expect(
      new Set(
        listFilterValues(
          medplum,
          search,
          RESOURCE_TYPE.ALLERGY_INTOLERANCE,
          isTextFilter,
        ),
      ),
    ).toEqual(new Set(["penic"]));
    expect(getSourceMenu()).toHaveAccessibleName(
      `Selected ${oakDermatology.name}. Source`,
    );
  });

  it("lists every record under All sources when the address names a source that is not on the patient's list", async () => {
    const medplum = new MockClient({ profile: HomerSimpson });
    await createClinics(medplum);
    await createCondition(medplum, "Eczema", "2026-10-20", {
      meta: { source: oakDermatology.address },
    });
    await createCondition(medplum, "Tooth decay", "2025-04-08", {
      meta: { source: mapleDental.address },
    });
    const search = answerAsServer(medplum);

    renderHealthRecords(medplum, `${conditionsPath}&source=unknown-clinic`);

    const conditions = screen.getByTestId("conditions-panel");
    await within(conditions).findByTestId("conditions-list");
    expect(listRecordTitles(conditions, "conditions")).toEqual([
      "Eczema",
      "Tooth decay",
    ]);
    expect(getSourceMenu()).toHaveAccessibleName(
      `Selected ${ALL_SOURCES}. Source`,
    );
    expect(
      listFilterValues(
        medplum,
        search,
        RESOURCE_TYPE.CONDITION,
        isSourceFilter,
      ),
    ).not.toContain(expect.any(String));
  });

  it("says the records could not be read when a source is chosen and the patient's sources cannot be read, and lists that source's records once the patient tries again", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    const { oak } = await createClinics(medplum);
    await createCondition(medplum, "Eczema", "2026-10-20", {
      meta: { source: oakDermatology.address },
    });
    await createCondition(medplum, "Tooth decay", "2025-04-08", {
      meta: { source: mapleDental.address },
    });
    let areSourcesReachable = false;
    const search = answerAsServer(medplum, async (resourceType) => {
      if (resourceType === RESOURCE_TYPE.LIST && !areSourcesReachable) {
        throw networkFailure();
      }
    });

    renderHealthRecords(medplum, `${conditionsPath}&source=${oak.id}`);

    const panel = screen.getByTestId("conditions-panel");
    expect(
      await within(panel).findByTestId("conditions-unavailable"),
    ).toHaveTextContent("Could not load");
    expect(screen.getByTestId("health-records-error")).toHaveTextContent(
      constant.DEFAULT_ERROR_MESSAGE,
    );
    expect(getSourceMenu()).toHaveAccessibleName(
      "Could not load sources. Source",
    );
    expect(
      within(panel).getByTestId("conditions-clear-filters"),
    ).toBeInTheDocument();
    expect(
      search.mock.calls.filter(
        ([resourceType]) => resourceType === RESOURCE_TYPE.CONDITION,
      ),
    ).toEqual([]);
    areSourcesReachable = true;
    await user.click(
      within(screen.getByTestId("health-records-error-retry")).getByRole(
        "button",
      ),
    );

    await waitFor(() =>
      expect(listRecordTitles(panel, "conditions")).toEqual(["Eczema"]),
    );
    expect(
      screen.queryByTestId("health-records-error"),
    ).not.toBeInTheDocument();
  });

  it("lists every record when the patient clears a source that could not be looked up because her sources cannot be read", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    const { oak } = await createClinics(medplum);
    await createCondition(medplum, "Eczema", "2026-10-20", {
      meta: { source: oakDermatology.address },
    });
    await createCondition(medplum, "Tooth decay", "2025-04-08", {
      meta: { source: mapleDental.address },
    });
    answerAsServer(medplum, async (resourceType) => {
      if (resourceType === RESOURCE_TYPE.LIST) {
        throw networkFailure();
      }
    });
    const { router } = renderHealthRecords(
      medplum,
      `${conditionsPath}&source=${oak.id}`,
    );
    const panel = screen.getByTestId("conditions-panel");
    await within(panel).findByTestId("conditions-unavailable");

    await user.click(within(panel).getByTestId("conditions-clear-filters"));

    await waitFor(() =>
      expect(listRecordTitles(panel, "conditions")).toEqual([
        "Eczema",
        "Tooth decay",
      ]),
    );
    expect(router.state.location.search).toBe(conditionsSearch);
    expect(getSourceMenu()).toHaveAccessibleName(
      `Selected ${ALL_SOURCES}. Source`,
    );
    expect(getSearchBox()).toHaveFocus();
  });

  it("finds a record by any part of its name or of a coding's display, ignoring case, asking once when the patient stops typing, and tells a screen reader how many it found", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    await createAllergyIntolerance(
      medplum,
      {
        coding: [{ code: "91935009", display: "Allergy to peanut" }],
      },
      "2025-04-08",
    );
    await createAllergyIntolerance(
      medplum,
      { text: "Penicillin" },
      "2024-03-12",
    );
    const search = answerAsServer(medplum);
    const { router } = renderHealthRecords(
      medplum,
      "/health-records?tab=allergies",
    );
    const panel = screen.getByTestId("allergies-panel");
    await within(panel).findByTestId("allergies-list");

    await searchRecords(user, "PEANUT");

    await waitFor(() =>
      expect(listRecordTitles(panel, "allergies")).toEqual([
        "Allergy to peanut",
      ]),
    );
    expect(within(panel).getByTestId("allergies-status")).toHaveTextContent(
      "1 record shown",
    );
    expect(router.state.location.search).toBe("?tab=allergies&search=PEANUT");
    expect(
      listFilterValues(
        medplum,
        search,
        RESOURCE_TYPE.ALLERGY_INTOLERANCE,
        isTextFilter,
      ).filter((value) => value !== undefined),
    ).toEqual(["PEANUT", "PEANUT"]);
  });

  it("searches for a name with a comma in it as one name, and leaves out the spaces around it", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    await createCondition(medplum, "Eczema, atopic", "2026-10-20");
    await createCondition(medplum, "Atopy", "2026-09-01");
    const search = answerAsServer(medplum);
    renderHealthRecords(medplum);
    const conditions = screen.getByTestId("conditions-panel");
    await within(conditions).findByTestId("conditions-list");

    await searchRecords(user, "  eczema, atopic ");

    await waitFor(() =>
      expect(listRecordTitles(conditions, "conditions")).toEqual([
        "Eczema, atopic",
      ]),
    );
    expect(
      listFilterValues(
        medplum,
        search,
        RESOURCE_TYPE.CONDITION,
        isTextFilter,
      ).at(-1),
    ).toBe(escapeSearchValue("eczema, atopic"));
  });

  it("says when nothing matches, and clears the source and the search on request, listing every record with focus back in the search box", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    const { oak } = await createClinics(medplum);
    await createCondition(medplum, "Eczema", "2026-10-20", {
      meta: { source: oakDermatology.address },
    });
    await createCondition(medplum, "Tooth decay", "2025-04-08", {
      meta: { source: mapleDental.address },
    });
    answerAsServer(medplum);
    const { router } = renderHealthRecords(
      medplum,
      `${conditionsPath}&source=${oak.id}&search=decay`,
    );
    const panel = screen.getByTestId("conditions-panel");

    const notice = await within(panel).findByTestId("conditions-no-match");
    expect(notice).toHaveTextContent(
      "No records availableNo matching records are available. This does not establish that you have no relevant history.",
    );
    expect(
      within(within(panel).getByTestId("conditions-status")).queryByRole(
        "button",
      ),
    ).not.toBeInTheDocument();
    await user.click(within(panel).getByTestId("conditions-clear-filters"));

    await waitFor(() =>
      expect(listRecordTitles(panel, "conditions")).toEqual([
        "Eczema",
        "Tooth decay",
      ]),
    );
    expect(router.state.location.search).toBe(conditionsSearch);
    expect(getSearchBox()).toHaveValue("");
    expect(getSearchBox()).toHaveFocus();
    expect(getSourceMenu()).toHaveAccessibleName(
      `Selected ${ALL_SOURCES}. Source`,
    );
  });

  it("says a kind of record has nothing in it, with no way to clear, when no source or search is chosen", async () => {
    renderHealthRecords(new MockClient({ profile: HomerSimpson }));

    expect(await screen.findByTestId("conditions-empty")).toBeInTheDocument();
    expect(
      screen.queryByTestId("conditions-clear-filters"),
    ).not.toBeInTheDocument();
  });

  it("titles a tab that no record matches with a level 2 heading under the page's title, inside the status a screen reader announces", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    await createCondition(medplum, "Eczema", "2026-10-20");
    answerAsServer(medplum);
    renderHealthRecords(medplum, conditionsPath);
    const panel = screen.getByTestId("conditions-panel");
    await within(panel).findByTestId("conditions-list");

    await searchRecords(user, "decay");

    const status = within(panel).getByTestId("conditions-status");
    expect(status).toHaveAttribute("role", "status");
    const title = await within(status).findByTestId(
      "conditions-no-match-title",
    );
    expect(title.tagName).toBe("H2");
    expect(title.textContent).toBe("No records available");
    expect(title).toHaveStyle({
      fontSize: LightTheme.typography.HeadingSmall.fontSize,
      fontWeight: String(LightTheme.typography.HeadingSmall.fontWeight),
    });
    expect(
      screen.getAllByRole("heading").map(({ tagName }) => tagName),
    ).toEqual(["H1", "H2"]);
  });

  it("keeps the chosen source and search when the patient asks for more", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    const { oak } = await createClinics(medplum);
    const conditionCount = constant.SEARCH_PAGE_SIZE + 1;
    for (let index = 0; index < conditionCount; index += 1) {
      await createCondition(
        medplum,
        `Eczema ${index + 1}`,
        new Date(Date.UTC(2020, 0, 1 + index)).toISOString().slice(0, 10),
        { meta: { source: oakDermatology.address } },
      );
    }
    await createCondition(medplum, "Eczema at the dentist", "2026-10-20", {
      meta: { source: mapleDental.address },
    });
    const search = answerAsServer(medplum);
    renderHealthRecords(
      medplum,
      `${conditionsPath}&source=${oak.id}&search=ecz`,
    );
    const panel = screen.getByTestId("conditions-panel");
    await waitFor(() =>
      expect(within(panel).getAllByTestId("conditions-record")).toHaveLength(
        constant.SEARCH_PAGE_SIZE,
      ),
    );

    await user.click(within(panel).getByTestId("conditions-more"));

    await waitFor(() =>
      expect(within(panel).getAllByTestId("conditions-record")).toHaveLength(
        conditionCount,
      ),
    );
    expect(listRecordTitles(panel, "conditions")).not.toContain(
      "Eczema at the dentist",
    );
    const nextPageRequest = readSearchRequest(
      medplum,
      RESOURCE_TYPE.CONDITION,
      search.mock.calls.filter(
        ([resourceType]) => resourceType === RESOURCE_TYPE.CONDITION,
      )[1][1] as string,
    );
    expect(nextPageRequest.offset).toBe(constant.SEARCH_PAGE_SIZE);
    expect(nextPageRequest.filters).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          code: SEARCH_PARAMETER.SOURCE,
          value: oakDermatology.address,
        }),
        expect.objectContaining({
          code: SEARCH_PARAMETER.CODE,
          operator: Operator.TEXT,
          value: "ecz",
        }),
      ]),
    );
  });

  it("keeps every record already shown for a source when the patient comes back to it before the other source's answer arrives, and drops that answer", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    const { oak } = await createClinics(medplum);
    const conditionCount = await createMoreOakConditionsThanOnePage(medplum);
    let isMapleHeld = false;
    const mapleAnswer = createDeferred();
    const search = answerAsServer(
      medplum,
      async (resourceType, searchRequest) => {
        if (
          resourceType === RESOURCE_TYPE.CONDITION &&
          isMapleHeld &&
          readSourceFilter(searchRequest) === mapleDental.address
        ) {
          await mapleAnswer.promise;
        }
      },
    );
    renderHealthRecords(medplum, `${conditionsPath}&source=${oak.id}`);
    const panel = screen.getByTestId("conditions-panel");
    await showEveryOakCondition(user, panel, conditionCount);
    isMapleHeld = true;
    const oakRequestCount = countConditionRequests(
      medplum,
      search,
      oakDermatology.address,
    );

    await chooseRecordSource(user, mapleDental.name);
    await within(panel).findByTestId("conditions-loading");
    await chooseRecordSource(user, oakDermatology.name);

    expect(within(panel).getAllByTestId("conditions-record")).toHaveLength(
      conditionCount,
    );
    await act(async () => {
      mapleAnswer.resolve();
      await mapleAnswer.promise;
    });
    expect(within(panel).getAllByTestId("conditions-record")).toHaveLength(
      conditionCount,
    );
    expect(
      countConditionRequests(medplum, search, oakDermatology.address),
    ).toBe(oakRequestCount);
  });

  it("keeps every record already shown for a source when the patient comes back to it after the other source failed, and shows no failure", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    const { oak } = await createClinics(medplum);
    const conditionCount = await createMoreOakConditionsThanOnePage(medplum);
    const search = answerAsServer(
      medplum,
      async (resourceType, searchRequest) => {
        if (
          resourceType === RESOURCE_TYPE.CONDITION &&
          readSourceFilter(searchRequest) === mapleDental.address
        ) {
          throw networkFailure();
        }
      },
    );
    renderHealthRecords(medplum, `${conditionsPath}&source=${oak.id}`);
    const panel = screen.getByTestId("conditions-panel");
    await showEveryOakCondition(user, panel, conditionCount);
    const oakRequestCount = countConditionRequests(
      medplum,
      search,
      oakDermatology.address,
    );
    await chooseRecordSource(user, mapleDental.name);
    await within(panel).findByTestId("conditions-unavailable");

    await chooseRecordSource(user, oakDermatology.name);

    await waitFor(() =>
      expect(
        screen.queryByTestId("health-records-error"),
      ).not.toBeInTheDocument(),
    );
    expect(within(panel).getAllByTestId("conditions-record")).toHaveLength(
      conditionCount,
    );
    expect(
      countConditionRequests(medplum, search, oakDermatology.address),
    ).toBe(oakRequestCount);
  });

  it("never shows the records of the source chosen before while the next source's records load, nor an answer that arrives after the patient chose again", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    await createClinics(medplum);
    await createCondition(medplum, "Eczema", "2026-10-20", {
      meta: { source: oakDermatology.address },
    });
    await createCondition(medplum, "Tooth decay", "2025-04-08", {
      meta: { source: mapleDental.address },
    });
    let heldSource: string | null = null;
    const heldAnswer = createDeferred();
    answerAsServer(medplum, async (resourceType, searchRequest) => {
      if (
        resourceType === RESOURCE_TYPE.CONDITION &&
        heldSource !== null &&
        readSourceFilter(searchRequest) === heldSource
      ) {
        await heldAnswer.promise;
      }
    });
    renderHealthRecords(medplum);
    const panel = screen.getByTestId("conditions-panel");
    await within(panel).findByTestId("conditions-list");
    await chooseRecordSource(user, oakDermatology.name);
    await waitFor(() =>
      expect(listRecordTitles(panel, "conditions")).toEqual(["Eczema"]),
    );
    heldSource = mapleDental.address;

    await chooseRecordSource(user, mapleDental.name);

    expect(
      await within(panel).findByTestId("conditions-loading"),
    ).toBeInTheDocument();
    expect(
      within(panel).queryByTestId("conditions-record"),
    ).not.toBeInTheDocument();
    heldSource = null;
    await chooseRecordSource(user, oakDermatology.name);
    await waitFor(() =>
      expect(listRecordTitles(panel, "conditions")).toEqual(["Eczema"]),
    );
    await act(async () => {
      heldAnswer.resolve();
      await heldAnswer.promise;
    });
    expect(listRecordTitles(panel, "conditions")).toEqual(["Eczema"]);
  });

  it("never shows a failure from the source chosen before once the patient chooses another source, in the banner or in the tab that failed", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    const { oak } = await createClinics(medplum);
    await createCondition(medplum, "Tooth decay", "2025-04-08", {
      meta: { source: mapleDental.address },
    });
    await createAllergyIntolerance(medplum, { text: "Latex" }, "2025-04-08", {
      meta: { source: mapleDental.address },
    });
    answerAsServer(medplum, async (resourceType, searchRequest) => {
      if (
        resourceType === RESOURCE_TYPE.CONDITION &&
        readSourceFilter(searchRequest) === oakDermatology.address
      ) {
        throw networkFailure();
      }
    });
    renderHealthRecords(medplum, `${conditionsPath}&source=${oak.id}`);
    const conditions = screen.getByTestId("conditions-panel");
    await within(conditions).findByTestId("conditions-unavailable");
    const allergies = await openTab(user, "allergies");
    await within(allergies).findByTestId("allergies-no-match");
    expect(screen.getByTestId("health-records-error")).toBeInTheDocument();

    await chooseRecordSource(user, mapleDental.name);

    await waitFor(() =>
      expect(listRecordTitles(allergies, "allergies")).toEqual(["Latex"]),
    );
    expect(
      screen.queryByTestId("health-records-error"),
    ).not.toBeInTheDocument();
    const shownStatuses: string[] = [];
    const observer = new MutationObserver(() =>
      shownStatuses.push(
        within(conditions).queryByTestId("conditions-status")?.textContent ??
          "",
      ),
    );
    observer.observe(conditions, {
      characterData: true,
      childList: true,
      subtree: true,
    });
    await openTab(user, "conditions");
    await waitFor(() =>
      expect(listRecordTitles(conditions, "conditions")).toEqual([
        "Tooth decay",
      ]),
    );
    observer.disconnect();
    expect(shownStatuses).not.toContain("Could not load");
  });

  it("asks again for a tab opened after the source changed, and shows the answer it already has when the patient comes back to a source", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    await createClinics(medplum);
    await createAllergyIntolerance(
      medplum,
      { text: "Penicillin" },
      "2024-03-12",
      {
        meta: { source: oakDermatology.address },
      },
    );
    await createAllergyIntolerance(medplum, { text: "Latex" }, "2025-04-08", {
      meta: { source: mapleDental.address },
    });
    const search = answerAsServer(medplum);
    renderHealthRecords(medplum);
    const allergies = await openTab(user, "allergies");
    await within(allergies).findByTestId("allergies-list");
    await openTab(user, "conditions");

    await chooseRecordSource(user, mapleDental.name);
    await screen.findByTestId("conditions-no-match");
    await openTab(user, "allergies");

    await waitFor(() =>
      expect(listRecordTitles(allergies, "allergies")).toEqual(["Latex"]),
    );
    expect(
      listFilterValues(
        medplum,
        search,
        RESOURCE_TYPE.ALLERGY_INTOLERANCE,
        isSourceFilter,
      ).at(-1),
    ).toBe(mapleDental.address);
  });

  it("keeps showing a record opened while a search was being typed once the saved search leaves it out of the list", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    await createCondition(medplum, "Eczema", "2026-10-20");
    await createCondition(medplum, "Tooth decay", "2025-04-08");
    answerAsServer(medplum);
    const { router } = renderHealthRecords(medplum);
    const conditions = screen.getByTestId("conditions-panel");
    await within(conditions).findByTestId("conditions-list");
    const [, toothDecay] =
      within(conditions).getAllByTestId("conditions-record");

    await searchRecords(user, "ecz");
    await user.click(within(toothDecay).getByTestId("conditions-record-view"));

    await waitFor(() =>
      expect(router.state.location.search).toBe(
        `${conditionsSearch}&search=ecz`,
      ),
    );
    await waitFor(() =>
      expect(listRecordTitles(conditions, "conditions")).toEqual(["Eczema"]),
    );
    const dialog = screen.getByTestId("health-record-dialog");
    expect(dialog).toHaveAccessibleName("Tooth decay");
    expect(
      within(dialog).getByTestId("health-record-details"),
    ).toBeInTheDocument();
  });

  it("puts the box back to the address when a link to the page or the back button changes it, and writes nothing back into the address", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    await createCondition(medplum, "Eczema", "2026-10-20");
    await createCondition(medplum, "Tooth decay", "2025-04-08");
    answerAsServer(medplum);
    const { router } = renderHealthRecords(medplum);
    const conditions = screen.getByTestId("conditions-panel");
    await within(conditions).findByTestId("conditions-list");
    await searchRecords(user, "ecz");
    await waitFor(() =>
      expect(listRecordTitles(conditions, "conditions")).toEqual(["Eczema"]),
    );
    expect(router.state.location.search).toBe(`${conditionsSearch}&search=ecz`);
    const waitLongerThanTyping = () =>
      act(
        () =>
          new Promise((settle) =>
            setTimeout(settle, constant.SEARCH_INPUT_DELAY_MILLISECONDS * 2),
          ),
      );

    await act(() => router.navigate(routes.HEALTH_RECORDS));

    expect(getSearchBox()).toHaveValue("");
    await waitLongerThanTyping();
    expect(router.state.location.search).toBe("");

    await act(() => router.navigate(-1));

    expect(getSearchBox()).toHaveValue("ecz");
    await waitLongerThanTyping();
    expect(router.state.location.search).toBe(`${conditionsSearch}&search=ecz`);
    await waitFor(() =>
      expect(listRecordTitles(conditions, "conditions")).toEqual(["Eczema"]),
    );
  });
});

describe("Health records, procedures", () => {
  const performedForOak = {
    actor: doctor,
    onBehalfOf: { display: oakDermatology.name },
  };

  it("lists the patient's procedures newest first, with the clinic, the day, who performed each and its status", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    await createRecordSources(medplum, [oakDermatology]);
    includeListedOrganizations(medplum);
    await createProcedure(medplum, "Skin biopsy", "2024-03-12", {
      meta: { source: oakDermatology.address },
      performer: [performedForOak],
    });
    await createProcedure(medplum, "Mole removal", "2025-02-03", {
      meta: { source: oakDermatology.address },
      performer: [performedForOak],
    });

    renderHealthRecords(medplum);
    await screen.findByTestId("conditions-empty");
    const panel = await openTab(user, "procedures");

    await waitFor(() =>
      expect(listRecordTexts(panel, "procedures")).toEqual([
        "Mole removalOak Synthetic Dermatology · February 3, 2025Dr. Mira SyntheticCompletedView record",
        "Skin biopsyOak Synthetic Dermatology · March 12, 2024Dr. Mira SyntheticCompletedView record",
      ]),
    );
  });

  it("names the clinic once when the clinic itself is recorded as performing the procedure", async () => {
    const medplum = new MockClient({ profile: HomerSimpson });
    await createRecordSources(medplum, [oakDermatology]);
    includeListedOrganizations(medplum);
    await createProcedure(medplum, "Skin biopsy", "2024-03-12", {
      meta: { source: oakDermatology.address },
      performer: [{ actor: { display: oakDermatology.name } }],
    });

    renderHealthRecords(medplum, "/health-records?tab=procedures");
    const panel = screen.getByTestId("procedures-panel");

    await waitFor(() =>
      expect(listRecordTexts(panel, "procedures")).toEqual([
        "Skin biopsyOak Synthetic Dermatology · March 12, 2024CompletedView record",
      ]),
    );
  });

  it("asks Medplum for the patient's own procedures, newest first, leaving out those entered in error", async () => {
    const medplum = new MockClient({ profile: HomerSimpson });
    const search = vi.spyOn(medplum, "search");

    renderHealthRecords(medplum, "/health-records?tab=procedures");
    await within(screen.getByTestId("procedures-panel")).findByTestId(
      "procedures-empty",
    );

    const [resourceType, query] =
      search.mock.calls.find(
        ([searchedResourceType]) =>
          searchedResourceType === RESOURCE_TYPE.PROCEDURE,
      ) ?? [];
    const { filters, sortRules } = parseSearchRequest(
      `${resourceType}${String(query)}`,
    );
    expect(filters).toEqual(
      expect.arrayContaining([
        {
          code: SEARCH_PARAMETER.PATIENT,
          operator: Operator.EQUALS,
          value: getReferenceString(HomerSimpson),
        },
        {
          code: SEARCH_PARAMETER.STATUS,
          operator: Operator.NOT,
          value: PROCEDURE_STATUS.ENTERED_IN_ERROR,
        },
      ]),
    );
    expect(sortRules).toEqual([
      { code: SEARCH_PARAMETER.DATE, descending: true },
    ]);
  });

  it("names every clinician who performed a procedure, each once", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    await createProcedure(medplum, "Skin graft", "2024-03-12", {
      performer: [
        { function: { text: "Surgeon" }, actor: doctor },
        { actor: { display: "Nurse Ana Synthetic" } },
        { function: { text: "Attending" }, actor: doctor },
      ],
    });

    renderHealthRecords(medplum);
    await screen.findByTestId("conditions-empty");
    const panel = await openTab(user, "procedures");

    expect(
      await within(panel).findByTestId("procedures-record"),
    ).toHaveTextContent(
      "Skin graftMarch 12, 2024Dr. Mira Synthetic, Nurse Ana SyntheticCompletedView record",
    );
  });

  it("tags a procedure recorded as not done as not done, in the list and in its record, never as completed", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    await createProcedure(medplum, "Skin biopsy", undefined, {
      status: PROCEDURE_STATUS.NOT_DONE,
    });

    renderHealthRecords(medplum);
    await screen.findByTestId("conditions-empty");
    const panel = await openTab(user, "procedures");
    const row = await within(panel).findByTestId("procedures-record");
    expect(row).toHaveTextContent(
      "Skin biopsyDr. Mira SyntheticNot doneView record",
    );
    await user.click(
      within(row).getByRole("button", { name: "View record: Skin biopsy" }),
    );

    const dialog = await screen.findByTestId("health-record-dialog");
    expect(within(dialog).getByTestId("health-record-status").textContent).toBe(
      "Not done",
    );
    expect(dialog).not.toHaveTextContent("Completed");
  });

  it("says in a procedure's record why it was not done, under its status, then each note in the clinic's order with who wrote it and when, and not in the list", async () => {
    showDatesInChicago();
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    await createProcedure(medplum, "Patch testing", "2024-03-12", {
      status: PROCEDURE_STATUS.NOT_DONE,
      statusReason: { text: "Patient declined" },
      note: [
        {
          authorReference: doctor,
          time: "2024-03-12",
          text: "Wants to discuss with family first.",
        },
        {
          authorString: "Nurse Ana Synthetic",
          time: "2024-03-14T03:30:00Z",
          text: "Rebook in two weeks.",
        },
      ],
    });

    renderHealthRecords(medplum, "/health-records?tab=procedures");
    const panel = screen.getByTestId("procedures-panel");
    const row = await within(panel).findByTestId("procedures-record");
    expect(row).toHaveTextContent(
      /^Patch testingMarch 12, 2024Dr\. Mira SyntheticNot doneView record$/,
    );
    await user.click(within(row).getByTestId("procedures-record-view"));

    const dialog = await screen.findByTestId("health-record-dialog");
    expect(listStatusReasons(dialog)).toEqual(["Reason: Patient declined"]);
    expect(listNoteTexts(dialog)).toEqual([
      "Wants to discuss with family first.",
      "Rebook in two weeks.",
    ]);
    expect(dialog).toHaveTextContent(
      "Not doneReason: Patient declinedWants to discuss with family first.By Dr. Mira Synthetic, March 12, 2024Rebook in two weeks.By Nurse Ana Synthetic, March 13, 2024Patient",
    );
  });

  it("shows the notes on a completed procedure with no reason line, keeping their line breaks", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    const note = "Sample sent to pathology.\nStitches out in 10 days.";
    await createProcedure(medplum, "Skin biopsy", "2024-03-12", {
      note: [{ text: note }],
    });

    renderHealthRecords(medplum, "/health-records?tab=procedures");
    await user.click(await screen.findByTestId("procedures-record-view"));

    const dialog = await screen.findByTestId("health-record-dialog");
    expect(listStatusReasons(dialog)).toEqual([]);
    const [paragraph] = within(dialog).getAllByTestId("health-record-note");
    expect(paragraph.textContent).toBe(note);
    expect(paragraph).toHaveStyle({ whiteSpace: "pre-line" });
  });

  it("shows only the status of a procedure with neither a reason nor notes, also after one with both", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    await createProcedure(medplum, "Patch testing", "2024-03-13", {
      status: PROCEDURE_STATUS.STOPPED,
      statusReason: { text: "Patient felt unwell" },
      note: [{ text: "Rebook in two weeks." }],
    });
    await createProcedure(medplum, "Skin biopsy", "2024-03-12");

    renderHealthRecords(medplum, "/health-records?tab=procedures");
    const [patchTesting, skinBiopsy] = await screen.findAllByTestId(
      "procedures-record-view",
    );
    await user.click(patchTesting);
    expect(await screen.findByTestId("health-record-dialog")).toHaveTextContent(
      "StoppedReason: Patient felt unwellRebook in two weeks.Patient",
    );
    await user.click(screen.getByTestId("health-record-close"));
    await waitFor(() =>
      expect(
        screen.queryByTestId("health-record-dialog"),
      ).not.toBeInTheDocument(),
    );
    await user.click(skinBiopsy);

    const dialog = await screen.findByTestId("health-record-dialog");
    expect(listStatusReasons(dialog)).toEqual([]);
    expect(listNoteTexts(dialog)).toEqual([]);
    expect(dialog).toHaveTextContent("CompletedPatient");
  });

  it("dates a procedure performed over a period by the day it started", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    await createProcedure(medplum, "Patch testing", undefined, {
      performedPeriod: { start: "2024-03-12", end: "2024-03-14" },
    });

    renderHealthRecords(medplum);
    await screen.findByTestId("conditions-empty");
    const panel = await openTab(user, "procedures");

    expect(
      await within(panel).findByTestId("procedures-record"),
    ).toHaveTextContent(
      "Patch testingMarch 12, 2024Dr. Mira SyntheticCompletedView record",
    );
  });

  it("dates a procedure whose date is written as text when the text is a date", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    await createProcedure(medplum, "Childhood tonsillectomy", undefined, {
      performedString: "2019-05",
    });

    renderHealthRecords(medplum);
    await screen.findByTestId("conditions-empty");
    const panel = await openTab(user, "procedures");

    expect(
      await within(panel).findByTestId("procedures-record"),
    ).toHaveTextContent(
      "Childhood tonsillectomyMay 2019Dr. Mira SyntheticCompletedView record",
    );
  });

  it("lists procedures with no date after the dated ones", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    await createProcedure(medplum, "Skin biopsy", "2024-03-12");
    await createProcedure(medplum, "Childhood tonsillectomy", undefined);
    await createProcedure(medplum, "Mole removal", "2025-02-03");

    renderHealthRecords(medplum);
    await screen.findByTestId("conditions-empty");
    const panel = await openTab(user, "procedures");

    expect(
      listRecordTitles(
        await within(panel).findByTestId("procedures-list"),
        "procedures",
      ),
    ).toEqual(["Mole removal", "Skin biopsy", "Childhood tonsillectomy"]);
  });

  it("shows only the signed-in patient's procedures", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    const otherPatient = await medplum.createResource<Patient>({
      resourceType: RESOURCE_TYPE.PATIENT,
      name: [{ given: ["Harper"], family: "Synthetic" }],
    });
    await createProcedure(medplum, "Another patient's biopsy", "2024-03-13", {
      subject: createReference(otherPatient),
    });
    await createProcedure(medplum, "Skin biopsy", "2024-03-12");

    renderHealthRecords(medplum);
    await screen.findByTestId("conditions-empty");
    const panel = await openTab(user, "procedures");

    expect(
      listRecordTitles(
        await within(panel).findByTestId("procedures-list"),
        "procedures",
      ),
    ).toEqual(["Skin biopsy"]);
  });

  it("opens a procedure in a dialog with its status, the clinic, the day and who performed it", async () => {
    receiveRecordsAt(RECEIVED_AT);
    showDatesInChicago();
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    await createRecordSources(medplum, [oakDermatology]);
    includeListedOrganizations(medplum);
    await createProcedure(medplum, "Skin biopsy", "2024-03-12", {
      meta: { source: oakDermatology.address },
      performer: [performedForOak],
    });

    renderHealthRecords(medplum, "/health-records?tab=procedures");
    const panel = screen.getByTestId("procedures-panel");
    await waitFor(() =>
      expect(within(panel).getByTestId("procedures-record")).toHaveTextContent(
        oakDermatology.name,
      ),
    );
    await user.click(
      within(panel).getByRole("button", { name: "View record: Skin biopsy" }),
    );

    const dialog = await screen.findByTestId("health-record-dialog");
    expect(dialog).toHaveAccessibleName("Skin biopsy");
    expect(within(dialog).getByTestId("health-record-status").textContent).toBe(
      "Completed",
    );
    expect(
      within(dialog).getByTestId("health-record-details"),
    ).toHaveTextContent(
      "PatientHomer SimpsonSourceOak Synthetic DermatologyDateMarch 12, 2024ReceivedOctober 28, 2026 · 4:10 PM Central TimeAuthorDr. Mira Synthetic",
    );
  });

  it("lists only the chosen source's procedures", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    const oak = await createClinic(medplum, oakDermatology);
    const maple = await createClinic(medplum, mapleDental);
    await listClinics(medplum, [oak, maple]);
    await createProcedure(medplum, "Skin biopsy", "2024-03-12", {
      meta: { source: oakDermatology.address },
    });
    await createProcedure(medplum, "Tooth extraction", "2025-04-08", {
      meta: { source: mapleDental.address },
    });
    answerAsServer(medplum);
    renderHealthRecords(medplum, "/health-records?tab=procedures");
    const panel = screen.getByTestId("procedures-panel");
    await within(panel).findByTestId("procedures-list");

    await chooseRecordSource(user, oakDermatology.name);

    await waitFor(() =>
      expect(listRecordTitles(panel, "procedures")).toEqual(["Skin biopsy"]),
    );

    await chooseRecordSource(user, mapleDental.name);

    await waitFor(() =>
      expect(listRecordTitles(panel, "procedures")).toEqual([
        "Tooth extraction",
      ]),
    );
  });

  it("finds a procedure by any part of its name or of a coding's display", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    await createProcedure(medplum, "Skin biopsy", "2024-03-12");
    await createProcedure(medplum, "Mole removal", "2025-02-03");
    await createProcedure(medplum, "Coded only", "2023-05-01", {
      code: {
        coding: [{ code: "240977001", display: "Biopsy of skin" }],
      },
    });
    const search = answerAsServer(medplum);
    renderHealthRecords(medplum, "/health-records?tab=procedures");
    const panel = screen.getByTestId("procedures-panel");
    await within(panel).findByTestId("procedures-list");

    await searchRecords(user, "biopsy");

    await waitFor(() =>
      expect(listRecordTitles(panel, "procedures")).toEqual([
        "Skin biopsy",
        "Biopsy of skin",
      ]),
    );
    expect(
      listFilterValues(
        medplum,
        search,
        RESOURCE_TYPE.PROCEDURE,
        isTextFilter,
      ).filter((value) => value !== undefined),
    ).toEqual(["biopsy", "biopsy"]);
  });

  it("shows the newest page of procedures first, and the older ones when the patient asks for more", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    const procedureCount = constant.SEARCH_PAGE_SIZE + 1;
    for (let index = 0; index < procedureCount; index += 1) {
      await createProcedure(
        medplum,
        `Procedure ${index + 1}`,
        new Date(Date.UTC(2020, 0, 1 + index)).toISOString().slice(0, 10),
      );
    }

    renderHealthRecords(medplum, "/health-records?tab=procedures");
    const list = await screen.findByTestId("procedures-list");
    expect(within(list).getAllByTestId("procedures-record")).toHaveLength(
      constant.SEARCH_PAGE_SIZE,
    );
    await user.click(screen.getByTestId("procedures-more"));

    await waitFor(() =>
      expect(within(list).getAllByTestId("procedures-record")).toHaveLength(
        procedureCount,
      ),
    );
    expect(listRecordTitles(list, "procedures").at(-1)).toBe("Procedure 1");
    await expectFocusOnRecord("procedures");
  });

  it("keeps the procedures already listed when the next page cannot be read, and reads that page when the patient tries again", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    const procedureCount = constant.SEARCH_PAGE_SIZE + 1;
    for (let index = 0; index < procedureCount; index += 1) {
      await createProcedure(
        medplum,
        `Procedure ${index + 1}`,
        new Date(Date.UTC(2020, 0, 1 + index)).toISOString().slice(0, 10),
      );
    }
    let isProcedureReachable = true;
    failSearches(
      medplum,
      (resourceType) =>
        resourceType === RESOURCE_TYPE.PROCEDURE && !isProcedureReachable,
    );

    renderHealthRecords(medplum, "/health-records?tab=procedures");
    const list = await screen.findByTestId("procedures-list");
    isProcedureReachable = false;
    await user.click(screen.getByTestId("procedures-more"));

    const error = await screen.findByTestId("health-records-error");
    expect(within(list).getAllByTestId("procedures-record")).toHaveLength(
      constant.SEARCH_PAGE_SIZE,
    );
    expect(
      screen.queryByTestId("procedures-unavailable"),
    ).not.toBeInTheDocument();
    isProcedureReachable = true;
    await user.click(within(error).getByRole("button"));

    await waitFor(() =>
      expect(within(list).getAllByTestId("procedures-record")).toHaveLength(
        procedureCount,
      ),
    );
    expect(
      screen.queryByTestId("health-records-error"),
    ).not.toBeInTheDocument();
  });

  it("shows an error and marks Procedures when they could not be read, keeping the others, and lists them once the patient tries again", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    await createCondition(medplum, "Eczema", "2026-10-20");
    await createProcedure(medplum, "Skin biopsy", "2024-03-12");
    let isProcedureReachable = false;
    failSearches(
      medplum,
      (resourceType) =>
        resourceType === RESOURCE_TYPE.PROCEDURE && !isProcedureReachable,
    );

    renderHealthRecords(medplum);
    await screen.findByTestId("conditions-list");
    const panel = await openTab(user, "procedures");

    const error = await screen.findByTestId("health-records-error");
    expect(error).toHaveTextContent(constant.DEFAULT_ERROR_MESSAGE);
    expect(
      within(panel).getByTestId("procedures-unavailable"),
    ).toHaveTextContent("Could not load");
    const conditions = await openTab(user, "conditions");
    expect(
      listRecordTitles(
        within(conditions).getByTestId("conditions-list"),
        "conditions",
      ),
    ).toEqual(["Eczema"]);

    isProcedureReachable = true;
    await openTab(user, "procedures");
    await user.click(
      within(screen.getByTestId("health-records-error")).getByRole("button"),
    );

    expect(
      listRecordTitles(
        await within(panel).findByTestId("procedures-list"),
        "procedures",
      ),
    ).toEqual(["Skin biopsy"]);
    expect(
      screen.queryByTestId("health-records-error"),
    ).not.toBeInTheDocument();
  });
});

describe("Health records, immunizations", () => {
  const givenByPine = { actor: { display: "Immunization service" } };

  it("lists the patient's immunizations newest first, with the clinic, the day, who gave each and its status", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    await createRecordSources(medplum, [pineFamilyClinic]);
    includeListedOrganizations(medplum);
    await createImmunization(medplum, "Tetanus vaccine", "2023-04-11", {
      meta: { source: pineFamilyClinic.address },
      performer: [givenByPine],
    });
    await createImmunization(medplum, "Influenza vaccine", "2025-10-06", {
      meta: { source: pineFamilyClinic.address },
      performer: [givenByPine],
    });

    renderHealthRecords(medplum);
    await screen.findByTestId("conditions-empty");
    const panel = await openTab(user, "immunizations");

    await waitFor(() =>
      expect(listRecordTexts(panel, "immunizations")).toEqual([
        "Influenza vaccinePine Synthetic Family Clinic · October 6, 2025Immunization serviceCompletedView record",
        "Tetanus vaccinePine Synthetic Family Clinic · April 11, 2023Immunization serviceCompletedView record",
      ]),
    );
    expect(
      within(panel)
        .getAllByTestId("immunizations-record-status")
        .map(({ textContent }) => textContent),
    ).toEqual(["Completed", "Completed"]);
  });

  it("names the clinic once when the clinic itself is recorded as giving the vaccine", async () => {
    const medplum = new MockClient({ profile: HomerSimpson });
    await createRecordSources(medplum, [pineFamilyClinic]);
    includeListedOrganizations(medplum);
    await createImmunization(medplum, "Influenza vaccine", "2025-10-06", {
      meta: { source: pineFamilyClinic.address },
      performer: [{ actor: { display: pineFamilyClinic.name } }],
    });

    renderHealthRecords(medplum, "/health-records?tab=immunizations");
    const panel = screen.getByTestId("immunizations-panel");

    await waitFor(() =>
      expect(listRecordTexts(panel, "immunizations")).toEqual([
        "Influenza vaccinePine Synthetic Family Clinic · October 6, 2025CompletedView record",
      ]),
    );
  });

  it("asks Medplum for the patient's own immunizations, newest first, leaving out those entered in error", async () => {
    const medplum = new MockClient({ profile: HomerSimpson });
    const search = vi.spyOn(medplum, "search");

    renderHealthRecords(medplum, "/health-records?tab=immunizations");
    await within(screen.getByTestId("immunizations-panel")).findByTestId(
      "immunizations-empty",
    );

    const [resourceType, query] =
      search.mock.calls.find(
        ([searchedResourceType]) =>
          searchedResourceType === RESOURCE_TYPE.IMMUNIZATION,
      ) ?? [];
    const { filters, sortRules } = parseSearchRequest(
      `${resourceType}${String(query)}`,
    );
    expect(filters).toEqual(
      expect.arrayContaining([
        {
          code: SEARCH_PARAMETER.PATIENT,
          operator: Operator.EQUALS,
          value: getReferenceString(HomerSimpson),
        },
        {
          code: SEARCH_PARAMETER.STATUS,
          operator: Operator.NOT,
          value: IMMUNIZATION_STATUS.ENTERED_IN_ERROR,
        },
      ]),
    );
    expect(sortRules).toEqual([
      { code: SEARCH_PARAMETER.DATE, descending: true },
    ]);
  });

  it("names everyone who gave or ordered a vaccine, each once", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    await createImmunization(medplum, "Influenza vaccine", "2025-10-06", {
      performer: [
        { function: { text: "Ordering Provider" }, actor: doctor },
        { actor: { display: "Nurse Ana Synthetic" } },
        { function: { text: "Administering Provider" }, actor: doctor },
        { actor: { reference: `${RESOURCE_TYPE.PRACTITIONER}/unnamed` } },
      ],
    });

    renderHealthRecords(medplum);
    await screen.findByTestId("conditions-empty");
    const panel = await openTab(user, "immunizations");

    expect(
      await within(panel).findByTestId("immunizations-record"),
    ).toHaveTextContent(
      "Influenza vaccineOctober 6, 2025Dr. Mira Synthetic, Nurse Ana SyntheticCompletedView record",
    );
  });

  it("tags a vaccine recorded as not given as not given, in the list and in its record, never as completed", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    await createImmunization(medplum, "Influenza vaccine", "2025-10-06", {
      status: IMMUNIZATION_STATUS.NOT_DONE,
    });

    renderHealthRecords(medplum);
    await screen.findByTestId("conditions-empty");
    const panel = await openTab(user, "immunizations");
    const row = await within(panel).findByTestId("immunizations-record");
    expect(row).toHaveTextContent(
      "Influenza vaccineOctober 6, 2025Dr. Mira SyntheticNot givenView record",
    );
    expect(
      within(row).getByTestId("immunizations-record-status").textContent,
    ).toBe("Not given");
    await user.click(
      within(row).getByRole("button", {
        name: "View record: Influenza vaccine",
      }),
    );

    const dialog = await screen.findByTestId("health-record-dialog");
    expect(within(dialog).getByTestId("health-record-status").textContent).toBe(
      "Not given",
    );
    expect(dialog).not.toHaveTextContent("Completed");
  });

  it("tags a dose the clinic marked subpotent as a subpotent dose, in the list and in its record, never as completed", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    await createImmunization(medplum, "Influenza vaccine", "2025-10-06", {
      isSubpotent: true,
    });

    renderHealthRecords(medplum);
    await screen.findByTestId("conditions-empty");
    const panel = await openTab(user, "immunizations");
    const row = await within(panel).findByTestId("immunizations-record");
    expect(row).toHaveTextContent(
      "Influenza vaccineOctober 6, 2025Dr. Mira SyntheticSubpotent doseView record",
    );
    expect(
      within(row).getByTestId("immunizations-record-status").textContent,
    ).toBe("Subpotent dose");
    await user.click(
      within(row).getByRole("button", {
        name: "View record: Influenza vaccine",
      }),
    );

    const dialog = await screen.findByTestId("health-record-dialog");
    expect(within(dialog).getByTestId("health-record-status").textContent).toBe(
      "Subpotent dose",
    );
    expect(dialog).not.toHaveTextContent("Completed");
  });

  it("says in a vaccine's record why it was not given, under its status, and not in the list", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    await createImmunization(medplum, "Influenza vaccine", "2025-10-06", {
      status: IMMUNIZATION_STATUS.NOT_DONE,
      statusReason: { text: "Patient objection" },
      note: [{ text: "Offered at the clinic's flu day." }],
    });

    renderHealthRecords(medplum, "/health-records?tab=immunizations");
    const panel = screen.getByTestId("immunizations-panel");
    const row = await within(panel).findByTestId("immunizations-record");
    expect(row).toHaveTextContent(
      "Influenza vaccineOctober 6, 2025Dr. Mira SyntheticNot givenView record",
    );
    await user.click(within(row).getByTestId("immunizations-record-view"));

    const dialog = await screen.findByTestId("health-record-dialog");
    expect(within(dialog).getByTestId("health-record-status").textContent).toBe(
      "Not given",
    );
    expect(listStatusReasons(dialog)).toEqual(["Reason: Patient objection"]);
    expect(listNoteTexts(dialog)).toEqual(["Offered at the clinic's flu day."]);
    expect(dialog).toHaveTextContent(
      "Not givenReason: Patient objectionOffered at the clinic's flu day.Patient",
    );
  });

  it("lists in a dose's record each reason it is subpotent, under its status, in the clinic's order, and not in the list", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    await createImmunization(medplum, "Influenza vaccine", "2025-10-06", {
      isSubpotent: true,
      subpotentReason: [
        { text: "Partial dose" },
        {
          coding: [
            {
              system: CODE_SYSTEM.IMMUNIZATION_SUBPOTENT_REASON,
              ...IMMUNIZATION_SUBPOTENT_REASON.MANUFACTURER_RECALL,
            },
          ],
        },
      ],
      note: [{ text: "Offered at the clinic's flu day." }],
    });

    renderHealthRecords(medplum, "/health-records?tab=immunizations");
    const panel = screen.getByTestId("immunizations-panel");
    const row = await within(panel).findByTestId("immunizations-record");
    expect(row).toHaveTextContent(
      "Influenza vaccineOctober 6, 2025Dr. Mira SyntheticSubpotent doseView record",
    );
    await user.click(within(row).getByTestId("immunizations-record-view"));

    const dialog = await screen.findByTestId("health-record-dialog");
    expect(within(dialog).getByTestId("health-record-status").textContent).toBe(
      "Subpotent dose",
    );
    expect(listStatusReasons(dialog)).toEqual([
      "Reason: Partial dose",
      "Reason: Manufacturer Recall",
    ]);
    expect(listNoteTexts(dialog)).toEqual(["Offered at the clinic's flu day."]);
    expect(dialog).toHaveTextContent(
      "Subpotent doseReason: Partial doseReason: Manufacturer RecallOffered at the clinic's flu day.Patient",
    );
  });

  it.each<[string, Partial<Immunization>, string]>([
    [
      "a vaccine not given with no reason",
      { status: IMMUNIZATION_STATUS.NOT_DONE },
      "Not given",
    ],
    [
      "a subpotent dose with no reason",
      { isSubpotent: true },
      "Subpotent dose",
    ],
    ["a vaccine given", {}, "Completed"],
  ])("shows no reason in the record of %s", async (_, overrides, status) => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    await createImmunization(
      medplum,
      "Influenza vaccine",
      "2025-10-06",
      overrides,
    );

    renderHealthRecords(medplum, "/health-records?tab=immunizations");
    const panel = screen.getByTestId("immunizations-panel");
    const row = await within(panel).findByTestId("immunizations-record");
    await user.click(within(row).getByTestId("immunizations-record-view"));

    const dialog = await screen.findByTestId("health-record-dialog");
    expect(within(dialog).getByTestId("health-record-status").textContent).toBe(
      status,
    );
    expect(listStatusReasons(dialog)).toEqual([]);
    expect(dialog).toHaveTextContent(`${status}Patient`);
  });

  it("dates an immunization whose date is written as text when the text is a date", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    await createImmunization(medplum, "Childhood measles vaccine", undefined, {
      occurrenceString: "2019-05",
    });

    renderHealthRecords(medplum);
    await screen.findByTestId("conditions-empty");
    const panel = await openTab(user, "immunizations");

    expect(
      await within(panel).findByTestId("immunizations-record"),
    ).toHaveTextContent(
      "Childhood measles vaccineMay 2019Dr. Mira SyntheticCompletedView record",
    );
  });

  it("lists immunizations with no date after the dated ones", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    answerAsServer(medplum);
    await createImmunization(medplum, "Tetanus vaccine", "2023-04-11");
    await createImmunization(medplum, "Childhood measles vaccine", undefined, {
      occurrenceString: "Spring 2019",
    });
    await createImmunization(medplum, "Influenza vaccine", "2025-10-06");

    renderHealthRecords(medplum);
    await screen.findByTestId("conditions-empty");
    const panel = await openTab(user, "immunizations");

    expect(
      listRecordTitles(
        await within(panel).findByTestId("immunizations-list"),
        "immunizations",
      ),
    ).toEqual([
      "Influenza vaccine",
      "Tetanus vaccine",
      "Childhood measles vaccine",
    ]);
  });

  it("shows only the signed-in patient's immunizations", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    const otherPatient = await medplum.createResource<Patient>({
      resourceType: RESOURCE_TYPE.PATIENT,
      name: [{ given: ["Harper"], family: "Synthetic" }],
    });
    await createImmunization(
      medplum,
      "Another patient's vaccine",
      "2025-10-07",
      { patient: createReference(otherPatient) },
    );
    await createImmunization(medplum, "Influenza vaccine", "2025-10-06");

    renderHealthRecords(medplum);
    await screen.findByTestId("conditions-empty");
    const panel = await openTab(user, "immunizations");

    expect(
      listRecordTitles(
        await within(panel).findByTestId("immunizations-list"),
        "immunizations",
      ),
    ).toEqual(["Influenza vaccine"]);
  });

  it("opens an immunization in a dialog with its status, the clinic's notes in order, the clinic, the day and who gave it", async () => {
    receiveRecordsAt(RECEIVED_AT);
    showDatesInChicago();
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    await createRecordSources(medplum, [pineFamilyClinic]);
    includeListedOrganizations(medplum);
    await createImmunization(medplum, "Influenza vaccine", "2025-10-06", {
      meta: { source: pineFamilyClinic.address },
      performer: [givenByPine],
      note: [
        { text: "One historical influenza dose is recorded." },
        { text: "Taken from a written record." },
      ],
    });

    renderHealthRecords(medplum, "/health-records?tab=immunizations");
    const panel = screen.getByTestId("immunizations-panel");
    await waitFor(() =>
      expect(
        within(panel).getByTestId("immunizations-record"),
      ).toHaveTextContent(pineFamilyClinic.name),
    );
    await user.click(
      within(panel).getByRole("button", {
        name: "View record: Influenza vaccine",
      }),
    );

    const dialog = await screen.findByTestId("health-record-dialog");
    expect(dialog).toHaveAccessibleName("Influenza vaccine");
    expect(within(dialog).getByTestId("health-record-status").textContent).toBe(
      "Completed",
    );
    expect(listNoteTexts(dialog)).toEqual([
      "One historical influenza dose is recorded.",
      "Taken from a written record.",
    ]);
    expect(
      within(dialog).getByTestId("health-record-details"),
    ).toHaveTextContent(
      "PatientHomer SimpsonSourcePine Synthetic Family ClinicDateOctober 6, 2025ReceivedOctober 28, 2026 · 4:10 PM Central TimeAuthorImmunization service",
    );
  });

  it("lists only the chosen source's immunizations", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    const pine = await createClinic(medplum, pineFamilyClinic);
    const oak = await createClinic(medplum, oakDermatology);
    await listClinics(medplum, [pine, oak]);
    await createImmunization(medplum, "Influenza vaccine", "2025-10-06", {
      meta: { source: pineFamilyClinic.address },
    });
    await createImmunization(medplum, "Tetanus vaccine", "2023-04-11", {
      meta: { source: oakDermatology.address },
    });
    const search = answerAsServer(medplum);
    renderHealthRecords(medplum, "/health-records?tab=immunizations");
    const panel = screen.getByTestId("immunizations-panel");
    await within(panel).findByTestId("immunizations-list");

    await chooseRecordSource(user, pineFamilyClinic.name);

    await waitFor(() =>
      expect(listRecordTitles(panel, "immunizations")).toEqual([
        "Influenza vaccine",
      ]),
    );

    await chooseRecordSource(user, oakDermatology.name);

    await waitFor(() =>
      expect(listRecordTitles(panel, "immunizations")).toEqual([
        "Tetanus vaccine",
      ]),
    );
    expect(
      listFilterValues(
        medplum,
        search,
        RESOURCE_TYPE.IMMUNIZATION,
        isSourceFilter,
      ).filter((value) => value !== undefined),
    ).toEqual(
      expect.arrayContaining([
        escapeSearchValue(pineFamilyClinic.address),
        escapeSearchValue(oakDermatology.address),
      ]),
    );
  });

  it("finds an immunization by any part of the vaccine's name or of a coding's display, ignoring case", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    await createImmunization(medplum, "Influenza vaccine", "2025-10-06");
    await createImmunization(medplum, "Tetanus vaccine", "2023-04-11");
    await createImmunization(medplum, "Coded only", "2024-10-01", {
      vaccineCode: {
        coding: [{ code: "88", display: "influenza, unspecified formulation" }],
      },
    });
    const search = answerAsServer(medplum);
    renderHealthRecords(medplum, "/health-records?tab=immunizations");
    const panel = screen.getByTestId("immunizations-panel");
    await within(panel).findByTestId("immunizations-list");

    await searchRecords(user, "INFLU");

    await waitFor(() =>
      expect(listRecordTitles(panel, "immunizations")).toEqual([
        "Influenza vaccine",
        "influenza, unspecified formulation",
      ]),
    );
    expect(
      listFilterValues(
        medplum,
        search,
        RESOURCE_TYPE.IMMUNIZATION,
        isVaccineCodeTextFilter,
      ).filter((value) => value !== undefined),
    ).toEqual(["INFLU", "INFLU"]);
    expect(
      listFilterValues(
        medplum,
        search,
        RESOURCE_TYPE.IMMUNIZATION,
        isTextFilter,
      ).filter((value) => value !== undefined),
    ).toEqual([]);
  });

  it("keeps the chosen source and search when the patient asks for more immunizations", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    const pine = await createClinic(medplum, pineFamilyClinic);
    const oak = await createClinic(medplum, oakDermatology);
    await listClinics(medplum, [pine, oak]);
    const immunizationCount = constant.SEARCH_PAGE_SIZE + 1;
    for (let index = 0; index < immunizationCount; index += 1) {
      await createImmunization(
        medplum,
        `Influenza vaccine ${index + 1}`,
        new Date(Date.UTC(2020, 0, 1 + index)).toISOString().slice(0, 10),
        { meta: { source: pineFamilyClinic.address } },
      );
    }
    await createImmunization(medplum, "Tetanus vaccine", "2026-10-20", {
      meta: { source: pineFamilyClinic.address },
    });
    await createImmunization(
      medplum,
      "Influenza vaccine at the dermatologist",
      "2026-10-21",
      { meta: { source: oakDermatology.address } },
    );
    const search = answerAsServer(medplum);
    renderHealthRecords(
      medplum,
      `/health-records?tab=immunizations&source=${pine.id}&search=influ`,
    );
    const panel = screen.getByTestId("immunizations-panel");
    await waitFor(() =>
      expect(within(panel).getAllByTestId("immunizations-record")).toHaveLength(
        constant.SEARCH_PAGE_SIZE,
      ),
    );

    await user.click(within(panel).getByTestId("immunizations-more"));

    await waitFor(() =>
      expect(within(panel).getAllByTestId("immunizations-record")).toHaveLength(
        immunizationCount,
      ),
    );
    expect(listRecordTitles(panel, "immunizations")).not.toEqual(
      expect.arrayContaining(["Tetanus vaccine"]),
    );
    expect(listRecordTitles(panel, "immunizations")).not.toEqual(
      expect.arrayContaining(["Influenza vaccine at the dermatologist"]),
    );
    const nextPageRequest = readSearchRequest(
      medplum,
      RESOURCE_TYPE.IMMUNIZATION,
      search.mock.calls.filter(
        ([resourceType]) => resourceType === RESOURCE_TYPE.IMMUNIZATION,
      )[1][1] as string,
    );
    expect(nextPageRequest.offset).toBe(constant.SEARCH_PAGE_SIZE);
    expect(nextPageRequest.filters).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          code: SEARCH_PARAMETER.SOURCE,
          value: pineFamilyClinic.address,
        }),
        expect.objectContaining({
          code: SEARCH_PARAMETER.VACCINE_CODE,
          operator: Operator.TEXT,
          value: "influ",
        }),
      ]),
    );
  });

  it("shows the newest page of immunizations first, and the older ones when the patient asks for more", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    const immunizationCount = constant.SEARCH_PAGE_SIZE + 1;
    for (let index = 0; index < immunizationCount; index += 1) {
      await createImmunization(
        medplum,
        `Vaccine ${index + 1}`,
        new Date(Date.UTC(2020, 0, 1 + index)).toISOString().slice(0, 10),
      );
    }

    renderHealthRecords(medplum, "/health-records?tab=immunizations");
    const list = await screen.findByTestId("immunizations-list");
    expect(within(list).getAllByTestId("immunizations-record")).toHaveLength(
      constant.SEARCH_PAGE_SIZE,
    );
    await user.click(screen.getByTestId("immunizations-more"));

    await waitFor(() =>
      expect(within(list).getAllByTestId("immunizations-record")).toHaveLength(
        immunizationCount,
      ),
    );
    expect(listRecordTitles(list, "immunizations").at(-1)).toBe("Vaccine 1");
    await expectFocusOnRecord("immunizations");
  });

  it("keeps the immunizations already listed when the next page cannot be read, and reads that page when the patient tries again", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    const immunizationCount = constant.SEARCH_PAGE_SIZE + 1;
    for (let index = 0; index < immunizationCount; index += 1) {
      await createImmunization(
        medplum,
        `Vaccine ${index + 1}`,
        new Date(Date.UTC(2020, 0, 1 + index)).toISOString().slice(0, 10),
      );
    }
    let isImmunizationReachable = true;
    failSearches(
      medplum,
      (resourceType) =>
        resourceType === RESOURCE_TYPE.IMMUNIZATION && !isImmunizationReachable,
    );

    renderHealthRecords(medplum, "/health-records?tab=immunizations");
    const list = await screen.findByTestId("immunizations-list");
    isImmunizationReachable = false;
    await user.click(screen.getByTestId("immunizations-more"));

    const error = await screen.findByTestId("health-records-error");
    expect(within(list).getAllByTestId("immunizations-record")).toHaveLength(
      constant.SEARCH_PAGE_SIZE,
    );
    expect(
      screen.queryByTestId("immunizations-unavailable"),
    ).not.toBeInTheDocument();
    isImmunizationReachable = true;
    await user.click(within(error).getByRole("button"));

    await waitFor(() =>
      expect(within(list).getAllByTestId("immunizations-record")).toHaveLength(
        immunizationCount,
      ),
    );
    expect(
      screen.queryByTestId("health-records-error"),
    ).not.toBeInTheDocument();
  });

  it("shows an error and marks Immunizations when they could not be read, keeping the others, and lists them once the patient tries again", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    await createCondition(medplum, "Eczema", "2026-10-20");
    await createImmunization(medplum, "Influenza vaccine", "2025-10-06");
    let isImmunizationReachable = false;
    failSearches(
      medplum,
      (resourceType) =>
        resourceType === RESOURCE_TYPE.IMMUNIZATION && !isImmunizationReachable,
    );

    renderHealthRecords(medplum);
    await screen.findByTestId("conditions-list");
    const panel = await openTab(user, "immunizations");

    const error = await screen.findByTestId("health-records-error");
    expect(error).toHaveTextContent(constant.DEFAULT_ERROR_MESSAGE);
    expect(
      within(panel).getByTestId("immunizations-unavailable"),
    ).toHaveTextContent("Could not load");
    const conditions = await openTab(user, "conditions");
    expect(
      listRecordTitles(
        within(conditions).getByTestId("conditions-list"),
        "conditions",
      ),
    ).toEqual(["Eczema"]);

    isImmunizationReachable = true;
    await openTab(user, "immunizations");
    await user.click(
      within(screen.getByTestId("health-records-error")).getByRole("button"),
    );

    expect(
      listRecordTitles(
        await within(panel).findByTestId("immunizations-list"),
        "immunizations",
      ),
    ).toEqual(["Influenza vaccine"]);
    expect(
      screen.queryByTestId("health-records-error"),
    ).not.toBeInTheDocument();
  });
});

describe("Health records, family history", () => {
  const { key: familyHistoryKey } = HEALTH_RECORDS_TAB.FAMILY_HISTORY;
  const familyHistoryPath = `${routes.HEALTH_RECORDS}?${ROUTE_SEARCH_PARAMETER.TAB}=${familyHistoryKey}`;
  const typeTwoDiabetes: FamilyMemberHistoryCondition = {
    code: { text: "Type 2 diabetes" },
    onsetAge: {
      value: 52,
      unit: "years",
      system: CODE_SYSTEM.UNIFIED_CODE_FOR_UNITS_OF_MEASURE,
      code: TIMING_PERIOD_UNIT.YEAR,
    },
  };

  const createMoreRelativesThanOnePage = async (medplum: MockClient) => {
    const relativeCount = constant.SEARCH_PAGE_SIZE + 1;
    for (let index = 0; index < relativeCount; index += 1) {
      await createFamilyMemberHistory(
        medplum,
        `Cousin ${index + 1}`,
        new Date(Date.UTC(2020, 0, 1 + index)).toISOString().slice(0, 10),
      );
    }
    return relativeCount;
  };

  const listConditionLines = (panel: HTMLElement) =>
    within(panel)
      .getAllByTestId(`${familyHistoryKey}-record`)
      .map((row) =>
        within(row)
          .queryAllByTestId(`${familyHistoryKey}-record-condition`)
          .map(({ textContent }) => textContent),
      );

  const openFirstRelative = async (panel: HTMLElement) => {
    await userEvent
      .setup()
      .click(
        (
          await within(panel).findAllByTestId(`${familyHistoryKey}-record-view`)
        )[0],
      );
    return screen.findByTestId("health-record-dialog");
  };

  it("lists each relative newest first, with their conditions, when each started, the clinic, the day and the status", async () => {
    const medplum = new MockClient({ profile: HomerSimpson });
    await createRecordSources(medplum, [pineFamilyClinic]);
    includeListedOrganizations(medplum);
    const fromPine = { meta: { source: pineFamilyClinic.address } };
    await createFamilyMemberHistory(medplum, "Brother", "2024-05-02", {
      ...fromPine,
      status: FAMILY_MEMBER_HISTORY_STATUS.HEALTH_UNKNOWN,
    });
    await createFamilyMemberHistory(medplum, "Mother", "2026-09-14", {
      ...fromPine,
      condition: [
        typeTwoDiabetes,
        {
          code: { text: "Breast cancer" },
          onsetRange: { low: { value: 60 }, high: { value: 65 } },
        },
        {
          code: { text: "Asthma" },
          onsetPeriod: { start: "1985", end: "1987" },
        },
        { code: { text: "Migraine" }, onsetString: "as a teenager" },
        { code: { text: "High cholesterol" } },
      ],
    });
    await createFamilyMemberHistory(medplum, "Father", "2025-02-03", {
      ...fromPine,
      status: FAMILY_MEMBER_HISTORY_STATUS.PARTIAL,
      condition: [typeTwoDiabetes],
    });

    renderHealthRecords(medplum, familyHistoryPath);
    const panel = screen.getByTestId(`${familyHistoryKey}-panel`);

    await waitFor(() =>
      expect(listRecordTexts(panel, familyHistoryKey)).toEqual([
        "MotherType 2 diabetes · Started at age 52Breast cancer · Started between age 60 and age 65Asthma · Started between 1985 and 1987Migraine · Started: as a teenagerHigh cholesterolPine Synthetic Family Clinic · September 14, 2026RecordedView record",
        "FatherType 2 diabetes · Started at age 52Pine Synthetic Family Clinic · February 3, 2025Partly recordedView record",
        "BrotherNo conditions recordedPine Synthetic Family Clinic · May 2, 2024Health unknownView record",
      ]),
    );
    expect(listConditionLines(panel)).toEqual([
      [
        "Type 2 diabetes · Started at age 52",
        "Breast cancer · Started between age 60 and age 65",
        "Asthma · Started between 1985 and 1987",
        "Migraine · Started: as a teenager",
        "High cholesterol",
      ],
      ["Type 2 diabetes · Started at age 52"],
      [],
    ]);
    const conditions = within(panel).getAllByTestId(
      `${familyHistoryKey}-record-conditions`,
    );
    expect(conditions[0]).toHaveRole("list");
    expect(
      within(conditions[0]).getAllByTestId(
        `${familyHistoryKey}-record-condition`,
      )[0],
    ).toHaveRole("listitem");
    expect(
      within(panel).getAllByTestId(`${familyHistoryKey}-record-no-conditions`),
    ).toHaveLength(1);
  });

  it("asks Medplum for the patient's own family history, newest first, leaving out what was entered in error", async () => {
    const medplum = new MockClient({ profile: HomerSimpson });
    const search = vi.spyOn(medplum, "search");

    renderHealthRecords(medplum, familyHistoryPath);
    await screen.findByTestId(`${familyHistoryKey}-empty`);

    const [resourceType, query] =
      search.mock.calls.find(
        ([searchedResourceType]) =>
          searchedResourceType === RESOURCE_TYPE.FAMILY_MEMBER_HISTORY,
      ) ?? [];
    const { filters, sortRules } = parseSearchRequest(
      `${resourceType}${String(query)}`,
    );
    expect(filters).toEqual(
      expect.arrayContaining([
        {
          code: SEARCH_PARAMETER.PATIENT,
          operator: Operator.EQUALS,
          value: getReferenceString(HomerSimpson),
        },
        {
          code: SEARCH_PARAMETER.STATUS,
          operator: Operator.NOT,
          value: FAMILY_MEMBER_HISTORY_STATUS.ENTERED_IN_ERROR,
        },
      ]),
    );
    expect(sortRules).toEqual([
      { code: SEARCH_PARAMETER.DATE, descending: true },
    ]);
  });

  it("leaves out a relative entered in error and another patient's, and lists those with no date last", async () => {
    const medplum = new MockClient({ profile: HomerSimpson });
    const otherPatient = await medplum.createResource<Patient>({
      resourceType: RESOURCE_TYPE.PATIENT,
      name: [{ given: ["Harper"], family: "Synthetic" }],
    });
    await createFamilyMemberHistory(medplum, "Undated aunt", undefined);
    await createFamilyMemberHistory(medplum, "Sister", "2019");
    await createFamilyMemberHistory(medplum, "Mother", "2026-09-14");
    await createFamilyMemberHistory(medplum, "Mistaken uncle", "2026-09-15", {
      status: FAMILY_MEMBER_HISTORY_STATUS.ENTERED_IN_ERROR,
    });
    await createFamilyMemberHistory(medplum, "Harper's father", "2026-09-16", {
      patient: createReference(otherPatient),
    });
    answerAsServer(medplum);

    renderHealthRecords(medplum, familyHistoryPath);
    const list = await screen.findByTestId(`${familyHistoryKey}-list`);

    expect(listRecordTitles(list, familyHistoryKey)).toEqual([
      "Mother",
      "Sister",
      "Undated aunt",
    ]);
  });

  it("opens a relative in a dialog with each condition's details and notes, the clinic's own note, the relative's name and age at death, the clinic and the day", async () => {
    receiveRecordsAt(RECEIVED_AT);
    showDatesInChicago();
    const medplum = new MockClient({ profile: HomerSimpson });
    await createRecordSources(medplum, [pineFamilyClinic]);
    includeListedOrganizations(medplum);
    await createFamilyMemberHistory(medplum, "Aunt", "2026-09-14", {
      meta: { source: pineFamilyClinic.address },
      name: "Aunt Robin",
      deceasedAge: { ...typeTwoDiabetes.onsetAge, value: 71 },
      note: [{ text: "Told by the patient." }],
      condition: [
        {
          ...typeTwoDiabetes,
          outcome: { text: "Kidney failure" },
          contributedToDeath: true,
          note: [{ text: "Treated with insulin." }],
        },
        { code: { text: "Migraine" } },
      ],
    });

    renderHealthRecords(medplum, familyHistoryPath);
    const panel = screen.getByTestId(`${familyHistoryKey}-panel`);
    await waitFor(() =>
      expect(
        within(panel).getByTestId(`${familyHistoryKey}-record`),
      ).toHaveTextContent(pineFamilyClinic.name),
    );
    expect(panel).not.toHaveTextContent("Robin");
    const dialog = await openFirstRelative(panel);

    expect(dialog).toHaveAccessibleName("Aunt");
    const conditions = within(dialog).getByTestId(
      "health-record-relative-conditions",
    );
    expect(conditions).toHaveRole("region");
    expect(conditions).toHaveAccessibleName("Conditions");
    const [diabetes, migraine] = within(conditions).getAllByTestId(
      "health-record-relative-condition",
    );
    expect(
      within(diabetes).getByTestId("health-record-relative-condition-name")
        .textContent,
    ).toBe("Type 2 diabetes");
    expect(
      within(diabetes).getByTestId("health-record-relative-condition-details")
        .textContent,
    ).toBe(
      "Started at age 52 · Outcome: Kidney failure · Contributed to their death",
    );
    expect(listNoteTexts(diabetes)).toEqual(["Treated with insulin."]);
    expect(migraine.textContent).toBe("Migraine");
    expect(listNoteTexts(dialog)).toEqual([
      "Told by the patient.",
      "Treated with insulin.",
    ]);
    expect(
      within(dialog).getByTestId("health-record-details").textContent,
    ).toBe(
      "PatientHomer SimpsonRelative's nameAunt RobinDeceasedAt age 71SourcePine Synthetic Family ClinicDateSeptember 14, 2026ReceivedOctober 28, 2026 · 4:10 PM Central Time",
    );
  });

  it("says in a relative's record that no condition is recorded, and why their history is missing", async () => {
    const medplum = new MockClient({ profile: HomerSimpson });
    await createFamilyMemberHistory(medplum, "Father", "2026-09-14", {
      status: FAMILY_MEMBER_HISTORY_STATUS.HEALTH_UNKNOWN,
      dataAbsentReason: { text: "Subject Unknown" },
    });

    renderHealthRecords(medplum, familyHistoryPath);
    const dialog = await openFirstRelative(
      screen.getByTestId(`${familyHistoryKey}-panel`),
    );

    expect(within(dialog).getByTestId("health-record-status").textContent).toBe(
      "Health unknown",
    );
    expect(listStatusReasons(dialog)).toEqual(["Reason: Subject Unknown"]);
    expect(
      within(dialog).getByTestId("health-record-no-relative-conditions")
        .textContent,
    ).toBe("No conditions recorded");
    expect(
      within(dialog).queryByTestId("health-record-relative-conditions"),
    ).not.toBeInTheDocument();
  });

  it("says nothing about a relative's conditions in the record of another kind", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    await createCondition(medplum, "Eczema", "2026-10-20");

    renderHealthRecords(medplum);
    const list = await screen.findByTestId(
      `${HEALTH_RECORDS_TAB.CONDITIONS.key}-list`,
    );
    expect(
      within(list).queryByTestId(
        `${HEALTH_RECORDS_TAB.CONDITIONS.key}-record-no-conditions`,
      ),
    ).not.toBeInTheDocument();
    await user.click(
      within(list).getByTestId(
        `${HEALTH_RECORDS_TAB.CONDITIONS.key}-record-view`,
      ),
    );

    const dialog = await screen.findByTestId("health-record-dialog");
    expect(
      within(dialog).queryByTestId("health-record-no-relative-conditions"),
    ).not.toBeInTheDocument();
  });

  it("lists only the chosen source's family history, at the source's address", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    const pine = await createClinic(medplum, pineFamilyClinic);
    const oak = await createClinic(medplum, oakDermatology);
    await listClinics(medplum, [pine, oak]);
    await createFamilyMemberHistory(medplum, "Mother", "2026-09-14", {
      meta: { source: pineFamilyClinic.address },
    });
    await createFamilyMemberHistory(medplum, "Father", "2026-09-15", {
      meta: { source: oakDermatology.address },
    });
    const search = answerAsServer(medplum);
    renderHealthRecords(medplum, familyHistoryPath);
    const panel = screen.getByTestId(`${familyHistoryKey}-panel`);
    await within(panel).findByTestId(`${familyHistoryKey}-list`);

    await chooseRecordSource(user, pineFamilyClinic.name);

    await waitFor(() =>
      expect(listRecordTitles(panel, familyHistoryKey)).toEqual(["Mother"]),
    );

    await chooseRecordSource(user, oakDermatology.name);

    await waitFor(() =>
      expect(listRecordTitles(panel, familyHistoryKey)).toEqual(["Father"]),
    );
    expect(
      listFilterValues(
        medplum,
        search,
        RESOURCE_TYPE.FAMILY_MEMBER_HISTORY,
        isSourceFilter,
      ).filter((value) => value !== undefined),
    ).toEqual(
      expect.arrayContaining([
        escapeSearchValue(pineFamilyClinic.address),
        escapeSearchValue(oakDermatology.address),
      ]),
    );
  });

  it("finds a relative by any part of the relationship or of any of their conditions, ignoring case", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    await createFamilyMemberHistory(medplum, "Mother", "2026-09-14", {
      condition: [{ code: { text: "Asthma" } }, typeTwoDiabetes],
    });
    await createFamilyMemberHistory(medplum, "Coded only", "2026-09-13", {
      relationship: {
        coding: [RELATIVE.GRANDMOTHER],
      },
    });
    await createFamilyMemberHistory(medplum, "Father", "2026-09-12");
    answerAsServer(medplum);
    renderHealthRecords(medplum, familyHistoryPath);
    const panel = screen.getByTestId(`${familyHistoryKey}-panel`);
    await within(panel).findByTestId(`${familyHistoryKey}-list`);

    for (const [text, titles] of [
      ["MOTHER", ["Mother", "Grandmother"]],
      ["diab", ["Mother"]],
    ] as const) {
      await searchRecords(user, text);

      await waitFor(() =>
        expect(listRecordTitles(panel, familyHistoryKey)).toEqual(titles),
      );
    }
  });

  it("shows the newest page of family history first, keeps it when the next page cannot be read, and adds that page once the patient tries again", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    const relativeCount = await createMoreRelativesThanOnePage(medplum);
    let isReachable = true;
    failSearches(
      medplum,
      (resourceType) =>
        resourceType === RESOURCE_TYPE.FAMILY_MEMBER_HISTORY && !isReachable,
    );

    renderHealthRecords(medplum, familyHistoryPath);
    const list = await screen.findByTestId(`${familyHistoryKey}-list`);
    const firstTitles = listRecordTitles(list, familyHistoryKey);
    expect(firstTitles).toHaveLength(constant.SEARCH_PAGE_SIZE);
    expect(firstTitles[0]).toBe(`Cousin ${relativeCount}`);
    isReachable = false;
    await user.click(screen.getByTestId(`${familyHistoryKey}-more`));

    expect(
      await screen.findByTestId("health-records-error"),
    ).toBeInTheDocument();
    expect(listRecordTitles(list, familyHistoryKey)).toEqual(firstTitles);
    isReachable = true;
    await user.click(
      within(screen.getByTestId("health-records-error-retry")).getByRole(
        "button",
      ),
    );

    await waitFor(() =>
      expect(listRecordTitles(list, familyHistoryKey)).toEqual([
        ...firstTitles,
        "Cousin 1",
      ]),
    );
    expect(
      screen.queryByTestId(`${familyHistoryKey}-more`),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("health-records-error"),
    ).not.toBeInTheDocument();
    await waitFor(() =>
      expect(screen.getByTestId("health-records-title")).toHaveFocus(),
    );
  });

  it("shows an error and marks Family history when it could not be read, and lists it once the patient tries again", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    await createFamilyMemberHistory(medplum, "Mother", "2026-09-14");
    let isReachable = false;
    failSearches(
      medplum,
      (resourceType) =>
        resourceType === RESOURCE_TYPE.FAMILY_MEMBER_HISTORY && !isReachable,
    );

    renderHealthRecords(medplum, familyHistoryPath);
    const panel = screen.getByTestId(`${familyHistoryKey}-panel`);

    expect(await screen.findByTestId("health-records-error")).toHaveTextContent(
      constant.DEFAULT_ERROR_MESSAGE,
    );
    expect(
      within(panel).getByTestId(`${familyHistoryKey}-unavailable`),
    ).toHaveTextContent("Could not load");
    isReachable = true;
    await user.click(
      within(screen.getByTestId("health-records-error-retry")).getByRole(
        "button",
      ),
    );

    expect(
      listRecordTitles(
        await within(panel).findByTestId(`${familyHistoryKey}-list`),
        familyHistoryKey,
      ),
    ).toEqual(["Mother"]);
    expect(
      screen.queryByTestId("health-records-error"),
    ).not.toBeInTheDocument();
  });
});

describe("Health records, devices", () => {
  const { key: devicesKey } = HEALTH_RECORDS_TAB.DEVICES;
  const devicesPath = `${routes.HEALTH_RECORDS}?${ROUTE_SEARCH_PARAMETER.TAB}=${devicesKey}`;
  const pacemakerIdentifier = "(01)09506000134352(10)SAMPLE42(21)1001";

  const createMoreDevicesThanOnePage = async (medplum: MockClient) => {
    const deviceNames = Array.from(
      { length: constant.SEARCH_PAGE_SIZE + 1 },
      (_, index) => `Sensor ${String(index + 1).padStart(3, "0")}`,
    );
    for (const deviceName of deviceNames.toReversed()) {
      await createDevice(medplum, deviceName);
    }
    return deviceNames;
  };

  const answerDevicePages = (
    medplum: MockClient,
    isPageReachable: (offset: number) => boolean = () => true,
  ) =>
    interceptSearches(medplum, async (search, resourceType, query) => {
      if (resourceType !== RESOURCE_TYPE.DEVICE) {
        return search();
      }
      const searchRequest = readSearchRequest(medplum, resourceType, query);
      const { count = 0, offset = 0 } = searchRequest;
      if (!isPageReachable(offset)) {
        throw networkFailure();
      }
      const devicePage = await search();
      const nextOffset = offset + count;
      const nextPage = medplum.fhirSearchUrl(
        resourceType,
        formatSearchQuery({ ...searchRequest, offset: nextOffset }),
      );
      return {
        ...devicePage,
        link:
          nextOffset < (devicePage.total ?? 0)
            ? [
                {
                  relation: BUNDLE_LINK_RELATION.NEXT,
                  url: nextPage.toString(),
                },
              ]
            : [],
      };
    });

  const openFirstDevice = async (panel: HTMLElement) => {
    await userEvent
      .setup()
      .click(
        (await within(panel).findAllByTestId(`${devicesKey}-record-view`))[0],
      );
    return screen.findByTestId("health-record-dialog");
  };

  it("lists each device by name, with its unique device identifier only where the clinic recorded one, the clinic and the status", async () => {
    const medplum = new MockClient({ profile: HomerSimpson });
    await createRecordSources(medplum, [pineFamilyClinic]);
    includeListedOrganizations(medplum);
    const fromPine = { meta: { source: pineFamilyClinic.address } };
    await createDevice(medplum, "Walking frame", {
      ...fromPine,
      status: undefined,
    });
    await createDevice(medplum, "Cardiac pacemaker", {
      ...fromPine,
      udiCarrier: [{ carrierHRF: pacemakerIdentifier }],
    });
    await createDevice(medplum, "Insulin pump", {
      ...fromPine,
      status: DEVICE_STATUS.INACTIVE,
    });

    renderHealthRecords(medplum, devicesPath);
    const panel = screen.getByTestId(`${devicesKey}-panel`);

    await waitFor(() =>
      expect(listRecordTexts(panel, devicesKey)).toEqual([
        `Cardiac pacemakerUnique device identifier: ${pacemakerIdentifier}Pine Synthetic Family ClinicActiveView record`,
        "Insulin pumpPine Synthetic Family ClinicInactiveView record",
        "Walking framePine Synthetic Family ClinicView record",
      ]),
    );
    expect(
      within(panel).getAllByTestId(`${devicesKey}-record-device-detail`),
    ).toHaveLength(1);
  });

  it("asks Medplum for the patient's own devices, leaving out what was entered in error, in an order that keeps its pages apart", async () => {
    const medplum = new MockClient({ profile: HomerSimpson });
    const search = vi.spyOn(medplum, "search");

    renderHealthRecords(medplum, devicesPath);
    await screen.findByTestId(`${devicesKey}-empty`);

    const [[resourceType, query]] = search.mock.calls.filter(
      ([searchedResourceType]) => searchedResourceType === RESOURCE_TYPE.DEVICE,
    );
    const { filters, sortRules } = readSearchRequest(
      medplum,
      resourceType,
      query,
    );
    expect(filters).toEqual([
      {
        code: SEARCH_PARAMETER.PATIENT,
        operator: Operator.EQUALS,
        value: getReferenceString(HomerSimpson),
      },
      {
        code: SEARCH_PARAMETER.STATUS,
        operator: Operator.NOT,
        value: DEVICE_STATUS.ENTERED_IN_ERROR,
      },
    ]);
    expect(sortRules?.map(({ code }) => code)).toEqual([SEARCH_PARAMETER.ID]);
  });

  it("leaves out a device entered in error, another patient's, and one that names no patient, and keeps one with no status", async () => {
    const medplum = new MockClient({ profile: HomerSimpson });
    const otherPatient = await medplum.createResource<Patient>({
      resourceType: RESOURCE_TYPE.PATIENT,
      name: [{ given: ["Harper"], family: "Synthetic" }],
    });
    await createDevice(medplum, "Hearing aid", { status: undefined });
    await createDevice(medplum, "Knee implant", {
      status: DEVICE_STATUS.UNKNOWN,
    });
    await createDevice(medplum, "Mistaken pacemaker", {
      status: DEVICE_STATUS.ENTERED_IN_ERROR,
    });
    await createDevice(medplum, "Harper's insulin pump", {
      patient: createReference(otherPatient),
    });
    await createDevice(medplum, "Clinic's scanner", { patient: undefined });
    answerAsServer(medplum);

    renderHealthRecords(medplum, devicesPath);
    const list = await screen.findByTestId(`${devicesKey}-list`);

    expect(listRecordTitles(list, devicesKey)).toEqual([
      "Hearing aid",
      "Knee implant",
    ]);
  });

  it("orders devices by the name each row shows, whichever of its names was recorded first", async () => {
    const medplum = new MockClient({ profile: HomerSimpson });
    await createDevice(medplum, "walking frame");
    await createDevice(medplum, "Cardiac pacemaker", {
      deviceName: [
        { name: "AAA-100", type: DEVICE_NAME_TYPE.MODEL_NAME },
        { name: "My pacemaker", type: DEVICE_NAME_TYPE.USER_FRIENDLY_NAME },
      ],
    });
    await createDevice(medplum, "Hearing aid");

    renderHealthRecords(medplum, devicesPath);
    const list = await screen.findByTestId(`${devicesKey}-list`);

    expect(listRecordTitles(list, devicesKey)).toEqual([
      "Hearing aid",
      "My pacemaker",
      "walking frame",
    ]);
  });

  it("opens a device in a dialog with its identifier, type, other names, safety, maker's numbers, the clinic's notes, the reasons for its status and the clinic, and no date", async () => {
    receiveRecordsAt(RECEIVED_AT);
    showDatesInChicago();
    const medplum = new MockClient({ profile: HomerSimpson });
    await createRecordSources(medplum, [pineFamilyClinic]);
    includeListedOrganizations(medplum);
    await createDevice(medplum, "Cardiac pacemaker", {
      meta: { source: pineFamilyClinic.address },
      status: DEVICE_STATUS.INACTIVE,
      statusReason: [{ text: "Battery replaced" }, { text: "Lead moved" }],
      udiCarrier: [{ carrierHRF: pacemakerIdentifier }],
      deviceName: [
        { name: "SDR-7", type: DEVICE_NAME_TYPE.MODEL_NAME },
        { name: "Sample Pacer", type: DEVICE_NAME_TYPE.USER_FRIENDLY_NAME },
      ],
      safety: [{ text: "MR Conditional" }],
      manufacturer: "Sample Cardiac Devices",
      modelNumber: "SDR7",
      lotNumber: "SAMPLE42",
      serialNumber: "1001",
      note: [{ text: "Left side of the chest." }],
    });

    renderHealthRecords(medplum, devicesPath);
    const panel = screen.getByTestId(`${devicesKey}-panel`);
    await waitFor(() =>
      expect(
        within(panel).getByTestId(`${devicesKey}-record`),
      ).toHaveTextContent(pineFamilyClinic.name),
    );
    const dialog = await openFirstDevice(panel);

    expect(dialog).toHaveAccessibleName("Sample Pacer");
    expect(within(dialog).getByTestId("health-record-status").textContent).toBe(
      "Inactive",
    );
    expect(listStatusReasons(dialog)).toEqual([
      "Reason: Battery replaced",
      "Reason: Lead moved",
    ]);
    expect(listNoteTexts(dialog)).toEqual(["Left side of the chest."]);
    expect(
      within(dialog).getByTestId("health-record-details").textContent,
    ).toBe(
      `PatientHomer SimpsonUnique device identifier${pacemakerIdentifier}TypeCardiac pacemakerOther namesSDR-7SafetyMR ConditionalManufacturerSample Cardiac DevicesModel numberSDR7Lot numberSAMPLE42Serial number1001SourcePine Synthetic Family ClinicReceivedOctober 28, 2026 · 4:10 PM Central Time`,
    );
  });

  it("shows no empty field in the record of a device with only a type", async () => {
    receiveRecordsAt(RECEIVED_AT);
    showDatesInChicago();
    const medplum = new MockClient({ profile: HomerSimpson });
    await createDevice(medplum, "Walking frame", { status: undefined });

    renderHealthRecords(medplum, devicesPath);
    const dialog = await openFirstDevice(
      screen.getByTestId(`${devicesKey}-panel`),
    );

    expect(
      within(dialog).queryByTestId("health-record-status"),
    ).not.toBeInTheDocument();
    expect(
      within(dialog).getByTestId("health-record-details").textContent,
    ).toBe(
      "PatientHomer SimpsonReceivedOctober 28, 2026 · 4:10 PM Central Time",
    );
  });

  it("writes an identifier in one piece, which a screen reader reads as one", async () => {
    const medplum = new MockClient({ profile: HomerSimpson });
    await createDevice(medplum, "Cardiac pacemaker", {
      udiCarrier: [{ carrierHRF: pacemakerIdentifier }],
    });

    renderHealthRecords(medplum, devicesPath);
    const row = await screen.findByTestId(`${devicesKey}-record-device-detail`);

    expect(Array.from(row.childNodes, ({ nodeValue }) => nodeValue)).toEqual([
      `Unique device identifier: ${pacemakerIdentifier}`,
    ]);
  });

  it("tells two devices of the same name apart on their rows and in their buttons' names", async () => {
    const medplum = new MockClient({ profile: HomerSimpson });
    await createDevice(medplum, "Hip implant", { serialNumber: "1001" });
    await createDevice(medplum, "Hip implant", { modelNumber: "HX-2" });
    await createDevice(medplum, "Insulin pump", { serialNumber: "1003" });

    renderHealthRecords(medplum, devicesPath);
    const list = await screen.findByTestId(`${devicesKey}-list`);

    expect(listRecordTexts(list, devicesKey).toSorted()).toEqual([
      "Hip implantModel number: HX-2ActiveView record",
      "Hip implantSerial number: 1001ActiveView record",
      "Insulin pumpActiveView record",
    ]);
    expect(
      within(list)
        .getAllByTestId(`${devicesKey}-record-view`)
        .map((button) => button.getAttribute("aria-label"))
        .toSorted(),
    ).toEqual([
      "View record: Hip implant · Model number HX-2",
      "View record: Hip implant · Serial number 1001",
      "View record: Insulin pump",
    ]);
  });

  it("lists only the chosen source's devices, at the source's address", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    const pine = await createClinic(medplum, pineFamilyClinic);
    const oak = await createClinic(medplum, oakDermatology);
    await listClinics(medplum, [pine, oak]);
    await createDevice(medplum, "Cardiac pacemaker", {
      meta: { source: pineFamilyClinic.address },
    });
    await createDevice(medplum, "Insulin pump", {
      meta: { source: oakDermatology.address },
    });
    const search = answerAsServer(medplum);
    renderHealthRecords(medplum, devicesPath);
    const panel = screen.getByTestId(`${devicesKey}-panel`);
    await within(panel).findByTestId(`${devicesKey}-list`);

    await chooseRecordSource(user, pineFamilyClinic.name);

    await waitFor(() =>
      expect(listRecordTitles(panel, devicesKey)).toEqual([
        "Cardiac pacemaker",
      ]),
    );

    await chooseRecordSource(user, oakDermatology.name);

    await waitFor(() =>
      expect(listRecordTitles(panel, devicesKey)).toEqual(["Insulin pump"]),
    );
    expect(
      listFilterValues(
        medplum,
        search,
        RESOURCE_TYPE.DEVICE,
        isSourceFilter,
      ).filter((value) => value !== undefined),
    ).toEqual(
      expect.arrayContaining([
        escapeSearchValue(pineFamilyClinic.address),
        escapeSearchValue(oakDermatology.address),
      ]),
    );
  });

  it("finds a device by any part of any of its names or of its type, ignoring case", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    await createDevice(medplum, "Cardiac pacemaker", {
      deviceName: [
        { name: "Sample Pacer", type: DEVICE_NAME_TYPE.USER_FRIENDLY_NAME },
        { name: "SDR-7", type: DEVICE_NAME_TYPE.MODEL_NAME },
      ],
    });
    await createDevice(medplum, "Insulin pump");
    answerAsServer(medplum);
    renderHealthRecords(medplum, devicesPath);
    const panel = screen.getByTestId(`${devicesKey}-panel`);
    await within(panel).findByTestId(`${devicesKey}-list`);

    for (const [text, title] of [
      ["sdr", "Sample Pacer"],
      ["INSULIN", "Insulin pump"],
      ["pacemaker", "Sample Pacer"],
    ]) {
      await searchRecords(user, text);

      await waitFor(() =>
        expect(listRecordTitles(panel, devicesKey)).toEqual([title]),
      );
    }

    await searchRecords(user, "zzz");

    expect(
      await within(panel).findByTestId(`${devicesKey}-no-match`),
    ).toBeInTheDocument();
  });

  it.each([
    ["the lot number in its full identifier", "sample42", "Cardiac pacemaker"],
    ["the part that names the model", "m320", "Insulin pump"],
  ])("finds a device by %s, ignoring case", async (_, text, title) => {
    const medplum = new MockClient({ profile: HomerSimpson });
    await createDevice(medplum, "Cardiac pacemaker", {
      udiCarrier: [{ carrierHRF: pacemakerIdentifier }],
    });
    await createDevice(medplum, "Insulin pump", {
      udiCarrier: [{ deviceIdentifier: "M320SAMPLE1" }],
    });
    answerAsServer(medplum);

    renderHealthRecords(
      medplum,
      `${devicesPath}&${ROUTE_SEARCH_PARAMETER.SEARCH}=${text}`,
    );
    const list = await screen.findByTestId(`${devicesKey}-list`);

    expect(listRecordTitles(list, devicesKey)).toEqual([title]);
  });

  it("lists more devices than one page together, by name, with nothing more to ask for", async () => {
    const medplum = new MockClient({ profile: HomerSimpson });
    const deviceNames = await createMoreDevicesThanOnePage(medplum);
    answerDevicePages(medplum);

    renderHealthRecords(medplum, devicesPath);
    const list = await screen.findByTestId(`${devicesKey}-list`);

    expect(listRecordTitles(list, devicesKey)).toEqual(deviceNames);
    expect(screen.queryByTestId(`${devicesKey}-more`)).not.toBeInTheDocument();
    expect(screen.getByTestId(`${devicesKey}-status`).textContent).toBe(
      `${deviceNames.length} records shown`,
    );
  });

  it.each([
    ["the first page", 0],
    ["a later page", constant.SEARCH_PAGE_SIZE],
  ])(
    "shows an error and marks Devices when %s could not be read, and lists every device once the patient tries again",
    async (_, failingOffset) => {
      const user = userEvent.setup();
      const medplum = new MockClient({ profile: HomerSimpson });
      const deviceNames = await createMoreDevicesThanOnePage(medplum);
      let isReachable = false;
      answerDevicePages(
        medplum,
        (offset) => isReachable || offset !== failingOffset,
      );

      renderHealthRecords(medplum, devicesPath);
      const panel = screen.getByTestId(`${devicesKey}-panel`);

      expect(
        await screen.findByTestId("health-records-error"),
      ).toHaveTextContent(constant.DEFAULT_ERROR_MESSAGE);
      expect(
        within(panel).getByTestId(`${devicesKey}-unavailable`),
      ).toHaveTextContent("Could not load");
      expect(
        within(panel).queryByTestId(`${devicesKey}-list`),
      ).not.toBeInTheDocument();
      isReachable = true;
      await user.click(
        within(screen.getByTestId("health-records-error-retry")).getByRole(
          "button",
        ),
      );

      expect(
        listRecordTitles(
          await within(panel).findByTestId(`${devicesKey}-list`),
          devicesKey,
        ),
      ).toEqual(deviceNames);
      expect(
        screen.queryByTestId("health-records-error"),
      ).not.toBeInTheDocument();
    },
  );
});

describe.each([
  {
    kindTab: HEALTH_RECORDS_TAB.DEVICES,
    resourceType: RESOURCE_TYPE.DEVICE,
    titlesOnceAllowed: ["Eczema", "Insulin pump"],
    createRecord: (medplum: MockClient) =>
      createDevice(medplum, "Insulin pump"),
  },
  {
    kindTab: HEALTH_RECORDS_TAB.FAMILY_HISTORY,
    resourceType: RESOURCE_TYPE.FAMILY_MEMBER_HISTORY,
    titlesOnceAllowed: ["Mother", "Eczema"],
    createRecord: (medplum: MockClient) =>
      createFamilyMemberHistory(medplum, "Mother", "2026-10-21"),
  },
])(
  "Health records, whether the access policy allows $kindTab.title",
  ({
    createRecord,
    kindTab: { key: kindKey },
    resourceType,
    titlesOnceAllowed,
  }) => {
    const kindPath = `${routes.HEALTH_RECORDS}?${ROUTE_SEARCH_PARAMETER.TAB}=${kindKey}`;
    const policyWithoutKind = buildPolicyWithout(resourceType);

    it.each([
      ["All records", routes.HEALTH_RECORDS],
      ["the tab's own address", kindPath],
    ])(
      "shows no tab for it and asks nothing about it on %s until the account's access policy lets it be searched",
      async (_, path) => {
        const medplum = new MockClient({ profile: HomerSimpson });
        await createCondition(medplum, "Eczema", "2026-10-20");
        await createRecord(medplum);
        const getAccessPolicy = vi
          .spyOn(medplum, "getAccessPolicy")
          .mockReturnValue(policyWithoutKind);
        const search = vi.spyOn(medplum, "search");
        const listSearchedTypes = () =>
          search.mock.calls.map(
            ([searchedResourceType]) => searchedResourceType,
          );

        renderHealthRecords(medplum, path);

        const allRecords = await screen.findByTestId(
          `${ALL_HEALTH_RECORDS_TAB.key}-list`,
        );
        expect(
          screen.getByTestId(`${ALL_HEALTH_RECORDS_TAB.key}-tab`),
        ).toHaveAttribute("aria-selected", "true");
        expect(
          listRecordTitles(allRecords, ALL_HEALTH_RECORDS_TAB.key),
        ).toEqual(["Eczema"]);
        expect(screen.queryByTestId(`${kindKey}-tab`)).not.toBeInTheDocument();
        expect(
          screen.queryByTestId("health-records-error"),
        ).not.toBeInTheDocument();
        expect(listSearchedTypes()).toContain(RESOURCE_TYPE.CONDITION);
        expect(listSearchedTypes()).not.toContain(resourceType);

        getAccessPolicy.mockReturnValue(portalPolicy);
        act(() => medplum.dispatchEvent({ type: "profileRefreshed" }));

        expect(screen.getByTestId(`${kindKey}-tab`)).toBeInTheDocument();
        await waitFor(() =>
          expect(listSearchedTypes()).toContain(resourceType),
        );
      },
    );

    it.each([
      ["its own tab", kindPath, kindKey],
      ["All records", routes.HEALTH_RECORDS, ALL_HEALTH_RECORDS_TAB.key],
    ])(
      "closes its record opened from %s, and lets the page scroll again, once a policy stops allowing it, and does not open it again when the policy allows it again",
      async (_, path, tabKey) => {
        const user = userEvent.setup();
        const medplum = new MockClient({ profile: HomerSimpson });
        await createRecord(medplum);
        const getAccessPolicy = vi
          .spyOn(medplum, "getAccessPolicy")
          .mockReturnValue(portalPolicy);
        const refreshProfileUnder = (accessPolicy: typeof portalPolicy) => {
          getAccessPolicy.mockReturnValue(accessPolicy);
          act(() => medplum.dispatchEvent({ type: "profileRefreshed" }));
        };
        renderHealthRecords(medplum, path);
        await user.click(await screen.findByTestId(`${tabKey}-record-view`));
        const dialog = await screen.findByTestId("health-record-dialog");
        expect(
          within(dialog).getByTestId("health-record-details"),
        ).toBeInTheDocument();

        expect(document.body).toHaveStyle({ overflow: "hidden" });

        refreshProfileUnder(policyWithoutKind);

        expect(
          screen.queryByTestId("health-record-dialog"),
        ).not.toBeInTheDocument();
        expect(document.body).not.toHaveStyle({ overflow: "hidden" });

        refreshProfileUnder(portalPolicy);

        expect(await screen.findByTestId(`${kindKey}-tab`)).toBeInTheDocument();
        expect(
          screen.queryByTestId("health-record-dialog"),
        ).not.toBeInTheDocument();
      },
    );

    it("keeps the record of another kind open when a policy stops allowing it", async () => {
      const user = userEvent.setup();
      const medplum = new MockClient({ profile: HomerSimpson });
      await createCondition(medplum, "Eczema", "2026-10-20");
      const getAccessPolicy = vi
        .spyOn(medplum, "getAccessPolicy")
        .mockReturnValue(portalPolicy);
      renderHealthRecords(medplum, routes.HEALTH_RECORDS);
      await user.click(
        await screen.findByTestId(`${ALL_HEALTH_RECORDS_TAB.key}-record-view`),
      );
      const dialog = await screen.findByTestId("health-record-dialog");

      getAccessPolicy.mockReturnValue(policyWithoutKind);
      act(() => medplum.dispatchEvent({ type: "profileRefreshed" }));

      expect(screen.queryByTestId(`${kindKey}-tab`)).not.toBeInTheDocument();
      expect(dialog).toHaveAccessibleName("Eczema");
      expect(
        within(dialog).getByTestId("health-record-details"),
      ).toBeInTheDocument();
    });

    it("keeps the records already listed on All records while it loads after a policy starts to allow it", async () => {
      const medplum = new MockClient({ profile: HomerSimpson });
      await createCondition(medplum, "Eczema", "2026-10-20");
      await createRecord(medplum);
      const getAccessPolicy = vi
        .spyOn(medplum, "getAccessPolicy")
        .mockReturnValue(policyWithoutKind);
      const kindAnswer = createDeferred();
      const search = answerAsServer(medplum, (searchedResourceType) =>
        searchedResourceType === resourceType
          ? kindAnswer.promise
          : Promise.resolve(),
      );
      renderHealthRecords(medplum, routes.HEALTH_RECORDS);
      const list = await screen.findByTestId(
        `${ALL_HEALTH_RECORDS_TAB.key}-list`,
      );

      getAccessPolicy.mockReturnValue(portalPolicy);
      act(() => medplum.dispatchEvent({ type: "profileRefreshed" }));
      await waitFor(() =>
        expect(
          search.mock.calls.map(
            ([searchedResourceType]) => searchedResourceType,
          ),
        ).toContain(resourceType),
      );

      expect(list).toBeInTheDocument();
      expect(listRecordTitles(list, ALL_HEALTH_RECORDS_TAB.key)).toEqual([
        "Eczema",
      ]);
      kindAnswer.resolve();
      await waitFor(() =>
        expect(listRecordTitles(list, ALL_HEALTH_RECORDS_TAB.key)).toEqual(
          titlesOnceAllowed,
        ),
      );
    });
  },
);

describe("Health records, all records", () => {
  const fromOak = { meta: { source: oakDermatology.address } };
  const fromPine = { meta: { source: pineFamilyClinic.address } };
  const kindTabKeys = Object.values(HEALTH_RECORDS_TAB).map(({ key }) => key);

  const createRecordOfEveryKind = async (medplum: MockClient) => {
    const oak = await createClinic(medplum, oakDermatology);
    const pine = await createClinic(medplum, pineFamilyClinic);
    await listClinics(medplum, [oak, pine]);
    await createCondition(medplum, "Eczema", "2026-10-20", fromOak);
    await createObservation(
      medplum,
      OBSERVATION_CATEGORY.VITAL_SIGNS,
      "Blood pressure",
      { effectiveDateTime: "2026-10-20T15:00:00Z", ...fromOak },
    );
    await createImmunization(
      medplum,
      "Influenza vaccine",
      "2025-10-06",
      fromPine,
    );
    await createAllergyIntolerance(
      medplum,
      { text: "Penicillin" },
      "2024-03-12",
      fromOak,
    );
    await createProcedure(medplum, "Skin biopsy", "2024-03-12", fromOak);
    await createFamilyMemberHistory(medplum, "Mother", "2023-09-14", {
      ...fromPine,
      condition: [{ code: { text: "Type 2 diabetes" } }],
    });
    await createDevice(medplum, "Insulin pump", {
      ...fromPine,
      udiCarrier: [{ deviceIdentifier: "M320SAMPLE1" }],
    });
    await createCondition(medplum, "Old injury", undefined, fromPine);
  };

  const createOakConditions = async (medplum: MockClient, count: number) => {
    for (let index = 0; index < count; index += 1) {
      await createCondition(
        medplum,
        `Condition ${index + 1}`,
        new Date(Date.UTC(2020, 0, 1 + index)).toISOString().slice(0, 10),
        fromOak,
      );
    }
  };

  const renderAllRecords = async (medplum: MockClient) => {
    const rendered = renderHealthRecords(medplum, routes.HEALTH_RECORDS);
    const panel = screen.getByTestId(`${ALL_HEALTH_RECORDS_TAB.key}-panel`);
    await within(panel).findByTestId(`${ALL_HEALTH_RECORDS_TAB.key}-list`);
    return { ...rendered, panel };
  };

  it("lists every kind of record together, newest first with undated records last, each as it reads on its own tab, reading each kind once", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    await createRecordOfEveryKind(medplum);
    const search = answerAsServer(medplum);

    const { panel } = await renderAllRecords(medplum);

    await waitFor(() =>
      expect(listRecordTexts(panel, ALL_HEALTH_RECORDS_TAB.key)[0]).toContain(
        oakDermatology.name,
      ),
    );
    expect(listRecordTitles(panel, ALL_HEALTH_RECORDS_TAB.key)).toEqual([
      "Blood pressure",
      "Eczema",
      "Influenza vaccine",
      "Penicillin",
      "Skin biopsy",
      "Mother",
      "Old injury",
      "Insulin pump",
    ]);
    expect(
      search.mock.calls
        .filter(
          ([resourceType, query]) =>
            resourceType === RESOURCE_TYPE.DEVICE ||
            readSearchRequest(medplum, resourceType, query).filters?.find(
              ({ operator }) => operator === Operator.MISSING,
            )?.value === String(false),
        )
        .map(([resourceType]) => resourceType)
        .sort(),
    ).toEqual(
      [
        RESOURCE_TYPE.ALLERGY_INTOLERANCE,
        RESOURCE_TYPE.CONDITION,
        RESOURCE_TYPE.DEVICE,
        RESOURCE_TYPE.FAMILY_MEMBER_HISTORY,
        RESOURCE_TYPE.IMMUNIZATION,
        RESOURCE_TYPE.OBSERVATION,
        RESOURCE_TYPE.PROCEDURE,
      ].sort(),
    );
    const allRecordTexts = listRecordTexts(panel, ALL_HEALTH_RECORDS_TAB.key);
    expect(allRecordTexts.at(-1)).toContain("Device identifier: M320SAMPLE1");
    const kindRecordTexts: (string | null)[] = [];
    for (const tabKey of kindTabKeys) {
      const kindPanel = await openTab(user, tabKey);
      kindRecordTexts.push(...listRecordTexts(kindPanel, tabKey));
    }
    expect([...allRecordTexts].sort()).toEqual([...kindRecordTexts].sort());
  });

  it("never lists a record of any kind entered in error, as no kind's own tab does", async () => {
    const medplum = new MockClient({ profile: HomerSimpson });
    await createCondition(medplum, "Eczema", "2026-10-20");
    await createCondition(
      medplum,
      "Diabetes, entered by mistake",
      "2026-10-21",
      {
        clinicalStatus: undefined,
        verificationStatus: codeFrom(
          CODE_SYSTEM.CONDITION_VERIFICATION,
          CONDITION_VERIFICATION_STATUS.ENTERED_IN_ERROR,
        ),
      },
    );
    await createAllergyIntolerance(
      medplum,
      { text: "Peanuts, entered by mistake" },
      "2026-10-22",
      {
        clinicalStatus: undefined,
        verificationStatus: codeFrom(
          CODE_SYSTEM.ALLERGY_INTOLERANCE_VERIFICATION,
          ALLERGY_INTOLERANCE_VERIFICATION_STATUS.ENTERED_IN_ERROR,
        ),
      },
    );
    await createProcedure(
      medplum,
      "Mole removal, entered by mistake",
      "2026-10-23",
      { status: PROCEDURE_STATUS.ENTERED_IN_ERROR },
    );
    await createImmunization(
      medplum,
      "Tetanus vaccine, entered by mistake",
      "2026-10-24",
      { status: IMMUNIZATION_STATUS.ENTERED_IN_ERROR },
    );
    await createObservation(
      medplum,
      OBSERVATION_CATEGORY.VITAL_SIGNS,
      "Blood pressure, entered by mistake",
      {
        effectiveDateTime: "2026-10-25",
        status: OBSERVATION_STATUS.ENTERED_IN_ERROR,
      },
    );
    await createFamilyMemberHistory(
      medplum,
      "Aunt, entered by mistake",
      "2026-10-26",
      { status: FAMILY_MEMBER_HISTORY_STATUS.ENTERED_IN_ERROR },
    );
    await createDevice(medplum, "Pacemaker, entered by mistake", {
      status: DEVICE_STATUS.ENTERED_IN_ERROR,
    });
    answerAsServer(medplum);

    const { panel } = await renderAllRecords(medplum);

    expect(listRecordTitles(panel, ALL_HEALTH_RECORDS_TAB.key)).toEqual([
      "Eczema",
    ]);
  });

  it("shows only the signed-in patient's records of every kind", async () => {
    const medplum = new MockClient({ profile: HomerSimpson });
    const otherPatient = createReference(
      await medplum.createResource<Patient>({
        resourceType: RESOURCE_TYPE.PATIENT,
        name: [{ given: ["Harper"], family: "Synthetic" }],
      }),
    );
    await createCondition(medplum, "Eczema", "2026-10-20");
    await createCondition(medplum, "Another patient's asthma", "2026-10-21", {
      subject: otherPatient,
    });
    await createAllergyIntolerance(
      medplum,
      { text: "Another patient's allergy" },
      "2026-10-22",
      { patient: otherPatient },
    );
    await createProcedure(medplum, "Another patient's biopsy", "2026-10-23", {
      subject: otherPatient,
    });
    await createImmunization(
      medplum,
      "Another patient's vaccine",
      "2026-10-24",
      { patient: otherPatient },
    );
    await createObservation(
      medplum,
      OBSERVATION_CATEGORY.VITAL_SIGNS,
      "Another patient's blood pressure",
      { effectiveDateTime: "2026-10-25", subject: otherPatient },
    );
    await createFamilyMemberHistory(
      medplum,
      "Another patient's mother",
      "2026-10-26",
      { patient: otherPatient },
    );
    await createDevice(medplum, "Another patient's pacemaker", {
      patient: otherPatient,
    });
    answerAsServer(medplum);

    const { panel } = await renderAllRecords(medplum);

    expect(listRecordTitles(panel, ALL_HEALTH_RECORDS_TAB.key)).toEqual([
      "Eczema",
    ]);
  });

  it("shows the dates of its rows in order on the patient's own calendar, with an evening below a day, a month or a year that starts after it", async () => {
    showDatesInChicago();
    const medplum = new MockClient({ profile: HomerSimpson });
    await createCondition(medplum, "Eczema", "2026-10-20");
    await createCondition(medplum, "Rosacea", "2026-06");
    await createCondition(medplum, "Old injury", "2026");
    await createImmunization(
      medplum,
      "Influenza vaccine",
      "2026-05-31T20:00:00-05:00",
    );
    await createProcedure(medplum, "Skin biopsy", "2025-12-31T20:00:00-06:00");
    await createObservation(
      medplum,
      OBSERVATION_CATEGORY.VITAL_SIGNS,
      "Blood pressure",
      {
        component: undefined,
        effectiveDateTime: "2026-10-19T20:00:00-05:00",
      },
    );
    answerAsServer(medplum);

    const { panel } = await renderAllRecords(medplum);

    expect(listRecordTexts(panel, ALL_HEALTH_RECORDS_TAB.key)).toEqual([
      "EczemaOctober 20, 2026Dr. Mira SyntheticActiveView record",
      "Blood pressureOctober 19, 2026Dr. Mira SyntheticFinalView record",
      "RosaceaJune 2026Dr. Mira SyntheticActiveView record",
      "Influenza vaccineMay 31, 2026Dr. Mira SyntheticCompletedView record",
      "Old injury2026Dr. Mira SyntheticActiveView record",
      "Skin biopsyDecember 31, 2025Dr. Mira SyntheticCompletedView record",
    ]);
  });

  it("narrows every kind to the chosen source, and finds a record of any kind by search", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    await createRecordOfEveryKind(medplum);
    answerAsServer(medplum);
    const { panel } = await renderAllRecords(medplum);

    await chooseRecordSource(user, oakDermatology.name);

    await waitFor(() =>
      expect(listRecordTitles(panel, ALL_HEALTH_RECORDS_TAB.key)).toEqual([
        "Blood pressure",
        "Eczema",
        "Penicillin",
        "Skin biopsy",
      ]),
    );

    await chooseRecordSource(user, ALL_SOURCES);
    for (const [text, title] of [
      ["eczema", "Eczema"],
      ["pressure", "Blood pressure"],
      ["penicillin", "Penicillin"],
      ["biopsy", "Skin biopsy"],
      ["influenza", "Influenza vaccine"],
    ]) {
      await searchRecords(user, text);
      await waitFor(() =>
        expect(listRecordTitles(panel, ALL_HEALTH_RECORDS_TAB.key)).toEqual([
          title,
        ]),
      );
    }
  });

  it.each([
    ["a relative", "mother", "Mother"],
    ["a relative", "diabetes", "Mother"],
    ["a device", "insulin", "Insulin pump"],
  ])(
    "finds %s among every kind of record by searching for %s",
    async (_, text, title) => {
      const medplum = new MockClient({ profile: HomerSimpson });
      await createRecordOfEveryKind(medplum);
      answerAsServer(medplum);

      renderHealthRecords(
        medplum,
        `${routes.HEALTH_RECORDS}?${ROUTE_SEARCH_PARAMETER.SEARCH}=${text}`,
      );

      expect(
        listRecordTitles(
          await screen.findByTestId(`${ALL_HEALTH_RECORDS_TAB.key}-list`),
          ALL_HEALTH_RECORDS_TAB.key,
        ),
      ).toEqual([title]);
    },
  );

  it.each([
    [HEALTH_RECORDS_TAB.CONDITIONS.key, "Eczema", 1],
    [HEALTH_RECORDS_TAB.ALLERGIES.key, "Penicillin", 3],
    [HEALTH_RECORDS_TAB.PROCEDURES.key, "Skin biopsy", 4],
    [HEALTH_RECORDS_TAB.IMMUNIZATIONS.key, "Influenza vaccine", 2],
    [HEALTH_RECORDS_TAB.MEASUREMENTS.key, "Blood pressure", 0],
    [HEALTH_RECORDS_TAB.FAMILY_HISTORY.key, "Mother", 5],
    [HEALTH_RECORDS_TAB.DEVICES.key, "Insulin pump", 7],
  ])(
    "opens a record from %s with the same details as on its own tab",
    async (tabKey, title, positionInAllRecords) => {
      const user = userEvent.setup();
      const medplum = new MockClient({ profile: HomerSimpson });
      await createRecordOfEveryKind(medplum);
      answerAsServer(medplum);
      await renderAllRecords(medplum);
      const readRecord = async (openedTabKey: string, position: number) => {
        const panel = await openTab(user, openedTabKey);
        const rows = await within(panel).findAllByTestId(
          `${openedTabKey}-record`,
        );
        await user.click(
          within(rows[position]).getByTestId(`${openedTabKey}-record-view`),
        );
        const dialog = await screen.findByTestId("health-record-dialog");
        const text = dialog.textContent;
        await user.click(within(dialog).getByTestId("health-record-close"));
        await waitFor(() =>
          expect(
            screen.queryByTestId("health-record-dialog"),
          ).not.toBeInTheDocument(),
        );
        return text;
      };

      const textOnItsOwnTab = await readRecord(tabKey, 0);

      expect(textOnItsOwnTab).toContain(title);
      expect(
        await readRecord(ALL_HEALTH_RECORDS_TAB.key, positionInAllRecords),
      ).toBe(textOnItsOwnTab);
    },
  );

  it("shows a record only once no kind can still list a newer one, and keeps the order when the patient asks for more", async () => {
    showDatesInChicago();
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    const conditionCount = constant.SEARCH_PAGE_SIZE + 1;
    await createOakConditions(medplum, conditionCount);
    await createAllergyIntolerance(
      medplum,
      { text: "Penicillin" },
      "2019-12-31",
    );

    const { panel } = await renderAllRecords(medplum);

    const firstTitles = listRecordTitles(panel, ALL_HEALTH_RECORDS_TAB.key);
    expect(firstTitles).toHaveLength(constant.SEARCH_PAGE_SIZE);
    expect(firstTitles[0]).toBe(`Condition ${conditionCount}`);
    expect(firstTitles).not.toContain("Penicillin");

    await user.click(
      within(panel).getByTestId(`${ALL_HEALTH_RECORDS_TAB.key}-more`),
    );

    await waitFor(() =>
      expect(listRecordTitles(panel, ALL_HEALTH_RECORDS_TAB.key)).toEqual([
        ...firstTitles,
        "Condition 1",
        "Penicillin",
      ]),
    );
    expect(
      within(panel).queryByTestId(`${ALL_HEALTH_RECORDS_TAB.key}-more`),
    ).not.toBeInTheDocument();
    expect(
      screen.getByTestId(`${ALL_HEALTH_RECORDS_TAB.key}-status`).textContent,
    ).toBe(`${conditionCount + 1} records shown`);
    await expectFocusOnRecord(ALL_HEALTH_RECORDS_TAB.key);
  });

  it("keeps every record already shown in place when an evening sits on the page before a day that starts after it on the patient's own calendar", async () => {
    showDatesInChicago();
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    const newerConditionCount = constant.SEARCH_PAGE_SIZE - 1;
    for (let index = 0; index < newerConditionCount; index += 1) {
      await createCondition(
        medplum,
        `Condition ${index + 1}`,
        new Date(Date.UTC(2020, 1, 1 + index)).toISOString().slice(0, 10),
      );
    }
    await createCondition(medplum, "Evening", "2020-01-20T02:00:00Z");
    await createCondition(medplum, "Next day", "2020-01-20");
    const { panel } = await renderAllRecords(medplum);
    const firstTitles = listRecordTitles(panel, ALL_HEALTH_RECORDS_TAB.key);
    expect(firstTitles).toHaveLength(newerConditionCount);

    await user.click(
      within(panel).getByTestId(`${ALL_HEALTH_RECORDS_TAB.key}-more`),
    );

    await waitFor(() =>
      expect(listRecordTitles(panel, ALL_HEALTH_RECORDS_TAB.key)).toEqual([
        ...firstTitles,
        "Next day",
        "Evening",
      ]),
    );
  });

  it("keeps the chosen source when the patient asks for more", async () => {
    showDatesInChicago();
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    const oak = await createClinic(medplum, oakDermatology);
    const pine = await createClinic(medplum, pineFamilyClinic);
    await listClinics(medplum, [oak, pine]);
    const conditionCount = constant.SEARCH_PAGE_SIZE + 1;
    await createOakConditions(medplum, conditionCount);
    await createCondition(medplum, "Old injury", "2019-06-01", fromPine);
    await createAllergyIntolerance(
      medplum,
      { text: "Penicillin" },
      "2019-05-01",
      fromPine,
    );
    answerAsServer(medplum);
    const { panel } = await renderAllRecords(medplum);
    await chooseRecordSource(user, oakDermatology.name);
    await waitFor(() =>
      expect(
        within(panel).getAllByTestId(`${ALL_HEALTH_RECORDS_TAB.key}-record`),
      ).toHaveLength(constant.SEARCH_PAGE_SIZE),
    );

    await user.click(
      await within(panel).findByTestId(`${ALL_HEALTH_RECORDS_TAB.key}-more`),
    );

    await waitFor(() =>
      expect(
        within(panel).queryByTestId(`${ALL_HEALTH_RECORDS_TAB.key}-more`),
      ).not.toBeInTheDocument(),
    );
    const titles = listRecordTitles(panel, ALL_HEALTH_RECORDS_TAB.key);
    expect(titles).toHaveLength(conditionCount);
    expect(titles.at(-1)).toBe("Condition 1");
  });

  it("keeps the records already listed when the next page of a kind cannot be read, and reads that page when the patient tries again", async () => {
    showDatesInChicago();
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    const conditionCount = constant.SEARCH_PAGE_SIZE + 1;
    await createOakConditions(medplum, conditionCount);
    await createAllergyIntolerance(
      medplum,
      { text: "Penicillin" },
      "2019-12-31",
    );
    let isConditionReachable = true;
    failSearches(
      medplum,
      (resourceType) =>
        resourceType === RESOURCE_TYPE.CONDITION && !isConditionReachable,
    );
    const { panel } = await renderAllRecords(medplum);
    const firstTitles = listRecordTitles(panel, ALL_HEALTH_RECORDS_TAB.key);
    isConditionReachable = false;

    await user.click(
      within(panel).getByTestId(`${ALL_HEALTH_RECORDS_TAB.key}-more`),
    );

    await screen.findByTestId("health-records-error");
    expect(listRecordTitles(panel, ALL_HEALTH_RECORDS_TAB.key)).toEqual(
      firstTitles,
    );
    expect(
      screen.queryByTestId(`${ALL_HEALTH_RECORDS_TAB.key}-unavailable`),
    ).not.toBeInTheDocument();
    isConditionReachable = true;
    await user.click(
      within(screen.getByTestId("health-records-error-retry")).getByRole(
        "button",
      ),
    );

    await waitFor(() =>
      expect(listRecordTitles(panel, ALL_HEALTH_RECORDS_TAB.key)).toEqual([
        ...firstTitles,
        "Condition 1",
        "Penicillin",
      ]),
    );
    expect(
      screen.queryByTestId("health-records-error"),
    ).not.toBeInTheDocument();
  });

  it("says when nothing of any kind matches, and lists every record again once the patient clears the filters", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    await createRecordOfEveryKind(medplum);
    answerAsServer(medplum);
    const { panel } = await renderAllRecords(medplum);
    const everyTitle = listRecordTitles(panel, ALL_HEALTH_RECORDS_TAB.key);

    await searchRecords(user, "zzz");

    expect(
      await within(panel).findByTestId(
        `${ALL_HEALTH_RECORDS_TAB.key}-no-match`,
      ),
    ).toHaveTextContent(
      "No records availableNo matching records are available. This does not establish that you have no relevant history.",
    );
    expect(
      within(panel).queryByTestId(`${ALL_HEALTH_RECORDS_TAB.key}-list`),
    ).not.toBeInTheDocument();

    await user.click(
      within(panel).getByTestId(`${ALL_HEALTH_RECORDS_TAB.key}-clear-filters`),
    );

    await waitFor(() =>
      expect(listRecordTitles(panel, ALL_HEALTH_RECORDS_TAB.key)).toEqual(
        everyTitle,
      ),
    );
    expect(everyTitle).toHaveLength(8);
    expect(getSearchBox()).toHaveValue("");
    expect(getSearchBox()).toHaveFocus();
  });

  it("says no record has been shared, with no way to clear, when no kind has one", async () => {
    renderHealthRecords(
      new MockClient({ profile: HomerSimpson }),
      routes.HEALTH_RECORDS,
    );

    expect(
      await screen.findByTestId(`${ALL_HEALTH_RECORDS_TAB.key}-empty`),
    ).toHaveTextContent(
      "No records availableNo health record information has been shared.",
    );
    expect(
      screen.queryByTestId(`${ALL_HEALTH_RECORDS_TAB.key}-clear-filters`),
    ).not.toBeInTheDocument();
  });

  it("lists the other kinds and names the kind that cannot be read, keeps both on screen while the patient tries again, and lists that kind once it answers", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    await createCondition(medplum, "Eczema", "2026-10-20");
    await createAllergyIntolerance(
      medplum,
      { text: "Penicillin" },
      "2024-03-12",
    );
    let isAllergyReachable = false;
    const allergiesArrive = createDeferred();
    answerAsServer(medplum, async (resourceType) => {
      if (resourceType === RESOURCE_TYPE.ALLERGY_INTOLERANCE) {
        if (!isAllergyReachable) {
          throw networkFailure();
        }
        await allergiesArrive.promise;
      }
    });

    const { panel } = await renderAllRecords(medplum);

    const error = await screen.findByTestId("health-records-error");
    expect(error).toHaveTextContent(constant.DEFAULT_ERROR_MESSAGE);
    expect(listRecordTitles(panel, ALL_HEALTH_RECORDS_TAB.key)).toEqual([
      "Eczema",
    ]);
    expect(
      within(panel).getByTestId(
        `${ALL_HEALTH_RECORDS_TAB.key}-partly-unavailable`,
      ),
    ).toHaveTextContent("Could not load Allergies.");

    isAllergyReachable = true;
    await user.click(
      within(screen.getByTestId("health-records-error-retry")).getByRole(
        "button",
      ),
    );

    expect(screen.getByTestId("health-records-error")).toBe(error);
    expect(listRecordTitles(panel, ALL_HEALTH_RECORDS_TAB.key)).toEqual([
      "Eczema",
    ]);
    expect(
      within(panel).getByTestId(
        `${ALL_HEALTH_RECORDS_TAB.key}-partly-unavailable`,
      ),
    ).toHaveTextContent("Could not load Allergies.");
    expect(
      screen.getByTestId(`${ALL_HEALTH_RECORDS_TAB.key}-status`).textContent,
    ).toBe("1 record shown");

    allergiesArrive.resolve();

    await waitFor(() =>
      expect(listRecordTitles(panel, ALL_HEALTH_RECORDS_TAB.key)).toEqual([
        "Eczema",
        "Penicillin",
      ]),
    );
    expect(
      screen.queryByTestId("health-records-error"),
    ).not.toBeInTheDocument();
    expect(
      within(panel).queryByTestId(
        `${ALL_HEALTH_RECORDS_TAB.key}-partly-unavailable`,
      ),
    ).not.toBeInTheDocument();
  });

  const createNovemberReadings = async (
    medplum: MockClient,
    count: number,
    overrides: Partial<Observation> = {},
  ) => {
    for (let index = 0; index < count; index += 1) {
      await createObservation(
        medplum,
        OBSERVATION_CATEGORY.VITAL_SIGNS,
        `Reading ${index + 1}`,
        {
          effectiveDateTime: new Date(
            Date.UTC(2026, 10, 1, 12 + index),
          ).toISOString(),
          ...overrides,
        },
      );
    }
  };

  const tryAgain = (user: ReturnType<typeof userEvent.setup>) =>
    user.click(
      within(screen.getByTestId("health-records-error-retry")).getByRole(
        "button",
      ),
    );

  it.each([
    ["on All records", ALL_HEALTH_RECORDS_TAB.key],
    ["on the kind's own tab", HEALTH_RECORDS_TAB.MEASUREMENTS.key],
  ])(
    "keeps every record already listed once a kind that could not be read answers with more than one page after the patient tries again %s",
    async (_, tabKey) => {
      showDatesInChicago();
      const user = userEvent.setup();
      const medplum = new MockClient({ profile: HomerSimpson });
      await createCondition(medplum, "Eczema", "2026-10-20");
      await createCondition(medplum, "Old fracture", "2020-01-01");
      const readingCount = constant.SEARCH_PAGE_SIZE + 1;
      await createNovemberReadings(medplum, readingCount);
      let areMeasurementsReachable = false;
      failSearches(
        medplum,
        (resourceType) =>
          resourceType === RESOURCE_TYPE.OBSERVATION &&
          !areMeasurementsReachable,
      );
      const { panel } = await renderAllRecords(medplum);
      await screen.findByTestId("health-records-error");
      expect(listRecordTitles(panel, ALL_HEALTH_RECORDS_TAB.key)).toEqual([
        "Eczema",
        "Old fracture",
      ]);
      areMeasurementsReachable = true;

      await openTab(user, tabKey);
      await tryAgain(user);
      await waitFor(() =>
        expect(
          screen.queryByTestId("health-records-error"),
        ).not.toBeInTheDocument(),
      );
      await openTab(user, ALL_HEALTH_RECORDS_TAB.key);

      await waitFor(() =>
        expect(
          within(panel).getAllByTestId(`${ALL_HEALTH_RECORDS_TAB.key}-record`)
            .length,
        ).toBeGreaterThan(2),
      );
      const titles = listRecordTitles(panel, ALL_HEALTH_RECORDS_TAB.key);
      expect(titles).toHaveLength(constant.SEARCH_PAGE_SIZE + 2);
      expect(titles.slice(0, 2)).toEqual([
        `Reading ${readingCount}`,
        `Reading ${readingCount - 1}`,
      ]);
      expect(titles.slice(-3)).toEqual(["Reading 2", "Eczema", "Old fracture"]);
      expect(
        screen.getByTestId(`${ALL_HEALTH_RECORDS_TAB.key}-status`).textContent,
      ).toBe(`${constant.SEARCH_PAGE_SIZE + 2} records shown`);

      await user.click(
        within(panel).getByTestId(`${ALL_HEALTH_RECORDS_TAB.key}-more`),
      );

      await waitFor(() =>
        expect(
          listRecordTitles(panel, ALL_HEALTH_RECORDS_TAB.key).slice(-4),
        ).toEqual(["Reading 2", "Reading 1", "Eczema", "Old fracture"]),
      );
    },
  );

  it("holds back older records again once the patient chooses another source", async () => {
    showDatesInChicago();
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    const oak = await createClinic(medplum, oakDermatology);
    const pine = await createClinic(medplum, pineFamilyClinic);
    await listClinics(medplum, [oak, pine]);
    await createCondition(medplum, "Old fracture", "2020-01-01", fromOak);
    await createNovemberReadings(
      medplum,
      constant.SEARCH_PAGE_SIZE + 1,
      fromOak,
    );
    let areMeasurementsReachable = false;
    answerAsServer(medplum, async (resourceType) => {
      if (
        resourceType === RESOURCE_TYPE.OBSERVATION &&
        !areMeasurementsReachable
      ) {
        throw networkFailure();
      }
    });
    const { panel } = await renderAllRecords(medplum);
    await screen.findByTestId("health-records-error");
    expect(listRecordTitles(panel, ALL_HEALTH_RECORDS_TAB.key)).toEqual([
      "Old fracture",
    ]);
    areMeasurementsReachable = true;

    await chooseRecordSource(user, oakDermatology.name);

    await waitFor(() =>
      expect(listRecordTitles(panel, ALL_HEALTH_RECORDS_TAB.key)[0]).toBe(
        `Reading ${constant.SEARCH_PAGE_SIZE + 1}`,
      ),
    );
    expect(listRecordTitles(panel, ALL_HEALTH_RECORDS_TAB.key)).not.toContain(
      "Old fracture",
    );
  });

  it("holds back older records when the patient has not seen them on All records yet", async () => {
    showDatesInChicago();
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    await createCondition(medplum, "Old fracture", "2020-01-01");
    await createNovemberReadings(medplum, constant.SEARCH_PAGE_SIZE + 1);
    let areMeasurementsReachable = false;
    failSearches(
      medplum,
      (resourceType) =>
        resourceType === RESOURCE_TYPE.OBSERVATION && !areMeasurementsReachable,
    );
    renderHealthRecords(medplum);
    await screen.findByTestId(`${HEALTH_RECORDS_TAB.CONDITIONS.key}-list`);
    for (const { key } of [
      HEALTH_RECORDS_TAB.ALLERGIES,
      HEALTH_RECORDS_TAB.PROCEDURES,
      HEALTH_RECORDS_TAB.IMMUNIZATIONS,
    ]) {
      await openTab(user, key);
      await screen.findByTestId(`${key}-empty`);
    }
    await openTab(user, HEALTH_RECORDS_TAB.MEASUREMENTS.key);
    await screen.findByTestId("health-records-error");
    areMeasurementsReachable = true;
    await tryAgain(user);
    await screen.findByTestId(`${HEALTH_RECORDS_TAB.MEASUREMENTS.key}-list`);

    const panel = await openTab(user, ALL_HEALTH_RECORDS_TAB.key);

    const titles = listRecordTitles(panel, ALL_HEALTH_RECORDS_TAB.key);
    expect(titles[0]).toBe(`Reading ${constant.SEARCH_PAGE_SIZE + 1}`);
    expect(titles).not.toContain("Old fracture");
  });

  it("announces the kind that cannot be read in a status that is on the page before it fails, and only on All records", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    await createCondition(medplum, "Eczema", "2026-10-20");
    const allergiesFail = createDeferred();
    answerAsServer(medplum, async (resourceType) => {
      if (resourceType === RESOURCE_TYPE.ALLERGY_INTOLERANCE) {
        await allergiesFail.promise;
        throw networkFailure();
      }
    });
    renderHealthRecords(medplum, routes.HEALTH_RECORDS);
    const panel = screen.getByTestId(`${ALL_HEALTH_RECORDS_TAB.key}-panel`);
    const status = within(panel).getByTestId(
      `${ALL_HEALTH_RECORDS_TAB.key}-unread-status`,
    );
    expect(status).toHaveAttribute("role", "status");
    expect(status).toBeEmptyDOMElement();

    allergiesFail.resolve();

    await waitFor(() =>
      expect(status).toHaveTextContent(/^Could not load Allergies\.$/),
    );
    expect(status).toBeInTheDocument();
    expect(
      status.contains(screen.getByTestId(`${ALL_HEALTH_RECORDS_TAB.key}-list`)),
    ).toBe(false);

    await user.click(
      screen.getByTestId(`${HEALTH_RECORDS_TAB.ALLERGIES.key}-tab`),
    );

    await waitFor(() =>
      expect(
        screen.queryByTestId(`${ALL_HEALTH_RECORDS_TAB.key}-unread-status`),
      ).not.toBeInTheDocument(),
    );
  });

  it("waits again for a kind that could not be read once the patient chooses another source", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    const oak = await createClinic(medplum, oakDermatology);
    const pine = await createClinic(medplum, pineFamilyClinic);
    await listClinics(medplum, [oak, pine]);
    await createCondition(medplum, "Eczema", "2026-10-20", fromOak);
    await createAllergyIntolerance(
      medplum,
      { text: "Penicillin" },
      "2024-03-12",
      fromOak,
    );
    let isAllergyReachable = false;
    const allergiesArrive = createDeferred();
    let conditionAnswerCount = 0;
    interceptSearches(medplum, async (_, resourceType, query, options) => {
      if (resourceType === RESOURCE_TYPE.ALLERGY_INTOLERANCE) {
        if (!isAllergyReachable) {
          throw networkFailure();
        }
        await allergiesArrive.promise;
      }
      const bundle = await addListedOrganizations(
        medplum,
        await searchAsServer(medplum, resourceType, query, options),
        resourceType,
      );
      if (resourceType === RESOURCE_TYPE.CONDITION) {
        conditionAnswerCount += 1;
      }
      return bundle;
    });
    const { panel } = await renderAllRecords(medplum);
    await within(panel).findByTestId(
      `${ALL_HEALTH_RECORDS_TAB.key}-partly-unavailable`,
    );
    isAllergyReachable = true;
    const conditionAnswerCountBefore = conditionAnswerCount;

    await chooseRecordSource(user, oakDermatology.name);

    await waitFor(() =>
      expect(conditionAnswerCount).toBeGreaterThan(conditionAnswerCountBefore),
    );
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(
      within(panel).getByTestId(`${ALL_HEALTH_RECORDS_TAB.key}-loading`),
    ).toBeInTheDocument();
    expect(
      within(panel).queryByTestId(`${ALL_HEALTH_RECORDS_TAB.key}-list`),
    ).not.toBeInTheDocument();

    allergiesArrive.resolve();

    await waitFor(() =>
      expect(listRecordTitles(panel, ALL_HEALTH_RECORDS_TAB.key)).toEqual([
        "Eczema",
        "Penicillin",
      ]),
    );
  });

  it("waits for a kind that could not be read once the patient clears a source that has no records", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    const oak = await createClinic(medplum, oakDermatology);
    const pine = await createClinic(medplum, pineFamilyClinic);
    await listClinics(medplum, [oak, pine]);
    await createCondition(medplum, "Eczema", "2026-10-20", fromOak);
    await createAllergyIntolerance(
      medplum,
      { text: "Penicillin" },
      "2024-03-12",
      fromOak,
    );
    let isAllergyReachable = false;
    let allergiesArrive = Promise.resolve();
    answerAsServer(medplum, async (resourceType) => {
      if (resourceType === RESOURCE_TYPE.ALLERGY_INTOLERANCE) {
        if (!isAllergyReachable) {
          throw networkFailure();
        }
        await allergiesArrive;
      }
    });
    const { panel } = await renderAllRecords(medplum);
    await within(panel).findByTestId(
      `${ALL_HEALTH_RECORDS_TAB.key}-partly-unavailable`,
    );
    isAllergyReachable = true;
    await chooseRecordSource(user, pineFamilyClinic.name);
    await within(panel).findByTestId(`${ALL_HEALTH_RECORDS_TAB.key}-no-match`);
    const heldAllergies = createDeferred();
    allergiesArrive = heldAllergies.promise;

    await user.click(
      within(panel).getByTestId(`${ALL_HEALTH_RECORDS_TAB.key}-clear-filters`),
    );
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 100));
    });

    expect(
      within(panel).getByTestId(`${ALL_HEALTH_RECORDS_TAB.key}-loading`),
    ).toBeInTheDocument();

    heldAllergies.resolve();

    await waitFor(() =>
      expect(listRecordTitles(panel, ALL_HEALTH_RECORDS_TAB.key)).toEqual([
        "Eczema",
        "Penicillin",
      ]),
    );
  });

  it("says it could not load when no kind of record can be read", async () => {
    const medplum = new MockClient({ profile: HomerSimpson });
    failSearches(
      medplum,
      (resourceType) => resourceType !== RESOURCE_TYPE.LIST,
    );

    renderHealthRecords(medplum, routes.HEALTH_RECORDS);

    expect(
      await screen.findByTestId(`${ALL_HEALTH_RECORDS_TAB.key}-unavailable`),
    ).toHaveTextContent("Could not load");
    expect(screen.getByTestId("health-records-error")).toBeInTheDocument();
    expect(
      screen.queryByTestId(`${ALL_HEALTH_RECORDS_TAB.key}-partly-unavailable`),
    ).not.toBeInTheDocument();
  });

  it("shows the general message and Try again when Medplum fails unexpectedly", async () => {
    renderHealthRecords(
      new MockClient({
        profile: HomerSimpson,
        fetch: async () => internalServerErrorResponse(),
      }),
    );

    expect(
      await screen.findByTestId("health-records-error", {}, { timeout: 5000 }),
    ).toHaveTextContent(constant.DEFAULT_ERROR_MESSAGE);
    expect(
      within(screen.getByTestId("health-records-error-retry")).getByRole(
        "button",
      ),
    ).toBeInTheDocument();
  }, 15000);
});

describe("Health records, trying again", () => {
  const failListBehindNotice = (medplum: MockClient, failingName: string) =>
    failBehindNotice({
      answers: controlSearches(medplum),
      errorTestIdentifier: "health-records-error",
      failingName,
      focusTargetTestIdentifier: "health-records-title",
      retryTestIdentifier: "health-records-error-retry",
    });

  it.each([
    [ALL_HEALTH_RECORDS_TAB.key, RESOURCE_TYPE.CONDITION],
    [HEALTH_RECORDS_TAB.CONDITIONS.key, RESOURCE_TYPE.CONDITION],
    [HEALTH_RECORDS_TAB.ALLERGIES.key, RESOURCE_TYPE.ALLERGY_INTOLERANCE],
    [HEALTH_RECORDS_TAB.PROCEDURES.key, RESOURCE_TYPE.PROCEDURE],
    [HEALTH_RECORDS_TAB.IMMUNIZATIONS.key, RESOURCE_TYPE.IMMUNIZATION],
    [HEALTH_RECORDS_TAB.MEASUREMENTS.key, RESOURCE_TYPE.OBSERVATION],
    [
      HEALTH_RECORDS_TAB.FAMILY_HISTORY.key,
      RESOURCE_TYPE.FAMILY_MEMBER_HISTORY,
    ],
    [HEALTH_RECORDS_TAB.DEVICES.key, RESOURCE_TYPE.DEVICE],
  ])(
    "keeps the error and focus on Try again while it asks again for what %s could not read, says each time that it failed again, and moves focus to the heading once it answers",
    async (tabKey, failingResourceType) => {
      const medplum = new MockClient({ profile: HomerSimpson });
      const retryNotice = failListBehindNotice(medplum, failingResourceType);
      renderHealthRecords(
        medplum,
        `${routes.HEALTH_RECORDS}?${ROUTE_SEARCH_PARAMETER.TAB}=${tabKey}`,
      );

      await expectNoticeThroughRetries(retryNotice);
    },
  );

  const answerConditions = (medplum: MockClient) => {
    const answers = { answerConditionSearch: (): Promise<void> => failure() };
    const failure = () =>
      Promise.reject(
        new OperationOutcomeError(badRequest("Conditions did not answer.")),
      );
    answerAsServer(medplum, async (resourceType) => {
      if (resourceType === RESOURCE_TYPE.CONDITION) {
        await answers.answerConditionSearch();
      }
    });
    return { answers, failure };
  };

  it("takes the error away as soon as the patient searches for something else, though the answer to Try again is still on its way", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    await createCondition(medplum, "Eczema", "2026-10-20");
    const { answers } = answerConditions(medplum);
    renderHealthRecords(medplum);
    const retryButton = await findRetryButton("health-records-error-retry");
    answers.answerConditionSearch = () => new Promise(() => {});
    await user.click(retryButton);
    expect(screen.getByTestId("health-records-error")).toBeInTheDocument();
    answers.answerConditionSearch = () => Promise.resolve();

    await searchRecords(user, "eczema");

    await waitFor(() =>
      expect(
        screen.queryByTestId("health-records-error"),
      ).not.toBeInTheDocument(),
    );
    expect(await screen.findByTestId("conditions-list")).toHaveTextContent(
      "Eczema",
    );
    expect(getSearchBox()).toHaveFocus();
  });

  it("does not say that it tried again when a new search, which nobody retried, cannot be read", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    const { answers, failure } = answerConditions(medplum);
    renderHealthRecords(medplum);
    const retryButton = await findRetryButton("health-records-error-retry");
    answers.answerConditionSearch = () => new Promise(() => {});
    await user.click(retryButton);
    const newSearch = holdAnswer();
    answers.answerConditionSearch = async () => {
      await newSearch.released;
      await failure();
    };

    await searchRecords(user, "eczema");
    await waitFor(() =>
      expect(
        screen.queryByTestId("health-records-error"),
      ).not.toBeInTheDocument(),
    );
    newSearch.release();

    expect(await screen.findByTestId("health-records-error")).toHaveTextContent(
      "Conditions did not answer.",
    );
    expect(
      screen.getByTestId("health-records-error-retry-status"),
    ).toBeEmptyDOMElement();
  });

  it("does not say that it tried again when another kind, which nobody retried, cannot be read", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    interceptSearches(medplum, (search, resourceType) =>
      resourceType === RESOURCE_TYPE.CONDITION ||
      resourceType === RESOURCE_TYPE.ALLERGY_INTOLERANCE
        ? Promise.reject(
            new OperationOutcomeError(
              badRequest(`${resourceType} did not answer.`),
            ),
          )
        : search(),
    );
    renderHealthRecords(
      medplum,
      `${routes.HEALTH_RECORDS}?${ROUTE_SEARCH_PARAMETER.TAB}=${HEALTH_RECORDS_TAB.ALLERGIES.key}`,
    );
    await user.click(await findRetryButton("health-records-error-retry"));
    const status = screen.getByTestId("health-records-error-retry-status");
    await waitFor(() =>
      expect(status.textContent).toBe("Tried again. It did not work."),
    );

    await openTab(user, HEALTH_RECORDS_TAB.CONDITIONS.key);

    await waitFor(() =>
      expect(screen.getByTestId("health-records-error")).toHaveTextContent(
        `${RESOURCE_TYPE.CONDITION} did not answer.`,
      ),
    );
    expect(status).toBeEmptyDOMElement();
  });

  it("puts the number of records in the same place of the status as before, so that a screen reader is told of a change of words", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    await createCondition(medplum, "Eczema", "2026-10-20");
    const { failingNames } = failListBehindNotice(
      medplum,
      RESOURCE_TYPE.CONDITION,
    ).answers;
    renderHealthRecords(medplum);
    const retryButton = await findRetryButton("health-records-error-retry");
    const count = screen.getByTestId("conditions-count");
    expect(count).toBeEmptyDOMElement();
    failingNames.clear();

    await user.click(retryButton);

    await waitFor(() => expect(count.textContent).toBe("1 record shown"));
    expect(screen.getByTestId("conditions-count")).toBe(count);
    expect(screen.getByTestId("conditions-status")).toContainElement(count);
  });

  it("moves focus to the heading once the sources it asked again for arrive", async () => {
    const medplum = new MockClient({ profile: HomerSimpson });
    const retryNotice = failListBehindNotice(medplum, RESOURCE_TYPE.LIST);
    renderHealthRecords(
      medplum,
      `${routes.HEALTH_RECORDS}?${ROUTE_SEARCH_PARAMETER.TAB}=${HEALTH_RECORDS_TAB.CONDITIONS.key}`,
    );

    await expectNoticeThroughRetries(retryNotice);
  });

  it("leaves focus on another control, where the patient moved it while Try again asked again", async () => {
    const medplum = new MockClient({ profile: HomerSimpson });
    const retryNotice = failListBehindNotice(medplum, RESOURCE_TYPE.CONDITION);
    renderHealthRecords(
      medplum,
      `${routes.HEALTH_RECORDS}?${ROUTE_SEARCH_PARAMETER.TAB}=${HEALTH_RECORDS_TAB.CONDITIONS.key}`,
    );

    await expectFocusLeftWhereMoved(retryNotice);
  });
});

describe("Health records, focus after Show more", () => {
  const dayAfterStart = (index: number) =>
    new Date(Date.UTC(2020, 0, 1 + index)).toISOString().slice(0, 10);

  const createConditions = async (medplum: MockClient, count: number) => {
    for (let index = 0; index < count; index += 1) {
      await createCondition(
        medplum,
        `Condition ${index + 1}`,
        dayAfterStart(index),
      );
    }
  };

  const showMoreConditions = async (
    user: ReturnType<typeof userEvent.setup>,
  ) => {
    const showMore = await screen.findByTestId("conditions-more");
    act(() => showMore.focus());
    await user.keyboard("{Enter}");
    return showMore;
  };

  it.each<
    [
      string,
      (medplum: MockClient, title: string, date: string) => Promise<unknown>,
    ]
  >([
    [
      HEALTH_RECORDS_TAB.ALLERGIES.key,
      (medplum, text, date) =>
        createAllergyIntolerance(medplum, { text }, date),
    ],
    [
      HEALTH_RECORDS_TAB.MEASUREMENTS.key,
      (medplum, title, effectiveDateTime) =>
        createObservation(medplum, OBSERVATION_CATEGORY.VITAL_SIGNS, title, {
          effectiveDateTime,
        }),
    ],
    [HEALTH_RECORDS_TAB.FAMILY_HISTORY.key, createFamilyMemberHistory],
  ])(
    "moves focus to the first record that the last page of %s added",
    async (tabKey, createRecord) => {
      const user = userEvent.setup();
      const medplum = new MockClient({ profile: HomerSimpson });
      for (let index = 0; index <= constant.SEARCH_PAGE_SIZE; index += 1) {
        await createRecord(
          medplum,
          `Record ${index + 1}`,
          dayAfterStart(index),
        );
      }
      renderHealthRecords(
        medplum,
        `${routes.HEALTH_RECORDS}?${ROUTE_SEARCH_PARAMETER.TAB}=${tabKey}`,
      );

      await user.click(await screen.findByTestId(`${tabKey}-more`));

      await expectFocusOnRecord(tabKey);
      expect(screen.queryByTestId(`${tabKey}-more`)).not.toBeInTheDocument();
    },
  );

  it(
    "keeps focus on Show more while more pages remain, then moves it to the first record of the last page",
    async () => {
      const user = userEvent.setup();
      const medplum = new MockClient({ profile: HomerSimpson });
      await createConditions(medplum, 2 * constant.SEARCH_PAGE_SIZE + 1);
      renderHealthRecords(medplum);
      const showMore = await showMoreConditions(user);

      await waitFor(() =>
        expect(screen.getAllByTestId("conditions-record")).toHaveLength(
          2 * constant.SEARCH_PAGE_SIZE,
        ),
      );
      expect(screen.getByTestId("conditions-more")).toBe(showMore);
      expect(showMore).toHaveFocus();
      await user.keyboard("{Enter}");

      await expectFocusOnRecord("conditions", 2 * constant.SEARCH_PAGE_SIZE);
      expect(screen.getByTestId("conditions-status").textContent).toBe(
        `${2 * constant.SEARCH_PAGE_SIZE + 1} records shown`,
      );
    },
    EVERY_PAGE_TEST_TIME_LIMIT,
  );

  it(
    "leaves focus on the page itself while more pages remain, when it was on no control",
    async () => {
      const user = userEvent.setup();
      const medplum = new MockClient({ profile: HomerSimpson });
      await createConditions(medplum, 2 * constant.SEARCH_PAGE_SIZE + 1);
      const { holdAnswers, releaseAnswers } = controlSearches(medplum);
      renderHealthRecords(medplum);
      await screen.findByTestId("conditions-more");
      holdAnswers(RESOURCE_TYPE.CONDITION);
      const showMore = await showMoreConditions(user);

      act(() => showMore.blur());
      await releaseAnswers(RESOURCE_TYPE.CONDITION);

      await waitFor(() =>
        expect(screen.getAllByTestId("conditions-record")).toHaveLength(
          2 * constant.SEARCH_PAGE_SIZE,
        ),
      );
      expect(screen.getByTestId("conditions-more")).toBe(showMore);
      expect(document.body).toHaveFocus();
    },
    EVERY_PAGE_TEST_TIME_LIMIT,
  );

  it("moves focus to the last record listed when the last page adds none", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    await createConditions(medplum, constant.SEARCH_PAGE_SIZE + 1);
    interceptSearches(medplum, async (search, resourceType, query) => {
      const answer = await search();
      const { offset = 0 } = readSearchRequest(
        medplum,
        resourceType as ResourceType,
        query,
      );
      return resourceType === RESOURCE_TYPE.CONDITION && offset > 0
        ? { ...answer, entry: [], total: constant.SEARCH_PAGE_SIZE }
        : answer;
    });
    renderHealthRecords(medplum);

    await showMoreConditions(user);

    await expectFocusOnRecord("conditions", constant.SEARCH_PAGE_SIZE - 1);
    expect(screen.getAllByTestId("conditions-record")).toHaveLength(
      constant.SEARCH_PAGE_SIZE,
    );
  });

  it("moves focus to the record after the last one listed, not to a newer one of another kind that a retry added above", async () => {
    showDatesInChicago();
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    await createConditions(medplum, constant.SEARCH_PAGE_SIZE + 1);
    await createAllergyIntolerance(
      medplum,
      { text: "Penicillin" },
      "2026-10-20",
    );
    const { failingNames, holdAnswers, releaseAnswers } =
      controlSearches(medplum);
    failingNames.add(RESOURCE_TYPE.ALLERGY_INTOLERANCE);
    renderHealthRecords(medplum, routes.HEALTH_RECORDS);
    const allRecordsKey = ALL_HEALTH_RECORDS_TAB.key;
    const showMore = await screen.findByTestId(`${allRecordsKey}-more`);
    holdAnswers(RESOURCE_TYPE.CONDITION);
    await user.click(showMore);
    failingNames.clear();
    await user.click(await findRetryButton("health-records-error-retry"));
    await waitFor(() =>
      expect(
        screen.getAllByTestId(`${allRecordsKey}-record`)[0],
      ).toHaveTextContent("Penicillin"),
    );
    act(() => showMore.focus());

    await releaseAnswers(RESOURCE_TYPE.CONDITION);

    await expectFocusOnRecord(allRecordsKey, constant.SEARCH_PAGE_SIZE + 1);
    expect(document.activeElement).toHaveTextContent(/^Condition 1$/);
  });

  it("leaves focus where the patient moved it while the last page was on its way", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    await createConditions(medplum, constant.SEARCH_PAGE_SIZE + 1);
    const { holdAnswers, releaseAnswers } = controlSearches(medplum);
    renderHealthRecords(medplum);
    await screen.findByTestId("conditions-more");
    holdAnswers(RESOURCE_TYPE.CONDITION);
    await showMoreConditions(user);

    await user.tab({ shift: true });
    const movedTo = document.activeElement;
    await releaseAnswers(RESOURCE_TYPE.CONDITION);

    await waitFor(() =>
      expect(screen.queryByTestId("conditions-more")).not.toBeInTheDocument(),
    );
    expect(movedTo).toHaveFocus();
    expect(movedTo).not.toBe(document.body);
  });

  it("leaves focus on the tab the patient chose while the last page was on its way", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    await createConditions(medplum, constant.SEARCH_PAGE_SIZE + 1);
    const { holdAnswers, releaseAnswers } = controlSearches(medplum);
    renderHealthRecords(medplum);
    await screen.findByTestId("conditions-more");
    holdAnswers(RESOURCE_TYPE.CONDITION);
    await showMoreConditions(user);

    await openTab(user, HEALTH_RECORDS_TAB.ALLERGIES.key);
    await releaseAnswers(RESOURCE_TYPE.CONDITION);
    expect(
      screen.getByTestId(`${HEALTH_RECORDS_TAB.ALLERGIES.key}-tab`),
    ).toHaveFocus();
    await openTab(user, HEALTH_RECORDS_TAB.CONDITIONS.key);

    expect(await screen.findAllByTestId("conditions-record")).toHaveLength(
      constant.SEARCH_PAGE_SIZE + 1,
    );
    expect(screen.getByTestId("conditions-tab")).toHaveFocus();
  });

  it("moves focus to the first record added when the patient returned to the tab, and to Show more, before the last page arrived", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    await createConditions(medplum, constant.SEARCH_PAGE_SIZE + 1);
    const { holdAnswers, releaseAnswers } = controlSearches(medplum);
    renderHealthRecords(medplum);
    await screen.findByTestId("conditions-more");
    holdAnswers(RESOURCE_TYPE.CONDITION);
    await showMoreConditions(user);
    await openTab(user, HEALTH_RECORDS_TAB.ALLERGIES.key);
    await openTab(user, HEALTH_RECORDS_TAB.CONDITIONS.key);
    const showMore = await screen.findByTestId("conditions-more");
    act(() => showMore.focus());

    await releaseAnswers(RESOURCE_TYPE.CONDITION);

    await expectFocusOnRecord("conditions");
  });

  it("keeps focus on Show more when the last page cannot be read, and moves it to the first record added once Show more reads it", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    await createConditions(medplum, constant.SEARCH_PAGE_SIZE + 1);
    const { failingNames } = controlSearches(medplum);
    renderHealthRecords(medplum);
    await screen.findByTestId("conditions-more");
    failingNames.add(RESOURCE_TYPE.CONDITION);
    const showMore = await showMoreConditions(user);

    expect(await screen.findByTestId("health-records-error")).toHaveTextContent(
      constant.DEFAULT_ERROR_MESSAGE,
    );
    expect(showMore).toHaveFocus();
    failingNames.clear();
    await user.keyboard("{Enter}");

    await expectFocusOnRecord("conditions");
    expect(
      screen.queryByTestId("health-records-error"),
    ).not.toBeInTheDocument();
  });

  it(
    "leaves focus in the search box when a search leaves no Show more",
    async () => {
      const user = userEvent.setup();
      const medplum = new MockClient({ profile: HomerSimpson });
      await createConditions(medplum, constant.SEARCH_PAGE_SIZE + 1);
      answerAsServer(medplum);
      renderHealthRecords(medplum);
      await screen.findByTestId("conditions-more");

      await searchRecords(user, "101");

      await waitFor(
        () =>
          expect(screen.getAllByTestId("conditions-record")).toHaveLength(1),
        FIRST_PAGE_WAIT,
      );
      expect(screen.queryByTestId("conditions-more")).not.toBeInTheDocument();
      expect(getSearchBox()).toHaveFocus();
    },
    EVERY_PAGE_TEST_TIME_LIMIT,
  );
});
