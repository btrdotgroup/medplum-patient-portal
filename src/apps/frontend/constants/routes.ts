const routes = {
  APPOINTMENTS: "/appointments",
  BOOK_APPOINTMENT: "/book-appointment",
  CARE_PLANS: "/care-plans",
  FORGOT_PASSWORD: "/forgot-password",
  HEALTH_PROFILE: "/health-profile",
  HEALTH_RECORDS: "/health-records",
  HOME: "/",
  MEDICATIONS: "/medications",
  PEOPLE_AND_ACCESS: "/people-and-access",
  RESET_PASSWORD: "/reset-password",
  SIGN_IN: "/sign-in",
  SIGN_UP: "/sign-up",
  TEST_RESULTS: "/test-results",
};

export const PAGES_WITHOUT_SIGN_IN = [
  routes.FORGOT_PASSWORD,
  routes.RESET_PASSWORD,
  routes.SIGN_IN,
  routes.SIGN_UP,
];

export const PAGES_WITH_RECAPTCHA = [routes.FORGOT_PASSWORD, routes.SIGN_UP];

export const HEADING_FOCUS_STATE = { isHeadingFocusDue: true } as const;

export const INACTIVITY_SIGN_OUT_STATE = {
  isSignedOutAfterInactivity: true,
} as const;

export const ROUTE_SEARCH_PARAMETER = {
  PLAN: "plan",
  SEARCH: "search",
  SOURCE: "source",
  TAB: "tab",
  VISIT: "visit",
} as const;

export const OPENED_RECORD_SEARCH_PARAMETERS = [
  ROUTE_SEARCH_PARAMETER.PLAN,
  ROUTE_SEARCH_PARAMETER.VISIT,
] as const;

export const APPOINTMENTS_TAB = {
  UPCOMING: { key: "upcoming", title: "Upcoming" },
  PAST: { key: "past-visits", title: "Past visits" },
} as const;

export const CARE_PLANS_TAB = {
  CURRENT: { key: "current-plans", title: "Current plans" },
  PAST: { key: "past-plans", title: "Past plans" },
  GOALS: { key: "goals", title: "Goals" },
  REFERRALS_AND_ORDERS: {
    key: "referrals-and-orders",
    title: "Referrals & orders",
  },
  CARE_TEAM: { key: "care-team", title: "Care team" },
} as const;

export const MEDICATIONS_TAB = {
  ALL: { key: "all-medications", title: "All medications" },
  PAST: { key: "past-medications", title: "Past medications" },
} as const;

export const ALL_HEALTH_RECORDS_TAB = {
  key: "all-records",
  title: "All records",
} as const;

export const HEALTH_RECORDS_TAB = {
  CONDITIONS: { key: "conditions", title: "Conditions" },
  ALLERGIES: { key: "allergies", title: "Allergies" },
  PROCEDURES: { key: "procedures", title: "Procedures" },
  IMMUNIZATIONS: { key: "immunizations", title: "Immunizations" },
  MEASUREMENTS: { key: "measurements", title: "Measurements" },
  FAMILY_HISTORY: { key: "family-history", title: "Family history" },
  DEVICES: { key: "devices", title: "Devices" },
} as const;

export type HealthRecordsKindTab =
  (typeof HEALTH_RECORDS_TAB)[keyof typeof HEALTH_RECORDS_TAB];

export default routes;
