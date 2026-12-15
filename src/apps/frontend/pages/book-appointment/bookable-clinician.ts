import {
  ALL_SERVICE_TYPES_CODE,
  extractServiceTypeReferences,
  getReferenceString,
  SCHEDULING_SERVICE_TYPE_SYSTEM,
  type WithId,
} from "@medplum/core";
import type {
  HealthcareService,
  Location,
  Organization,
  Schedule,
} from "@medplum/fhirtypes";

import type { BookingDirectory } from "../../types";
import { describeAddress, nameCodeableConcept } from "../../utilities";

export interface BookableVisit {
  address: string;
  name: string;
  reference: string;
  service: WithId<HealthcareService>;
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

const describeVisitPlace = (
  { location = [] }: HealthcareService,
  locationsByReference: ReadonlyMap<string, Location>,
): string => {
  const [placeReference] = location;
  const place = locationsByReference.get(placeReference?.reference ?? "");
  return (
    describeAddress(place?.address) ||
    place?.name ||
    placeReference?.display ||
    ""
  );
};

const toVisit = (
  service: WithId<HealthcareService>,
  locationsByReference: ReadonlyMap<string, Location>,
): BookableVisit => ({
  address: describeVisitPlace(service, locationsByReference),
  name: nameVisit(service),
  reference: getReferenceString(service),
  service,
});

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

const nameScheduleActors = ({ actor }: Schedule): string =>
  [...new Set(actor.map(({ display }) => display).filter(Boolean))].join(
    NAME_SEPARATOR,
  ) || UNNAMED_CLINICIAN;

const compareClinicians = (
  first: BookableClinician,
  second: BookableClinician,
): number =>
  first.name.localeCompare(second.name) ||
  first.identifier.localeCompare(second.identifier);

export const summarizeBookableClinicians = ({
  locations,
  organizations,
  schedules,
  services,
}: BookingDirectory): BookableClinician[] => {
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
    .map((schedule) => {
      const offeredServices = listOfferedServices(
        schedule,
        servicesByReference,
      );
      return {
        clinic: nameClinic(offeredServices, organizationsByReference),
        identifier: schedule.id,
        name: nameScheduleActors(schedule),
        scheduleReference: getReferenceString(schedule),
        visits: offeredServices.map((service) =>
          toVisit(service, locationsByReference),
        ),
      };
    })
    .filter(({ visits }) => visits.length > 0)
    .sort(compareClinicians);
};
