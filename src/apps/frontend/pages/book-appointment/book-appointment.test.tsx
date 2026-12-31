import {
  badRequest,
  createReference,
  formatSearchQuery,
  getAppointmentSite,
  getReferenceString,
  Operator,
  OperationOutcomeError,
  toServiceTypeCodeableConcepts,
  type WithId,
} from "@medplum/core";
import type {
  Appointment,
  Bundle,
  BundleEntry,
  HealthcareService,
  Location,
  Organization,
  Parameters,
  Patient,
  ResourceType,
  Schedule,
} from "@medplum/fhirtypes";
import { HomerSimpson, MockClient } from "@medplum/mock";
import {
  act,
  render,
  screen,
  waitFor,
  waitForElementToBeRemoved,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  Fragment,
  StrictMode,
  type ComponentType,
  type PropsWithChildren,
} from "react";
import { createMemoryRouter } from "react-router";
import { describe, expect, it, onTestFinished, vi } from "vitest";

import { ApplicationErrorBoundary } from "../../components";
import constant from "../../constants";
import {
  APPOINTMENT_PARTICIPANT_STATUS,
  APPOINTMENT_STATUS,
  BUNDLE_LINK_RELATION,
  BUNDLE_TYPE,
  FIND_PARAMETER,
  RESOURCE_TYPE,
  SCHEDULING_OPERATION,
  SEARCH_ENTRY_MODE,
  SEARCH_PARAMETER,
} from "../../constants/fhir";
import routes from "../../constants/routes";
import { AuthenticationProvider } from "../../providers";
import { ApplicationRoutes } from "../../routes";
import { routeObjects } from "../../routes/route-objects";
import {
  DAY_IN_MILLISECONDS,
  interceptFetch,
  interceptSearches,
  internalServerErrorResponse,
  networkFailure,
  bookingPolicy,
  portalPolicy,
  readSearchRequest,
} from "../../test-medplum";
import { TestProviders } from "../../test-providers";
import {
  controlSearches,
  expectFocusLeftWhereMoved,
  expectNoticeThroughRetries,
  failBehindNotice,
  WAYS_TO_MOVE_ON,
} from "../../test-retry-notice";
import { showDatesInChicago } from "../../test-time-zone";
import { formatRecordDateTime } from "../../utilities";

type User = ReturnType<typeof userEvent.setup>;

interface Clinic {
  schedule: WithId<Schedule>;
  services: WithId<HealthcareService>[];
}

interface SchedulingAnswers {
  bookingAnswer?: "empty" | "lost" | "unanswered";
  bookingFailures?: (Error | null)[];
  heldBooking?: Promise<void>;
  openTimeAnswers?: (() => Appointment[] | Error | Promise<Appointment[]>)[];
}

const theo: WithId<Patient> = {
  resourceType: RESOURCE_TYPE.PATIENT,
  id: "synthetic-theo",
  name: [{ given: ["Theo"], family: "Synthetic" }],
};

const prepareTheoRecord = (medplum: MockClient, user: User) => {
  interceptSearches(medplum, async (search, resourceType) =>
    resourceType === RESOURCE_TYPE.PATIENT
      ? {
          resourceType: RESOURCE_TYPE.BUNDLE,
          type: BUNDLE_TYPE.SEARCHSET,
          entry: [HomerSimpson, theo].map((resource) => ({ resource })),
        }
      : search(),
  );
  return async () => {
    await user.click(await screen.findByTestId("patient-switcher"));
    const options = await screen.findAllByTestId(/^patient-option-/);
    const theoOption = options.find(({ textContent }) =>
      textContent?.startsWith("Theo Synthetic"),
    );
    if (!theoOption) {
      throw new Error("The switcher has no option for Theo");
    }
    await user.click(theoOption);
  };
};

const renderRoutes = (
  medplum: MockClient,
  path: string,
  Mode: ComponentType<PropsWithChildren> = Fragment,
) => {
  const router = createMemoryRouter(routeObjects, { initialEntries: [path] });
  render(
    <Mode>
      <TestProviders medplum={medplum}>
        <ApplicationErrorBoundary>
          <AuthenticationProvider>
            <ApplicationRoutes router={router} />
          </AuthenticationProvider>
        </ApplicationErrorBoundary>
      </TestProviders>
    </Mode>,
  );
  return router;
};

const startsAt = (daysAhead: number, hourInUtc: number): string => {
  const start = new Date(Date.now() + daysAhead * DAY_IN_MILLISECONDS);
  start.setUTCHours(hourInUtc, 0, 0, 0);
  return start.toISOString();
};

const FIRST_TIME = startsAt(2, 15);
const SECOND_TIME = startsAt(2, 16);

const createClinic = async (medplum: MockClient): Promise<Clinic> => {
  const oak = await medplum.createResource<Organization>({
    resourceType: RESOURCE_TYPE.ORGANIZATION,
    name: "Oak Synthetic Dermatology",
  });
  const place = await medplum.createResource<Location>({
    resourceType: RESOURCE_TYPE.LOCATION,
    name: "Oak Synthetic Dermatology",
    address: { line: ["120 Example Lane"], city: "Austin", state: "TX" },
  });
  const services = await Promise.all(
    ["Skin concern", "Follow-up review"].map((name) =>
      medplum.createResource<HealthcareService>({
        resourceType: RESOURCE_TYPE.HEALTHCARE_SERVICE,
        active: true,
        name,
        providedBy: createReference(oak),
        location: [createReference(place)],
      }),
    ),
  );
  const schedule = await medplum.createResource<Schedule>({
    resourceType: RESOURCE_TYPE.SCHEDULE,
    active: true,
    actor: [
      {
        reference: getReferenceString({
          resourceType: RESOURCE_TYPE.PRACTITIONER,
          id: "mira",
        }),
        display: "Dr. Mira Synthetic",
      },
    ],
    serviceType: services.flatMap(toServiceTypeCodeableConcepts),
  });
  return { schedule, services };
};

const includeClinicRecords = async (medplum: MockClient, clinic: Clinic) => {
  const [oak, place] = await Promise.all([
    medplum.readReference<Organization>({
      reference: clinic.services[0].providedBy?.reference,
    }),
    medplum.readReference<Location>({
      reference: clinic.services[0].location?.[0]?.reference,
    }),
  ]);
  interceptSearches(medplum, async (search, resourceType) => {
    const bundle = await search();
    return resourceType === RESOURCE_TYPE.HEALTHCARE_SERVICE
      ? {
          ...bundle,
          entry: [
            ...(bundle.entry ?? []),
            ...[oak, place].map((resource) => ({
              resource,
              search: { mode: SEARCH_ENTRY_MODE.INCLUDE },
            })),
          ],
        }
      : bundle;
  });
};

const proposeAt = (clinic: Clinic, start: string): Appointment => ({
  resourceType: RESOURCE_TYPE.APPOINTMENT,
  status: APPOINTMENT_STATUS.PROPOSED,
  start,
  end: new Date(Date.parse(start) + 30 * 60 * 1000).toISOString(),
  serviceType: toServiceTypeCodeableConcepts(clinic.services[0]),
  participant: [
    {
      actor: clinic.schedule.actor[0],
      status: APPOINTMENT_PARTICIPANT_STATUS.NEEDS_ACTION,
    },
  ],
});

const answerScheduling = (
  medplum: MockClient,
  clinic: Clinic,
  answers: SchedulingAnswers = {},
) => {
  const openTimeAnswers = [...(answers.openTimeAnswers ?? [])];
  const bookingFailures = [...(answers.bookingFailures ?? [])];
  const bookedAppointments: WithId<Appointment>[] = [];
  const get = medplum.get.bind(medplum);
  const post = medplum.post.bind(medplum);
  const find = vi.spyOn(medplum, "get").mockImplementation(((url, options) => {
    if (!String(url).includes(SCHEDULING_OPERATION.FIND)) {
      return get(url, options);
    }
    const answerOpenTimes =
      (openTimeAnswers.length > 1
        ? openTimeAnswers.shift()
        : openTimeAnswers[0]) ??
      (() =>
        [FIRST_TIME, SECOND_TIME].map((start) => proposeAt(clinic, start)));
    const answer = answerOpenTimes();
    if (answer instanceof Error) {
      return Promise.reject(answer);
    }
    return Promise.resolve(answer).then((appointments) => ({
      resourceType: RESOURCE_TYPE.BUNDLE,
      type: BUNDLE_TYPE.SEARCHSET,
      entry: appointments.map((resource) => ({ resource })),
    }));
  }) as typeof medplum.get);
  const book = vi.spyOn(medplum, "post").mockImplementation((async (
    url,
    body,
    contentType,
    options,
  ) => {
    if (!String(url).includes(SCHEDULING_OPERATION.BOOK)) {
      return post(url, body, contentType, options);
    }
    await answers.heldBooking;
    if (answers.bookingAnswer === "unanswered") {
      return new Promise((_, reject) => {
        options?.signal?.addEventListener("abort", () =>
          reject(options.signal?.reason),
        );
      });
    }
    const failure = bookingFailures.shift();
    if (failure) {
      throw failure;
    }
    if (answers.bookingAnswer === "empty") {
      return {
        resourceType: RESOURCE_TYPE.BUNDLE,
        type: BUNDLE_TYPE.TRANSACTION_RESPONSE,
        entry: [],
      } satisfies Bundle;
    }
    const appointment = await medplum.createResource<Appointment>({
      ...readBooking(body),
      status: APPOINTMENT_STATUS.BOOKED,
    });
    bookedAppointments.push(appointment);
    if (answers.bookingAnswer === "lost") {
      throw networkFailure();
    }
    return {
      resourceType: RESOURCE_TYPE.BUNDLE,
      type: BUNDLE_TYPE.TRANSACTION_RESPONSE,
      entry: [{ resource: appointment }],
    } satisfies Bundle;
  }) as typeof medplum.post);
  return { book, bookedAppointments, find };
};

