import {
  ALL_SERVICE_TYPES_CODE,
  extractServiceTypeReferences,
  getReferenceString,
  SCHEDULING_SERVICE_TYPE_SYSTEM,
  tryParseReference,
  type WithId,
} from "@medplum/core";
import type {
  HealthcareService,
  Location,
  Organization,
  Reference,
  Schedule,
} from "@medplum/fhirtypes";

import { CLINICIAN_RESOURCE_TYPES } from "../../constants/fhir";
import type { BookingDirectory, OpenTimeWindow } from "../../types";
import { describeAddress, nameCodeableConcept } from "../../utilities";

export interface BookableVisit {
  address: string;
  name: string;
  reference: string;
  service: WithId<HealthcareService>;
  site: WithId<Location> | undefined;
}

export interface BookableClinician {
  clinic: string;
  identifier: string;
  name: string;
  scheduleReference: string;
  visits: BookableVisit[];
}

const NAME_SEPARATOR = ", ";

export const UNNAMED_CLINICIAN = "Name not recorded";

export const NO_ONLINE_BOOKING_MESSAGE =
  "No clinic offers online booking yet. Contact the clinic to book a visit.";

const nameVisit = (service: HealthcareService): string =>
  service.name ||
  (service.type ?? []).map(nameCodeableConcept).find(Boolean) ||
  "Visit";

const isOfferedAtOnePlace = ({ location = [] }: HealthcareService): boolean =>
  new Set(location.map(({ display, reference }) => reference ?? display))
    .size <= 1;

const toVisit = (
  service: WithId<HealthcareService>,
  locationsByReference: ReadonlyMap<string, WithId<Location>>,
): BookableVisit => {
  const [placeReference] = service.location ?? [];
  const site = locationsByReference.get(placeReference?.reference ?? "");
  return {
    address:
      describeAddress(site?.address) ||
      site?.name ||
      placeReference?.display ||
      "",
    name: nameVisit(service),
    reference: getReferenceString(service),
    service,
    site,
  };
};

const offersEveryService = ({ serviceType = [] }: Schedule): boolean =>
  serviceType.some(({ coding = [] }) =>
    coding.some(
      ({ code, system }) =>
        system === SCHEDULING_SERVICE_TYPE_SYSTEM &&
        code === ALL_SERVICE_TYPES_CODE,
    ),
  );

const listOfferedServices = (
  schedule: Schedule,
  servicesByReference: ReadonlyMap<string, WithId<HealthcareService>>,
): WithId<HealthcareService>[] => {
  if (offersEveryService(schedule)) {
    return [...servicesByReference.values()];
  }
  const offeredReferences = new Set(
    extractServiceTypeReferences(schedule.serviceType).map(
      ({ reference }) => reference,
    ),
  );
  return [...offeredReferences].flatMap((reference) => {
    const service = servicesByReference.get(reference);
    return service ? [service] : [];
  });
};

const nameClinic = (
  services: HealthcareService[],
  organizationsByReference: ReadonlyMap<string, Organization>,
): string =>
  [
    ...new Set(
      services.map(
        ({ providedBy }) =>
          organizationsByReference.get(providedBy?.reference ?? "")?.name ||
          providedBy?.display,
      ),
    ),
  ]
    .filter(Boolean)
    .join(NAME_SEPARATOR);

const clinicianResourceTypes: readonly string[] = CLINICIAN_RESOURCE_TYPES;

const isClinician = (actor: Reference): boolean =>
  clinicianResourceTypes.includes(
    tryParseReference(actor)?.[0] ?? actor.type ?? "",
  );

const nameClinicians = (clinicians: Reference[]): string =>
  [...new Set(clinicians.map(({ display }) => display).filter(Boolean))].join(
    NAME_SEPARATOR,
  ) || UNNAMED_CLINICIAN;

const isTakingBookingsWithin = (
  { planningHorizon }: Schedule,
  { end, start }: OpenTimeWindow,
): boolean =>
  !(
    planningHorizon?.end && Date.parse(planningHorizon.end) < start.getTime()
  ) &&
  !(
    planningHorizon?.start && Date.parse(planningHorizon.start) > end.getTime()
  );

const compareClinicians = (
  first: BookableClinician,
  second: BookableClinician,
): number =>
  first.name.localeCompare(second.name) ||
  first.identifier.localeCompare(second.identifier);

export const summarizeBookableClinicians = (
  { locations, organizations, schedules, services }: BookingDirectory,
  openTimeWindow: OpenTimeWindow,
): BookableClinician[] => {
  const servicesByReference = new Map(
    services
      .filter(isOfferedAtOnePlace)
      .map((service) => [getReferenceString(service), service] as const),
  );
  const organizationsByReference = new Map(
    organizations.map(
      (organization) =>
        [getReferenceString(organization), organization] as const,
    ),
  );
  const locationsByReference = new Map(
    locations.map(
      (location) => [getReferenceString(location), location] as const,
    ),
  );
  return schedules
    .filter((schedule) => isTakingBookingsWithin(schedule, openTimeWindow))
    .map((schedule) => {
      const offeredServices = listOfferedServices(
        schedule,
        servicesByReference,
      );
      return {
        clinic: nameClinic(offeredServices, organizationsByReference),
        clinicians: schedule.actor.filter(isClinician),
        identifier: schedule.id,
        scheduleReference: getReferenceString(schedule),
        visits: offeredServices.map((service) =>
          toVisit(service, locationsByReference),
        ),
      };
    })
    .filter(
      ({ clinicians, visits }) => clinicians.length > 0 && visits.length > 0,
    )
    .map(({ clinicians, ...clinician }) => ({
      ...clinician,
      name: nameClinicians(clinicians),
    }))
    .sort(compareClinicians);
};
