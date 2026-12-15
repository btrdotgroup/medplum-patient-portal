import type { WithId } from "@medplum/core";
import type {
  Appointment,
  HealthcareService,
  Location,
  Organization,
  Patient,
  Schedule,
} from "@medplum/fhirtypes";

export interface BookingDirectory {
  locations: WithId<Location>[];
  organizations: WithId<Organization>[];
  schedules: WithId<Schedule>[];
  services: WithId<HealthcareService>[];
}

export interface OpenTimeSearch {
  scheduleReference: string;
  serviceReference: string;
}

export interface OpenTimeWindow {
  end: Date;
  start: Date;
}

export type FindOpenTimesParameters = OpenTimeSearch & OpenTimeWindow;

export interface OpenTimes extends OpenTimeSearch {
  appointments: Appointment[];
}

export type OpenTime = Appointment & { start: string };

export interface Booking {
  description: string;
  openTime: OpenTime;
  service: WithId<HealthcareService>;
  site?: WithId<Location>;
}

export interface BookAppointmentParameters extends Booking {
  accountPatient: WithId<Patient>;
}

export type BookedAppointmentSearch = Pick<Booking, "openTime" | "service">;

export type FindBookedAppointmentParameters = Pick<
  BookAppointmentParameters,
  "accountPatient" | "openTime" | "service"
>;
