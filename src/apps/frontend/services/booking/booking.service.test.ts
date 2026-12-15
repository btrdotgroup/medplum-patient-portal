import {
  AccessPolicyInteraction,
  badRequest,
  createReference,
  forbidden,
  getReferenceString,
  OperationOutcomeError,
  serverError,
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
  portalPolicy,
  portalPolicyBeforeBooking,
} from "../../test-medplum";
import type { OpenTime } from "../../types";
import BookingService from "./booking.service";

const BOOKING_REFUSED_MESSAGE =
  "This clinic cannot take this booking online. Contact the clinic to book the visit.";

const clinician = getReferenceString({
  resourceType: RESOURCE_TYPE.PRACTITIONER,
  id: "mira",
});

const sendBooking = async (
  answer: () => Promise<Bundle>,
  serviceFields: Partial<HealthcareService> = {},
) => {
  const medplum = new MockClient();
  const accountPatient = await medplum.createResource({
    resourceType: RESOURCE_TYPE.PATIENT,
  });
  const service = await medplum.createResource({
    resourceType: RESOURCE_TYPE.HEALTHCARE_SERVICE,
    ...serviceFields,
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
  });
  return { accountPatient, booking, post };
};

const sendBookingThatFails = async (failure: Error) =>
  (await sendBooking(() => Promise.reject(failure))).booking;

const withoutInteraction = (
  resourceType: ResourceType,
  interaction: AccessPolicyInteraction,
): AccessPolicy => ({
  ...portalPolicy,
  resource: (portalPolicy.resource ?? []).map((entry) =>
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
  it("allows booking under the portal's policy, and for an account that no policy limits", () => {
    expect(isBookingAllowedUnder(portalPolicy)).toBe(true);
    expect(isBookingAllowedUnder(undefined)).toBe(true);
  });

  it("allows no booking under the portal's policy from before booking, which a project keeps until a maintainer updates it", () => {
    expect(isBookingAllowedUnder(portalPolicyBeforeBooking)).toBe(false);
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

  it("sends the clinician, the patient and the place each accepted, naming a place once though the kind of visit lists it twice", async () => {
    const place = getReferenceString({
      resourceType: RESOURCE_TYPE.LOCATION,
      id: "oak",
    });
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
      { location: [{ reference: place }, { reference: place }] },
    );
    await booking;

    const [[, parameters]] = post.mock.calls;
    const [{ resource: appointment }] =
      (parameters as Parameters).parameter ?? [];
    expect(
      (appointment as Appointment).participant.map(({ actor, status }) => [
        actor?.reference,
        status,
      ]),
    ).toEqual([
      [clinician, APPOINTMENT_PARTICIPANT_STATUS.ACCEPTED],
      [
        getReferenceString(accountPatient),
        APPOINTMENT_PARTICIPANT_STATUS.ACCEPTED,
      ],
      [place, APPOINTMENT_PARTICIPANT_STATUS.ACCEPTED],
    ]);
  });

  it.each([
    [
      "it is refused as a bad request",
      badRequest("Invalid reference (Forbidden)"),
    ],
    ["it is forbidden", forbidden],
  ])(
    "says the clinic cannot take the booking online when %s",
    async (_, outcome) => {
      await expect(
        sendBookingThatFails(new OperationOutcomeError(outcome)),
      ).rejects.toThrow(BOOKING_REFUSED_MESSAGE);
    },
  );

  it.each([
    ["Medplum cannot be reached", networkFailure()],
    ["Medplum fails", new OperationOutcomeError(serverError(new Error()))],
  ])("keeps the failure as it is when %s", async (_, failure) => {
    await expect(sendBookingThatFails(failure)).rejects.toBe(failure);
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