const readBooking = (body: unknown): Appointment => {
  const [{ resource }] = (body as Parameters).parameter ?? [];
  return resource as Appointment;
};

const listBookings = (book: { mock: { calls: unknown[][] } }) =>
  book.mock.calls
    .filter(([url]) => String(url).includes(SCHEDULING_OPERATION.BOOK))
    .map(([, body]) => readBooking(body));

const getTimeField = () =>
  within(screen.getByTestId("booking-time")).getByRole("combobox");

const holdForever = () => new Promise<Appointment[]>(() => {});

const LOOKUP_TIME_LIMIT_IN_MILLISECONDS = 15 * 1000;

const UNVERIFIED_BOOKING_MESSAGE =
  "Could not check whether this visit was booked. Look under Upcoming in Appointments before you book it again.";

const BEFORE_THE_CLOCKS_GO_BACK = "2027-11-07T06:30:00.000Z";
const AFTER_THE_CLOCKS_GO_BACK = "2027-11-07T07:30:00.000Z";

type LookupAnswer = "found" | "failed" | "held";

const answerBookedSearches = (
  medplum: MockClient,
  bookedAppointments: Appointment[],
) => {
  const lookup: { answer: LookupAnswer; nextAnswers: LookupAnswer[] } = {
    answer: "found",
    nextAnswers: [],
  };
  interceptSearches(medplum, async (search, resourceType, query) => {
    if (resourceType !== RESOURCE_TYPE.APPOINTMENT) {
      return search();
    }
    const searchedStart = readSearchRequest(
      medplum,
      RESOURCE_TYPE.APPOINTMENT,
      query,
    ).filters?.find(({ code }) => code === SEARCH_PARAMETER.DATE)?.value;
    const answer = lookup.nextAnswers.shift() ?? lookup.answer;
    if (answer === "failed") {
      throw networkFailure();
    }
    if (answer === "held") {
      return new Promise<Bundle>(() => {});
    }
    return {
      resourceType: RESOURCE_TYPE.BUNDLE,
      type: BUNDLE_TYPE.SEARCHSET,
      entry: bookedAppointments
        .filter(({ start }) => !searchedStart || start === searchedStart)
        .map((resource) => ({ resource })),
    };
  });
  return lookup;
};

const listFindAddresses = (find: { mock: { calls: unknown[][] } }) =>
  find.mock.calls
    .map(([url]) => String(url))
    .filter((url) => url.includes(SCHEDULING_OPERATION.FIND))
    .map((url) => new URL(url));

const readCombobox = (field: HTMLElement) =>
  within(field).getByRole("combobox");

const chooseAnotherVisit = async (user: User) => {
  const visitField = screen.getByTestId("booking-visit");
  const chosenVisit = visitField.textContent ?? "";
  await user.click(visitField);
  await user.keyboard("{ArrowDown}{Enter}");
  await waitFor(() => {
    expect(readCombobox(visitField)).toHaveAttribute("aria-expanded", "false");
    expect(visitField).not.toHaveTextContent(chosenVisit);
  });
};

const chooseFirstTime = async (user: User) => {
  const timeField = screen.getByTestId("booking-time");
  await waitFor(() =>
    expect(within(timeField).queryByRole("status")).not.toBeInTheDocument(),
  );
  await user.click(timeField);
  await user.keyboard("{Enter}");
  await waitFor(() =>
    expect(readCombobox(timeField)).toHaveAttribute("aria-expanded", "false"),
  );
};

const pressTryAgain = async (user: User, retryTestIdentifier: string) =>
  user.click(
    within(screen.getByTestId(retryTestIdentifier)).getByRole("button"),
  );

const openBookingDialog = async (user: User) => {
  await user.click(await screen.findByTestId("booking-choose-visit"));
  return screen.findByTestId("booking-dialog");
};

const answerInPages = (
  medplum: MockClient,
  pagedSearches: [ResourceType, BundleEntry[][]][],
) =>
  interceptSearches(medplum, async (search, resourceType, query) => {
    const pagedSearch = pagedSearches.find(
      ([pagedResourceType]) => pagedResourceType === resourceType,
    );
    if (!pagedSearch) {
      return search();
    }
    const [pagedResourceType, pages] = pagedSearch;
    const searchRequest = readSearchRequest(medplum, pagedResourceType, query);
    const pageIndex = searchRequest.offset ?? 0;
    const nextPage = medplum.fhirSearchUrl(
      pagedResourceType,
      formatSearchQuery({ ...searchRequest, offset: pageIndex + 1 }),
    );
    return {
      resourceType: RESOURCE_TYPE.BUNDLE,
      type: BUNDLE_TYPE.SEARCHSET,
      entry: pages[pageIndex] ?? [],
      link:
        pageIndex + 1 < pages.length
          ? [{ relation: BUNDLE_LINK_RELATION.NEXT, url: nextPage.toString() }]
          : [],
    };
  });

const reviewTime = async (user: User, keys: string) => {
  const timeField = screen.getByTestId("booking-time");
  await user.click(timeField);
  await user.keyboard(keys);
  await waitFor(() =>
    expect(readCombobox(timeField)).toHaveAttribute("aria-expanded", "false"),
  );
  await user.click(screen.getByTestId("booking-continue"));
  await screen.findByTestId("booking-review");
};

const reviewFirstTime = async (user: User) => {
  await openBookingDialog(user);
  await chooseFirstTime(user);
  await user.click(screen.getByTestId("booking-continue"));
  await screen.findByTestId("booking-review");
};

