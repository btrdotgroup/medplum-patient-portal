import {
  createReference,
  deepEquals,
  escapeSearchValue,
  formatSearchQuery,
  getReferenceString,
  isResource,
  type MedplumClient,
  normalizeErrorString,
  Operator,
  type SearchRequest,
  type WithId,
} from "@medplum/core";
import type {
  AccessPolicy,
  Bundle,
  Consent,
  Patient,
  Project,
  ProjectMembership,
  ProjectMembershipAccess,
  Reference,
  User,
} from "@medplum/fhirtypes";
import { readdir, readFile } from "node:fs/promises";
import { extname, join } from "node:path";
import { z } from "zod";

import { demoPatientListSchema } from "../src/apps/frontend/configuration/demo-patients.ts";
import {
  ACCESS_POLICY_PARAMETER,
  BUNDLE_REQUEST_METHOD,
  BUNDLE_TYPE,
  CONSENT_CODING,
  CONSENT_STATUS,
  FAMILY_ACCESS_POLICY,
  FAMILY_ROLE,
  formatSearchToken,
  PRIVACY_CONSENT_SEARCH_TOKEN,
  RESOURCE_TYPE,
  SEARCH_PARAMETER,
  USER_MULTI_FACTOR_AUTHENTICATION_METHOD,
} from "../src/apps/frontend/constants/fhir.ts";
import constant from "../src/apps/frontend/constants/index.ts";
import {
  assertEveryEntrySucceeded,
  type ExampleBundle,
  findPatient,
  listEntryFailures,
  moveDatesToDay,
  type PatientName,
  readContactEmail,
  readPatientEmail,
  readPatientName,
} from "./example-data.ts";
import {
  assertNoSubscriptionNotified,
  deleteReplacedRecords,
  describeSubscriptionGuard,
  guardSubscriptions,
  type SubscriptionGuard,
} from "./subscription-guard.ts";

export interface ExampleSettings {
  clientIdentifier: string;
  clientSecret: string;
  demoPatientEmails: string[];
  patientPassword: string;
  portalProjectIdentifier: string;
  serverAddress: string;
}

export interface LoadExampleDataParameters {
  day: Temporal.PlainDate;
  dependentBundles: ExampleBundle[];
  exampleBundles: ExampleBundle[];
  medplumClient: MedplumClient;
  report: (message: string) => void;
  settings: ExampleSettings;
  shouldUpdateAccessPolicies: boolean;
  wait: (milliseconds: number) => Promise<unknown>;
}

interface LoadRun extends LoadExampleDataParameters {
  guard: SubscriptionGuard;
}

interface ReadSettingsParameters {
  environment: Record<string, string | undefined>;
  mode: string;
}

interface ExamplePatient {
  bundle: Bundle;
  email: string;
  filePath: string;
  name: PatientName;
}

interface ExampleDependent {
  accountPatient: ExamplePatient;
  bundle: Bundle;
  filePath: string;
  name: PatientName;
}

interface PortalAccessPolicies {
  accessPolicy: WithId<AccessPolicy>;
  demoPatientAccessPolicy: WithId<AccessPolicy>;
  familyAccessPolicy: WithId<AccessPolicy>;
  limitedFamilyAccessPolicy: WithId<AccessPolicy>;
}

interface OwnAccessPolicyChange {
  ownAccessPolicy: WithId<AccessPolicy>;
  replacedAccessPolicy: WithId<AccessPolicy>;
}

interface PortalProject extends PortalAccessPolicies {
  project: WithId<Project>;
}

interface AccessPolicyFile {
  path: string;
  purpose: string;
}

type NamedAccessPolicy = AccessPolicy & Required<Pick<AccessPolicy, "name">>;

interface AccessPolicyUpdate {
  accessPolicy: NamedAccessPolicy;
  currentAccessPolicy: WithId<AccessPolicy> | undefined;
  path: string;
}

interface Account {
  membership: WithId<ProjectMembership>;
  message: string;
}

interface FamilyCareRequestDeletionParameters {
  examplePatient: ExamplePatient;
  medplumClient: MedplumClient;
  patient: WithId<Patient>;
}

interface PatientAccount {
  membership: WithId<ProjectMembership>;
  patient: WithId<Patient>;
}

interface DependentAccount extends PatientAccount {
  familyAccessPolicy: WithId<AccessPolicy>;
  name: PatientName;
}

interface DependentApprovalParameters {
  accountPatient: WithId<Patient>;
  day: Temporal.PlainDate;
  dependent: WithId<Patient>;
  medplumClient: MedplumClient;
}

interface DependentGrantParameters extends DependentAccount {
  dependent: WithId<Patient>;
  medplumClient: MedplumClient;
}

interface AccountParameters extends PortalProject {
  examplePatient: ExamplePatient;
  medplumClient: MedplumClient;
  patient: WithId<Patient>;
  settings: ExampleSettings;
}

interface SignInParameters {
  examplePatient: ExamplePatient;
  medplumClient: MedplumClient;
  membership: WithId<ProjectMembership>;
  project: WithId<Project>;
  settings: ExampleSettings;
}

interface MultiFactorAuthenticationResetParameters extends SignInParameters {
  user: User;
}

export const DEVELOPMENT_MODE = "development";

