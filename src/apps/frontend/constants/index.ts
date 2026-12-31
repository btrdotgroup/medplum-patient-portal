const constant = {
  AGE_OF_MAJORITY_IN_YEARS: 18,
  LOCALE: "en-US",
  DECLINED_REQUEST_SHOWN_DAYS: 30,
  INACTIVITY_NOTICE_DELAY_MILLISECONDS: 500,
  INACTIVITY_SIGN_OUT_MINUTES: 15,
  INACTIVITY_WARNING_MINUTES: 1,
  SEARCH_INPUT_DELAY_MILLISECONDS: 300,
  SEARCH_PAGE_SIZE: 100,
  SEARCH_PREVIEW_SIZE: 3,
  DEFAULT_ERROR_MESSAGE: "Something went wrong. Please try again.",
  DEVICE_CLOCK_ERROR:
    "This device's date, time or time zone looks wrong. Fix it or use another device.",
  EMAIL_VALIDATION_ERROR: "Please enter a valid email",
  FIRST_NAME_VALIDATION_ERROR: "Please specify your first name",
  INACTIVITY_SIGN_OUT_STORAGE_KEY: "inactivity-sign-out",
  INCOMPLETE_SIGN_UP_CLOCK_ERROR:
    'This device\'s date, time or time zone looks wrong. Fix it and choose "Continue", or sign in on another device with the same email and password.',
  INCOMPLETE_SIGN_UP_ERROR:
    "Your account is created, but you are not signed in yet.",
  LAST_ACTIVITY_STORAGE_KEY: "last-activity",
  LAST_NAME_VALIDATION_ERROR: "Please specify your last name",
  LAST_PATIENT_STORAGE_KEY: "last-patient",
  LAST_RECORD_STORAGE_KEY: "last-record",
  LOGIN_HAS_MEMBERSHIP_REASON: "Login already has a membership",
  MEDPLUM_ACTIVE_LOGIN_STORAGE_KEY: "activeLogin",
  MEDPLUM_OTHER_STORAGE_KEYS: ["codeVerifier", "logins", "pkceState"],
  MEDPLUM_STORAGE_PREFIX: "medplum:",
  NEW_PASSWORD_VALIDATION_ERROR: "Please enter a new password",
  PASSWORD_VALIDATION_ERROR: "Please enter your password",
  PASSWORD_RESET_UNAVAILABLE_ERROR:
    "We can't reset the password for this email here. Please contact your clinic.",
  PATIENT_SIGN_OUT_STORAGE_KEY: "patient-sign-out",
  PORTAL_NAME: "Patient portal",
  RECAPTCHA_UNAVAILABLE_ERROR:
    "Google's reCAPTCHA, the check that you are a person, could not finish, so nothing was sent. Check your internet connection and any content blocker, then try again or reload the page.",
  UNSUPPORTED_SIGN_IN_STEP_ERROR:
    "This account needs a sign-in step that the portal does not support yet.",
};

export default constant;
