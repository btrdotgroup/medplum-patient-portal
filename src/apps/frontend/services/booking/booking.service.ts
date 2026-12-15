import {
  AccessPolicyInteraction,
  accessPolicySupportsInteraction,
  createReference,
  getReferenceString,
  getStatus,
  isResource,
  Operator,
  OperationOutcomeError,
  ServiceTypeReferenceURI,
  type Filter,
  type IncludeTarget,
  type WithId,
} from "@medplum/core";
import type {
  AccessPolicy,
  Appointment,
  AppointmentParticipant,
  Bundle,
  Location,
  Organization,
  Parameters,
  ResourceType,
} from "@medplum/fhirtypes";

import constant from "../../constants";
import {
  APPOINTMENT_PARTICIPANT_STATUS,
  APPOINTMENT_STATUS,
  BOOK_PARAMETER,
  FIND_PARAMETER,
  RESOURCE_TYPE,
  SCHEDULING_OPERATION,
  SEARCH_PARAMETER,
} from "../../constants/fhir";
import {
  AsynchronousOperationError,
  ServiceResponse,
  type BookAppointmentParameters,
  type BookingDirectory,
  type FindBookedAppointmentParameters,
  type FindOpenTimesParameters,
  type OpenTimes,
} from "../../types";
import MedplumService from "../medplum/medplum.service";

const OPEN_TIME_COUNT = 1000;

const BOOKING_TIME_LIMIT_IN_MILLISECONDS = 30 * 1000;

const BOOKING_REFUSED_STATUSES = [400, 403];

const BOOKING_REFUSED_MESSAGE =
  "This clinic cannot take this booking online. Contact the clinic to book the visit.";

const NOT_INACTIVE_FILTER: Filter = {
  code: SEARCH_PARAMETER.ACTIVE,
  operator: Operator.NOT,
  value: String(false),
};

const BOOKING_INTERACTIONS: [ResourceType, AccessPolicyInteraction][] = [
  [RESOURCE_TYPE.SCHEDULE, AccessPolicyInteraction.READ],
  [RESOURCE_TYPE.SCHEDULE, AccessPolicyInteraction.SEARCH],
  [RESOURCE_TYPE.HEALTHCARE_SERVICE, AccessPolicyInteraction.READ],
  [RESOURCE_TYPE.HEALTHCARE_SERVICE, AccessPolicyInteraction.SEARCH],
  [RESOURCE_TYPE.SLOT, AccessPolicyInteraction.READ],
  [RESOURCE_TYPE.SLOT, AccessPolicyInteraction.SEARCH],
  [RESOURCE_TYPE.SLOT, AccessPolicyInteraction.CREATE],
  [RESOURCE_TYPE.APPOINTMENT, AccessPolicyInteraction.CREATE],
  [RESOURCE_TYPE.APPOINTMENT, AccessPolicyInteraction.SEARCH],
];

export default class BookingService extends MedplumService {
  private static readonly serviceClinics: IncludeTarget[] = [
    {
      resourceType: RESOURCE_TYPE.HEALTHCARE_SERVICE,
      searchParam: SEARCH_PARAMETER.ORGANIZATION,
      targetType: RESOURCE_TYPE.ORGANIZATION,
    },
    {
      resourceType: RESOURCE_TYPE.HEALTHCARE_SERVICE,
      searchParam: SEARCH_PARAMETER.LOCATION,
      targetType: RESOURCE_TYPE.LOCATION,
    },
  ];

  isBookingAllowed = (): boolean => {
    const accessPolicy = this.medplumClient.getAccessPolicy();
    return !accessPolicy || BookingService.allowsBooking(accessPolicy);
  };

  listBookingDirectory = async (): Promise<
    ServiceResponse<BookingDirectory>
  > => {
    const [schedules, services] = await Promise.all([
      this.searchAllPages(RESOURCE_TYPE.SCHEDULE, [NOT_INACTIVE_FILTER]),
      this.searchAllPages(
        RESOURCE_TYPE.HEALTHCARE_SERVICE,
        [NOT_INACTIVE_FILTER],
        BookingService.serviceClinics,
      ),
    ]);
    return new ServiceResponse({
      locations: services.includedResources.filter(
        (resource): resource is WithId<Location> =>
          isResource<Location>(resource, RESOURCE_TYPE.LOCATION),
      ),
      organizations: services.includedResources.filter(
        (resource): resource is WithId<Organization> =>
          isResource<Organization>(resource, RESOURCE_TYPE.ORGANIZATION),
      ),
      schedules: schedules.resources,
      services: services.resources,
    });
  };

  findOpenTimes = async (
    parameters: FindOpenTimesParameters,
  ): Promise<ServiceResponse<OpenTimes>> => {
    const bundle = await this.medplumClient.get<Bundle<Appointment>>(
      BookingService.toFindAddress(
        this.medplumClient.fhirUrl(
          RESOURCE_TYPE.APPOINTMENT,
          SCHEDULING_OPERATION.FIND,
        ),
        parameters,
      ),
      MedplumService.freshRequestOptions,
    );
    return new ServiceResponse({
      appointments: (bundle.entry ?? []).flatMap(({ resource }) =>
        resource ? [resource] : [],
      ),
      scheduleReference: parameters.scheduleReference,
      serviceReference: parameters.serviceReference,
    });
  };

