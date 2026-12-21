import {
  formatSearchQuery,
  getAppointmentSite,
  Operator,
  tryParseReference,
  type Filter,
  type IncludeTarget,
  type SearchRequest,
  type WithId,
} from "@medplum/core";
import type { Appointment, Location, Resource } from "@medplum/fhirtypes";

import {
  APPOINTMENT_STATUS,
  RESOURCE_TYPE,
  SEARCH_PARAMETER,
} from "../../constants/fhir";
import {
  ServiceResponse,
  type AppointmentPage,
  type ListAppointmentsParameters,
  type LocationsByIdentifier,
} from "../../types";
import MedplumService from "../medplum/medplum.service";

export default class AppointmentService extends MedplumService {
  private static readonly visitLocation: IncludeTarget = {
    resourceType: RESOURCE_TYPE.APPOINTMENT,
    searchParam: SEARCH_PARAMETER.LOCATION,
  };

  getNextAppointment = async (
    patientReference: string,
  ): Promise<ServiceResponse<Appointment>> => {
    const searchRequest: SearchRequest<Appointment> = {
      resourceType: RESOURCE_TYPE.APPOINTMENT,
      filters: [
        {
          code: SEARCH_PARAMETER.PATIENT,
          operator: Operator.EQUALS,
          value: patientReference,
        },
        {
          code: SEARCH_PARAMETER.STATUS,
          operator: Operator.EQUALS,
          value: APPOINTMENT_STATUS.BOOKED,
        },
        {
          code: SEARCH_PARAMETER.END,
          operator: Operator.GREATER_THAN_OR_EQUALS,
          value: new Date().toISOString(),
        },
      ],
      sortRules: [{ code: SEARCH_PARAMETER.DATE }],
    };
    const appointment = await this.medplumClient.searchOne(
      searchRequest.resourceType,
      formatSearchQuery(searchRequest),
      MedplumService.freshRequestOptions,
    );
    return new ServiceResponse(appointment);
  };

  listUpcomingAppointments = async (
    parameters: ListAppointmentsParameters,
  ): Promise<ServiceResponse<AppointmentPage>> => {
    const askedAt = new Date().toISOString();
    const { includedResources, page } = await this.readAllPages(
      RESOURCE_TYPE.APPOINTMENT,
      AppointmentService.toVisitSearch(
        parameters,
        Operator.GREATER_THAN_OR_EQUALS,
        askedAt,
      ),
    );
    return new ServiceResponse({
      ...page,
      askedAt,
      locations: await this.addSites(
        page.resources,
        AppointmentService.mapLocations(includedResources),
      ),
      resources: [...page.resources].reverse(),
    });
  };

  listPastAppointments = async (
    parameters: ListAppointmentsParameters,
  ): Promise<ServiceResponse<AppointmentPage>> => {
    const askedAt =
      parameters.previousPage?.askedAt ?? new Date().toISOString();
    const { includedResources, page } = await this.readNextPage(
      RESOURCE_TYPE.APPOINTMENT,
      AppointmentService.toVisitSearch(parameters, Operator.LESS_THAN, askedAt),
      parameters.previousPage,
    );
    return new ServiceResponse({
      ...page,
      askedAt,
      locations: await this.addSites(
        page.resources,
        new Map([
          ...(parameters.previousPage?.locations ?? []),
          ...AppointmentService.mapLocations(includedResources),
        ]),
      ),
    });
  };

  private async addSites(
    appointments: Appointment[],
    locations: LocationsByIdentifier,
  ): Promise<LocationsByIdentifier> {
    const siteReferences = [
      ...new Set(
        appointments.flatMap((appointment) => {
          const site = getAppointmentSite(appointment);
          const [, identifier] = tryParseReference(site) ?? [];
          return site?.reference && identifier && !locations.has(identifier)
            ? [site.reference]
            : [];
        }),
      ),
    ];
    const sites = await this.readVersions(
      RESOURCE_TYPE.LOCATION,
      siteReferences,
    );
    return new Map([
      ...locations,
      ...[...sites.values()].flatMap((site) =>
        site.id ? [[site.id, site] as const] : [],
      ),
    ]);
  }

  private static toVisitSearch(
    { patientReference, recordFilter }: ListAppointmentsParameters,
    endOperator: Operator,
    askedAt: string,
  ) {
    return {
      dateParameter: SEARCH_PARAMETER.DATE,
      filters: [
        ...AppointmentService.toVisitFilters(
          patientReference,
          endOperator,
          askedAt,
        ),
        ...MedplumService.toRecordFilters(recordFilter),
      ],
      include: [AppointmentService.visitLocation],
      skipsUndatedRecords: true,
    };
  }

  private static toVisitFilters(
    patientReference: string,
    endOperator: Operator,
    askedAt: string,
  ): Filter[] {
    return [
      {
        code: SEARCH_PARAMETER.PATIENT,
        operator: Operator.EQUALS,
        value: patientReference,
      },
      {
        code: SEARCH_PARAMETER.STATUS,
        operator: Operator.NOT,
        value: APPOINTMENT_STATUS.ENTERED_IN_ERROR,
      },
      {
        code: SEARCH_PARAMETER.END,
        operator: endOperator,
        value: askedAt,
      },
    ];
  }

  private static mapLocations(
    includedResources: WithId<Resource>[],
  ): LocationsByIdentifier {
    return new Map(
      includedResources
        .filter((resource): resource is WithId<Location> =>
          MedplumService.isOfType(resource, RESOURCE_TYPE.LOCATION),
        )
        .map((location) => [location.id, location]),
    );
  }
}