const DEVELOPMENT_SETTINGS_FILE = ".env.local";

const PORTAL_ACCESS_POLICY_FILE: AccessPolicyFile = {
  path: "data/core/patient-access-policy.json",
  purpose: "each one's account needs the portal's policy",
};

const FAMILY_ACCESS_POLICY_FILE: AccessPolicyFile = {
  path: "data/core/family-access-policy.json",
  purpose: "an account opens a dependent's record through the family policy",
};

const DEMO_PATIENT_ACCESS_POLICY_FILE: AccessPolicyFile = {
  path: "data/core/demo-patient-access-policy.json",
  purpose:
    "the account of each patient that VITE_DEMO_PATIENTS lists holds the demo patients' policy, under which no family care request can be sent",
};

const LIMITED_FAMILY_ACCESS_POLICY_FILE: AccessPolicyFile = {
  path: "data/core/limited-family-access-policy.json",
  purpose:
    "an account the clinic gave limited access to a family member's record holds the limited policy, and the loader must tell it from any other",
};

const CORE_DATA_FOLDER = "data/core";

const JSON_FILE_EXTENSION = ".json";

const ACCOUNT_RESOURCE_TYPES = [
  RESOURCE_TYPE.CONSENT,
  RESOURCE_TYPE.PROJECT_MEMBERSHIP,
  RESOURCE_TYPE.USER,
  RESOURCE_TYPE.USER_SECURITY_REQUEST,
];

const SET_PASSWORD_PATH = "admin/projects/setpassword";

const IF_MATCH_HEADER = "If-Match";

const VARIABLE_NAME = {
  CLIENT_IDENTIFIER: "MEDPLUM_CLIENT_IDENTIFIER",
  CLIENT_SECRET: "MEDPLUM_CLIENT_SECRET",
  DEMO_PATIENTS: "VITE_DEMO_PATIENTS",
  PATIENT_PASSWORD: "EXAMPLE_PATIENT_PASSWORD",
  PROJECT_IDENTIFIER: "VITE_MEDPLUM_PROJECT_IDENTIFIER",
  SERVER_ADDRESS: "VITE_MEDPLUM_SERVER_ADDRESS",
} as const;

const MULTI_FACTOR_AUTHENTICATION_RESET_MESSAGE =
  "Turned off the multi-factor authentication on their account.";
const PASSWORD_SET_MESSAGE = `Set their password to ${VARIABLE_NAME.PATIENT_PASSWORD}.`;
const SIGN_IN_INSTRUCTION = `Sign in to the portal with any of these emails and ${VARIABLE_NAME.PATIENT_PASSWORD}.`;
const DEMO_PATIENT_ACCESS_POLICY_MESSAGE = `Gave their account the demo patients' access policy, under which no family care request can be sent, since ${VARIABLE_NAME.DEMO_PATIENTS} lists them.`;
const PORTAL_ACCESS_POLICY_MESSAGE = `Gave their account the portal's access policy back, since ${VARIABLE_NAME.DEMO_PATIENTS} does not list them.`;

const DEPENDENT_APPROVAL_BASIS = "Parent of a minor";
const DEPENDENT_APPROVAL_IDENTIFIER_SYSTEM =
  "https://github.com/jalantechnologies/medplum-patient-portal/blob/main/data/example/dependents";

const nameSettingsFile = (mode: string): string =>
  mode === DEVELOPMENT_MODE ? DEVELOPMENT_SETTINGS_FILE : `.env.${mode}.local`;

const readDemoPatientEmails = ({
  environment,
  mode,
}: ReadSettingsParameters): string[] => {
  const value = environment[VARIABLE_NAME.DEMO_PATIENTS];
  if (!value) {
    return [];
  }
  const demoPatients = demoPatientListSchema.safeParse(value);
  if (!demoPatients.success) {
    throw new Error(
      `Set ${VARIABLE_NAME.DEMO_PATIENTS} in ${nameSettingsFile(mode)} to a list of demo patients, or leave it blank. The README's "Getting started" section says what it holds.\n${z.prettifyError(demoPatients.error)}`,
    );
  }
  return demoPatients.data.map(({ email }) => email.toLowerCase());
};

export const readSettings = ({
  environment,
  mode,
}: ReadSettingsParameters): ExampleSettings => {
  const readRequiredVariable = (name: string): string => {
    const value = environment[name];
    if (!value) {
      throw new Error(
        `Set ${name} in ${nameSettingsFile(mode)}. The README's "Example data" section says what it holds.`,
      );
    }
    return value;
  };
  return {
    clientIdentifier: readRequiredVariable(VARIABLE_NAME.CLIENT_IDENTIFIER),
    clientSecret: readRequiredVariable(VARIABLE_NAME.CLIENT_SECRET),
    demoPatientEmails: readDemoPatientEmails({ environment, mode }),
    patientPassword: readRequiredVariable(VARIABLE_NAME.PATIENT_PASSWORD),
    portalProjectIdentifier: readRequiredVariable(
      VARIABLE_NAME.PROJECT_IDENTIFIER,
    ),
    serverAddress: readRequiredVariable(VARIABLE_NAME.SERVER_ADDRESS),
  };
};

const formatPatientName = ({ firstName, lastName }: PatientName): string =>
  `${firstName} ${lastName}`;

