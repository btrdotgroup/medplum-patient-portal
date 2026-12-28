import {
  formatHumanName,
  getAppointmentSite,
  isResource,
  tryParseReference,
  type WithId,
} from "@medplum/core";
import type {
  Appointment,
  Location,
  Practitioner,
  Reference,
  Resource,
} from "@medplum/fhirtypes";

import {
  APPOINTMENT_PARTICIPANT_STATUS,
  APPOINTMENT_STATUS,
  CLINICIAN_RESOURCE_TYPES,
  RESOURCE_TYPE,
} from "../../constants/fhir";
import type { AppointmentPage, RecordSourceNames } from "../../types";
import {
  describeAddress,
  findContainedResource,
  formatRecordDateTime,
  joinDetails,
  nameCodeableConcept,
} from "../../utilities";

export interface AppointmentSummary {
  address: string;
  clinic: string;
  clinician: string;
  identifier: string;
  preparation: string;
  status: string;
  title: string;
  when: string;
}

interface ParticipantActor {
  contained: Resource | undefined;
  display: string | undefined;
  identifier: string | undefined;
  isDeclined: boolean;
  type: string | undefined;
}

const NAME_SEPARATOR = ", ";

const clinicianResourceTypes: readonly string[] = CLINICIAN_RESOURCE_TYPES;

const APPOINTMENT_STATUS_WORDS = {
  [APPOINTMENT_STATUS.ARRIVED]: "Arrived",
  [APPOINTMENT_STATUS.BOOKED]: "Scheduled",
  [APPOINTMENT_STATUS.CANCELLED]: "Canceled",
  [APPOINTMENT_STATUS.CHECKED_IN]: "Checked in",
  [APPOINTMENT_STATUS.ENTERED_IN_ERROR]: "Entered in error",
  [APPOINTMENT_STATUS.FULFILLED]: "Completed",
  [APPOINTMENT_STATUS.NO_SHOW]: "Missed",
  [APPOINTMENT_STATUS.PENDING]: "Awaiting confirmation",
  [APPOINTMENT_STATUS.PROPOSED]: "Proposed",
  [APPOINTMENT_STATUS.WAITLIST]: "On the waitlist",
} satisfies Record<Appointment["status"], string>;

const readActor = (
  appointment: Appointment,
  actor: Reference | undefined,
  isDeclined = false,
): ParticipantActor => {
  const contained = findContainedResource(appointment, actor);
  const [referenceType, identifier] = tryParseReference(actor) ?? [];
  return {
    contained,
    display: actor?.display,
    identifier,
    isDeclined,
    type: contained?.resourceType ?? referenceType ?? actor?.type,
  };
};

const listNames = (names: string[]): string =>
  [...new Set(names.filter(Boolean))].join(NAME_SEPARATOR);

const nameContainedClinician = (contained: Resource | undefined): string => {
  const name =
    isResource<Practitioner>(contained, RESOURCE_TYPE.PRACTITIONER) &&
    contained.name?.[0];
  return name ? formatHumanName(name) : "";
};

const nameClinicians = (actors: ParticipantActor[]): string =>
  listNames(
    actors
      .filter(
        ({ isDeclined, type }) =>
          clinicianResourceTypes.includes(type ?? "") && !isDeclined,
      )
      .map(
        ({ contained, display }) =>
          display || nameContainedClinician(contained),
      ),
  );

const findLocation = (
  { contained, identifier }: ParticipantActor,
  { locations }: AppointmentPage,
): Location | undefined =>
  isResource<Location>(contained, RESOURCE_TYPE.LOCATION)
    ? contained
    : locations.get(identifier ?? "");

const listLocationActors = (actors: ParticipantActor[]) =>
  actors.filter(({ type }) => type === RESOURCE_TYPE.LOCATION);

const describeLocations = (
  places: ParticipantActor[],
  page: AppointmentPage,
): string =>
  joinDetails(
    ...new Set(
      places.map((actor) => {
        const location = findLocation(actor, page);
        return (
          describeAddress(location?.address) ||
          location?.name ||
          actor.display ||
          ""
        );
      }),
    ),
  );

const nameSiteClinic = (site: ParticipantActor, page: AppointmentPage) => {
  const location = findLocation(site, page);
  return (
    location?.managingOrganization?.display ||
    location?.name ||
    site.display ||
    ""
  );
};

const nameVisit = ({
  appointmentType,
  description,
  serviceType,
}: Appointment): string =>
  description ||
  serviceType?.map(nameCodeableConcept).find(Boolean) ||
  nameCodeableConcept(appointmentType) ||
  "Visit";

export const summarizeAppointment = (
  appointment: WithId<Appointment>,
  page: AppointmentPage,
  recordSourceNames: RecordSourceNames,
): AppointmentSummary => {
  const actors = appointment.participant.map(({ actor, status }) =>
    readActor(
      appointment,
      actor,
      status === APPOINTMENT_PARTICIPANT_STATUS.DECLINED,
    ),
  );
  const site = getAppointmentSite(appointment);
  const siteActor = site && readActor(appointment, site);
  const source = appointment.meta?.source;
  return {
    address: describeLocations(
      siteActor ? [siteActor] : listLocationActors(actors),
      page,
    ),
    clinic:
      siteActor && !source
        ? nameSiteClinic(siteActor, page)
        : recordSourceNames.findName(source),
    clinician: nameClinicians(actors),
    identifier: appointment.id,
    preparation: appointment.patientInstruction ?? "",
    status: APPOINTMENT_STATUS_WORDS[appointment.status],
    title: nameVisit(appointment),
    when: formatRecordDateTime(appointment.start),
  };
};