describe("Book an appointment", () => {
  it.each([
    ["Home", routes.HOME],
    ["Appointments", routes.APPOINTMENTS],
  ])("opens from %s on the account's own record", async (_, path) => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    vi.spyOn(medplum, "getAccessPolicy").mockReturnValue(bookingPolicy);
    await createClinic(medplum);

    renderRoutes(medplum, path);
    await user.click(await screen.findByTestId("book-appointment-link"));

    expect(await screen.findByTestId("book-appointment")).toBeInTheDocument();
    expect(screen.getByTestId("book-appointment-title")).toBe(
      screen.getByRole("heading", { level: 1 }),
    );
    expect(screen.getByTestId("book-appointment-title")).toHaveTextContent(
      "Book an appointment",
    );
  });

  it.each([
    ["Home", routes.HOME, "home-record-owner"],
    ["Appointments", routes.APPOINTMENTS, "appointments-record-owner"],
  ])(
    "offers no booking on %s of a dependent's record",
    async (_, path, recordOwnerTestIdentifier) => {
      const user = userEvent.setup();
      const medplum = new MockClient({ profile: HomerSimpson });
      const chooseTheo = prepareTheoRecord(medplum, user);

      renderRoutes(medplum, path);
      expect(
        await screen.findByTestId("book-appointment-link"),
      ).toBeInTheDocument();
      await chooseTheo();

      await waitFor(() =>
        expect(screen.getByTestId(recordOwnerTestIdentifier)).toHaveTextContent(
          "Theo Synthetic",
        ),
      );
      expect(
        screen.queryByTestId("book-appointment-link"),
      ).not.toBeInTheDocument();
    },
  );

  it.each([
    ["Home", routes.HOME, "home-greeting"],
    ["Appointments", routes.APPOINTMENTS, "appointments-title"],
  ])(
    "offers no booking on %s while the account's access policy does not allow it",
    async (_, path, titleTestIdentifier) => {
      const medplum = new MockClient({ profile: HomerSimpson });
      vi.spyOn(medplum, "getAccessPolicy").mockReturnValue(portalPolicy);

      renderRoutes(medplum, path);

      expect(await screen.findByTestId(titleTestIdentifier)).toBeVisible();
      expect(
        screen.queryByTestId("book-appointment-link"),
      ).not.toBeInTheDocument();
    },
  );

  it("offers booking on Home once Medplum refreshes the account's profile with a policy that allows it", async () => {
    const medplum = new MockClient({ profile: HomerSimpson });
    const accessPolicy = vi
      .spyOn(medplum, "getAccessPolicy")
      .mockReturnValue(portalPolicy);

    renderRoutes(medplum, routes.HOME);
    expect(await screen.findByTestId("home-greeting")).toBeVisible();
    expect(
      screen.queryByTestId("book-appointment-link"),
    ).not.toBeInTheDocument();
    accessPolicy.mockReturnValue(bookingPolicy);
    act(() => medplum.dispatchEvent({ type: "profileRefreshed" }));

    expect(await screen.findByTestId("book-appointment-link")).toBeVisible();
  });

  it("says no clinic offers online booking, and asks Medplum for no clinician, while the account's access policy does not allow it", async () => {
    const medplum = new MockClient({ profile: HomerSimpson });
    vi.spyOn(medplum, "getAccessPolicy").mockReturnValue(portalPolicy);
    await createClinic(medplum);
    const search = vi.spyOn(medplum, "search");

    renderRoutes(medplum, routes.BOOK_APPOINTMENT);

    expect(await screen.findByTestId("booking-unavailable")).toHaveTextContent(
      /^No clinic offers online booking yet\. Contact the clinic to book a visit\.$/,
    );
    expect(screen.queryByTestId("booking-clinicians")).not.toBeInTheDocument();
    expect(
      search.mock.calls.map(([resourceType]) => resourceType),
    ).not.toContain(RESOURCE_TYPE.SCHEDULE);
    expect(
      search.mock.calls.map(([resourceType]) => resourceType),
    ).not.toContain(RESOURCE_TYPE.HEALTHCARE_SERVICE);
  });

  it("says booking is for the account's own record when a dependent's record is open, and lists no clinician", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    await createClinic(medplum);
    const chooseTheo = prepareTheoRecord(medplum, user);

    renderRoutes(medplum, routes.BOOK_APPOINTMENT);
    await screen.findByTestId("booking-clinician");
    await chooseTheo();

    expect(
      await screen.findByTestId("booking-own-record-only"),
    ).toHaveTextContent(
      "Booking is for your own record. Choose your own record in the header to book a visit.",
    );
    expect(screen.queryByTestId("booking-clinician")).not.toBeInTheDocument();
  });

  it("lists each clinician who takes bookings, with their clinic and kinds of visit", async () => {
    const medplum = new MockClient({ profile: HomerSimpson });
    await createClinic(medplum);

    renderRoutes(medplum, routes.BOOK_APPOINTMENT);

    const [clinician] = await screen.findAllByTestId("booking-clinician");
    expect(clinician).toHaveTextContent(
      "Dr. Mira SyntheticOak Synthetic Dermatology · Skin concern, Follow-up reviewChoose a visit",
    );
    expect(
      within(clinician).getByTestId("booking-choose-visit"),
    ).toHaveAccessibleName("Choose a visit with Dr. Mira Synthetic");
  });

  it("lists a clinician whose schedule and kind of visit leave active unset, which FHIR allows, and leaves out those marked inactive", async () => {
    const medplum = new MockClient({ profile: HomerSimpson });
    const unsetService = await medplum.createResource<HealthcareService>({
      resourceType: RESOURCE_TYPE.HEALTHCARE_SERVICE,
      name: "Synthetic unset visit",
    });
    const inactiveService = await medplum.createResource<HealthcareService>({
      resourceType: RESOURCE_TYPE.HEALTHCARE_SERVICE,
      active: false,
      name: "Synthetic inactive visit",
    });
    for (const [display, active, service] of [
      ["Dr. Unset Synthetic", undefined, unsetService],
      ["Dr. Inactive Synthetic", false, unsetService],
      ["Dr. Inactive Visit Synthetic", undefined, inactiveService],
    ] as const) {
      await medplum.createResource<Schedule>({
        resourceType: RESOURCE_TYPE.SCHEDULE,
        active,
        actor: [
          {
            reference: `${RESOURCE_TYPE.PRACTITIONER}/${display.length}`,
            display,
          },
        ],
        serviceType: toServiceTypeCodeableConcepts(service),
      });
    }

    renderRoutes(medplum, routes.BOOK_APPOINTMENT);

    const clinicians = await screen.findAllByTestId("booking-clinician");
    expect(clinicians).toHaveLength(1);
    expect(clinicians[0]).toHaveTextContent(
      /^Dr\. Unset SyntheticSynthetic unset visitChoose a visit$/,
    );
  });

  it("lists clinicians and kinds of visit that Medplum returns over more than one page, with the clinics and places it includes on each page", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    const clinic = await createClinic(medplum);
    const cedar = await medplum.createResource<Organization>({
      resourceType: RESOURCE_TYPE.ORGANIZATION,
      name: "Cedar Synthetic Clinic",
    });
    const otherService = await medplum.createResource<HealthcareService>({
      resourceType: RESOURCE_TYPE.HEALTHCARE_SERVICE,
      active: true,
      name: "Synthetic first-page visit",
      providedBy: { reference: getReferenceString(cedar) },
    });
    const otherSchedule = await medplum.createResource<Schedule>({
      resourceType: RESOURCE_TYPE.SCHEDULE,
      active: true,
      actor: [
        {
          reference: `${RESOURCE_TYPE.PRACTITIONER}/avery`,
          display: "Dr. Avery Synthetic",
        },
      ],
      serviceType: toServiceTypeCodeableConcepts(otherService),
    });
    const [oak, place] = await Promise.all([
      medplum.readReference<Organization>({
        reference: clinic.services[0].providedBy?.reference,
      }),
      medplum.readReference<Location>({
        reference: clinic.services[0].location?.[0]?.reference,
      }),
    ]);
    const unnamed = (service: WithId<HealthcareService>) => ({
      ...service,
      providedBy: { reference: service.providedBy?.reference },
      location: service.location?.map(({ reference }) => ({ reference })),
    });
    answerInPages(medplum, [
      [
        RESOURCE_TYPE.SCHEDULE,
        [[{ resource: otherSchedule }], [{ resource: clinic.schedule }]],
      ],
      [
        RESOURCE_TYPE.HEALTHCARE_SERVICE,
        [
          [
            {
              resource: otherService,
              search: { mode: SEARCH_ENTRY_MODE.MATCH },
            },
            { resource: cedar, search: { mode: SEARCH_ENTRY_MODE.INCLUDE } },
          ],
          [
            ...clinic.services.map((service) => ({
              resource: unnamed(service),
              search: { mode: SEARCH_ENTRY_MODE.MATCH },
            })),
            { resource: oak, search: { mode: SEARCH_ENTRY_MODE.INCLUDE } },
            { resource: place, search: { mode: SEARCH_ENTRY_MODE.INCLUDE } },
          ],
        ],
      ],
    ]);
    answerScheduling(medplum, clinic);

    renderRoutes(medplum, routes.BOOK_APPOINTMENT);

    const clinicians = await screen.findAllByTestId("booking-clinician");
    expect(clinicians.map(({ textContent }) => textContent)).toEqual([
      "Dr. Avery SyntheticCedar Synthetic Clinic · Synthetic first-page visitChoose a visit",
      "Dr. Mira SyntheticOak Synthetic Dermatology · Skin concern, Follow-up reviewChoose a visit",
    ]);
    await user.click(within(clinicians[1]).getByTestId("booking-choose-visit"));
    await chooseFirstTime(user);
    await user.click(screen.getByTestId("booking-continue"));
    expect(await screen.findByTestId("booking-review")).toHaveTextContent(
      /Location120 Example Lane, Austin, TX$/,
    );
  });

  it("offers no booking when no clinic publishes a schedule", async () => {
    const medplum = new MockClient({ profile: HomerSimpson });

    renderRoutes(medplum, routes.BOOK_APPOINTMENT);

    expect(
      await screen.findByTestId("booking-no-clinicians"),
    ).toHaveTextContent("No clinic offers online booking yet.");
    expect(
      screen.queryByTestId("booking-choose-visit"),
    ).not.toBeInTheDocument();
  });

  it("says the clinicians could not be loaded, and lists them on Try again", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    await createClinic(medplum);
    let isFailing = true;
    interceptSearches(medplum, async (search, resourceType) => {
      if (isFailing && resourceType === RESOURCE_TYPE.SCHEDULE) {
        throw networkFailure();
      }
      return search();
    });

    renderRoutes(medplum, routes.BOOK_APPOINTMENT);
    await screen.findByTestId("booking-clinicians-error");
    isFailing = false;
    await pressTryAgain(user, "booking-clinicians-retry");

    expect(await screen.findByTestId("booking-clinician")).toBeInTheDocument();
    expect(
      screen.queryByTestId("booking-clinicians-error"),
    ).not.toBeInTheDocument();
  });

  const failCliniciansBehindNotice = (medplum: MockClient) =>
    failBehindNotice({
      answers: controlSearches(medplum),
      errorTestIdentifier: "booking-clinicians-error",
      failingName: RESOURCE_TYPE.SCHEDULE,
      focusTargetTestIdentifier: "booking-clinicians-heading",
      message: "Could not load the clinicians who take bookings.",
      retryTestIdentifier: "booking-clinicians-retry",
    });

  it("says each time that the clinicians could not be loaded again, and moves focus to their heading once they arrive", async () => {
    const medplum = new MockClient({ profile: HomerSimpson });
    await createClinic(medplum);
    const retryNotice = failCliniciansBehindNotice(medplum);
    renderRoutes(medplum, routes.BOOK_APPOINTMENT);

    await expectNoticeThroughRetries(retryNotice);
  });

  it.each(WAYS_TO_MOVE_ON)(
    "leaves focus on %s, where the patient moved it while Try again asked again for the clinicians",
    async (_, moveOn) => {
      const medplum = new MockClient({ profile: HomerSimpson });
      await createClinic(medplum);
      const retryNotice = failCliniciansBehindNotice(medplum);
      renderRoutes(medplum, routes.BOOK_APPOINTMENT);

      await expectFocusLeftWhereMoved(retryNotice, moveOn);
    },
  );

  it("names on the review and in the dialog the clinic of the kind of visit being booked, when the clinician's schedule offers kinds of visit at two clinics", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    const clinic = await createClinic(medplum);
    const [skinConcern, followUp] = await Promise.all(
      clinic.services.map((service, index) =>
        medplum.updateResource({
          ...service,
          providedBy: {
            display: ["Oak Synthetic Dermatology", "Maple Synthetic Dental"][
              index
            ],
          },
        }),
      ),
    );
    answerScheduling(medplum, { ...clinic, services: [skinConcern, followUp] });

    renderRoutes(medplum, routes.BOOK_APPOINTMENT);
    expect(await screen.findByTestId("booking-clinician")).toHaveTextContent(
      "Oak Synthetic Dermatology, Maple Synthetic Dental",
    );
    await openBookingDialog(user);
    expect(screen.getByTestId("booking-byline")).toHaveTextContent(
      /Dr\. Mira Synthetic · Oak Synthetic Dermatology$/,
    );
    await chooseAnotherVisit(user);
    expect(screen.getByTestId("booking-byline")).toHaveTextContent(
      /Dr\. Mira Synthetic · Maple Synthetic Dental$/,
    );
    await chooseFirstTime(user);
    await user.click(screen.getByTestId("booking-continue"));

    expect(await screen.findByTestId("booking-review")).toHaveTextContent(
      /ClinicMaple Synthetic DentalLocation/,
    );
    expect(screen.getByTestId("booking-byline")).toHaveTextContent(
      /Dr\. Mira Synthetic · Maple Synthetic Dental$/,
    );
  });

  it("books a chosen time for the account at the clinic's place, and shows it under Upcoming, with focus on the Appointments title", async () => {
    showDatesInChicago();
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    const clinic = await createClinic(medplum);
    await includeClinicRecords(medplum, clinic);
    const { book, find } = answerScheduling(medplum, clinic);

    renderRoutes(medplum, routes.BOOK_APPOINTMENT);
    await reviewFirstTime(user);

    const [[findAddress]] = find.mock.calls.filter(([url]) =>
      String(url).includes(SCHEDULING_OPERATION.FIND),
    );
    expect(
      new URL(String(findAddress)).searchParams.get(FIND_PARAMETER.SCHEDULE),
    ).toBe(getReferenceString(clinic.schedule));
    expect(
      new URL(String(findAddress)).searchParams.get(
        FIND_PARAMETER.SERVICE_TYPE_REFERENCE,
      ),
    ).toBe(getReferenceString(clinic.services[0]));
    expect(screen.getByTestId("booking-review")).toHaveTextContent(
      /^PatientHomer SimpsonVisitSkin concernWhen.+Length30 minutesProviderDr\. Mira SyntheticClinicOak Synthetic DermatologyLocation120 Example Lane, Austin, TX$/,
    );
    await user.click(screen.getByTestId("booking-confirm"));

    expect(await screen.findByTestId("booking-booked")).toHaveTextContent(
      /^Skin concern with Dr\. Mira Synthetic, .+, for 30 minutes\.$/,
    );
    const bookings = listBookings(book);
    expect(bookings).toHaveLength(1);
    const [booking] = bookings;
    expect(booking.start).toBe(FIRST_TIME);
    expect(booking.description).toBe("Skin concern");
    expect(booking.meta?.source).toBeUndefined();
    expect(
      booking.participant.map(({ actor, status }) => [
        actor?.reference,
        status,
      ]),
    ).toEqual([
      [
        clinic.schedule.actor[0].reference,
        APPOINTMENT_PARTICIPANT_STATUS.ACCEPTED,
      ],
      [
        getReferenceString(HomerSimpson),
        APPOINTMENT_PARTICIPANT_STATUS.ACCEPTED,
      ],
    ]);
    expect(getAppointmentSite(booking)?.reference).toBe(
      clinic.services[0].location?.[0]?.reference,
    );
    await user.click(screen.getByTestId("booking-view-appointments"));
    expect(
      await screen.findByTestId("upcoming-record-title"),
    ).toHaveTextContent("Skin concern");
    expect(screen.getByTestId("appointments-title")).toHaveFocus();
    expect(screen.getByTestId("upcoming-record-place")).toHaveTextContent(
      "Dr. Mira Synthetic · Oak Synthetic Dermatology",
    );
  });

  it.each([
    ["Continue", [], "booking-continue"],
    ["Confirm booking", ["booking-continue"], "booking-confirm"],
  ] as const)(
    "refuses a time that has passed by %s, loads the open times again, and asks for another",
    async (_, earlierButtons, refusingButton) => {
      vi.useFakeTimers({ toFake: ["Date"] });
      onTestFinished(() => {
        vi.useRealTimers();
      });
      const user = userEvent.setup();
      const medplum = new MockClient({ profile: HomerSimpson });
      const clinic = await createClinic(medplum);
      const { book, find } = answerScheduling(medplum, clinic, {
        openTimeAnswers: [
          () =>
            [FIRST_TIME, SECOND_TIME].map((start) => proposeAt(clinic, start)),
          () => [proposeAt(clinic, SECOND_TIME)],
        ],
      });

      renderRoutes(medplum, routes.BOOK_APPOINTMENT);
      await openBookingDialog(user);
      await chooseFirstTime(user);
      for (const button of earlierButtons) {
        await user.click(screen.getByTestId(button));
      }
      vi.setSystemTime(Date.parse(FIRST_TIME) + 60 * 1000);
      await user.click(screen.getByTestId(refusingButton));

      expect(await screen.findByTestId("booking-time-error")).toHaveTextContent(
        "That time has passed. Choose another time.",
      );
      await waitFor(() => expect(getTimeField()).toHaveFocus());
      expect(listBookings(book)).toHaveLength(0);
      expect(listFindAddresses(find)).toHaveLength(2);
      await chooseFirstTime(user);
      await user.click(screen.getByTestId("booking-continue"));
      expect(await screen.findByTestId("booking-review")).toHaveTextContent(
        formatRecordDateTime(SECOND_TIME),
      );
    },
  );

  it("stops waiting for a booking Medplum never answers, says it failed, and lets the patient leave", async () => {
    const timeLimit = new AbortController();
    const timeout = vi
      .spyOn(AbortSignal, "timeout")
      .mockReturnValue(timeLimit.signal);
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    const { book } = answerScheduling(medplum, await createClinic(medplum), {
      bookingAnswer: "unanswered",
    });

    renderRoutes(medplum, routes.BOOK_APPOINTMENT);
    await reviewFirstTime(user);
    await user.click(screen.getByTestId("booking-confirm"));
    expect(screen.getByTestId("booking-back")).toBeDisabled();
    timeLimit.abort(new DOMException("The request timed out.", "TimeoutError"));

    expect(await screen.findByTestId("booking-error")).toHaveTextContent(
      constant.DEFAULT_ERROR_MESSAGE,
    );
    expect(timeout).toHaveBeenCalledOnce();
    const [[, , , requestOptions]] = book.mock.calls.filter(([url]) =>
      String(url).includes(SCHEDULING_OPERATION.BOOK),
    );
    expect(requestOptions?.signal).toBe(timeLimit.signal);
    expect(screen.getByTestId("booking-back")).toBeEnabled();
    await user.keyboard("{Escape}");
    await waitFor(() =>
      expect(screen.queryByTestId("booking-dialog")).not.toBeInTheDocument(),
    );
  });

  it("says in Medplum's words that the time is not available when Medplum refuses it and the open times cannot be loaded again", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    const clinic = await createClinic(medplum);
    answerScheduling(medplum, clinic, {
      bookingFailures: [
        new OperationOutcomeError(
          badRequest("Requested time slot is not available"),
        ),
      ],
      openTimeAnswers: [
        () =>
          [FIRST_TIME, SECOND_TIME].map((start) => proposeAt(clinic, start)),
        () => networkFailure(),
      ],
    });

    renderRoutes(medplum, routes.BOOK_APPOINTMENT);
    await reviewFirstTime(user);
    await user.click(screen.getByTestId("booking-confirm"));

    expect(await screen.findByTestId("booking-error")).toHaveTextContent(
      "Requested time slot is not available",
    );
    expect(screen.getByTestId("booking-review")).toBeInTheDocument();
  });

  it("asks for a time before the review, with focus on the time", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    answerScheduling(medplum, await createClinic(medplum));

    renderRoutes(medplum, routes.BOOK_APPOINTMENT);
    await openBookingDialog(user);
    await user.click(screen.getByTestId("booking-continue"));

    expect(screen.getByTestId("booking-time-error")).toHaveTextContent(
      "Choose a time",
    );
    expect(getTimeField()).toHaveFocus();
    expect(getTimeField()).toHaveAttribute("aria-invalid", "true");
    await chooseFirstTime(user);
    expect(getTimeField()).toHaveAttribute("aria-invalid", "false");
    expect(screen.queryByTestId("booking-review")).not.toBeInTheDocument();
  });

  it("refuses a time taken while the patient chose it, loads the open times again, and asks for another", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    const clinic = await createClinic(medplum);
    answerScheduling(medplum, clinic, {
      bookingFailures: [
        new OperationOutcomeError(
          badRequest("Requested time slot is not available"),
        ),
      ],
      openTimeAnswers: [
        () =>
          [FIRST_TIME, SECOND_TIME].map((start) => proposeAt(clinic, start)),
        () => [proposeAt(clinic, SECOND_TIME)],
      ],
    });

    renderRoutes(medplum, routes.BOOK_APPOINTMENT);
    await reviewFirstTime(user);
    await user.click(screen.getByTestId("booking-confirm"));

    expect(await screen.findByTestId("booking-time-error")).toHaveTextContent(
      "That time was just taken. Choose another time.",
    );
    expect(screen.getByTestId("booking-title")).toHaveTextContent(
      "Visit details",
    );
    expect(
      within(screen.getByTestId("booking-time")).getByRole("combobox"),
    ).toHaveFocus();
    await chooseFirstTime(user);
    await user.click(screen.getByTestId("booking-continue"));
    await user.click(await screen.findByTestId("booking-confirm"));
    expect(await screen.findByTestId("booking-booked")).toBeInTheDocument();
  });

  it("says a booking failed, keeps the time chosen, and books it on Try again", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    const clinic = await createClinic(medplum);
    const { book } = answerScheduling(medplum, clinic, {
      bookingFailures: [networkFailure()],
    });

    renderRoutes(medplum, routes.BOOK_APPOINTMENT);
    await reviewFirstTime(user);
    await user.click(screen.getByTestId("booking-confirm"));
    await screen.findByTestId("booking-error");
    await pressTryAgain(user, "booking-retry");

    expect(await screen.findByTestId("booking-booked")).toBeInTheDocument();
    expect(listBookings(book).map(({ start }) => start)).toEqual([
      FIRST_TIME,
      FIRST_TIME,
    ]);
  });

  it("shows the visit just booked on Home, marked as not updated, when Home cannot ask for the next visit again", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    const clinic = await createClinic(medplum);
    answerScheduling(medplum, clinic);
    const { failingNames } = controlSearches(medplum);
    const router = renderRoutes(medplum, routes.HOME);
    expect(await screen.findByTestId("next-visit")).toHaveTextContent(
      /^None booked$/,
    );
    await act(() => router.navigate(routes.BOOK_APPOINTMENT));
    await reviewFirstTime(user);
    await user.click(screen.getByTestId("booking-confirm"));
    await screen.findByTestId("booking-booked");
    failingNames.add(RESOURCE_TYPE.APPOINTMENT);

    await act(() => router.navigate(routes.HOME));

    expect(await screen.findByTestId("next-visit-outdated")).toHaveTextContent(
      /^Could not update$/,
    );
    expect(screen.getByTestId("next-visit")).not.toHaveTextContent(
      "None booked",
    );
    expect(screen.getByTestId("next-visit-link")).toBeInTheDocument();
  });

  it("shows the general message when Medplum fails unexpectedly while booking, and keeps the time chosen", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    const clinic = await createClinic(medplum);
    const { book } = answerScheduling(medplum, clinic);
    book.mockRestore();
    interceptFetch(medplum, async (fetch, url, options) =>
      String(url).includes(SCHEDULING_OPERATION.BOOK)
        ? internalServerErrorResponse()
        : fetch(url, options),
    );

    renderRoutes(medplum, routes.BOOK_APPOINTMENT);
    await reviewFirstTime(user);
    await user.click(screen.getByTestId("booking-confirm"));

    expect(await screen.findByTestId("booking-error")).toHaveTextContent(
      constant.DEFAULT_ERROR_MESSAGE,
    );
    expect(screen.getByTestId("booking-review")).toBeInTheDocument();
  }, 15000);

  it("keeps Confirm booking busy and the dialog open while a booking is sent, so a second press sends nothing more", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    let releaseBooking = () => {};
    const heldBooking = new Promise<void>((resolve) => {
      releaseBooking = resolve;
    });
    const { book } = answerScheduling(medplum, await createClinic(medplum), {
      heldBooking,
    });

    renderRoutes(medplum, routes.BOOK_APPOINTMENT);
    await reviewFirstTime(user);
    await user.click(screen.getByTestId("booking-confirm"));
    await user.click(screen.getByTestId("booking-confirm"));
    await user.keyboard("{Escape}");

    expect(screen.getByTestId("booking-dialog")).toBeInTheDocument();
    expect(screen.getByTestId("booking-back")).toBeDisabled();
    releaseBooking();
    expect(await screen.findByTestId("booking-booked")).toBeInTheDocument();
    expect(listBookings(book)).toHaveLength(1);
  });

  it("says the open times could not be loaded, and lists them on Try again", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    const clinic = await createClinic(medplum);
    answerScheduling(medplum, clinic, {
      openTimeAnswers: [
        () => networkFailure(),
        () => [proposeAt(clinic, FIRST_TIME)],
      ],
    });

    renderRoutes(medplum, routes.BOOK_APPOINTMENT);
    await openBookingDialog(user);
    await screen.findByTestId("booking-open-times-error");
    await pressTryAgain(user, "booking-open-times-retry");
    expect(getTimeField()).toHaveFocus();
    await chooseFirstTime(user);
    await user.click(screen.getByTestId("booking-continue"));

    expect(await screen.findByTestId("booking-review")).toBeInTheDocument();
  });

  it("moves focus to the step's title when the patient tries a failed booking again, so it is not lost when the error goes", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    answerScheduling(medplum, await createClinic(medplum), {
      bookingFailures: [networkFailure(), networkFailure()],
    });

    renderRoutes(medplum, routes.BOOK_APPOINTMENT);
    await reviewFirstTime(user);
    await user.click(screen.getByTestId("booking-confirm"));
    await screen.findByTestId("booking-error");
    await pressTryAgain(user, "booking-retry");

    expect(await screen.findByTestId("booking-error")).toBeInTheDocument();
    expect(screen.getByTestId("booking-title")).toHaveFocus();
    expect(screen.getByTestId("booking-title")).toHaveTextContent(
      "Review your booking",
    );
  });

  it("never shows a closed dialog's open times error in the next dialog", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    const clinic = await createClinic(medplum);
    answerScheduling(medplum, clinic, {
      openTimeAnswers: [
        () => networkFailure(),
        () => [proposeAt(clinic, FIRST_TIME)],
      ],
    });

    renderRoutes(medplum, routes.BOOK_APPOINTMENT);
    await openBookingDialog(user);
    await screen.findByTestId("booking-open-times-error");
    await user.click(screen.getByTestId("booking-cancel"));
    await waitFor(() =>
      expect(screen.queryByTestId("booking-dialog")).not.toBeInTheDocument(),
    );
    const shownErrors: Element[] = [];
    const observer = new MutationObserver((records) => {
      shownErrors.push(
        ...records
          .flatMap((record) => [...record.addedNodes])
          .filter((node) => node instanceof HTMLElement)
          .flatMap((node) => [
            node,
            ...within(node).queryAllByTestId("booking-open-times-error"),
          ])
          .filter(
            (element) => element.dataset.testid === "booking-open-times-error",
          ),
      );
    });
    observer.observe(document.body, { childList: true, subtree: true });
    onTestFinished(() => observer.disconnect());
    await openBookingDialog(user);
    await chooseFirstTime(user);

    expect(shownErrors).toEqual([]);
  });

  it("says when no time is open in the next two weeks", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    answerScheduling(medplum, await createClinic(medplum), {
      openTimeAnswers: [() => []],
    });

    renderRoutes(medplum, routes.BOOK_APPOINTMENT);
    await openBookingDialog(user);

    expect(
      await screen.findByTestId("booking-no-open-times"),
    ).toHaveTextContent("No open times in the next two weeks.");
  });

  it("asks Medplum for every open time from now over the next two weeks, and names the patient's time zone", async () => {
    showDatesInChicago();
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    const { find } = answerScheduling(medplum, await createClinic(medplum));

    const requestedAt = Date.now();
    renderRoutes(medplum, routes.BOOK_APPOINTMENT);
    await openBookingDialog(user);
    await waitFor(() =>
      expect(getTimeField()).toHaveAccessibleName("Time (Central Time)"),
    );

    const [findAddress] = listFindAddresses(find);
    const start = Date.parse(
      findAddress.searchParams.get(FIND_PARAMETER.START) ?? "",
    );
    const end = Date.parse(
      findAddress.searchParams.get(FIND_PARAMETER.END) ?? "",
    );
    expect(start).toBeGreaterThanOrEqual(requestedAt - 1000);
    expect(start).toBeLessThanOrEqual(Date.now());
    expect(end - start).toBe(14 * DAY_IN_MILLISECONDS);
    expect(findAddress.searchParams.get(FIND_PARAMETER.COUNT)).toBe("1000");
  });

  it("names a clinic from the clinic record Medplum includes when a kind of visit points to it with no name, and asks Medplum to include each kind of visit's place", async () => {
    const medplum = new MockClient({ profile: HomerSimpson });
    const clinic = await createClinic(medplum);
    const oak = await medplum.readReference<Organization>({
      reference: clinic.services[0].providedBy?.reference,
    });
    const search = interceptSearches(medplum, async (search, resourceType) => {
      if (resourceType !== RESOURCE_TYPE.HEALTHCARE_SERVICE) {
        return search();
      }
      return {
        resourceType: RESOURCE_TYPE.BUNDLE,
        type: BUNDLE_TYPE.SEARCHSET,
        entry: [
          ...clinic.services.map((service) => ({
            resource: {
              ...service,
              providedBy: { reference: service.providedBy?.reference },
            },
            search: { mode: SEARCH_ENTRY_MODE.MATCH },
          })),
          { resource: oak, search: { mode: SEARCH_ENTRY_MODE.INCLUDE } },
        ],
      };
    });

    renderRoutes(medplum, routes.BOOK_APPOINTMENT);

    expect(await screen.findByTestId("booking-clinician")).toHaveTextContent(
      "Dr. Mira SyntheticOak Synthetic Dermatology",
    );
    const [, serviceQuery] =
      search.mock.calls.find(
        ([resourceType]) => resourceType === RESOURCE_TYPE.HEALTHCARE_SERVICE,
      ) ?? [];
    expect(
      readSearchRequest(medplum, RESOURCE_TYPE.HEALTHCARE_SERVICE, serviceQuery)
        .include,
    ).toEqual([
      {
        resourceType: RESOURCE_TYPE.HEALTHCARE_SERVICE,
        searchParam: SEARCH_PARAMETER.LOCATION,
        targetType: RESOURCE_TYPE.LOCATION,
      },
      {
        resourceType: RESOURCE_TYPE.HEALTHCARE_SERVICE,
        searchParam: SEARCH_PARAMETER.ORGANIZATION,
        targetType: RESOURCE_TYPE.ORGANIZATION,
      },
    ]);
  });

  it("says a booking failed when Medplum's answer holds no visit", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    answerScheduling(medplum, await createClinic(medplum), {
      bookingAnswer: "empty",
    });

    renderRoutes(medplum, routes.BOOK_APPOINTMENT);
    await reviewFirstTime(user);
    await user.click(screen.getByTestId("booking-confirm"));

    expect(await screen.findByTestId("booking-error")).toBeInTheDocument();
    expect(screen.queryByTestId("booking-booked")).not.toBeInTheDocument();
  });

  it("says a booking failed, not that the time was taken, when the open times cannot be loaded again", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    const clinic = await createClinic(medplum);
    answerScheduling(medplum, clinic, {
      bookingFailures: [networkFailure()],
      openTimeAnswers: [
        () =>
          [FIRST_TIME, SECOND_TIME].map((start) => proposeAt(clinic, start)),
        () => networkFailure(),
      ],
    });

    renderRoutes(medplum, routes.BOOK_APPOINTMENT);
    await reviewFirstTime(user);
    await user.click(screen.getByTestId("booking-confirm"));

    expect(await screen.findByTestId("booking-error")).toBeInTheDocument();
    expect(screen.getByTestId("booking-review")).toBeInTheDocument();
    expect(screen.queryByTestId("booking-time-error")).not.toBeInTheDocument();
  });

  it("shows the visit as booked when Medplum booked it but its answer never arrived, so the patient does not book twice", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    const clinic = await createClinic(medplum);
    const { book, bookedAppointments } = answerScheduling(medplum, clinic, {
      bookingAnswer: "lost",
      openTimeAnswers: [
        () =>
          [FIRST_TIME, SECOND_TIME].map((start) => proposeAt(clinic, start)),
        () => [proposeAt(clinic, SECOND_TIME)],
      ],
    });
    const search = interceptSearches(medplum, async (search, resourceType) =>
      resourceType === RESOURCE_TYPE.APPOINTMENT
        ? {
            resourceType: RESOURCE_TYPE.BUNDLE,
            type: BUNDLE_TYPE.SEARCHSET,
            entry: bookedAppointments.map((resource) => ({ resource })),
          }
        : search(),
    );

    renderRoutes(medplum, routes.BOOK_APPOINTMENT);
    await reviewFirstTime(user);
    await user.click(screen.getByTestId("booking-confirm"));

    expect(await screen.findByTestId("booking-booked")).toHaveTextContent(
      "Skin concern with Dr. Mira Synthetic",
    );
    expect(screen.queryByTestId("booking-time-error")).not.toBeInTheDocument();
    expect(listBookings(book)).toHaveLength(1);
    const bookedSearches = search.mock.calls
      .filter(([resourceType]) => resourceType === RESOURCE_TYPE.APPOINTMENT)
      .map(
        ([, query]) =>
          readSearchRequest(medplum, RESOURCE_TYPE.APPOINTMENT, query).filters,
      );
    expect(bookedSearches).toContainEqual([
      {
        code: SEARCH_PARAMETER.DATE,
        operator: Operator.EQUALS,
        value: FIRST_TIME,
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
    ]);
  });

  it("clears a failed booking's error once the patient goes back, so the next review starts clean", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    answerScheduling(medplum, await createClinic(medplum), {
      bookingFailures: [networkFailure()],
    });

    renderRoutes(medplum, routes.BOOK_APPOINTMENT);
    await reviewFirstTime(user);
    await user.click(screen.getByTestId("booking-confirm"));
    await screen.findByTestId("booking-error");
    await user.click(screen.getByTestId("booking-back"));
    await user.click(screen.getByTestId("booking-continue"));

    expect(await screen.findByTestId("booking-review")).toBeInTheDocument();
    expect(screen.queryByTestId("booking-error")).not.toBeInTheDocument();
  });

  it("says it could not check whether the visit was booked, not that the time was taken, when the search for the booked visit fails", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    const clinic = await createClinic(medplum);
    answerScheduling(medplum, clinic, {
      bookingFailures: [networkFailure()],
      openTimeAnswers: [
        () =>
          [FIRST_TIME, SECOND_TIME].map((start) => proposeAt(clinic, start)),
        () => [proposeAt(clinic, SECOND_TIME)],
      ],
    });
    const lookup = answerBookedSearches(medplum, []);

    renderRoutes(medplum, routes.BOOK_APPOINTMENT);
    await reviewFirstTime(user);
    lookup.answer = "failed";
    await user.click(screen.getByTestId("booking-confirm"));

    expect(await screen.findByTestId("booking-error")).toHaveTextContent(
      UNVERIFIED_BOOKING_MESSAGE,
    );
    expect(screen.queryByTestId("booking-time-error")).not.toBeInTheDocument();
  });

  it("stops waiting for the search for the booked visit after its time limit, says it could not check, and lets the patient leave", async () => {
    const lookupTimeLimits: (() => void)[] = [];
    const setTimer = globalThis.setTimeout;
    vi.spyOn(globalThis, "setTimeout").mockImplementation(((
      callback: () => void,
      delay?: number,
    ) => {
      if (delay === LOOKUP_TIME_LIMIT_IN_MILLISECONDS) {
        lookupTimeLimits.push(callback);
        return 0;
      }
      return setTimer(callback, delay);
    }) as typeof setTimeout);
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    const clinic = await createClinic(medplum);
    answerScheduling(medplum, clinic, {
      bookingFailures: [networkFailure()],
      openTimeAnswers: [
        () =>
          [FIRST_TIME, SECOND_TIME].map((start) => proposeAt(clinic, start)),
        () => [proposeAt(clinic, SECOND_TIME)],
      ],
    });
    answerBookedSearches(medplum, []).nextAnswers = ["found", "held"];

    renderRoutes(medplum, routes.BOOK_APPOINTMENT);
    await reviewFirstTime(user);
    await user.click(screen.getByTestId("booking-confirm"));
    await waitFor(() => expect(lookupTimeLimits).toHaveLength(3));
    expect(screen.getByTestId("booking-back")).toBeDisabled();
    for (const endLookup of lookupTimeLimits) {
      endLookup();
    }

    expect(await screen.findByTestId("booking-error")).toHaveTextContent(
      UNVERIFIED_BOOKING_MESSAGE,
    );
    expect(screen.getByTestId("booking-back")).toBeEnabled();
  });

  it("looks for a visit booked at the time before trying it again, and shows that visit instead of booking twice", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    const { book, bookedAppointments } = answerScheduling(
      medplum,
      await createClinic(medplum),
      { bookingAnswer: "lost" },
    );
    const lookup = answerBookedSearches(medplum, bookedAppointments);

    renderRoutes(medplum, routes.BOOK_APPOINTMENT);
    await reviewFirstTime(user);
    lookup.nextAnswers = ["found", "failed"];
    await user.click(screen.getByTestId("booking-confirm"));
    await screen.findByTestId("booking-error");
    await pressTryAgain(user, "booking-retry");

    expect(await screen.findByTestId("booking-booked")).toHaveTextContent(
      "Skin concern with Dr. Mira Synthetic",
    );
    expect(listBookings(book)).toHaveLength(1);
  });

  it("says it could not check, not that the booking failed, when the search for the booked visit fails while the time is still offered", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    answerScheduling(medplum, await createClinic(medplum), {
      bookingFailures: [networkFailure()],
    });
    answerBookedSearches(medplum, []).nextAnswers = ["found", "failed"];

    renderRoutes(medplum, routes.BOOK_APPOINTMENT);
    await reviewFirstTime(user);
    await user.click(screen.getByTestId("booking-confirm"));

    await waitFor(() =>
      expect(screen.getByTestId("booking-error")).toHaveTextContent(
        UNVERIFIED_BOOKING_MESSAGE,
      ),
    );
  });

  it("looks for a visit booked at the time before a booking sent after the dialog is closed and opened again, and shows that visit instead of booking twice", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    const { book, bookedAppointments } = answerScheduling(
      medplum,
      await createClinic(medplum),
      { bookingAnswer: "lost" },
    );
    const lookup = answerBookedSearches(medplum, bookedAppointments);

    renderRoutes(medplum, routes.BOOK_APPOINTMENT);
    await reviewFirstTime(user);
    lookup.nextAnswers = ["found", "failed"];
    await user.click(screen.getByTestId("booking-confirm"));
    await waitFor(() =>
      expect(screen.getByTestId("booking-error")).toHaveTextContent(
        UNVERIFIED_BOOKING_MESSAGE,
      ),
    );
    await user.keyboard("{Escape}");
    await waitFor(() =>
      expect(screen.queryByTestId("booking-dialog")).not.toBeInTheDocument(),
    );
    await reviewFirstTime(user);
    await user.click(screen.getByTestId("booking-confirm"));

    expect(await screen.findByTestId("booking-booked")).toHaveTextContent(
      "Skin concern with Dr. Mira Synthetic",
    );
    expect(listBookings(book)).toHaveLength(1);
  });

  it("looks for a visit booked at the time before booking it again after a booking at another time failed", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    const { book, bookedAppointments } = answerScheduling(
      medplum,
      await createClinic(medplum),
      { bookingAnswer: "lost", bookingFailures: [null, networkFailure()] },
    );
    const lookup = answerBookedSearches(medplum, bookedAppointments);

    renderRoutes(medplum, routes.BOOK_APPOINTMENT);
    await reviewFirstTime(user);
    lookup.nextAnswers = ["found", "failed"];
    await user.click(screen.getByTestId("booking-confirm"));
    await screen.findByTestId("booking-error");
    await user.click(screen.getByTestId("booking-back"));
    await reviewTime(user, "{ArrowDown}{Enter}");
    await user.click(screen.getByTestId("booking-confirm"));
    await screen.findByTestId("booking-error");
    await user.click(screen.getByTestId("booking-back"));
    await reviewTime(user, "{ArrowUp}{Enter}");
    await user.click(screen.getByTestId("booking-confirm"));

    expect(await screen.findByTestId("booking-booked")).toHaveTextContent(
      "Skin concern with Dr. Mira Synthetic",
    );
    expect(listBookings(book).map(({ start }) => start)).toEqual([
      FIRST_TIME,
      SECOND_TIME,
    ]);
  });

  it("sends no booking when it cannot check for a visit already booked at the time", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    const { book } = answerScheduling(medplum, await createClinic(medplum));
    answerBookedSearches(medplum, []).answer = "failed";

    renderRoutes(medplum, routes.BOOK_APPOINTMENT);
    await reviewFirstTime(user);
    await user.click(screen.getByTestId("booking-confirm"));

    await waitFor(() =>
      expect(screen.getByTestId("booking-error")).toHaveTextContent(
        UNVERIFIED_BOOKING_MESSAGE,
      ),
    );
    expect(listBookings(book)).toHaveLength(0);
  });

  it("sends no second booking when it cannot check for a visit booked at the time", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    const { book } = answerScheduling(medplum, await createClinic(medplum), {
      bookingFailures: [networkFailure()],
    });
    const lookup = answerBookedSearches(medplum, []);

    renderRoutes(medplum, routes.BOOK_APPOINTMENT);
    await reviewFirstTime(user);
    await user.click(screen.getByTestId("booking-confirm"));
    await screen.findByTestId("booking-error");
    lookup.answer = "failed";
    await pressTryAgain(user, "booking-retry");

    await waitFor(() =>
      expect(screen.getByTestId("booking-error")).toHaveTextContent(
        UNVERIFIED_BOOKING_MESSAGE,
      ),
    );
    expect(listBookings(book)).toHaveLength(1);
  });

  it("tries a lost booking again from its review when the reloaded open times no longer offer the time and the first check failed", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    const clinic = await createClinic(medplum);
    const { book, bookedAppointments } = answerScheduling(medplum, clinic, {
      bookingAnswer: "lost",
      openTimeAnswers: [
        () =>
          [FIRST_TIME, SECOND_TIME].map((start) => proposeAt(clinic, start)),
        () => [proposeAt(clinic, SECOND_TIME)],
      ],
    });
    const lookup = answerBookedSearches(medplum, bookedAppointments);

    renderRoutes(medplum, routes.BOOK_APPOINTMENT);
    await reviewFirstTime(user);
    lookup.nextAnswers = ["found", "failed"];
    await user.click(screen.getByTestId("booking-confirm"));
    await waitFor(() =>
      expect(screen.getByTestId("booking-error")).toHaveTextContent(
        UNVERIFIED_BOOKING_MESSAGE,
      ),
    );
    expect(screen.getByTestId("booking-review")).toHaveTextContent(
      /When.+Length30 minutes/,
    );
    await pressTryAgain(user, "booking-retry");

    expect(await screen.findByTestId("booking-booked")).toHaveTextContent(
      "Skin concern with Dr. Mira Synthetic",
    );
    expect(listBookings(book)).toHaveLength(1);
  });

  it("keeps the time and length on the review while it checks a failed booking", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    const clinic = await createClinic(medplum);
    const { find } = answerScheduling(medplum, clinic, {
      bookingFailures: [networkFailure()],
      openTimeAnswers: [
        () =>
          [FIRST_TIME, SECOND_TIME].map((start) => proposeAt(clinic, start)),
        () => new Promise<Appointment[]>(() => {}),
      ],
    });
    answerBookedSearches(medplum, []).nextAnswers = ["found", "held"];

    renderRoutes(medplum, routes.BOOK_APPOINTMENT);
    await reviewFirstTime(user);
    await user.click(screen.getByTestId("booking-confirm"));
    await waitFor(() => expect(listFindAddresses(find)).toHaveLength(2));

    expect(screen.getByTestId("booking-review")).toHaveTextContent(
      /When.+Length30 minutes/,
    );
  });

  it("names the specific time zone of a clock time that happens twice on the night the clocks go back, in the list, on the review and once booked", async () => {
    showDatesInChicago();
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    const clinic = await createClinic(medplum);
    answerScheduling(medplum, clinic, {
      openTimeAnswers: [
        () =>
          [BEFORE_THE_CLOCKS_GO_BACK, AFTER_THE_CLOCKS_GO_BACK].map((start) =>
            proposeAt(clinic, start),
          ),
      ],
    });

    renderRoutes(medplum, routes.BOOK_APPOINTMENT);
    await openBookingDialog(user);
    const timeField = screen.getByTestId("booking-time");
    await waitFor(() =>
      expect(within(timeField).queryByRole("status")).not.toBeInTheDocument(),
    );
    await user.click(timeField);
    expect(
      within(await screen.findByTestId("booking-time-options"))
        .getAllByRole("option")
        .map(({ textContent }) => textContent),
    ).toEqual([
      "Sunday, November 7 · 1:30 AM CDT",
      "Sunday, November 7 · 1:30 AM CST",
    ]);
    await user.keyboard("{Enter}");
    await user.click(screen.getByTestId("booking-continue"));

    expect(await screen.findByTestId("booking-review")).toHaveTextContent(
      "November 7, 2027 · 1:30 AM Central Daylight Time",
    );
    await user.click(screen.getByTestId("booking-confirm"));
    expect(await screen.findByTestId("booking-booked")).toHaveTextContent(
      "November 7, 2027 · 1:30 AM Central Daylight Time, for 30 minutes.",
    );
  });

  it("forgets the time chosen when the patient chooses another kind of visit", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    answerScheduling(medplum, await createClinic(medplum));

    renderRoutes(medplum, routes.BOOK_APPOINTMENT);
    await openBookingDialog(user);
    await chooseFirstTime(user);
    await chooseAnotherVisit(user);
    await user.click(screen.getByTestId("booking-continue"));

    expect(screen.getByTestId("booking-time-error")).toHaveTextContent(
      "Choose a time",
    );
    expect(screen.queryByTestId("booking-review")).not.toBeInTheDocument();
  });

  it("offers none of the times of the kind of visit chosen before while the next kind's times load", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    const clinic = await createClinic(medplum);
    answerScheduling(medplum, clinic, {
      openTimeAnswers: [
        () =>
          [FIRST_TIME, SECOND_TIME].map((start) => proposeAt(clinic, start)),
        holdForever,
      ],
    });

    renderRoutes(medplum, routes.BOOK_APPOINTMENT);
    await openBookingDialog(user);
    await chooseFirstTime(user);
    await chooseAnotherVisit(user);
    await user.click(screen.getByTestId("booking-time"));

    const timeOptions = await screen.findByTestId("booking-time-options");
    expect(within(timeOptions).queryAllByRole("option")).toHaveLength(0);
  });

  it("hides the open times error while it loads them again", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    answerScheduling(medplum, await createClinic(medplum), {
      openTimeAnswers: [() => networkFailure(), holdForever],
    });

    renderRoutes(medplum, routes.BOOK_APPOINTMENT);
    await openBookingDialog(user);
    await screen.findByTestId("booking-open-times-error");
    await pressTryAgain(user, "booking-open-times-retry");

    expect(
      screen.queryByTestId("booking-open-times-error"),
    ).not.toBeInTheDocument();
  });

  it("moves focus back to the time each time Continue is pressed with no time chosen", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    answerScheduling(medplum, await createClinic(medplum));

    renderRoutes(medplum, routes.BOOK_APPOINTMENT);
    await openBookingDialog(user);
    await user.click(screen.getByTestId("booking-continue"));
    await user.click(screen.getByTestId("booking-continue"));

    expect(getTimeField()).toHaveFocus();
  });

  it("moves focus to the title of each step, a heading, so a screen reader reads where the patient is", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    answerScheduling(medplum, await createClinic(medplum));

    renderRoutes(medplum, routes.BOOK_APPOINTMENT);
    const dialog = await openBookingDialog(user);
    expect(screen.getByTestId("booking-title")).toHaveFocus();
    expect(within(dialog).getByRole("heading", { level: 2 })).toBe(
      screen.getByTestId("booking-title"),
    );
    expect(screen.getByTestId("booking-title")).toHaveTextContent(
      "Visit details",
    );
    await chooseFirstTime(user);
    await user.click(screen.getByTestId("booking-continue"));
    await waitFor(() =>
      expect(screen.getByTestId("booking-title")).toHaveFocus(),
    );
    expect(screen.getByTestId("booking-title")).toHaveTextContent(
      "Review your booking",
    );
    await user.click(screen.getByTestId("booking-back"));

    await waitFor(() =>
      expect(screen.getByTestId("booking-title")).toHaveFocus(),
    );
    expect(screen.getByTestId("booking-title")).toHaveTextContent(
      "Visit details",
    );
  });

  it.each(
    (
      [
        [
          "Cancel",
          async (user: User) =>
            user.click(screen.getByTestId("booking-cancel")),
        ],
        ["Escape", async (user: User) => user.keyboard("{Escape}")],
        [
          "Close once the visit is booked",
          async (user: User) => {
            await chooseFirstTime(user);
            await user.click(screen.getByTestId("booking-continue"));
            await user.click(await screen.findByTestId("booking-confirm"));
            await user.click(await screen.findByTestId("booking-close"));
          },
        ],
      ] as const
    ).flatMap(([closing, closeDialog]) => [
      [closing, "", Fragment, closeDialog] as const,
      [
        closing,
        ", also when React draws the page twice, as main.tsx's StrictMode does",
        StrictMode,
        closeDialog,
      ] as const,
    ]),
  )(
    "moves focus back to the clinician's Choose a visit when the dialog closes by %s%s",
    async (_, __, Mode, closeDialog) => {
      const user = userEvent.setup();
      const medplum = new MockClient({ profile: HomerSimpson });
      answerScheduling(medplum, await createClinic(medplum));

      renderRoutes(medplum, routes.BOOK_APPOINTMENT, Mode);
      const dialog = await openBookingDialog(user);
      await closeDialog(user);

      if (dialog.isConnected) {
        await waitForElementToBeRemoved(dialog);
      }
      await waitFor(() =>
        expect(document.activeElement).toBe(
          screen.getByTestId("booking-choose-visit"),
        ),
      );
    },
  );

  it("asks for the open times of the kind of visit chosen", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: HomerSimpson });
    const clinic = await createClinic(medplum);
    const { find } = answerScheduling(medplum, clinic);

    renderRoutes(medplum, routes.BOOK_APPOINTMENT);
    await openBookingDialog(user);
    expect(
      within(screen.getByTestId("booking-visit")).getByRole("combobox"),
    ).toHaveAccessibleName("Selected Skin concern. Kind of visit");
    await user.click(screen.getByTestId("booking-visit"));
    await user.keyboard("{ArrowDown}{Enter}");

    await waitFor(() =>
      expect(
        find.mock.calls
          .filter(([url]) => String(url).includes(SCHEDULING_OPERATION.FIND))
          .map(([url]) =>
            new URL(String(url)).searchParams.get(
              FIND_PARAMETER.SERVICE_TYPE_REFERENCE,
            ),
          ),
      ).toEqual(clinic.services.map((service) => getReferenceString(service))),
    );
  });
});
