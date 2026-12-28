import {
  formatSearchQuery,
  getAppointmentSite,
  Operator,
  tryParseReference,
  type Filter,
  type IncludeTarget,
  type SortRule,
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

const RECENT_START_LIMIT_IN_MILLISECONDS = 24 * 60 * 60 * 1000;

export default class AppointmentService extends MedplumService {
  private static readonly visitLocation: IncludeTarget = {
    resourceType: RESOURCE_TYPE.APPOINTMENT,
    searchParam: SEARCH_PARAMETER.LOCATION,
  };

  getNextAppointment = async (
    patientReference: string,
  ): Promise<ServiceResponse<Appointment>> => {
    const now = new Date();
    const appointment =
      (await this.findFirstAppointment(
        AppointmentService.toNextVisitFilters(
          patientReference,
          Operator.GREATER_THAN_OR_EQUALS,
          now,
        ),
        { code: SEARCH_PARAMETER.DATE },
      )) ??
      (await this.findFirstAppointment(
        AppointmentService.toNextVisitFilters(
          patientReference,
          Operator.LESS_THAN,
          now,
        ),
        { code: SEARCH_PARAMETER.DATE, descending: true },
      ));
    return new ServiceResponse(appointment);
  };

  listUpcomingAppointments = async (
    parameters: ListAppointmentsParameters,
  ): Promise<ServiceResponse<AppointmentPage>> => {
    const { includedResources, page } = await this.readAllPages(
      RESOURCE_TYPE.APPOINTMENT,
      AppointmentService.toVisitSearch(
        parameters,
        Operator.GREATER_THAN_OR_EQUALS,
      ),
    );
    return new ServiceResponse({
      ...page,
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
    const { includedResources, page } = await this.readNextPage(
      RESOURCE_TYPE.APPOINTMENT,
      AppointmentService.toVisitSearch(parameters, Operator.LESS_THAN),
      parameters.previousPage,
    );
    return new ServiceResponse({
      ...page,
      locations: await this.addSites(
        page.resources,
        new Map([
          ...(parameters.previousPage?.locations ?? []),
          ...AppointmentService.mapLocations(includedResources),
        ]),
      ),
    });
  };

  private findFirstAppointment(
    filters: Filter[],
    sortRule: SortRule,
  ): Promise<WithId<Appointment> | undefined> {
    return this.medplumClient.searchOne(
      RESOURCE_TYPE.APPOINTMENT,
      formatSearchQuery({
        resourceType: RESOURCE_TYPE.APPOINTMENT,
        filters,
        sortRules: [sortRule],
      }),
      MedplumService.freshRequestOptions,
    );
  }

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

  private static toNextVisitFilters(
    patientReference: string,
    startOperator: Operator,
    now: Date,
  ): Filter[] {
    return [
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
        value: now.toISOString(),
      },
      {
        code: SEARCH_PARAMETER.DATE,
        operator: startOperator,
        value: new Date(
          now.getTime() - RECENT_START_LIMIT_IN_MILLISECONDS,
        ).toISOString(),
      },
    ];
  }

  private static toVisitSearch(
    { asOf, patientReference, recordFilter }: ListAppointmentsParameters,
    endOperator: Operator,
  ) {
    return {
      dateParameter: SEARCH_PARAMETER.DATE,
      filters: [
        ...AppointmentService.toVisitFilters(
          patientReference,
          endOperator,
          asOf,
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
    asOf: string,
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
        value: asOf,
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