const describeExamplePatient = ({
  filePath,
  name,
}: ExamplePatient | ExampleDependent): string =>
  `${formatPatientName(name)} in ${filePath}`;

const readExamplePatient = (
  { bundle, filePath }: ExampleBundle,
  day: Temporal.PlainDate,
): ExamplePatient => {
  try {
    return {
      bundle: moveDatesToDay(bundle, day),
      email: readPatientEmail(bundle),
      filePath,
      name: readPatientName(bundle),
    };
  } catch (error) {
    throw new Error(
      `Loading stopped before writing anything, at ${filePath}: ${normalizeErrorString(error)}`,
      { cause: error },
    );
  }
};

const assertEveryEmailIsOwn = (examplePatients: ExamplePatient[]): void => {
  for (const examplePatient of examplePatients) {
    const email = examplePatient.email.toLowerCase();
    const otherPatient = examplePatients.find(
      (candidate) =>
        candidate !== examplePatient && candidate.email.toLowerCase() === email,
    );
    if (otherPatient) {
      throw new Error(
        `${describeExamplePatient(examplePatient)} and ${describeExamplePatient(otherPatient)} have the same email, ${email}, and each needs an account of their own. Give each patient their own email.`,
      );
    }
  }
};

const assertEveryDemoPatientIsExamplePatient = (
  examplePatients: ExamplePatient[],
  demoPatientEmails: string[],
): void => {
  const exampleEmails = examplePatients.map(({ email }) => email.toLowerCase());
  const otherEmail = demoPatientEmails.find(
    (email) => !exampleEmails.includes(email),
  );
  if (otherEmail) {
    throw new Error(
      `Loading stopped before writing anything: ${VARIABLE_NAME.DEMO_PATIENTS} lists ${otherEmail}, which belongs to no example patient, so the loader cannot keep that account from sending family care requests. List only the example patients that the README's "Example data" section lists.`,
    );
  }
};

const readExamplePatients = (
  exampleBundles: ExampleBundle[],
  day: Temporal.PlainDate,
  demoPatientEmails: string[],
): ExamplePatient[] => {
  const examplePatients = exampleBundles.map((exampleBundle) =>
    readExamplePatient(exampleBundle, day),
  );
  assertEveryEmailIsOwn(examplePatients);
  assertEveryDemoPatientIsExamplePatient(examplePatients, demoPatientEmails);
  return examplePatients;
};

const findAccountPatient = (
  examplePatients: ExamplePatient[],
  email: string,
): ExamplePatient => {
  const accountPatient = examplePatients.find(
    (examplePatient) =>
      examplePatient.email.toLowerCase() === email.toLowerCase(),
  );
  if (!accountPatient) {
    throw new Error(
      `their contact's email, ${email}, belongs to no example patient, so no account would open their record. Give them the email of the example patient who looks after them.`,
    );
  }
  return accountPatient;
};

const readExampleDependent = (
  { bundle, filePath }: ExampleBundle,
  day: Temporal.PlainDate,
  examplePatients: ExamplePatient[],
): ExampleDependent => {
  try {
    return {
      accountPatient: findAccountPatient(
        examplePatients,
        readContactEmail(bundle),
      ),
      bundle: moveDatesToDay(bundle, day),
      filePath,
      name: readPatientName(bundle),
    };
  } catch (error) {
    throw new Error(
      `Loading stopped before writing anything, at ${filePath}: ${normalizeErrorString(error)}`,
      { cause: error },
    );
  }
};

const readPortalProject = async (
  medplumClient: MedplumClient,
  portalProjectIdentifier: string,
): Promise<WithId<Project>> => {
  const projectIdentifier = medplumClient.getProject()?.id;
  if (projectIdentifier !== portalProjectIdentifier) {
    throw new Error(
      `The client application belongs to project ${projectIdentifier}, not to the portal's project ${portalProjectIdentifier} in ${VARIABLE_NAME.PROJECT_IDENTIFIER}. Create the client in the portal's project.`,
    );
  }
  return medplumClient.readResource(RESOURCE_TYPE.PROJECT, projectIdentifier);
};

const readAccessPolicyFile = async (
  path: string,
): Promise<NamedAccessPolicy> => {
  const content: unknown = JSON.parse(
    await readFile(join(import.meta.dirname, "..", path), "utf8"),
  );
  if (!isResource<AccessPolicy>(content, RESOURCE_TYPE.ACCESS_POLICY)) {
    throw new Error(
      `${path} is not an access policy: every file in ${CORE_DATA_FOLDER} is one.`,
    );
  }
  const { name } = content;
  if (!name) {
    throw new Error(
      `${path} needs a name: the loader finds the policy in the project by it.`,
    );
  }
  return { ...content, name };
};

const readAccessPolicyName = async ({
  path,
}: AccessPolicyFile): Promise<string> =>
  (await readAccessPolicyFile(path)).name;

const describeAccessPolicyCount = (count: number): string =>
  count === 0 ? "no access policy" : `${count} access policies`;