  bookAppointment = async (
    parameters: BookAppointmentParameters,
  ): Promise<ServiceResponse<Appointment>> => {
    const bundle = await this.sendBooking(parameters);
    const appointment = (bundle.entry ?? [])
      .map(({ resource }) => resource)
      .find((resource): resource is Appointment =>
        isResource<Appointment>(resource, RESOURCE_TYPE.APPOINTMENT),
      );
    if (!appointment) {
      throw new AsynchronousOperationError(constant.DEFAULT_ERROR_MESSAGE);
    }
    return new ServiceResponse(appointment);
  };

  findBookedAppointment = async (
    parameters: FindBookedAppointmentParameters,
  ): Promise<ServiceResponse<Appointment>> => {
    const clinicianReferences = BookingService.listActorReferences(
      parameters.openTime,
    );
    const serviceReference = getReferenceString(parameters.service);
    const { resources: bookedAppointments } = await this.searchAllPages(
      RESOURCE_TYPE.APPOINTMENT,
      BookingService.toBookedAppointmentFilters(parameters),
    );
    return new ServiceResponse(
      bookedAppointments.find(
        (appointment) =>
          BookingService.listServiceReferences(appointment).includes(
            serviceReference,
          ) &&
          clinicianReferences.every((reference) =>
            BookingService.listActorReferences(appointment).includes(reference),
          ),
      ),
    );
  };

  private async sendBooking(
    parameters: BookAppointmentParameters,
  ): Promise<Bundle> {
    try {
      return await this.medplumClient.post<Bundle>(
        this.medplumClient.fhirUrl(
          RESOURCE_TYPE.APPOINTMENT,
          SCHEDULING_OPERATION.BOOK,
        ),
        BookingService.toBookParameters(parameters),
        undefined,
        { signal: AbortSignal.timeout(BOOKING_TIME_LIMIT_IN_MILLISECONDS) },
      );
    } catch (error) {
      if (BookingService.isRefusal(error)) {
        throw new AsynchronousOperationError(BOOKING_REFUSED_MESSAGE, {
          cause: error,
        });
      }
      throw error;
    }
  }

  private static isRefusal(error: unknown): boolean {
    return (
      error instanceof OperationOutcomeError &&
      BOOKING_REFUSED_STATUSES.includes(getStatus(error.outcome))
    );
  }

  private static allowsBooking(accessPolicy: AccessPolicy): boolean {
    return BOOKING_INTERACTIONS.every(([resourceType, interaction]) =>
      accessPolicySupportsInteraction(accessPolicy, interaction, resourceType),
    );
  }

  private static listActorReferences({ participant }: Appointment): string[] {
    return participant.flatMap(({ actor }) =>
      actor?.reference ? [actor.reference] : [],
    );
  }

  private static listServiceReferences({
    serviceType = [],
  }: Appointment): string[] {
    return serviceType.flatMap(({ extension = [] }) =>
      extension.flatMap(({ url, valueReference }) =>
        url === ServiceTypeReferenceURI && valueReference?.reference
          ? [valueReference.reference]
          : [],
      ),
    );
  }

  private static toBookedAppointmentFilters({
    accountPatient,
    openTime,
  }: FindBookedAppointmentParameters): Filter[] {
    return [
      {
        code: SEARCH_PARAMETER.PATIENT,
        operator: Operator.EQUALS,
        value: getReferenceString(accountPatient),
      },
      {
        code: SEARCH_PARAMETER.DATE,
        operator: Operator.EQUALS,
        value: openTime.start,
      },
      {
        code: SEARCH_PARAMETER.STATUS,
        operator: Operator.EQUALS,
        value: APPOINTMENT_STATUS.BOOKED,
      },
    ];
  }

  private static toFindAddress(
    address: URL,
    {
      end,
      scheduleReference,
      serviceReference,
      start,
    }: FindOpenTimesParameters,
  ): URL {
    const findAddress = new URL(address);
    const searchParameters = {
      [FIND_PARAMETER.START]: start.toISOString(),
      [FIND_PARAMETER.END]: end.toISOString(),
      [FIND_PARAMETER.SERVICE_TYPE_REFERENCE]: serviceReference,
      [FIND_PARAMETER.SCHEDULE]: scheduleReference,
      [FIND_PARAMETER.COUNT]: String(OPEN_TIME_COUNT),
    };
    for (const [name, value] of Object.entries(searchParameters)) {
      findAddress.searchParams.set(name, value);
    }
    return findAddress;
  }

  private static toBookParameters({
    accountPatient,
    description,
    openTime,
    service,
  }: BookAppointmentParameters): Parameters {
    const [clinicLocation] = service.location ?? [];
    const clinicLocations: AppointmentParticipant[] = clinicLocation
      ? [
          {
            actor: clinicLocation,
            status: APPOINTMENT_PARTICIPANT_STATUS.ACCEPTED,
          },
        ]
      : [];
    return {
      resourceType: RESOURCE_TYPE.PARAMETERS,
      parameter: [
        {
          name: BOOK_PARAMETER.APPOINTMENT,
          resource: {
            ...openTime,
            description,
            participant: [
              ...openTime.participant.map((participant) => ({
                ...participant,
                status: APPOINTMENT_PARTICIPANT_STATUS.ACCEPTED,
              })),
              {
                actor: createReference(accountPatient),
                status: APPOINTMENT_PARTICIPANT_STATUS.ACCEPTED,
              },
              ...clinicLocations,
            ],
          },
        },
      ],
    };
  }
}
