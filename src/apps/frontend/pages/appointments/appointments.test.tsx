import {
  createReference,
  getReferenceString,
  isResource,
  Operator,
  toAppointmentSiteReference,
  tryParseReference,
  type SearchRequest,
  type WithId,
} from "@medplum/core";
import type {
  Appointment,
  AppointmentParticipant,
  Bundle,
  Location,
  Reference,
  ResourceType,
} from "@medplum/fhirtypes";
import { HomerSimpson, MockClient } from "@medplum/mock";
import {
  cleanup,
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
import { describe, expect, it, vi } from "vitest";

import constant from "../../constants";
import {
  APPOINTMENT_PARTICIPANT_STATUS,
  APPOINTMENT_STATUS,
  RESOURCE_TYPE,
  SEARCH_ENTRY_MODE,
  SEARCH_PARAMETER,
} from "../../constants/fhir";
import routes, { ROUTE_SEARCH_PARAMETER } from "../../constants/routes";
import {
  AppointmentListProvider,
  BookingAccessProvider,
  PatientProvider,
  RecordSourceProvider,
} from "../../providers";
import { expectFocusOnRecord } from "../../test-added-record-focus";
import { answerJustAfter, holdAnswer } from "../../test-late-answer";
import {
  addListedOrganizations,
  createRecordSources,
  harborLaboratory,
  interceptSearches,
  internalServerErrorResponse,
  mapleDental,
  MINUTE_IN_MILLISECONDS,
  networkFailure,
  newPatient,
  oakDermatology,
  RECEIVED_AT,
  readSearchRequest,
  receiveRecordsAt,
  searchAsServer,
} from "../../test-medplum";
import { TestProviders } from "../../test-providers";
import {
  buildRecordListSearch,
  readShownAddressSearch,
} from "../../test-record-address";
import {
  ALL_SOURCES,
  chooseRecordSource,
  isSearchOfEverySource,
} from "../../test-record-filter";
import {
  controlSearches,
  expectFocusLeftWhereMoved,
  expectNoticeThroughRetries,
  failBehindNotice,
  WAYS_TO_MOVE_ON,
} from "../../test-retry-notice";
import { ShownAddressSearch } from "../../test-shown-address";
import { showDatesInChicago, showDatesInTimeZone } from "../../test-time-zone";
import {
  EVERY_PAGE_TEST_TIME_LIMIT,
  FIRST_PAGE_WAIT,
} from "../../test-timeouts";
import { VISIT_TIME_CASES } from "../../test-visit-time";
import Appointments from "./appointments.page";

const UPCOMING = "upcoming";
const PAST_VISITS = "past-visits";
const homer = createReference(HomerSimpson);
const doctor = {
  reference: `${RESOURCE_TYPE.PRACTITIONER}/mira-chen`,
  display: "Dr. Mira Synthetic",
};
const dentist = {
  reference: `${RESOURCE_TYPE.PRACTITIONER}/lena-park`,
  display: "Dr. Lena Synthetic",
};

type User = ReturnType<typeof userEvent.setup>;

const isVisitPlaceInclude = ({
  resourceType,
  searchParam,
}: NonNullable<SearchRequest["include"]>[number]) =>
  resourceType === RESOURCE_TYPE.APPOINTMENT &&
  searchParam === SEARCH_PARAMETER.LOCATION;

const addVisitPlaces = async (
  medplum: MockClient,
  bundle: Bundle,
  searchRequest: SearchRequest,
): Promise<Bundle> => {
  if (!searchRequest.include?.some(isVisitPlaceInclude)) {
    return bundle;
  }
  const placeReferences = (bundle.entry ?? [])
    .flatMap(({ resource }) =>
      isResource<Appointment>(resource, RESOURCE_TYPE.APPOINTMENT)
        ? resource.participant.map(({ actor }) => actor)
        : [],
    )
    .filter(
      (actor): actor is Reference<Location> =>
        tryParseReference(actor)?.[0] === RESOURCE_TYPE.LOCATION,
    );
  const places = await Promise.all(
    placeReferences.map((reference) => medplum.readReference(reference)),
  );
  return {
    ...bundle,
    entry: [
      ...(bundle.entry ?? []),
      ...places.map((resource) => ({
        resource,
        search: { mode: SEARCH_ENTRY_MODE.INCLUDE },
      })),
    ],
  };
};

const answerVisitsAsServer = (
  medplum: MockClient,
  waitBefore: (
    resourceType: string,
    searchRequest: SearchRequest,
  ) => Promise<void> = async () => {},
  arePlacesReadable = true,
) =>
  interceptSearches(medplum, async (_, resourceType, query, options) => {
    const searchRequest = readSearchRequest(
      medplum,
      resourceType as ResourceType,
      query,
    );
    await waitBefore(resourceType, searchRequest);
    const bundle = await addListedOrganizations(
      medplum,
      await searchAsServer(medplum, resourceType, query, options),
      resourceType,
    );
    return arePlacesReadable
      ? addVisitPlaces(medplum, bundle, searchRequest)
      : bundle;
  });

const createPlace = (
  medplum: MockClient,
  name: string,
  line: string,
): Promise<Location> =>
  medplum.createResource<Location>({
    resourceType: RESOURCE_TYPE.LOCATION,
    name,
    address: { line: [line], city: "Austin", state: "TX" },
  });

const takePart = (
  actor: NonNullable<AppointmentParticipant["actor"]>,
): AppointmentParticipant => ({
  actor,
  status: APPOINTMENT_PARTICIPANT_STATUS.ACCEPTED,
});

const createVisit = (
  medplum: MockClient,
  description: string,
  start: string | undefined,
  overrides: Partial<Appointment> = {},
): Promise<WithId<Appointment>> =>
  medplum.createResource<Appointment>({
    resourceType: RESOURCE_TYPE.APPOINTMENT,
    status: APPOINTMENT_STATUS.BOOKED,
    description,
    start,
    end:
      start &&
      new Date(
        new Date(start).getTime() + 30 * MINUTE_IN_MILLISECONDS,
      ).toISOString(),
    participant: [takePart(homer)],
    ...overrides,
  });

const createDailyVisits = async (
  medplum: MockClient,
  visitCount: number,
  overrides: Partial<Appointment> = {},
) => {
  for (let index = 0; index < visitCount; index += 1) {
    await createVisit(
      medplum,
      `Visit ${index + 1}`,
      new Date(Date.UTC(2020, 0, 1 + index, 15)).toISOString(),
      { status: APPOINTMENT_STATUS.FULFILLED, ...overrides },
    );
  }
};

const createEleanorsVisits = async (medplum: MockClient) => {
  await createRecordSources(medplum, [oakDermatology, mapleDental]);
  const oakOffice = await createPlace(
    medplum,
    oakDermatology.name,
    "120 Example Lane",
  );
  const mapleOffice = await createPlace(
    medplum,
    mapleDental.name,
    "300 Placeholder Avenue",
  );
  const careReview = await createVisit(
    medplum,
    "Care review",
    "2026-11-03T16:30:00.000Z",
    {
      meta: { source: oakDermatology.address },
      participant: [
        takePart(homer),
        takePart(doctor),
        takePart(createReference(oakOffice)),
      ],
      patientInstruction:
        "Bring your medication list, insurance information, and questions.",
    },
  );
  const eczemaVisit = await createVisit(
    medplum,
    "Eczema visit",
    "2026-10-20T14:00:00.000Z",
    {
      status: APPOINTMENT_STATUS.FULFILLED,
      meta: { source: oakDermatology.address },
      participant: [
        takePart(homer),
        takePart(doctor),
        takePart(createReference(oakOffice)),
      ],
    },
  );
  const dentalCheckup = await createVisit(
    medplum,
    "Dental checkup",
    "2025-04-08T19:00:00.000Z",
    {
      status: APPOINTMENT_STATUS.FULFILLED,
      meta: { source: mapleDental.address },
      participant: [
        takePart(homer),
        takePart(dentist),
        takePart(createReference(mapleOffice)),
      ],
    },
  );
  return { careReview, dentalCheckup, eczemaVisit };
};

const renderAppointments = (
  medplum: MockClient,
  path: InitialEntry = routes.APPOINTMENTS,
) => {
  const router = createMemoryRouter(
    [
      {
        path: routes.APPOINTMENTS,
        element: (
          <AppointmentListProvider>
            <Appointments />
            <ShownAddressSearch />
          </AppointmentListProvider>
        ),
      },
    ],
    { initialEntries: [path] },
  );
  render(
    <TestProviders medplum={medplum}>
      <PatientProvider>
        <BookingAccessProvider>
          <RecordSourceProvider>
            <RouterProvider router={router} />
          </RecordSourceProvider>
        </BookingAccessProvider>
      </PatientProvider>
    </TestProviders>,
  );
  return router;
};

const openTab = async (user: User, tabKey: string) => {
  await user.click(screen.getByTestId(`${tabKey}-tab`));
  return screen.getByTestId(`${tabKey}-panel`);
};

const listVisitCards = (panel: HTMLElement, tabKey: string) =>
  within(panel).findAllByTestId(`${tabKey}-record`);

const readCard = (card: HTMLElement, tabKey: string) => ({
  place: within(card).queryByTestId(`${tabKey}-record-place`)?.textContent,
  status: within(card).getByTestId(`${tabKey}-record-status`).textContent,
  title: within(card).getByTestId(`${tabKey}-record-title`).textContent,
  when: within(card).queryByTestId(`${tabKey}-record-when`)?.textContent,
});

const listVisitTitles = async (panel: HTMLElement, tabKey: string) =>
  (await listVisitCards(panel, tabKey)).map(
    (card) => readCard(card, tabKey).title,
  );

const readTabVisits = async (panel: HTMLElement, tabKey: string) => {
  await waitFor(() =>
    expect(
      within(panel).queryAllByTestId(new RegExp(`^${tabKey}-(record|empty)$`)),
    ).not.toEqual([]),
  );
  return within(panel)
    .queryAllByTestId(`${tabKey}-record`)
    .map((card) => {
      const { status, title, when } = readCard(card, tabKey);
      return { status, title, when };
    });
};

const readTabVisitTitles = async (panel: HTMLElement, tabKey: string) =>
  (await readTabVisits(panel, tabKey)).map(({ title }) => title);

const getRetryButton = () =>
  within(screen.getByTestId("appointments-error-retry")).getByRole("button");

const findVisitSearch = (
  medplum: MockClient,
  calls: Parameters<MockClient["search"]>[],
  endOperator: Operator,
) =>
  calls
    .filter(([resourceType]) => resourceType === RESOURCE_TYPE.APPOINTMENT)
    .map(([resourceType, query, options]) => ({
      options,
      searchRequest: readSearchRequest(medplum, resourceType, query),
    }))
    .find(({ searchRequest }) =>
      searchRequest.filters?.some(
        ({ code, operator }) =>
          code === SEARCH_PARAMETER.END && operator === endOperator,
      ),
    );

const listVisitSearchMoments = (
  medplum: MockClient,
  calls: Parameters<MockClient["search"]>[],
) =>
  calls
    .filter(([resourceType]) => resourceType === RESOURCE_TYPE.APPOINTMENT)
    .map(
      ([resourceType, query]) =>
        readSearchRequest(medplum, resourceType, query).filters?.find(
          ({ code }) => code === SEARCH_PARAMETER.END,
        )?.value,
    );

describe("Appointments", () => {
  it("shows whose record it is, the title, and a tab for upcoming and for past visits with upcoming open", async () => {
    renderAppointments(new MockClient({ profile: HomerSimpson }));

    expect(screen.getByTestId("appointments-record-owner")).toHaveTextContent(
      "Your record · Homer Simpson",
    );
    expect(screen.getByTestId("appointments")).toHaveTextContent(
      "AppointmentsUpcoming visits and past visits.",
    );
    expect(
      [UPCOMING, PAST_VISITS].map(
        (tabKey) => screen.getByTestId(`${tabKey}-tab`).textContent,
      ),
    ).toEqual(["Upcoming", "Past visits"]);
    expect(screen.getByTestId(`${UPCOMING}-tab`)).toHaveAttribute(
      "aria-selected",
      "true",
    );
    expect(await screen.findByTestId(`${UPCOMING}-empty`)).toBeInTheDocument();
  });

  it("lists the care review under Upcoming as Scheduled, with its day and time in the patient's time zone, its clinician, its clinic and the clinic's address", async () => {
    receiveRecordsAt(RECEIVED_AT);
    showDatesInChicago();
    const medplum = new MockClient({ profile: HomerSimpson });
    await createEleanorsVisits(medplum);
    answerVisitsAsServer(medplum);

    renderAppointments(medplum);

    const [card] = await listVisitCards(
      screen.getByTestId(`${UPCOMING}-panel`),
      UPCOMING,
    );
    await waitFor(() =>
      expect(readCard(card, UPCOMING)).toEqual({
        place: `Dr. Mira Synthetic · ${oakDermatology.name} · 120 Example Lane, Austin, TX`,
        status: "Scheduled",
        title: "Care review",
        when: "November 3, 2026 · 10:30 AM Central Time",
      }),
    );
    expect(within(card).getByTestId(`${UPCOMING}-record-title`).tagName).toBe(
      "H2",
    );
    const title = screen.getByTestId("appointments-title");
    expect(title.tagName).toBe("H1");
    expect(title).toHaveTextContent(/^Appointments$/);
  });

  it("names the site Medplum's scheduling records on a visit, reading the sites the visits share in one request", async () => {
    const medplum = new MockClient({ profile: HomerSimpson });
    const site = (await createPlace(
      medplum,
      "Oak Synthetic Dermatology office",
      "120 Example Lane",
    )) as WithId<Location>;
    for (const [description, daysAhead] of [
      ["Skin check", 2],
      ["Mole review", 3],
    ] as const) {
      await createVisit(
        medplum,
        description,
        new Date(
          Date.now() + daysAhead * 24 * 60 * MINUTE_IN_MILLISECONDS,
        ).toISOString(),
        {
          participant: [takePart(homer), takePart(doctor)],
          supportingInformation: [toAppointmentSiteReference(site)],
        },
      );
    }
    answerVisitsAsServer(medplum);
    const batch = vi.spyOn(medplum, "executeBatch");

    renderAppointments(medplum);

    const panel = screen.getByTestId(`${UPCOMING}-panel`);
    await waitFor(async () =>
      expect(
        (await listVisitCards(panel, UPCOMING)).map(
          (card) => readCard(card, UPCOMING).place,
        ),
      ).toEqual([
        "Dr. Mira Synthetic · Oak Synthetic Dermatology office · 120 Example Lane, Austin, TX",
        "Dr. Mira Synthetic · Oak Synthetic Dermatology office · 120 Example Lane, Austin, TX",
      ]),
    );
    expect(
      batch.mock.calls
        .map(([bundle]) =>
          (bundle.entry ?? []).map(({ request }) => request?.url),
        )
        .filter((urls) =>
          urls.some((url) => url?.startsWith(RESOURCE_TYPE.LOCATION)),
        ),
    ).toEqual([[getReferenceString(site)]]);
  });

  it("names the clinic once on a visit whose place could not be read and that names its place by the clinic's name, on its card and in its details", async () => {
    showDatesInChicago();
    receiveRecordsAt(RECEIVED_AT);
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    await createRecordSources(medplum, [oakDermatology]);
    await createVisit(medplum, "Care review", "2026-11-03T16:30:00.000Z", {
      meta: { source: oakDermatology.address },
      participant: [
        takePart(homer),
        takePart(doctor),
        takePart({
          reference: `${RESOURCE_TYPE.LOCATION}/unreadable-office`,
          display: oakDermatology.name,
        }),
      ],
    });
    answerVisitsAsServer(medplum, async () => {}, false);

    renderAppointments(medplum);

    const [card] = await listVisitCards(
      screen.getByTestId(`${UPCOMING}-panel`),
      UPCOMING,
    );
    await waitFor(() =>
      expect(readCard(card, UPCOMING).place).toBe(
        `Dr. Mira Synthetic · ${oakDermatology.name}`,
      ),
    );
    await user.click(within(card).getByTestId(`${UPCOMING}-record-view`));
    const details = within(
      await screen.findByTestId("appointment-dialog"),
    ).getByTestId("appointment-details");
    expect(
      Array.from(details.children, ({ textContent }) => textContent),
    ).toEqual([
      "Patient",
      "Homer Simpson",
      "Visit",
      "Care review",
      "When",
      "November 3, 2026 · 10:30 AM Central Time",
      "Provider",
      "Dr. Mira Synthetic",
      "Clinic",
      oakDermatology.name,
    ]);
  });

  it("sets apart the places of a visit at two of them, and names a place listed twice once, on its card and in its details", async () => {
    receiveRecordsAt(RECEIVED_AT);
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    await createRecordSources(medplum, [oakDermatology]);
    const oakOffice = await createPlace(
      medplum,
      oakDermatology.name,
      "120 Example Lane",
    );
    const laboratoryOffice = await createPlace(
      medplum,
      harborLaboratory.name,
      "45 Sample Street",
    );
    await createVisit(medplum, "Care review", "2026-11-03T16:30:00.000Z", {
      meta: { source: oakDermatology.address },
      participant: [
        takePart(homer),
        takePart(doctor),
        takePart(createReference(oakOffice)),
        takePart(createReference(laboratoryOffice)),
        takePart(createReference(oakOffice)),
      ],
    });
    answerVisitsAsServer(medplum);
    renderAppointments(medplum);
    const places =
      "120 Example Lane, Austin, TX · 45 Sample Street, Austin, TX";

    const [card] = await listVisitCards(
      screen.getByTestId(`${UPCOMING}-panel`),
      UPCOMING,
    );
    await waitFor(() =>
      expect(readCard(card, UPCOMING).place).toBe(
        `Dr. Mira Synthetic · ${oakDermatology.name} · ${places}`,
      ),
    );
    await user.click(within(card).getByTestId(`${UPCOMING}-record-view`));

    const details = within(
      await screen.findByTestId("appointment-dialog"),
    ).getByTestId("appointment-details");
    expect(
      Array.from(details.children, ({ textContent }) => textContent).slice(-2),
    ).toEqual(["Location", places]);
  });

  it("lists upcoming visits soonest first, and past visits newest first on their own tab", async () => {
    receiveRecordsAt(RECEIVED_AT);
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    await createEleanorsVisits(medplum);
    await createVisit(medplum, "Skin check", "2026-12-01T16:00:00.000Z");
    await createVisit(medplum, "Flu shot", "2026-10-01T15:00:00.000Z", {
      status: APPOINTMENT_STATUS.FULFILLED,
    });
    answerVisitsAsServer(medplum);
    renderAppointments(medplum);

    expect(
      await listVisitTitles(screen.getByTestId(`${UPCOMING}-panel`), UPCOMING),
    ).toEqual(["Care review", "Skin check"]);

    const pastPanel = await openTab(user, PAST_VISITS);

    expect(await listVisitTitles(pastPanel, PAST_VISITS)).toEqual([
      "Eczema visit",
      "Flu shot",
      "Dental checkup",
    ]);
    expect(
      readCard((await listVisitCards(pastPanel, PAST_VISITS))[0], PAST_VISITS)
        .status,
    ).toBe("Completed");
  });

  it("places a visit by its time, not its status: a canceled visit next week is upcoming, and a booked visit that has passed is past, each as the clinic recorded it", async () => {
    receiveRecordsAt(RECEIVED_AT);
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    await createVisit(medplum, "Patch test", "2026-11-04T15:00:00.000Z", {
      status: APPOINTMENT_STATUS.CANCELLED,
    });
    await createVisit(medplum, "Skin check", "2026-10-27T15:00:00.000Z");
    answerVisitsAsServer(medplum);
    renderAppointments(medplum);

    const [upcomingCard] = await listVisitCards(
      screen.getByTestId(`${UPCOMING}-panel`),
      UPCOMING,
    );
    expect(readCard(upcomingCard, UPCOMING)).toMatchObject({
      status: "Canceled",
      title: "Patch test",
    });

    const [pastCard] = await listVisitCards(
      await openTab(user, PAST_VISITS),
      PAST_VISITS,
    );
    expect(readCard(pastCard, PAST_VISITS)).toMatchObject({
      status: "Scheduled",
      title: "Skin check",
    });
  });

  it.each([
    {
      moment: "10:10",
      now: "2026-11-03T16:10:00.000Z",
      pastTitles: ["Eczema visit"],
      upcomingTitles: ["Care review", "Skin check"],
    },
    {
      moment: "10:31",
      now: "2026-11-03T16:31:00.000Z",
      pastTitles: ["Care review", "Eczema visit"],
      upcomingTitles: ["Skin check"],
    },
  ])(
    "lists a visit from 10:00 to 10:30 by when it ends, seen at $moment: Upcoming soonest first, and Past visits newest first",
    async ({ now, pastTitles, upcomingTitles }) => {
      receiveRecordsAt(now);
      showDatesInChicago();
      const user = userEvent.setup();
      const medplum = new MockClient({ profile: HomerSimpson });
      await createVisit(medplum, "Skin check", "2026-11-04T15:00:00.000Z");
      await createVisit(medplum, "Eczema visit", "2026-11-02T21:00:00.000Z");
      await createVisit(medplum, "Care review", "2026-11-03T16:00:00.000Z");
      answerVisitsAsServer(medplum);
      renderAppointments(medplum);

      expect(
        await readTabVisitTitles(
          screen.getByTestId(`${UPCOMING}-panel`),
          UPCOMING,
        ),
      ).toEqual(upcomingTitles);
      expect(
        await readTabVisitTitles(await openTab(user, PAST_VISITS), PAST_VISITS),
      ).toEqual(pastTitles);
    },
  );

  it.each(
    [
      {
        firstOpenedAt: "2026-11-03T15:55:00.000Z",
        laterOpenedAt: "2026-11-03T16:05:00.000Z",
        moment: "starts",
      },
      {
        firstOpenedAt: "2026-11-03T16:29:00.000Z",
        laterOpenedAt: "2026-11-03T16:31:00.000Z",
        moment: "ends",
      },
    ].flatMap((openedAt) =>
      [
        { firstOpened: UPCOMING, laterOpened: PAST_VISITS },
        { firstOpened: PAST_VISITS, laterOpened: UPCOMING },
      ].map((opened) => ({ ...openedAt, ...opened })),
    ),
  )(
    "lists a visit from 10:00 to 10:30 under Upcoming only, however often the patient changes tab or source, when $firstOpened is opened just before the visit $moment and $laterOpened just after",
    async ({ firstOpened, firstOpenedAt, laterOpened, laterOpenedAt }) => {
      receiveRecordsAt(firstOpenedAt);
      const user = userEvent.setup();
      const medplum = new MockClient({ profile: HomerSimpson });
      await createRecordSources(medplum, [oakDermatology, mapleDental]);
      await createVisit(medplum, "Care review", "2026-11-03T16:00:00.000Z", {
        meta: { source: oakDermatology.address },
      });
      answerVisitsAsServer(medplum);
      renderAppointments(
        medplum,
        `${routes.APPOINTMENTS}${buildRecordListSearch(firstOpened)}`,
      );
      const expectVisitUnderUpcomingOnly = async (tabKey: string) =>
        expect(
          await readTabVisitTitles(await openTab(user, tabKey), tabKey),
        ).toEqual(tabKey === UPCOMING ? ["Care review"] : []);
      await expectVisitUnderUpcomingOnly(firstOpened);
      vi.setSystemTime(laterOpenedAt);

      await expectVisitUnderUpcomingOnly(laterOpened);
      await expectVisitUnderUpcomingOnly(firstOpened);
      await chooseRecordSource(user, mapleDental.name);
      await screen.findByTestId(`${firstOpened}-no-match`);
      await chooseRecordSource(user, ALL_SOURCES);

      await expectVisitUnderUpcomingOnly(firstOpened);
      await expectVisitUnderUpcomingOnly(laterOpened);
    },
  );

  it(
    "splits both tabs, and every further page of past visits, at the moment the page opened, and at a new moment when the patient opens the page again",
    async () => {
      receiveRecordsAt(RECEIVED_AT);
      const user = userEvent.setup();
      const medplum = new MockClient({ profile: HomerSimpson });
      await createDailyVisits(medplum, constant.SEARCH_PAGE_SIZE + 1);
      const search = answerVisitsAsServer(medplum);
      renderAppointments(medplum);
      await screen.findByTestId(`${UPCOMING}-empty`);
      vi.setSystemTime(Date.parse(RECEIVED_AT) + 30 * MINUTE_IN_MILLISECONDS);
      await openTab(user, PAST_VISITS);
      const moreButton = await screen.findByTestId(
        `${PAST_VISITS}-more`,
        {},
        FIRST_PAGE_WAIT,
      );
      const openedAgainAt = new Date(
        Date.parse(RECEIVED_AT) + 60 * MINUTE_IN_MILLISECONDS,
      ).toISOString();
      vi.setSystemTime(openedAgainAt);
      await user.click(moreButton);
      await waitFor(
        () => expect(moreButton).not.toBeInTheDocument(),
        FIRST_PAGE_WAIT,
      );
      expect(listVisitSearchMoments(medplum, search.mock.calls)).toEqual([
        RECEIVED_AT,
        RECEIVED_AT,
        RECEIVED_AT,
      ]);
      cleanup();
      search.mockClear();

      renderAppointments(medplum);

      await screen.findByTestId(`${UPCOMING}-empty`);
      expect(listVisitSearchMoments(medplum, search.mock.calls)).toEqual([
        openedAgainAt,
      ]);
    },
    EVERY_PAGE_TEST_TIME_LIMIT,
  );

  it("orders both tabs by when each visit starts, not by when it ends", async () => {
    receiveRecordsAt(RECEIVED_AT);
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    for (const [title, start, end] of [
      ["Long review", "2026-11-05T16:00:00.000Z", "2026-11-05T18:00:00.000Z"],
      ["Short check", "2026-11-05T16:30:00.000Z", "2026-11-05T16:45:00.000Z"],
      [
        "Long procedure",
        "2026-10-01T15:00:00.000Z",
        "2026-10-01T17:00:00.000Z",
      ],
      [
        "Quick follow-up",
        "2026-10-01T15:30:00.000Z",
        "2026-10-01T15:45:00.000Z",
      ],
    ]) {
      await createVisit(medplum, title, start, { end });
    }
    answerVisitsAsServer(medplum);
    renderAppointments(medplum);

    expect(
      await readTabVisitTitles(
        screen.getByTestId(`${UPCOMING}-panel`),
        UPCOMING,
      ),
    ).toEqual(["Long review", "Short check"]);
    expect(
      await readTabVisitTitles(await openTab(user, PAST_VISITS), PAST_VISITS),
    ).toEqual(["Quick follow-up", "Long procedure"]);
  });

  it.each(VISIT_TIME_CASES)(
    "lists a visit $visitTime.description in $visitTime.timeZone under Upcoming until it ends and under Past visits after, in the patient's time zone, seen $moment",
    async ({ hasEnded, now, visitTime }) => {
      receiveRecordsAt(now);
      showDatesInTimeZone(visitTime.timeZone);
      const user = userEvent.setup();
      const medplum = new MockClient({ profile: HomerSimpson });
      await createVisit(medplum, "Care review", visitTime.start, {
        end: visitTime.end,
      });
      answerVisitsAsServer(medplum);
      renderAppointments(medplum);
      const listedVisit = {
        status: "Scheduled",
        title: "Care review",
        when: visitTime.scheduledText,
      };

      expect(
        await readTabVisits(screen.getByTestId(`${UPCOMING}-panel`), UPCOMING),
      ).toEqual(hasEnded ? [] : [listedVisit]);
      expect(
        await readTabVisits(await openTab(user, PAST_VISITS), PAST_VISITS),
      ).toEqual(hasEnded ? [listedVisit] : []);
    },
  );

  it.each(
    [
      ["America/Chicago", "December 23, 2026 · 2:16 PM Central Time"],
      ["Asia/Kolkata", "December 24, 2026 · 1:46 AM India Standard Time"],
      ["Pacific/Auckland", "December 24, 2026 · 9:16 AM New Zealand Time"],
      ["Pacific/Kiritimati", "December 24, 2026 · 10:16 AM Line Islands Time"],
      [
        "Pacific/Pago_Pago",
        "December 23, 2026 · 9:16 AM American Samoa Standard Time",
      ],
    ].flatMap(([timeZone, when]) =>
      [
        {
          hasEnded: false,
          moment: "three days after it began",
          now: "2026-12-26T18:00:00.000Z",
        },
        {
          hasEnded: false,
          moment: "the moment it ends",
          now: "2027-01-06T20:16:00.000Z",
        },
        {
          hasEnded: true,
          moment: "a millisecond after it ends",
          now: "2027-01-06T20:16:00.001Z",
        },
      ].map((stayMoment) => ({ ...stayMoment, timeZone, when })),
    ),
  )(
    "lists a booked stay of 14 days first under Upcoming until it ends and under Past visits after, beside a later visit, in $timeZone, seen $moment",
    async ({ hasEnded, now, timeZone, when }) => {
      receiveRecordsAt(now);
      showDatesInTimeZone(timeZone);
      const user = userEvent.setup();
      const medplum = new MockClient({ profile: HomerSimpson });
      await createVisit(medplum, "Skin check", "2027-01-20T15:00:00.000Z");
      await createVisit(medplum, "Hospital stay", "2026-12-23T20:16:00.000Z", {
        end: "2027-01-06T20:16:00.000Z",
      });
      answerVisitsAsServer(medplum);
      renderAppointments(medplum);
      const stay = { status: "Scheduled", title: "Hospital stay", when };

      const upcomingVisits = await readTabVisits(
        screen.getByTestId(`${UPCOMING}-panel`),
        UPCOMING,
      );
      const pastVisits = await readTabVisits(
        await openTab(user, PAST_VISITS),
        PAST_VISITS,
      );
      expect(upcomingVisits.map(({ title }) => title)).toEqual(
        hasEnded ? ["Skin check"] : ["Hospital stay", "Skin check"],
      );
      expect(pastVisits).toEqual(hasEnded ? [stay] : []);
      expect([...upcomingVisits, ...pastVisits]).toContainEqual(stay);
    },
  );

  it.each(
    [
      { label: "Canceled", status: APPOINTMENT_STATUS.CANCELLED },
      { label: "Completed", status: APPOINTMENT_STATUS.FULFILLED },
      { label: "Missed", status: APPOINTMENT_STATUS.NO_SHOW },
    ].flatMap((recordedStatus) =>
      [
        { hasEnded: false, moment: "while its time runs", now: RECEIVED_AT },
        {
          hasEnded: true,
          moment: "once it has ended",
          now: "2026-10-28T21:30:00.001Z",
        },
      ].map((visitMoment) => ({ ...recordedStatus, ...visitMoment })),
    ),
  )(
    "lists a visit the clinic has marked $label by when it ends too, as the clinic recorded it, $moment",
    async ({ hasEnded, label, now, status }) => {
      receiveRecordsAt(now);
      showDatesInChicago();
      const user = userEvent.setup();
      const medplum = new MockClient({ profile: HomerSimpson });
      await createVisit(medplum, "Patch test", "2026-10-28T21:00:00.000Z", {
        status,
      });
      answerVisitsAsServer(medplum);
      renderAppointments(medplum);
      const recordedVisit = {
        status: label,
        title: "Patch test",
        when: "October 28, 2026 · 4:00 PM Central Time",
      };

      expect(
        await readTabVisits(screen.getByTestId(`${UPCOMING}-panel`), UPCOMING),
      ).toEqual(hasEnded ? [] : [recordedVisit]);
      expect(
        await readTabVisits(await openTab(user, PAST_VISITS), PAST_VISITS),
      ).toEqual(hasEnded ? [recordedVisit] : []);
    },
  );

  it(
    "lists a visit that has started first under Upcoming, before every page of visits still to come",
    async () => {
      receiveRecordsAt(RECEIVED_AT);
      const medplum = new MockClient({ profile: HomerSimpson });
      for (let index = 0; index < constant.SEARCH_PAGE_SIZE; index += 1) {
        await createVisit(
          medplum,
          `Visit ${index + 1}`,
          new Date(Date.UTC(2026, 10, 1 + index, 15)).toISOString(),
        );
      }
      await createVisit(medplum, "Started visit", "2026-10-28T21:00:00.000Z");
      answerVisitsAsServer(medplum);

      renderAppointments(medplum);

      const panel = screen.getByTestId(`${UPCOMING}-panel`);
      await waitFor(
        async () =>
          expect(await listVisitCards(panel, UPCOMING)).toHaveLength(
            constant.SEARCH_PAGE_SIZE + 1,
          ),
        FIRST_PAGE_WAIT,
      );
      const titles = await listVisitTitles(panel, UPCOMING);
      expect(titles.slice(0, 2)).toEqual(["Started visit", "Visit 1"]);
      expect(titles.at(-1)).toBe(`Visit ${constant.SEARCH_PAGE_SIZE}`);
    },
    EVERY_PAGE_TEST_TIME_LIMIT,
  );

  it(
    "lists a visit that has just ended first under Past visits, leaves out one still going on, and lists the older ones when the patient asks for more",
    async () => {
      receiveRecordsAt(RECEIVED_AT);
      const user = userEvent.setup();
      const medplum = new MockClient({ profile: HomerSimpson });
      await createVisit(medplum, "Ended visit", "2026-10-28T20:40:00.000Z", {
        end: "2026-10-28T21:09:59.999Z",
      });
      await createVisit(medplum, "Visit going on", "2026-10-28T21:05:00.000Z");
      await createDailyVisits(medplum, constant.SEARCH_PAGE_SIZE);
      answerVisitsAsServer(medplum);
      renderAppointments(medplum, `${routes.APPOINTMENTS}?tab=${PAST_VISITS}`);
      const panel = screen.getByTestId(`${PAST_VISITS}-panel`);
      await screen.findByTestId(`${PAST_VISITS}-more`, {}, FIRST_PAGE_WAIT);
      const firstPage = await listVisitTitles(panel, PAST_VISITS);
      expect(firstPage).toHaveLength(constant.SEARCH_PAGE_SIZE);
      expect(firstPage.slice(0, 2)).toEqual([
        "Ended visit",
        `Visit ${constant.SEARCH_PAGE_SIZE}`,
      ]);

      await user.click(screen.getByTestId(`${PAST_VISITS}-more`));

      await waitFor(
        async () =>
          expect(await listVisitCards(panel, PAST_VISITS)).toHaveLength(
            constant.SEARCH_PAGE_SIZE + 1,
          ),
        FIRST_PAGE_WAIT,
      );
      const everyPage = await listVisitTitles(panel, PAST_VISITS);
      expect(everyPage).not.toContain("Visit going on");
      expect(everyPage.at(-1)).toBe("Visit 1");
    },
    EVERY_PAGE_TEST_TIME_LIMIT,
  );

  it("leaves out a visit entered in error, a visit with no start, and another patient's visit, on both tabs", async () => {
    receiveRecordsAt(RECEIVED_AT);
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    await createVisit(medplum, "Care review", "2026-11-03T16:30:00.000Z");
    await createVisit(medplum, "Eczema visit", "2026-10-20T14:00:00.000Z");
    for (const [title, start] of [
      ["Mistaken future visit", "2026-11-05T16:00:00.000Z"],
      ["Mistaken past visit", "2026-10-05T16:00:00.000Z"],
    ]) {
      await createVisit(medplum, title, start, {
        status: APPOINTMENT_STATUS.ENTERED_IN_ERROR,
      });
    }
    await createVisit(medplum, "Proposed visit", undefined, {
      status: APPOINTMENT_STATUS.PROPOSED,
    });
    const otherPatient = await medplum.createResource(newPatient);
    for (const start of [
      "2026-11-06T16:00:00.000Z",
      "2026-10-06T16:00:00.000Z",
    ]) {
      await createVisit(medplum, "Another patient's visit", start, {
        participant: [takePart(createReference(otherPatient))],
      });
    }
    answerVisitsAsServer(medplum);
    renderAppointments(medplum);

    expect(
      await listVisitTitles(screen.getByTestId(`${UPCOMING}-panel`), UPCOMING),
    ).toEqual(["Care review"]);
    expect(
      await listVisitTitles(await openTab(user, PAST_VISITS), PAST_VISITS),
    ).toEqual(["Eczema visit"]);
  });

  it("asks Medplum for the patient's own visits, other than those entered in error, split by when each visit ends, at the moment the page opened, with each visit's place, and without its cache", async () => {
    receiveRecordsAt(RECEIVED_AT);
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    const search = vi.spyOn(medplum, "search");
    renderAppointments(medplum);
    await screen.findByTestId(`${UPCOMING}-empty`);
    await openTab(user, PAST_VISITS);
    await screen.findByTestId(`${PAST_VISITS}-empty`);

    for (const endOperator of [
      Operator.GREATER_THAN_OR_EQUALS,
      Operator.LESS_THAN,
    ]) {
      const visitSearch = findVisitSearch(
        medplum,
        search.mock.calls,
        endOperator,
      );
      expect(visitSearch?.searchRequest.filters).toEqual(
        expect.arrayContaining([
          {
            code: SEARCH_PARAMETER.PATIENT,
            operator: Operator.EQUALS,
            value: getReferenceString(HomerSimpson),
          },
          {
            code: SEARCH_PARAMETER.STATUS,
            operator: Operator.NOT,
            value: APPOINTMENT_STATUS.ENTERED_IN_ERROR,
          },
          {
            code: SEARCH_PARAMETER.END,
            operator: endOperator,
            value: RECEIVED_AT,
          },
        ]),
      );
      expect(visitSearch?.searchRequest.include).toEqual([
        {
          resourceType: RESOURCE_TYPE.APPOINTMENT,
          searchParam: SEARCH_PARAMETER.LOCATION,
        },
      ]);
      expect(visitSearch?.options).toEqual(
        expect.objectContaining({ cache: "reload" }),
      );
    }
  });

  it("sends one search for each tab, and none for visits with no start, which neither tab can list", async () => {
    receiveRecordsAt(RECEIVED_AT);
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    const search = vi.spyOn(medplum, "search");
    renderAppointments(medplum);
    await screen.findByTestId(`${UPCOMING}-empty`);
    await openTab(user, PAST_VISITS);
    await screen.findByTestId(`${PAST_VISITS}-empty`);

    const visitSearches = search.mock.calls
      .filter(([resourceType]) => resourceType === RESOURCE_TYPE.APPOINTMENT)
      .map(([resourceType, query]) =>
        readSearchRequest(medplum, resourceType, query),
      );
    expect(visitSearches).toHaveLength(2);
    for (const visitSearch of visitSearches) {
      expect(visitSearch.filters).toContainEqual({
        code: SEARCH_PARAMETER.DATE,
        operator: Operator.MISSING,
        value: String(false),
      });
    }
  });

  it("lists every upcoming visit, past the first page, soonest first", async () => {
    receiveRecordsAt(RECEIVED_AT);
    const medplum = new MockClient({ profile: HomerSimpson });
    const mapleOffice = await createPlace(
      medplum,
      mapleDental.name,
      "300 Placeholder Avenue",
    );
    const visitCount = constant.SEARCH_PAGE_SIZE + 1;
    for (let index = 0; index < visitCount; index += 1) {
      await createVisit(
        medplum,
        `Visit ${index + 1}`,
        new Date(Date.UTC(2026, 10, 1 + index, 15)).toISOString(),
        index === 0
          ? {
              participant: [
                takePart(homer),
                takePart(createReference(mapleOffice)),
              ],
            }
          : {},
      );
    }
    answerVisitsAsServer(medplum);

    renderAppointments(medplum);

    const panel = screen.getByTestId(`${UPCOMING}-panel`);
    await waitFor(async () =>
      expect(await listVisitCards(panel, UPCOMING)).toHaveLength(visitCount),
    );
    const cards = await listVisitCards(panel, UPCOMING);
    expect(readCard(cards[0], UPCOMING)).toMatchObject({
      place: "300 Placeholder Avenue, Austin, TX",
      title: "Visit 1",
    });
    const titles = await listVisitTitles(panel, UPCOMING);
    expect(titles.at(-1)).toBe(`Visit ${visitCount}`);
    expect(screen.queryByTestId(`${UPCOMING}-more`)).not.toBeInTheDocument();
  });

  it("shows an error and no part of Upcoming when its second page cannot be read, and lists every visit once the patient tries again", async () => {
    receiveRecordsAt(RECEIVED_AT);
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    const visitCount = constant.SEARCH_PAGE_SIZE + 1;
    for (let index = 0; index < visitCount; index += 1) {
      await createVisit(
        medplum,
        `Visit ${index + 1}`,
        new Date(Date.UTC(2026, 10, 1 + index, 15)).toISOString(),
      );
    }
    let isSecondPageReachable = false;
    answerVisitsAsServer(medplum, async (resourceType, searchRequest) => {
      const isSecondPage =
        resourceType === RESOURCE_TYPE.APPOINTMENT &&
        (searchRequest.offset ?? 0) > 0;
      if (isSecondPage && !isSecondPageReachable) {
        throw networkFailure();
      }
    });
    renderAppointments(medplum);

    const error = await screen.findByTestId("appointments-error");
    expect(error).toHaveTextContent(constant.DEFAULT_ERROR_MESSAGE);
    const panel = screen.getByTestId(`${UPCOMING}-panel`);
    expect(within(panel).queryAllByTestId(`${UPCOMING}-record`)).toEqual([]);
    isSecondPageReachable = true;
    await user.click(getRetryButton());

    await waitFor(async () =>
      expect(await listVisitCards(panel, UPCOMING)).toHaveLength(visitCount),
    );
    expect(screen.queryByTestId("appointments-error")).not.toBeInTheDocument();
  });

  it("shows the newest page of past visits first, and the older ones when the patient asks for more, with each one's place", async () => {
    receiveRecordsAt(RECEIVED_AT);
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    const oakOffice = await createPlace(
      medplum,
      oakDermatology.name,
      "120 Example Lane",
    );
    const mapleOffice = await createPlace(
      medplum,
      mapleDental.name,
      "300 Placeholder Avenue",
    );
    const pineOffice = await createPlace(
      medplum,
      "Pine Synthetic Family Clinic",
      "18 Demo Road",
    );
    const visitCount = constant.SEARCH_PAGE_SIZE + 1;
    const choosePlace = (index: number) => {
      if (index === visitCount - 1) {
        return mapleOffice;
      }
      return index === 0 ? pineOffice : oakOffice;
    };
    for (let index = 0; index < visitCount; index += 1) {
      const place = choosePlace(index);
      await createVisit(
        medplum,
        `Visit ${index + 1}`,
        new Date(Date.UTC(2020, 0, 1 + index, 15)).toISOString(),
        {
          status: APPOINTMENT_STATUS.FULFILLED,
          participant: [takePart(homer), takePart(createReference(place))],
        },
      );
    }
    answerVisitsAsServer(medplum);
    renderAppointments(medplum, `${routes.APPOINTMENTS}?tab=${PAST_VISITS}`);
    const panel = screen.getByTestId(`${PAST_VISITS}-panel`);
    expect(await listVisitCards(panel, PAST_VISITS)).toHaveLength(
      constant.SEARCH_PAGE_SIZE,
    );

    await user.click(screen.getByTestId(`${PAST_VISITS}-more`));

    await waitFor(async () =>
      expect(await listVisitCards(panel, PAST_VISITS)).toHaveLength(visitCount),
    );
    const cards = await listVisitCards(panel, PAST_VISITS);
    for (const [card, title, place] of [
      [cards[0], `Visit ${visitCount}`, "300 Placeholder Avenue, Austin, TX"],
      [cards[1], `Visit ${visitCount - 1}`, "120 Example Lane, Austin, TX"],
      [cards[cards.length - 1], "Visit 1", "18 Demo Road, Austin, TX"],
    ] as const) {
      expect(readCard(card, PAST_VISITS)).toMatchObject({ place, title });
    }
    expect(screen.queryByTestId(`${PAST_VISITS}-more`)).not.toBeInTheDocument();
    await expectFocusOnRecord(PAST_VISITS);
  });

  it("keeps the past visits already listed when the next page cannot be read, and reads that page when the patient tries again", async () => {
    receiveRecordsAt(RECEIVED_AT);
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    const visitCount = constant.SEARCH_PAGE_SIZE + 1;
    await createDailyVisits(medplum, visitCount);
    let areVisitsReachable = true;
    answerVisitsAsServer(medplum, async (resourceType) => {
      if (resourceType === RESOURCE_TYPE.APPOINTMENT && !areVisitsReachable) {
        throw networkFailure();
      }
    });
    renderAppointments(medplum, `${routes.APPOINTMENTS}?tab=${PAST_VISITS}`);
    const panel = screen.getByTestId(`${PAST_VISITS}-panel`);
    expect(await listVisitCards(panel, PAST_VISITS)).toHaveLength(
      constant.SEARCH_PAGE_SIZE,
    );
    areVisitsReachable = false;

    await user.click(screen.getByTestId(`${PAST_VISITS}-more`));

    expect(await screen.findByTestId("appointments-error")).toHaveTextContent(
      constant.DEFAULT_ERROR_MESSAGE,
    );
    expect(await listVisitCards(panel, PAST_VISITS)).toHaveLength(
      constant.SEARCH_PAGE_SIZE,
    );
    expect(
      screen.queryByTestId(`${PAST_VISITS}-unavailable`),
    ).not.toBeInTheDocument();
    areVisitsReachable = true;
    await user.click(getRetryButton());

    await waitFor(async () =>
      expect(await listVisitCards(panel, PAST_VISITS)).toHaveLength(visitCount),
    );
    expect(screen.queryByTestId("appointments-error")).not.toBeInTheDocument();
  });

  it("lists the past visits as they were when the page opened, on every page, when a visit ends between two pages", async () => {
    receiveRecordsAt(RECEIVED_AT);
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    const visitCount = constant.SEARCH_PAGE_SIZE + 1;
    await createDailyVisits(medplum, visitCount);
    await createVisit(medplum, "Hospital stay", "2019-12-01T15:00:00.000Z", {
      end: new Date(
        Date.parse(RECEIVED_AT) + 30 * MINUTE_IN_MILLISECONDS,
      ).toISOString(),
    });
    answerVisitsAsServer(medplum);
    renderAppointments(medplum, `${routes.APPOINTMENTS}?tab=${PAST_VISITS}`);
    const panel = screen.getByTestId(`${PAST_VISITS}-panel`);
    expect(await listVisitCards(panel, PAST_VISITS)).toHaveLength(
      constant.SEARCH_PAGE_SIZE,
    );
    vi.setSystemTime(Date.parse(RECEIVED_AT) + 60 * MINUTE_IN_MILLISECONDS);

    await user.click(screen.getByTestId(`${PAST_VISITS}-more`));

    await waitFor(() =>
      expect(
        screen.queryByTestId(`${PAST_VISITS}-more`),
      ).not.toBeInTheDocument(),
    );
    const titles = (await listVisitCards(panel, PAST_VISITS)).map(
      (card) => readCard(card, PAST_VISITS).title,
    );
    expect(titles).toHaveLength(visitCount);
    expect(titles.at(-1)).toBe("Visit 1");
    expect(titles).not.toContain("Hospital stay");
  });

  it("keeps the chosen source when the patient asks for more past visits", async () => {
    receiveRecordsAt(RECEIVED_AT);
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    await createRecordSources(medplum, [oakDermatology, mapleDental]);
    const visitCount = constant.SEARCH_PAGE_SIZE + 1;
    for (let index = 0; index < visitCount; index += 1) {
      await createVisit(
        medplum,
        `Skin visit ${index + 1}`,
        new Date(Date.UTC(2020, 0, 1 + index, 15)).toISOString(),
        {
          status: APPOINTMENT_STATUS.FULFILLED,
          meta: { source: oakDermatology.address },
        },
      );
    }
    await createVisit(medplum, "Dental checkup", "2019-06-01T15:00:00.000Z", {
      status: APPOINTMENT_STATUS.FULFILLED,
      meta: { source: mapleDental.address },
    });
    answerVisitsAsServer(medplum);
    renderAppointments(medplum, `${routes.APPOINTMENTS}?tab=${PAST_VISITS}`);
    const panel = screen.getByTestId(`${PAST_VISITS}-panel`);
    await listVisitCards(panel, PAST_VISITS);
    await chooseRecordSource(user, oakDermatology.name);
    await waitFor(async () =>
      expect(
        readCard((await listVisitCards(panel, PAST_VISITS))[0], PAST_VISITS)
          .title,
      ).toBe(`Skin visit ${visitCount}`),
    );

    await user.click(screen.getByTestId(`${PAST_VISITS}-more`));

    await waitFor(async () =>
      expect(await listVisitCards(panel, PAST_VISITS)).toHaveLength(visitCount),
    );
    expect(
      (await listVisitCards(panel, PAST_VISITS)).map(
        (card) => readCard(card, PAST_VISITS).title,
      ),
    ).not.toContain("Dental checkup");
  });

  it("narrows both tabs to the chosen source, keeps it in the address, and lists every visit again for All sources", async () => {
    receiveRecordsAt(RECEIVED_AT);
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    await createEleanorsVisits(medplum);
    await createVisit(medplum, "Cleaning", "2026-12-10T16:00:00.000Z", {
      meta: { source: mapleDental.address },
    });
    answerVisitsAsServer(medplum);
    const router = renderAppointments(medplum);
    const upcomingPanel = screen.getByTestId(`${UPCOMING}-panel`);
    await waitFor(async () =>
      expect(await listVisitCards(upcomingPanel, UPCOMING)).toHaveLength(2),
    );

    await chooseRecordSource(user, oakDermatology.name);

    await waitFor(async () =>
      expect(await listVisitTitles(upcomingPanel, UPCOMING)).toEqual([
        "Care review",
      ]),
    );
    expect(router.state.location.search).toMatch(/source=/);
    const pastPanel = await openTab(user, PAST_VISITS);
    expect(await listVisitTitles(pastPanel, PAST_VISITS)).toEqual([
      "Eczema visit",
    ]);

    await chooseRecordSource(user, ALL_SOURCES);

    await waitFor(async () =>
      expect(await listVisitTitles(pastPanel, PAST_VISITS)).toEqual([
        "Eczema visit",
        "Dental checkup",
      ]),
    );
  });

  it("opens a visit's details and preparation, and closes it, keeping the address in step", async () => {
    receiveRecordsAt(RECEIVED_AT);
    showDatesInChicago();
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    const { careReview } = await createEleanorsVisits(medplum);
    answerVisitsAsServer(medplum);
    const router = renderAppointments(medplum);
    const [card] = await listVisitCards(
      screen.getByTestId(`${UPCOMING}-panel`),
      UPCOMING,
    );

    await user.click(within(card).getByTestId(`${UPCOMING}-record-view`));

    const dialog = await screen.findByTestId("appointment-dialog");
    expect(dialog).toHaveAccessibleName("Appointment details");
    expect(within(dialog).getByTestId("appointment-status").textContent).toBe(
      "Scheduled",
    );
    const details = within(dialog).getByTestId("appointment-details");
    expect(details.tagName).toBe("DL");
    expect(
      Array.from(details.children, ({ textContent }) => textContent),
    ).toEqual([
      "Patient",
      "Homer Simpson",
      "Visit",
      "Care review",
      "When",
      "November 3, 2026 · 10:30 AM Central Time",
      "Provider",
      "Dr. Mira Synthetic",
      "Clinic",
      oakDermatology.name,
      "Location",
      "120 Example Lane, Austin, TX",
      "Preparation",
      "Bring your medication list, insurance information, and questions.",
    ]);
    expect(router.state.location.search).toBe(`?visit=${careReview.id}`);

    await user.click(within(dialog).getByTestId("appointment-close"));

    await waitFor(() =>
      expect(
        screen.queryByTestId("appointment-dialog"),
      ).not.toBeInTheDocument(),
    );
    expect(router.state.location.search).toBe("");
  });

  it("opens Upcoming with the visit the address names, as Home's next visit does", async () => {
    receiveRecordsAt(RECEIVED_AT);
    const medplum = new MockClient({ profile: HomerSimpson });
    const { careReview } = await createEleanorsVisits(medplum);
    answerVisitsAsServer(medplum);

    renderAppointments(
      medplum,
      `${routes.APPOINTMENTS}?tab=${UPCOMING}&visit=${careReview.id}`,
    );

    expect(screen.getByTestId(`${UPCOMING}-tab`)).toHaveAttribute(
      "aria-selected",
      "true",
    );
    const dialog = await screen.findByTestId("appointment-dialog");
    expect(within(dialog).getByTestId("appointment-details")).toHaveTextContent(
      "VisitCare review",
    );
  });

  it("opens a past visit the address names on Past visits, and closes it with Escape, keeping the address in step", async () => {
    receiveRecordsAt(RECEIVED_AT);
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    const { dentalCheckup } = await createEleanorsVisits(medplum);
    answerVisitsAsServer(medplum);
    const router = renderAppointments(
      medplum,
      `${routes.APPOINTMENTS}?tab=${PAST_VISITS}&visit=${dentalCheckup.id}`,
    );
    const dialog = await screen.findByTestId("appointment-dialog");
    expect(within(dialog).getByTestId("appointment-details")).toHaveTextContent(
      "VisitDental checkup",
    );
    expect(screen.getByTestId(`${PAST_VISITS}-tab`)).toHaveAttribute(
      "aria-selected",
      "true",
    );

    await user.keyboard("{Escape}");

    await waitFor(() =>
      expect(
        screen.queryByTestId("appointment-dialog"),
      ).not.toBeInTheDocument(),
    );
    expect(router.state.location.search).toBe(`?tab=${PAST_VISITS}`);
  });

  it("opens nothing for a visit the address names that is not on the open tab, drops it from the address once the tab has loaded, and lists it unopened on its own tab", async () => {
    receiveRecordsAt(RECEIVED_AT);
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    const { eczemaVisit } = await createEleanorsVisits(medplum);
    answerVisitsAsServer(medplum);
    const router = renderAppointments(
      medplum,
      `${routes.APPOINTMENTS}?tab=${UPCOMING}&visit=${eczemaVisit.id}`,
    );
    await listVisitCards(screen.getByTestId(`${UPCOMING}-panel`), UPCOMING);
    expect(screen.queryByTestId("appointment-dialog")).not.toBeInTheDocument();
    await waitFor(() =>
      expect(readShownAddressSearch()).toBe(buildRecordListSearch(UPCOMING)),
    );

    const pastPanel = await openTab(user, PAST_VISITS);

    expect(await listVisitTitles(pastPanel, PAST_VISITS)).toContain(
      "Eczema visit",
    );
    expect(router.state.location.search).toBe(`?tab=${PAST_VISITS}`);
    expect(screen.queryByTestId("appointment-dialog")).not.toBeInTheDocument();
  });

  it.each([
    {
      event: "asks for more past visits",
      lookForVisit: async (user: User) =>
        user.click(screen.getByTestId(`${PAST_VISITS}-more`)),
    },
    {
      event: "chooses the visit's source",
      lookForVisit: async (user: User) =>
        chooseRecordSource(user, mapleDental.name),
    },
  ])(
    "forgets a visit from a later page of past visits once a reload has listed the first page, and opens nothing when the patient $event",
    async ({ lookForVisit }) => {
      receiveRecordsAt(RECEIVED_AT);
      const user = userEvent.setup();
      const medplum = new MockClient({ profile: HomerSimpson });
      await createRecordSources(medplum, [oakDermatology, mapleDental]);
      const dentalCheckup = await createVisit(
        medplum,
        "Dental checkup",
        "2019-04-08T19:00:00.000Z",
        { meta: { source: mapleDental.address } },
      );
      await createDailyVisits(medplum, constant.SEARCH_PAGE_SIZE, {
        meta: { source: oakDermatology.address },
      });
      answerVisitsAsServer(medplum);
      const router = renderAppointments(
        medplum,
        `${routes.APPOINTMENTS}${buildRecordListSearch(PAST_VISITS)}`,
      );
      await user.click(
        await screen.findByTestId(`${PAST_VISITS}-more`, {}, FIRST_PAGE_WAIT),
      );
      const panel = screen.getByTestId(`${PAST_VISITS}-panel`);
      await waitFor(
        async () =>
          expect((await listVisitTitles(panel, PAST_VISITS)).at(-1)).toBe(
            "Dental checkup",
          ),
        FIRST_PAGE_WAIT,
      );
      const oldestCard = (await listVisitCards(panel, PAST_VISITS)).at(-1);
      await user.click(
        within(oldestCard as HTMLElement).getByTestId(
          `${PAST_VISITS}-record-view`,
        ),
      );
      await screen.findByTestId("appointment-dialog", {}, FIRST_PAGE_WAIT);
      const openedAddress = router.state.location;
      expect(openedAddress.search).toBe(
        buildRecordListSearch(PAST_VISITS, {
          [ROUTE_SEARCH_PARAMETER.VISIT]: dentalCheckup.id,
        }),
      );
      cleanup();

      renderAppointments(medplum, openedAddress);

      await screen.findByTestId(`${PAST_VISITS}-more`, {}, FIRST_PAGE_WAIT);
      await waitFor(
        () =>
          expect(readShownAddressSearch()).toBe(
            buildRecordListSearch(PAST_VISITS),
          ),
        FIRST_PAGE_WAIT,
      );
      await lookForVisit(user);
      await waitFor(
        async () =>
          expect(
            (
              await listVisitTitles(
                screen.getByTestId(`${PAST_VISITS}-panel`),
                PAST_VISITS,
              )
            ).at(-1),
          ).toBe("Dental checkup"),
        FIRST_PAGE_WAIT,
      );
      expect(
        screen.queryByTestId("appointment-dialog"),
      ).not.toBeInTheDocument();
      expect(
        new URLSearchParams(readShownAddressSearch() ?? "").has(
          ROUTE_SEARCH_PARAMETER.VISIT,
        ),
      ).toBe(false);
    },
    2 * EVERY_PAGE_TEST_TIME_LIMIT,
  );

  it.each([
    { answer: () => new Promise<void>(() => {}), notice: "loading" },
    { answer: () => Promise.reject(networkFailure()), notice: "unavailable" },
  ])(
    "opens nothing when the patient chooses the source of a visit the address names while the list of every source is $notice",
    async ({ answer, notice }) => {
      receiveRecordsAt(RECEIVED_AT);
      const user = userEvent.setup();
      const medplum = new MockClient({ profile: HomerSimpson });
      const { dentalCheckup } = await createEleanorsVisits(medplum);
      answerVisitsAsServer(medplum, async (_, searchRequest) => {
        if (isSearchOfEverySource(searchRequest, RESOURCE_TYPE.APPOINTMENT)) {
          await answer();
        }
      });
      const router = renderAppointments(
        medplum,
        `${routes.APPOINTMENTS}${buildRecordListSearch(PAST_VISITS, {
          [ROUTE_SEARCH_PARAMETER.VISIT]: dentalCheckup.id,
        })}`,
      );
      await screen.findByTestId(`${PAST_VISITS}-${notice}`);

      await chooseRecordSource(user, mapleDental.name);

      expect(
        await listVisitTitles(
          screen.getByTestId(`${PAST_VISITS}-panel`),
          PAST_VISITS,
        ),
      ).toEqual(["Dental checkup"]);
      expect(
        screen.queryByTestId("appointment-dialog"),
      ).not.toBeInTheDocument();
      expect(
        new URLSearchParams(router.state.location.search).has(
          ROUTE_SEARCH_PARAMETER.VISIT,
        ),
      ).toBe(false);
    },
  );

  it("keeps a visit in the address while its list cannot be read, and opens it once the patient tries again", async () => {
    receiveRecordsAt(RECEIVED_AT);
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    const { dentalCheckup } = await createEleanorsVisits(medplum);
    let areVisitsReachable = false;
    answerVisitsAsServer(medplum, async (resourceType) => {
      if (resourceType === RESOURCE_TYPE.APPOINTMENT && !areVisitsReachable) {
        throw networkFailure();
      }
    });
    const address = buildRecordListSearch(PAST_VISITS, {
      [ROUTE_SEARCH_PARAMETER.VISIT]: dentalCheckup.id,
    });
    const router = renderAppointments(
      medplum,
      `${routes.APPOINTMENTS}${address}`,
    );
    await screen.findByTestId(`${PAST_VISITS}-unavailable`);
    expect(router.state.location.search).toBe(address);
    areVisitsReachable = true;

    await user.click(getRetryButton());

    const dialog = await screen.findByTestId("appointment-dialog");
    expect(within(dialog).getByTestId("appointment-details")).toHaveTextContent(
      "VisitDental checkup",
    );
    expect(router.state.location.search).toBe(address);
  });

  it("opens a visit the address names with its source, though the sources are read after the page opens", async () => {
    receiveRecordsAt(RECEIVED_AT);
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    const { dentalCheckup } = await createEleanorsVisits(medplum);
    let releaseSources = () => {};
    const sourcesReleased = new Promise<void>((resolve) => {
      releaseSources = resolve;
    });
    let areSourcesHeld = false;
    answerVisitsAsServer(medplum, async (resourceType) => {
      if (resourceType === RESOURCE_TYPE.LIST && areSourcesHeld) {
        await sourcesReleased;
      }
    });
    renderAppointments(
      medplum,
      `${routes.APPOINTMENTS}${buildRecordListSearch(PAST_VISITS)}`,
    );
    await listVisitCards(
      screen.getByTestId(`${PAST_VISITS}-panel`),
      PAST_VISITS,
    );
    await chooseRecordSource(user, mapleDental.name);
    const search = await waitFor(() => {
      const sourceSearch = new URLSearchParams(readShownAddressSearch() ?? "");
      expect(sourceSearch.has(ROUTE_SEARCH_PARAMETER.SOURCE)).toBe(true);
      return sourceSearch;
    });
    search.set(ROUTE_SEARCH_PARAMETER.VISIT, dentalCheckup.id);
    const address = `?${search}`;
    cleanup();
    areSourcesHeld = true;
    const reloadedRouter = renderAppointments(
      medplum,
      `${routes.APPOINTMENTS}${address}`,
    );
    await screen.findByTestId(`${PAST_VISITS}-loading`);

    releaseSources();

    const dialog = await screen.findByTestId("appointment-dialog");
    expect(within(dialog).getByTestId("appointment-details")).toHaveTextContent(
      "VisitDental checkup",
    );
    expect(reloadedRouter.state.location.search).toBe(address);
  });

  it("keeps the tab the patient chooses just as the open tab's list arrives without the visit the address names", async () => {
    receiveRecordsAt(RECEIVED_AT);
    const medplum = new MockClient({ profile: HomerSimpson });
    const { eczemaVisit } = await createEleanorsVisits(medplum);
    const { release, released } = holdAnswer();
    const search = answerVisitsAsServer(medplum, async (resourceType) => {
      if (resourceType === RESOURCE_TYPE.APPOINTMENT) {
        await released;
      }
    });
    renderAppointments(
      medplum,
      `${routes.APPOINTMENTS}${buildRecordListSearch(UPCOMING, { [ROUTE_SEARCH_PARAMETER.VISIT]: eczemaVisit.id })}`,
    );
    await screen.findByTestId(`${UPCOMING}-loading`);

    await answerJustAfter(
      () => fireEvent.click(screen.getByTestId(`${PAST_VISITS}-tab`)),
      release,
      search,
    );

    expect(screen.getByTestId(`${PAST_VISITS}-tab`)).toHaveAttribute(
      "aria-selected",
      "true",
    );
    expect(readShownAddressSearch()).toBe(buildRecordListSearch(PAST_VISITS));
    expect(
      await listVisitTitles(
        screen.getByTestId(`${PAST_VISITS}-panel`),
        PAST_VISITS,
      ),
    ).toContain("Eczema visit");
    expect(screen.queryByTestId("appointment-dialog")).not.toBeInTheDocument();
  });

  it("says when the patient has no upcoming visits, and no past visits", async () => {
    const user = userEvent.setup();
    renderAppointments(new MockClient({ profile: HomerSimpson }));

    expect(await screen.findByTestId(`${UPCOMING}-empty`)).toHaveTextContent(
      "No upcoming visits",
    );
    await openTab(user, PAST_VISITS);
    expect(await screen.findByTestId(`${PAST_VISITS}-empty`)).toHaveTextContent(
      "No past visits",
    );
  });

  it("titles each empty tab with a level 2 heading under the page's title, inside the status a screen reader announces", async () => {
    const user = userEvent.setup();
    renderAppointments(new MockClient({ profile: HomerSimpson }));

    for (const [tabKey, emptyTitle] of [
      [UPCOMING, "No upcoming visits"],
      [PAST_VISITS, "No past visits"],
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

  it("titles a tab that no record matches with a level 2 heading under the page's title, inside the status a screen reader announces", async () => {
    const user = userEvent.setup();
    receiveRecordsAt(RECEIVED_AT);
    const medplum = new MockClient({ profile: HomerSimpson });
    await createRecordSources(medplum, [oakDermatology, mapleDental]);
    await createVisit(medplum, "Care review", "2026-11-03T16:30:00.000Z", {
      meta: { source: oakDermatology.address },
    });
    answerVisitsAsServer(medplum);
    renderAppointments(medplum);
    await screen.findByTestId(`${UPCOMING}-count`);

    await chooseRecordSource(user, mapleDental.name);

    const panel = screen.getByTestId(`${UPCOMING}-panel`);
    const status = within(panel).getByTestId(`${UPCOMING}-status`);
    expect(status).toHaveAttribute("role", "status");
    const title = await within(status).findByTestId(
      `${UPCOMING}-no-match-title`,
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

  it.each([
    [UPCOMING, Operator.GREATER_THAN_OR_EQUALS, "Care review"],
    [PAST_VISITS, Operator.LESS_THAN, "Eczema visit"],
  ])(
    "shows an error when the %s visits cannot be read, and lists them once the patient tries again",
    async (tabKey, endOperator, firstTitle) => {
      receiveRecordsAt(RECEIVED_AT);
      const user = userEvent.setup();
      const medplum = new MockClient({ profile: HomerSimpson });
      await createEleanorsVisits(medplum);
      let areVisitsReachable = false;
      answerVisitsAsServer(medplum, async (resourceType, searchRequest) => {
        const isTabSearch = searchRequest.filters?.some(
          ({ code, operator }) =>
            code === SEARCH_PARAMETER.END && operator === endOperator,
        );
        if (
          resourceType === RESOURCE_TYPE.APPOINTMENT &&
          isTabSearch &&
          !areVisitsReachable
        ) {
          throw networkFailure();
        }
      });
      renderAppointments(medplum, `${routes.APPOINTMENTS}?tab=${tabKey}`);

      const error = await screen.findByTestId("appointments-error");
      expect(error).toHaveTextContent(constant.DEFAULT_ERROR_MESSAGE);
      areVisitsReachable = true;
      await user.click(getRetryButton());

      expect(
        (
          await listVisitTitles(screen.getByTestId(`${tabKey}-panel`), tabKey)
        )[0],
      ).toBe(firstTitle);
      expect(
        screen.queryByTestId("appointments-error"),
      ).not.toBeInTheDocument();
    },
  );

  it("lists the visits without their clinic and shows an error while the clinics cannot be read, and names the clinic once the patient tries again", async () => {
    receiveRecordsAt(RECEIVED_AT);
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    await createEleanorsVisits(medplum);
    let areSourcesReachable = false;
    answerVisitsAsServer(medplum, async (resourceType) => {
      if (resourceType === RESOURCE_TYPE.LIST && !areSourcesReachable) {
        throw networkFailure();
      }
    });
    renderAppointments(medplum);

    const error = await screen.findByTestId("appointments-error");
    expect(error).toHaveTextContent(constant.DEFAULT_ERROR_MESSAGE);
    const [card] = await listVisitCards(
      screen.getByTestId(`${UPCOMING}-panel`),
      UPCOMING,
    );
    await waitFor(() =>
      expect(readCard(card, UPCOMING).place).toBe(
        "Dr. Mira Synthetic · 120 Example Lane, Austin, TX",
      ),
    );
    areSourcesReachable = true;
    await user.click(getRetryButton());

    await waitFor(() =>
      expect(readCard(card, UPCOMING).place).toBe(
        `Dr. Mira Synthetic · ${oakDermatology.name} · 120 Example Lane, Austin, TX`,
      ),
    );
    expect(screen.queryByTestId("appointments-error")).not.toBeInTheDocument();
  });

  it("opens a visit's details with the keyboard", async () => {
    receiveRecordsAt(RECEIVED_AT);
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    await createEleanorsVisits(medplum);
    answerVisitsAsServer(medplum);
    renderAppointments(medplum);
    const [card] = await listVisitCards(
      screen.getByTestId(`${UPCOMING}-panel`),
      UPCOMING,
    );
    const detailsButton = within(card).getByTestId(`${UPCOMING}-record-view`);
    expect(detailsButton).toHaveAccessibleName(
      "Details & preparation: Care review",
    );

    for (
      let step = 0;
      step < 20 && document.activeElement !== detailsButton;
      step += 1
    ) {
      await user.tab();
    }
    expect(detailsButton).toHaveFocus();
    await user.keyboard("{Enter}");

    const dialog = await screen.findByTestId("appointment-dialog");
    await waitFor(() =>
      expect(dialog).toContainElement(document.activeElement as HTMLElement),
    );
  });

  it("shows the general message and Try again when Medplum fails unexpectedly", async () => {
    renderAppointments(
      new MockClient({
        profile: HomerSimpson,
        fetch: async () => internalServerErrorResponse(),
      }),
    );

    expect(
      await screen.findByTestId("appointments-error", {}, { timeout: 5000 }),
    ).toHaveTextContent(constant.DEFAULT_ERROR_MESSAGE);
    expect(getRetryButton()).toBeInTheDocument();
  }, 15000);
});

describe("Appointments, trying again", () => {
  const failListBehindNotice = (medplum: MockClient, failingName: string) =>
    failBehindNotice({
      answers: controlSearches(medplum),
      errorTestIdentifier: "appointments-error",
      failingName,
      focusTargetTestIdentifier: "appointments-title",
      retryTestIdentifier: "appointments-error-retry",
    });

  it.each([
    [UPCOMING, RESOURCE_TYPE.APPOINTMENT],
    [PAST_VISITS, RESOURCE_TYPE.APPOINTMENT],
  ])(
    "keeps the error and focus on Try again while it asks again for what %s could not read, says each time that it failed again, and moves focus to the heading once it answers",
    async (tabKey, failingResourceType) => {
      const medplum = new MockClient({ profile: HomerSimpson });
      const retryNotice = failListBehindNotice(medplum, failingResourceType);
      renderAppointments(medplum, `${routes.APPOINTMENTS}?tab=${tabKey}`);

      await expectNoticeThroughRetries(retryNotice);
    },
  );

  it("moves focus to the heading once the sources it asked again for arrive", async () => {
    const medplum = new MockClient({ profile: HomerSimpson });
    const retryNotice = failListBehindNotice(medplum, RESOURCE_TYPE.LIST);
    renderAppointments(medplum, `${routes.APPOINTMENTS}?tab=${UPCOMING}`);

    await expectNoticeThroughRetries(retryNotice);
  });

  it.each(WAYS_TO_MOVE_ON)(
    "leaves focus on %s, where the patient moved it while Try again asked again",
    async (_, moveOn) => {
      const medplum = new MockClient({ profile: HomerSimpson });
      const retryNotice = failListBehindNotice(
        medplum,
        RESOURCE_TYPE.APPOINTMENT,
      );
      renderAppointments(medplum, `${routes.APPOINTMENTS}?tab=${UPCOMING}`);

      await expectFocusLeftWhereMoved(retryNotice, moveOn);
    },
  );
});