const searchAccessPoliciesByName = (
  medplumClient: MedplumClient,
  name: string,
): Promise<WithId<AccessPolicy>[]> => {
  const searchRequest: SearchRequest<AccessPolicy> = {
    resourceType: RESOURCE_TYPE.ACCESS_POLICY,
    filters: [
      {
        code: SEARCH_PARAMETER.NAME,
        operator: Operator.EXACT,
        value: escapeSearchValue(name),
      },
    ],
  };
  return medplumClient.searchResources(
    searchRequest.resourceType,
    formatSearchQuery(searchRequest),
  );
};

const findAccessPolicy = async (
  medplumClient: MedplumClient,
  project: WithId<Project>,
  accessPolicyFile: AccessPolicyFile,
): Promise<WithId<AccessPolicy>> => {
  const name = await readAccessPolicyName(accessPolicyFile);
  const accessPolicies = await searchAccessPoliciesByName(medplumClient, name);
  if (accessPolicies.length !== 1) {
    throw new Error(
      `Project ${project.name} has ${describeAccessPolicyCount(accessPolicies.length)} named "${name}", the name in ${accessPolicyFile.path}, so the example patients were not loaded: ${accessPolicyFile.purpose}. Keep exactly one, set up as the README's "Patient access" section describes, then load again.`,
    );
  }
  return accessPolicies[0];
};

const findPortalAccessPolicies = async (
  medplumClient: MedplumClient,
  project: WithId<Project>,
): Promise<PortalAccessPolicies> => ({
  accessPolicy: await findAccessPolicy(
    medplumClient,
    project,
    PORTAL_ACCESS_POLICY_FILE,
  ),
  demoPatientAccessPolicy: await findAccessPolicy(
    medplumClient,
    project,
    DEMO_PATIENT_ACCESS_POLICY_FILE,
  ),
  familyAccessPolicy: await findAccessPolicy(
    medplumClient,
    project,
    FAMILY_ACCESS_POLICY_FILE,
  ),
  limitedFamilyAccessPolicy: await findAccessPolicy(
    medplumClient,
    project,
    LIMITED_FAMILY_ACCESS_POLICY_FILE,
  ),
});

const listAccessPolicyPaths = async (): Promise<string[]> =>
  (await readdir(join(import.meta.dirname, "..", CORE_DATA_FOLDER)))
    .filter((fileName) => extname(fileName) === JSON_FILE_EXTENSION)
    .sort()
    .map((fileName) => join(CORE_DATA_FOLDER, fileName));

const planAccessPolicyUpdate = async (
  medplumClient: MedplumClient,
  project: WithId<Project>,
  path: string,
): Promise<AccessPolicyUpdate> => {
  const accessPolicy = await readAccessPolicyFile(path);
  const accessPolicies = await searchAccessPoliciesByName(
    medplumClient,
    accessPolicy.name,
  );
  if (accessPolicies.length > 1) {
    throw new Error(
      `Project ${project.name} has ${describeAccessPolicyCount(accessPolicies.length)} named "${accessPolicy.name}", the name in ${path}, so no access policy was updated and the example patients were not loaded. Keep exactly one, then load again.`,
    );
  }
  return { accessPolicy, currentAccessPolicy: accessPolicies[0], path };
};

const applyAccessPolicyUpdate = async (
  medplumClient: MedplumClient,
  { accessPolicy, currentAccessPolicy, path }: AccessPolicyUpdate,
): Promise<string> => {
  if (!currentAccessPolicy) {
    await medplumClient.createResource(accessPolicy);
    return `Created the access policy "${accessPolicy.name}" from ${path}.`;
  }
  const updatedAccessPolicy = {
    ...accessPolicy,
    id: currentAccessPolicy.id,
    meta: currentAccessPolicy.meta,
  };
  if (deepEquals(updatedAccessPolicy, currentAccessPolicy)) {
    return `The access policy "${accessPolicy.name}" already matches ${path}.`;
  }
  await medplumClient.updateResource(updatedAccessPolicy, {
    headers: {
      [IF_MATCH_HEADER]: `W/"${currentAccessPolicy.meta?.versionId}"`,
    },
  });
  return `Updated the access policy "${accessPolicy.name}" from ${path}.`;
};

const updateAccessPolicies = async (
  { medplumClient, report }: LoadExampleDataParameters,
  project: WithId<Project>,
): Promise<void> => {
  const paths = await listAccessPolicyPaths();
  const updates = await Promise.all(
    paths.map((path) => planAccessPolicyUpdate(medplumClient, project, path)),
  );
  for (const update of updates) {
    report(await applyAccessPolicyUpdate(medplumClient, update));
  }
};

const listMembershipAccessPolicies = ({
  accessPolicy,
  access = [],
}: ProjectMembership): (string | undefined)[] => [
  ...(accessPolicy ? [accessPolicy.reference] : []),
  ...access.map(({ policy }) => policy.reference),
];

