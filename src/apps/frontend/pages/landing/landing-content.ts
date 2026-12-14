export const REPOSITORY_ADDRESS =
  "https://github.com/jalantechnologies/medplum-patient-portal";

export const BETTER_ADDRESS = "https://btr.group";

export const EXAMPLE_SOURCES = [
  "Oak Dermatology",
  "Harbor Laboratory",
  "Maple Dental",
  "Pine Family Clinic",
];

export const EXAMPLE_RECORDS = [
  { kind: "Care plan", source: "Oak Dermatology" },
  { kind: "Test result", source: "Harbor Laboratory" },
  { kind: "Dental visit", source: "Maple Dental" },
  { kind: "Immunization", source: "Pine Family Clinic" },
];

export const DEVELOPER_STEPS = [
  { command: "npm install", purpose: "Install dependencies" },
  {
    command: "cp .env.example .env.local",
    purpose: "Point it at your Medplum project",
  },
  { command: "npm run serve", purpose: "Open the portal" },
];

export const DEVELOPER_LINKS = [
  { title: "The code", address: REPOSITORY_ADDRESS },
  {
    title: "The README's steps",
    address: `${REPOSITORY_ADDRESS}#getting-started`,
  },
  {
    title: "Apache License 2.0",
    address: `${REPOSITORY_ADDRESS}/blob/main/LICENSE`,
  },
  { title: "Medplum", address: "https://github.com/medplum/medplum" },
];

export const COPIED_STATUS_MILLISECONDS = 1600;

export const readInitials = (name: string) =>
  name
    .split(" ")
    .map((word) => word[0])
    .join("");

const EXAMPLE_VISIT_DAYS_AHEAD = 14;
const EXAMPLE_VISIT_HOUR = 10;
const EXAMPLE_VISIT_MINUTE = 30;

export const findExampleVisitStart = (today: Date) => {
  const start = new Date(today);
  start.setDate(start.getDate() + EXAMPLE_VISIT_DAYS_AHEAD);
  start.setHours(EXAMPLE_VISIT_HOUR, EXAMPLE_VISIT_MINUTE, 0, 0);
  return start;
};
