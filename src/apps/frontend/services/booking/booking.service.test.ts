import {
  AccessPolicyInteraction,
  badRequest,
  ContentType,
  createReference,
  forbidden,
  getAppointmentSite,
  getReferenceString,
  MedplumClient,
  OperationOutcomeError,
  serverError,
  toAppointmentSiteReference,
  toServiceTypeCodeableConcepts,
  type WithId,
} from "@medplum/core";
import type {
  AccessPolicy,
  Appointment,
  Bundle,
  HealthcareService,
  Location,
  Organization,
  Parameters,
  ResourceType,
} from "@medplum/fhirtypes";
import { MockClient } from "@medplum/mock";
import { describe, expect, it, vi } from "vitest";

import constant from "../../constants";
import {
  APPOINTMENT_PARTICIPANT_STATUS,
  APPOINTMENT_STATUS,
  BUNDLE_TYPE,
  RESOURCE_TYPE,
  SEARCH_ENTRY_MODE,
} from "../../constants/fhir";
import {
  interceptSearches,
  networkFailure,
  bookingPolicy,
  portalPolicy,
} from "../../test-medplum";
import type { OpenTime } from "../../types";
import BookingService from "./booking.service";

const clinician = getReferenceString({
  resourceType: RESOURCE_TYPE.PRACTITIONER,
  id: "mira",
});

const sendBooking = async (
  answer: () => Promise<Bundle>,
  site?: WithId<Location>,
) => {
  const medplum = new MockClient();
  const accountPatient = await medplum.createResource({
    resourceType: RESOURCE_TYPE.PATIENT,
  });
  const service = await medplum.createResource({
    resourceType: RESOURCE_TYPE.HEALTHCARE_SERVICE,
  });
  const post = vi.spyOn(medplum, "post").mockImplementation(answer);
  const booking = new BookingService(medplum).bookAppointment({
    accountPatient,
    description: "Skin concern",
    openTime: {
      resourceType: RESOURCE_TYPE.APPOINTMENT,
      status: APPOINTMENT_STATUS.PROPOSED,
      start: "2026-12-16T15:00:00.000Z",
      end: "2026-12-16T15:30:00.000Z",
      participant: [
        {
          actor: { reference: clinician },
          status: APPOINTMENT_PARTICIPANT_STATUS.NEEDS_ACTION,
        },
      ],
    },
    service,
    site,
  });
  return { accountPatient, booking, post };
};

const sendBookingThatFails = async (failure: Error) =>
  (await sendBooking(() => Promise.reject(failure))).booking;

const sendBookingThrough = (fetch: (url: string) => Promise<Response>) =>
  new BookingService(
    new MedplumClient({ baseUrl: "https://medplum.example.test/", fetch }),
  ).bookAppointment({
    accountPatient: {
      resourceType: RESOURCE_TYPE.PATIENT,
      id: "eleanor",
    },
    description: "Skin concern",
    openTime: {
      resourceType: RESOURCE_TYPE.APPOINTMENT,
      status: APPOINTMENT_STATUS.PROPOSED,
      start: "2026-12-16T15:00:00.000Z",
      end: "2026-12-16T15:30:00.000Z",
      participant: [],
    },
    service: {
      resourceType: RESOURCE_TYPE.HEALTHCARE_SERVICE,
      id: "skin-concern",
    },
  });

const withoutInteraction = (
  resourceType: ResourceType,
  interaction: AccessPolicyInteraction,
): AccessPolicy => ({
  ...bookingPolicy,
  resource: (bookingPolicy.resource ?? []).map((entry) =>
    entry.resourceType === resourceType
      ? {
          ...entry,
          interaction: entry.interaction?.filter(
            (allowed) => allowed !== interaction,
          ),
        }
      : entry,
  ),
});

const isBookingAllowedUnder = (accessPolicy: AccessPolicy | undefined) => {
  const medplum = new MockClient();
  vi.spyOn(medplum, "getAccessPolicy").mockReturnValue(accessPolicy);
  return new BookingService(medplum).isBookingAllowed();
};