const assertMembershipHasOnlyPortalAccessPolicies = (
  membership: ProjectMembership,
  {
    accessPolicy,
    demoPatientAccessPolicy,
    examplePatient,
    familyAccessPolicy,
    limitedFamilyAccessPolicy,
  }: AccountParameters,
): void => {
  const membershipAccessPolicies = listMembershipAccessPolicies(membership);
  const patientName = formatPatientName(examplePatient.name);
  if (membershipAccessPolicies.length === 0) {
    throw new Error(
      `${patientName}'s records loaded, but their account has no access policy, so they can read every record in the project. Give their project membership the portal's policy, as the README's "Patient access" section describes, then load again.`,
    );
  }
  if (membership.admin) {
    throw new Error(
      `${patientName}'s records loaded, but their account is a project admin, which lets them change the portal's access policy and every membership in the project, so their sign-in was left as it is. Uncheck "Admin" on their project membership, then load again.`,
    );
  }
  const portalAccessPolicies = [
    accessPolicy,
    demoPatientAccessPolicy,
    familyAccessPolicy,
    limitedFamilyAccessPolicy,
  ].map((portalAccessPolicy) => getReferenceString(portalAccessPolicy));
  if (
    membershipAccessPolicies.some(
      (membershipAccessPolicy) =>
        !membershipAccessPolicy ||
        !portalAccessPolicies.includes(membershipAccessPolicy),
    )
  ) {
    throw new Error(
      `${patientName}'s records loaded, but their account has an access policy other than the portal's "${accessPolicy.name}", "${demoPatientAccessPolicy.name}", "${familyAccessPolicy.name}" and "${limitedFamilyAccessPolicy.name}", which may let them read or change records the portal's policies keep from them, so their sign-in was left as it is. Give their project membership only the portal's policies, as the README's "Patient access" section describes, then load again.`,
    );
  }
};

const findMembership = async (
  medplumClient: MedplumClient,
  patient: WithId<Patient>,
): Promise<WithId<ProjectMembership> | undefined> => {
  const searchRequest: SearchRequest<ProjectMembership> = {
    resourceType: RESOURCE_TYPE.PROJECT_MEMBERSHIP,
    filters: [
      {
        code: SEARCH_PARAMETER.PROFILE,
        operator: Operator.EQUALS,
        value: getReferenceString(patient),
      },
    ],
  };
  return medplumClient.searchOne(
    searchRequest.resourceType,
    formatSearchQuery(searchRequest),
  );
};

const findProjectUser = async (
  medplumClient: MedplumClient,
  project: WithId<Project>,
  email: string,
): Promise<WithId<User> | undefined> => {
  const searchRequest: SearchRequest<User> = {
    resourceType: RESOURCE_TYPE.USER,
    filters: [
      {
        code: SEARCH_PARAMETER.EMAIL,
        operator: Operator.EXACT,
        value: escapeSearchValue(email.toLowerCase()),
      },
      {
        code: SEARCH_PARAMETER.PROJECT,
        operator: Operator.EQUALS,
        value: getReferenceString(project),
      },
    ],
  };
  return medplumClient.searchOne(
    searchRequest.resourceType,
    formatSearchQuery(searchRequest),
  );
};

const findAccountUser = async ({
  examplePatient,
  medplumClient,
  membership,
  project,
}: SignInParameters): Promise<WithId<User>> => {
  const user = await findProjectUser(
    medplumClient,
    project,
    examplePatient.email,
  );
  if (!user || membership.user.reference !== getReferenceString(user)) {
    throw new Error(
      `${formatPatientName(examplePatient.name)}'s account does not belong to the user with ${examplePatient.email} in project ${project.name}, the email in their record, so their sign-in was left as it is. Set the email in their record back to their account's email, or remove their project membership so that the next load invites them with the email in their record.`,
    );
  }
  return user;
};

const buildMultiFactorAuthenticationResetPath = (
  project: WithId<Project>,
  membership: WithId<ProjectMembership>,
): string => `admin/projects/${project.id}/members/${membership.id}/mfa/reset`;

const listMultiFactorAuthenticationMethods = (
  user: User,
): NonNullable<User["mfaMethod"]> => {
  if (user.mfaMethod?.length) {
    return user.mfaMethod;
  }
  return user.mfaEnrolled ? [USER_MULTI_FACTOR_AUTHENTICATION_METHOD.TOTP] : [];
};

const resetMultiFactorAuthentication = async ({
  medplumClient,
  membership,
  project,
  user,
}: MultiFactorAuthenticationResetParameters): Promise<boolean> => {
  const methods = listMultiFactorAuthenticationMethods(user);
  // Each reset rewrites the user's remaining methods, so the resets run one at a time.
  for (const method of methods) {
    await medplumClient.post(
      buildMultiFactorAuthenticationResetPath(project, membership),
      { method },
    );
  }
  return methods.length > 0;
};

const setPassword = async ({
  examplePatient,
  medplumClient,
  settings,
}: SignInParameters): Promise<void> => {
  try {
    await medplumClient.post(SET_PASSWORD_PATH, {
      email: examplePatient.email,
      password: settings.patientPassword,
    });
  } catch (error) {
    throw new Error(
      `Medplum did not set ${formatPatientName(examplePatient.name)}'s password to ${VARIABLE_NAME.PATIENT_PASSWORD}, and answered: ${normalizeErrorString(error)}. If it found the password in a breach database, choose another one, then load again.`,
      { cause: error },
    );
  }
};

const restoreSignIn = async (
  parameters: SignInParameters,
): Promise<string[]> => {
  const user = await findAccountUser(parameters);
  const multiFactorAuthenticationWasReset =
    await resetMultiFactorAuthentication({ ...parameters, user });
  await setPassword(parameters);
  return multiFactorAuthenticationWasReset
    ? [MULTI_FACTOR_AUTHENTICATION_RESET_MESSAGE, PASSWORD_SET_MESSAGE]
    : [PASSWORD_SET_MESSAGE];
};

const isDemoPatient = ({ examplePatient, settings }: AccountParameters) =>
  settings.demoPatientEmails.includes(examplePatient.email.toLowerCase());

const chooseOwnAccessPolicy = (
  parameters: AccountParameters,
): OwnAccessPolicyChange =>
  isDemoPatient(parameters)
    ? {
        ownAccessPolicy: parameters.demoPatientAccessPolicy,
        replacedAccessPolicy: parameters.accessPolicy,
      }
    : {
        ownAccessPolicy: parameters.accessPolicy,
        replacedAccessPolicy: parameters.demoPatientAccessPolicy,
      };

const replaceAccessPolicyReference = (
  reference: Reference<AccessPolicy>,
  { ownAccessPolicy, replacedAccessPolicy }: OwnAccessPolicyChange,
): Reference<AccessPolicy> =>
  reference.reference === getReferenceString(replacedAccessPolicy)
    ? createReference(ownAccessPolicy)
    : reference;

const updateOwnAccessPolicy = async (
  membership: WithId<ProjectMembership>,
  parameters: AccountParameters,
): Promise<string[]> => {
  const change = chooseOwnAccessPolicy(parameters);
  if (
    !listMembershipAccessPolicies(membership).includes(
      getReferenceString(change.replacedAccessPolicy),
    )
  ) {
    return [];
  }
  await parameters.medplumClient.updateResource(
    {
      ...membership,
      accessPolicy:
        membership.accessPolicy &&
        replaceAccessPolicyReference(membership.accessPolicy, change),
      access: membership.access?.map((entry) => ({
        ...entry,
        policy: replaceAccessPolicyReference(entry.policy, change),
      })),
    },
    { headers: { [IF_MATCH_HEADER]: `W/"${membership.meta?.versionId}"` } },
  );
  return [
    isDemoPatient(parameters)
      ? DEMO_PATIENT_ACCESS_POLICY_MESSAGE
      : PORTAL_ACCESS_POLICY_MESSAGE,
  ];
};

const invitePatient = async (
  parameters: AccountParameters,
): Promise<WithId<ProjectMembership>> => {
  const { examplePatient, medplumClient, patient, project } = parameters;
  const invitation = await medplumClient.invite(project.id, {
    resourceType: RESOURCE_TYPE.PATIENT,
    ...examplePatient.name,
    email: examplePatient.email,
    sendEmail: false,
    membership: {
      profile: createReference(patient),
      accessPolicy: createReference(
        chooseOwnAccessPolicy(parameters).ownAccessPolicy,
      ),
    },
  });
  if (
    !isResource<WithId<ProjectMembership>>(
      invitation,
      RESOURCE_TYPE.PROJECT_MEMBERSHIP,
    )
  ) {
    throw new Error(
      `Medplum invited ${formatPatientName(examplePatient.name)} but did not return their project membership, so their password was not set. Load again to set it.`,
    );
  }
  return invitation;
};

const createOrRestoreAccount = async (
  parameters: AccountParameters,
): Promise<Account> => {
  const existingMembership = await findMembership(
    parameters.medplumClient,
    parameters.patient,
  );
  const membership = existingMembership ?? (await invitePatient(parameters));
  assertMembershipHasOnlyPortalAccessPolicies(membership, parameters);
  const accessPolicyMessages = await updateOwnAccessPolicy(
    membership,
    parameters,
  );
  const signInMessages = await restoreSignIn({ ...parameters, membership });
  const { email, name } = parameters.examplePatient;
  const accountMessage = existingMembership
    ? `${formatPatientName(name)} already has an account, ${email}.`
    : `Invited ${formatPatientName(name)}, ${email}.`;
  return {
    membership,
    message: [accountMessage, ...accessPolicyMessages, ...signInMessages].join(
      " ",
    ),
  };
};

const listFamilyCareRequests = async ({
  medplumClient,
  patient,
}: FamilyCareRequestDeletionParameters): Promise<WithId<Consent>[]> => {
  const searchRequest: SearchRequest<Consent> = {
    resourceType: RESOURCE_TYPE.CONSENT,
    filters: [
      {
        code: SEARCH_PARAMETER.ACTOR,
        operator: Operator.EQUALS,
        value: getReferenceString(patient),
      },
      {
        code: SEARCH_PARAMETER.STATUS,
        operator: Operator.EQUALS,
        value: CONSENT_STATUS.PROPOSED,
      },
      {
        code: SEARCH_PARAMETER.SCOPE,
        operator: Operator.EQUALS,
        value: PRIVACY_CONSENT_SEARCH_TOKEN,
      },
    ],
    sortRules: [{ code: SEARCH_PARAMETER.ID }],
  };
  const requests: WithId<Consent>[] = [];
  for await (const page of medplumClient.searchResourcePages(
    searchRequest.resourceType,
    formatSearchQuery(searchRequest),
  )) {
    requests.push(...page);
  }
  return requests.filter(
    ({ meta }) => meta?.author?.reference === getReferenceString(patient),
  );
};