describe("BookingService", () => {
  it("allows booking under a policy that grants what booking needs, and for an account that no policy limits", () => {
    expect(isBookingAllowedUnder(bookingPolicy)).toBe(true);
    expect(isBookingAllowedUnder(undefined)).toBe(true);
  });

  it("allows no booking under the portal's policy, which grants none until bookings go through a Bot", () => {
    expect(isBookingAllowedUnder(portalPolicy)).toBe(false);
  });

  it.each([
    [RESOURCE_TYPE.SCHEDULE, AccessPolicyInteraction.READ],
    [RESOURCE_TYPE.SCHEDULE, AccessPolicyInteraction.SEARCH],
    [RESOURCE_TYPE.HEALTHCARE_SERVICE, AccessPolicyInteraction.READ],
    [RESOURCE_TYPE.HEALTHCARE_SERVICE, AccessPolicyInteraction.SEARCH],
    [RESOURCE_TYPE.SLOT, AccessPolicyInteraction.READ],
    [RESOURCE_TYPE.SLOT, AccessPolicyInteraction.SEARCH],
    [RESOURCE_TYPE.SLOT, AccessPolicyInteraction.CREATE],
    [RESOURCE_TYPE.APPOINTMENT, AccessPolicyInteraction.CREATE],
    [RESOURCE_TYPE.APPOINTMENT, AccessPolicyInteraction.SEARCH],
  ])(
    "allows no booking when the policy does not let a patient %s with %s, which booking needs",
    (resourceType, interaction) => {
      expect(
        isBookingAllowedUnder(withoutInteraction(resourceType, interaction)),
      ).toBe(false);
    },
  );

  it.each([
    ["at a site", { resourceType: RESOURCE_TYPE.LOCATION, id: "oak" }],
    ["with no site the portal could read", undefined],
  ] as const)(
    "sends the clinician and the patient each accepted, and records the site where Medplum's scheduling reads it, not as a participant, %s",
    async (_, site) => {
      const { accountPatient, booking, post } = await sendBooking(
        async () => ({
          resourceType: RESOURCE_TYPE.BUNDLE,
          type: BUNDLE_TYPE.TRANSACTION_RESPONSE,
          entry: [
            {
              resource: {
                resourceType: RESOURCE_TYPE.APPOINTMENT,
                status: APPOINTMENT_STATUS.BOOKED,
                participant: [],
              },
            },
          ],
        }),
        site,
      );
      await booking;

      const [[, parameters]] = post.mock.calls;
      const [{ resource }] = (parameters as Parameters).parameter ?? [];
      const appointment = resource as Appointment;
      expect(
        appointment.participant.map(({ actor, status }) => [
          actor?.reference,
          status,
        ]),
      ).toEqual([
        [clinician, APPOINTMENT_PARTICIPANT_STATUS.ACCEPTED],
        [
          getReferenceString(accountPatient),
          APPOINTMENT_PARTICIPANT_STATUS.ACCEPTED,
        ],
      ]);
      expect(getAppointmentSite(appointment)?.reference).toBe(
        site && getReferenceString(site),
      );
      expect(appointment.supportingInformation).toEqual(
        site && [toAppointmentSiteReference(site)],
      );
    },
  );

  it.each([
    [
      "Medplum cannot be reached",
      async () => {
        throw new TypeError("Failed to fetch");
      },
    ],
    [
      "Medplum is unavailable",
      async () =>
        new Response(JSON.stringify(serverError(new Error())), {
          status: 503,
          headers: { "Content-Type": ContentType.FHIR_JSON },
        }),
    ],
  ])(
    "sends the booking once, without Medplum's client sending it again, when %s",
    async (_, answer) => {
      const fetch = vi.fn(answer);

      await expect(sendBookingThrough(fetch)).rejects.toBeDefined();

      expect(fetch).toHaveBeenCalledTimes(1);
    },
  );

  it("reads whether booking is allowed again each time Medplum refreshes the profile, until the subscription ends", () => {
    const medplum = new MockClient();
    const getAccessPolicy = vi
      .spyOn(medplum, "getAccessPolicy")
      .mockReturnValue(portalPolicy);
    const onBookingAccessChange = vi.fn();
    const endSubscription = new BookingService(
      medplum,
    ).subscribeToBookingAccess(onBookingAccessChange);

    getAccessPolicy.mockReturnValue(bookingPolicy);
    medplum.dispatchEvent({ type: "profileRefreshed" });
    endSubscription();
    medplum.dispatchEvent({ type: "profileRefreshed" });

    expect(onBookingAccessChange.mock.calls).toEqual([[true]]);
  });

  it.each([
    [
      "Medplum refuses a time already taken",
      new OperationOutcomeError(
        badRequest("Requested time slot is not available"),
      ),
    ],
    [
      "a gateway answers for Medplum, which Medplum's client reads as a bad request",
      new OperationOutcomeError(badRequest("Bad Gateway")),
    ],
    ["it is forbidden", new OperationOutcomeError(forbidden)],
    ["Medplum cannot be reached", networkFailure()],
    ["Medplum fails", new OperationOutcomeError(serverError(new Error()))],
  ])("keeps the failure as it is when %s", async (_, failure) => {
    await expect(sendBookingThatFails(failure)).rejects.toBe(failure);
  });

  it("shows the general message for an answer that is not an OperationOutcome, and keeps a refusal's own reason", async () => {
    const gatewayAnswer = vi.fn(
      async () =>
        new Response("<html><body>502 Bad Gateway</body></html>", {
          status: 502,
          headers: { "content-type": "text/html" },
        }),
    );
    const refusalAnswer = vi.fn(
      async () =>
        new Response(
          JSON.stringify(badRequest("Requested time slot is not available")),
          {
            status: 400,
            headers: { "content-type": ContentType.FHIR_JSON },
          },
        ),
    );

    await expect(sendBookingThrough(gatewayAnswer)).rejects.toMatchObject({
      message: constant.DEFAULT_ERROR_MESSAGE,
    });
    await expect(sendBookingThrough(refusalAnswer)).rejects.toMatchObject({
      message: "Requested time slot is not available",
    });
  });

  it("finds the visit booked at the time with the same clinician only for the kind of visit chosen, not another kind booked at that time", async () => {
    const medplum = new MockClient();
    const accountPatient = await medplum.createResource({
      resourceType: RESOURCE_TYPE.PATIENT,
    });
    const [skinConcern, followUp, mole] = await Promise.all(
      ["Skin concern", "Follow-up review", "Mole check"].map((name) =>
        medplum.createResource({
          resourceType: RESOURCE_TYPE.HEALTHCARE_SERVICE,
          name,
        }),
      ),
    );
    const bookAt = (service: WithId<HealthcareService>): OpenTime => ({
      resourceType: RESOURCE_TYPE.APPOINTMENT,
      status: APPOINTMENT_STATUS.BOOKED,
      start: "2026-12-16T15:00:00.000Z",
      serviceType: toServiceTypeCodeableConcepts(service),
      participant: [
        {
          actor: { reference: clinician },
          status: APPOINTMENT_PARTICIPANT_STATUS.ACCEPTED,
        },
        {
          actor: createReference(accountPatient),
          status: APPOINTMENT_PARTICIPANT_STATUS.ACCEPTED,
        },
      ],
    });
    interceptSearches(medplum, async (search, resourceType) =>
      resourceType === RESOURCE_TYPE.APPOINTMENT
        ? {
            resourceType: RESOURCE_TYPE.BUNDLE,
            type: BUNDLE_TYPE.SEARCHSET,
            entry: [followUp, skinConcern].map((service) => ({
              resource: { ...bookAt(service), id: service.id },
            })),
          }
        : search(),
    );
    const findFor = async (service: WithId<HealthcareService>) =>
      (
        await new BookingService(medplum).findBookedAppointment({
          accountPatient,
          openTime: { ...bookAt(service), status: APPOINTMENT_STATUS.PROPOSED },
          service,
        })
      ).data?.id;

    expect(await findFor(skinConcern)).toBe(skinConcern.id);
    expect(await findFor(followUp)).toBe(followUp.id);
    expect(await findFor(mole)).toBeUndefined();
  });

  it("keeps the clinics and places Medplum includes apart from the kinds of visit it found", async () => {
    const medplum = new MockClient();
    const clinic = await medplum.createResource<Organization>({
      resourceType: RESOURCE_TYPE.ORGANIZATION,
      name: "Oak Synthetic Dermatology",
    });
    const place = await medplum.createResource<Location>({
      resourceType: RESOURCE_TYPE.LOCATION,
      name: "Oak Synthetic Clinic",
    });
    const service = await medplum.createResource<HealthcareService>({
      resourceType: RESOURCE_TYPE.HEALTHCARE_SERVICE,
      name: "Skin concern",
      providedBy: createReference(clinic),
      location: [createReference(place)],
    });
    interceptSearches(medplum, async (search, resourceType) => {
      const bundle = await search();
      return resourceType === RESOURCE_TYPE.HEALTHCARE_SERVICE
        ? {
            ...bundle,
            entry: [
              ...(bundle.entry ?? []).map((entry) => ({
                ...entry,
                search: { mode: SEARCH_ENTRY_MODE.MATCH },
              })),
              ...[clinic, place].map((resource) => ({
                resource,
                search: { mode: SEARCH_ENTRY_MODE.INCLUDE },
              })),
            ],
          }
        : bundle;
    });

    const { data } = await new BookingService(medplum).listBookingDirectory();

    expect(data?.services).toEqual([service]);
    expect(data?.organizations).toEqual([clinic]);
    expect(data?.locations).toEqual([place]);
  });
});