const assertEveryRequestWasDeleted = (
  response: Bundle,
  patientName: string,
): void => {
  const failures = listEntryFailures(response);
  if (failures.length > 0) {
    throw new Error(
      `Medplum did not delete every family care request sent from ${patientName}'s account, and answered: ${failures.join("; ")}. Load again to delete the rest.`,
    );
  }
};

const deleteFamilyCareRequests = async (
  parameters: FamilyCareRequestDeletionParameters,
): Promise<string> => {
  const requests = await listFamilyCareRequests(parameters);
  const patientName = formatPatientName(parameters.examplePatient.name);
  if (requests.length > 0) {
    const response = await parameters.medplumClient.executeBatch({
      resourceType: RESOURCE_TYPE.BUNDLE,
      type: BUNDLE_TYPE.BATCH,
      entry: requests.map((request) => ({
        request: {
          method: BUNDLE_REQUEST_METHOD.DELETE,
          url: getReferenceString(request),
        },
      })),
    });
    assertEveryRequestWasDeleted(response, patientName);
  }
  return `Family care requests deleted from ${patientName}'s account, which ${VARIABLE_NAME.DEMO_PATIENTS} lists: ${requests.length}.`;
};

const loadExamplePatient = async (
  examplePatient: ExamplePatient,
  { guard, medplumClient, report, settings }: LoadRun,
  portalProject: PortalProject,
): Promise<PatientAccount> => {
  await deleteReplacedRecords({
    bundle: examplePatient.bundle,
    guard,
    medplumClient,
  });
  const response = await medplumClient.executeBatch(examplePatient.bundle);
  assertEveryEntrySucceeded(response);
  report(
    `Loaded ${response.entry?.length ?? 0} example resources for ${formatPatientName(examplePatient.name)} into project ${portalProject.project.name}.`,
  );
  const patient = findPatient(response);
  const accountParameters: AccountParameters = {
    ...portalProject,
    examplePatient,
    medplumClient,
    patient,
    settings,
  };
  const { membership, message } =
    await createOrRestoreAccount(accountParameters);
  report(message);
  if (isDemoPatient(accountParameters)) {
    report(
      await deleteFamilyCareRequests({
        examplePatient,
        medplumClient,
        patient,
      }),
    );
  }
  return { membership, patient };
};

const namesDependent = (
  { parameter }: ProjectMembershipAccess,
  dependent: WithId<Patient>,
): boolean =>
  Boolean(
    parameter?.some(
      ({ name, valueReference }) =>
        name === ACCESS_POLICY_PARAMETER.PATIENT &&
        valueReference?.reference === getReferenceString(dependent),
    ),
  );

const grantDependent = async ({
  dependent,
  familyAccessPolicy,
  medplumClient,
  membership,
}: DependentGrantParameters): Promise<boolean> => {
  const currentMembership = await medplumClient.readResource(
    RESOURCE_TYPE.PROJECT_MEMBERSHIP,
    membership.id,
  );
  const access = currentMembership.access ?? [];
  const dependentEntries = access.filter((entry) =>
    namesDependent(entry, dependent),
  );
  if (
    dependentEntries.length === 1 &&
    dependentEntries[0].policy.reference ===
      getReferenceString(familyAccessPolicy)
  ) {
    return false;
  }
  await medplumClient.updateResource(
    {
      ...currentMembership,
      access: [
        ...access.filter((entry) => !namesDependent(entry, dependent)),
        {
          policy: createReference(familyAccessPolicy),
          parameter: [
            {
              name: ACCESS_POLICY_PARAMETER.PATIENT,
              valueReference: createReference(dependent),
            },
          ],
        },
      ],
    },
    {
      headers: {
        [IF_MATCH_HEADER]: `W/"${currentMembership.meta?.versionId}"`,
      },
    },
  );
  return true;
};

const findEighteenthBirthday = (birthDate: string | undefined) =>
  birthDate
    ? Temporal.PlainDate.from(birthDate)
        .add({ years: constant.AGE_OF_MAJORITY_IN_YEARS })
        .toString()
    : undefined;

const buildDependentApproval = ({
  accountPatient,
  day,
  dependent,
}: DependentApprovalParameters): Consent => ({
  resourceType: RESOURCE_TYPE.CONSENT,
  identifier: [
    {
      system: DEPENDENT_APPROVAL_IDENTIFIER_SYSTEM,
      value: getReferenceString(dependent),
    },
  ],
  status: CONSENT_STATUS.ACTIVE,
  scope: { coding: [CONSENT_CODING.PRIVACY_CONSENT] },
  category: [{ coding: [CONSENT_CODING.PATIENT_CONSENT] }],
  patient: createReference(dependent),
  dateTime: day.toString(),
  sourceAttachment: { title: DEPENDENT_APPROVAL_BASIS },
  policyRule: { coding: [CONSENT_CODING.OPT_IN] },
  policy: [{ uri: FAMILY_ACCESS_POLICY.FULL }],
  provision: {
    period: {
      start: day.toString(),
      end: findEighteenthBirthday(dependent.birthDate),
    },
    actor: [
      {
        role: { coding: [FAMILY_ROLE.PARENT] },
        reference: createReference(accountPatient),
      },
    ],
  },
});

const recordDependentApproval = async (
  parameters: DependentApprovalParameters,
): Promise<void> => {
  const searchRequest: SearchRequest<Consent> = {
    resourceType: RESOURCE_TYPE.CONSENT,
    filters: [
      {
        code: SEARCH_PARAMETER.IDENTIFIER,
        operator: Operator.EQUALS,
        value: formatSearchToken(
          DEPENDENT_APPROVAL_IDENTIFIER_SYSTEM,
          getReferenceString(parameters.dependent),
        ),
      },
    ],
  };
  await parameters.medplumClient.upsertResource(
    buildDependentApproval(parameters),
    formatSearchQuery(searchRequest),
  );
};

const loadExampleDependent = async (
  exampleDependent: ExampleDependent,
  { day, guard, medplumClient, report }: LoadRun,
  account: DependentAccount,
): Promise<void> => {
  await deleteReplacedRecords({
    bundle: exampleDependent.bundle,
    guard,
    medplumClient,
  });
  const response = await medplumClient.executeBatch(exampleDependent.bundle);
  assertEveryEntrySucceeded(response);
  const dependentName = formatPatientName(exampleDependent.name);
  const accountName = formatPatientName(account.name);
  report(
    `Loaded ${response.entry?.length ?? 0} example resources for ${dependentName}, a dependent of ${accountName}.`,
  );
  const dependent = findPatient(response);
  const wasGranted = await grantDependent({
    ...account,
    dependent,
    medplumClient,
  });
  report(
    wasGranted
      ? `Gave ${accountName}'s account family access to ${dependentName}'s record.`
      : `${accountName}'s account already has family access to ${dependentName}'s record.`,
  );
  await recordDependentApproval({
    accountPatient: account.patient,
    day,
    dependent,
    medplumClient,
  });
  report(
    `Recorded the clinic's approval of ${accountName}'s access to ${dependentName}'s record, as a parent of a minor.`,
  );
};

const stopAt = (
  exampleRecord: ExamplePatient | ExampleDependent,
  error: unknown,
): Error =>
  new Error(
    `Loading stopped at ${describeExamplePatient(exampleRecord)}: ${normalizeErrorString(error)}`,
    { cause: error },
  );

const loadExamplePatientOrStop = async (
  examplePatient: ExamplePatient,
  parameters: LoadRun,
  portalProject: PortalProject,
): Promise<PatientAccount> => {
  try {
    return await loadExamplePatient(examplePatient, parameters, portalProject);
  } catch (error) {
    throw stopAt(examplePatient, error);
  }
};

const loadExampleDependentOrStop = async (
  exampleDependent: ExampleDependent,
  parameters: LoadRun,
  account: DependentAccount,
): Promise<void> => {
  try {
    await loadExampleDependent(exampleDependent, parameters, account);
  } catch (error) {
    throw stopAt(exampleDependent, error);
  }
};

const guardProjectSubscriptions = async (
  {
    medplumClient,
    report,
    shouldUpdateAccessPolicies,
  }: LoadExampleDataParameters,
  bundles: Bundle[],
): Promise<SubscriptionGuard> => {
  const guard = await guardSubscriptions({
    bundles,
    medplumClient,
    otherWrittenResourceTypes: shouldUpdateAccessPolicies
      ? [...ACCOUNT_RESOURCE_TYPES, RESOURCE_TYPE.ACCESS_POLICY]
      : ACCOUNT_RESOURCE_TYPES,
  });
  for (const message of describeSubscriptionGuard(guard)) {
    report(message);
  }
  return guard;
};

export const loadExampleData = async (
  parameters: LoadExampleDataParameters,
): Promise<void> => {
  const {
    day,
    dependentBundles,
    exampleBundles,
    medplumClient,
    report,
    settings,
    shouldUpdateAccessPolicies,
    wait,
  } = parameters;
  const examplePatients = readExamplePatients(
    exampleBundles,
    day,
    settings.demoPatientEmails,
  );
  const exampleDependents = dependentBundles.map((dependentBundle) =>
    readExampleDependent(dependentBundle, day, examplePatients),
  );
  const project = await readPortalProject(
    medplumClient,
    settings.portalProjectIdentifier,
  );
  const bundles = [...examplePatients, ...exampleDependents].map(
    ({ bundle }) => bundle,
  );
  const guard = await guardProjectSubscriptions(parameters, bundles);
  if (shouldUpdateAccessPolicies) {
    await updateAccessPolicies(parameters, project);
  }
  const accessPolicies = await findPortalAccessPolicies(medplumClient, project);
  const run = { ...parameters, guard };
  // A failure must stop the load before the next patient is written, and each patient's report lines must stay together.
  for (const examplePatient of examplePatients) {
    const { membership, patient } = await loadExamplePatientOrStop(
      examplePatient,
      run,
      { ...accessPolicies, project },
    );
    const ownDependents = exampleDependents.filter(
      ({ accountPatient }) => accountPatient === examplePatient,
    );
    for (const exampleDependent of ownDependents) {
      await loadExampleDependentOrStop(exampleDependent, run, {
        familyAccessPolicy: accessPolicies.familyAccessPolicy,
        membership,
        name: examplePatient.name,
        patient,
      });
    }
  }
  await assertNoSubscriptionNotified({
    bundles,
    guard,
    medplumClient,
    wait,
  });
  report(SIGN_IN_INSTRUCTION);
};
