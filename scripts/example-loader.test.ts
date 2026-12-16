import {
  badRequest,
  createReference,
  escapeSearchValue,
  formatSearchQuery,
  getReferenceString,
  getStatus,
  OperationOutcomeError,
  Operator,
  type SearchRequest,
  validateResource,
  type WithId,
} from "@medplum/core";
import type {
  AccessPolicy,
  Appointment,
  AuditEvent,
  Bundle,
  Consent,
  Patient,
  Project,
  ProjectMembership,
  ProjectMembershipAccess,
  Reference,
  Resource,
  Subscription,
  User,
} from "@medplum/fhirtypes";
import { MockClient } from "@medplum/mock";
import { readdir, readFile } from "node:fs/promises";
import { extname, join } from "node:path";
import {
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  type Mock,
  type MockInstance,
  vi,
} from "vitest";

import {
  ACCESS_POLICY_PARAMETER,
  APPOINTMENT_PARTICIPANT_STATUS,
  APPOINTMENT_STATUS,
  BUNDLE_LINK_RELATION,
  BUNDLE_REQUEST_METHOD,
  BUNDLE_TYPE,
  CODE_SYSTEM,
  CONSENT_CODING,
  CONSENT_STATUS,
  CONTACT_POINT_SYSTEM,
  CONTAINED_REFERENCE_PREFIX,
  FAMILY_ACCESS_POLICY,
  FAMILY_ROLE,
  RESOURCE_TYPE,
  SEARCH_PARAMETER,
  SUBSCRIPTION_CHANNEL_TYPE,
  SUBSCRIPTION_EXTENSION,
  SUBSCRIPTION_INTERACTION,
  SUBSCRIPTION_STATUS,
  USER_MULTI_FACTOR_AUTHENTICATION_METHOD,
} from "../src/apps/frontend/constants/fhir.ts";
import {
  type ExampleBundle,
  findPatient,
  indexFhirDefinitions,
  readDependentBundles,
  readExampleBundles,
  readPatientName,
} from "./example-data.ts";
import {
  DEVELOPMENT_MODE,
  type ExampleSettings,
  type LoadExampleDataParameters,
  loadExampleData,
  readSettings,
} from "./example-loader.ts";

interface PostFailure {
  path: string;
  occurrence?: number;
  failure?: OperationOutcomeError;
}

const DEMO_MODE = "demo";
const LOAD_DAY = Temporal.PlainDate.from("2026-11-17");
const NODE_CACHE_TIME_IN_MILLISECONDS = 0;
const CORE_DATA_FOLDER = join(import.meta.dirname, "../data/core");
const JSON_FILE_EXTENSION = ".json";
const readAccessPolicyFile = async (fileName: string): Promise<AccessPolicy> =>
  JSON.parse(
    await readFile(join(CORE_DATA_FOLDER, fileName), "utf8"),
  ) as AccessPolicy;
const PORTAL_ACCESS_POLICY = await readAccessPolicyFile(
  "patient-access-policy.json",
);
const DEMO_PATIENT_ACCESS_POLICY_FILE = await readAccessPolicyFile(
  "demo-patient-access-policy.json",
);
const FAMILY_ACCESS_POLICY_FILE = await readAccessPolicyFile(
  "family-access-policy.json",
);
const LIMITED_FAMILY_ACCESS_POLICY_FILE = await readAccessPolicyFile(
  "limited-family-access-policy.json",
);
const OTHER_POLICY: Reference<AccessPolicy> = {
  reference: `${RESOURCE_TYPE.ACCESS_POLICY}/other-policy`,
};
const ENVIRONMENT = {
  MEDPLUM_CLIENT_IDENTIFIER: "example-client",
  MEDPLUM_CLIENT_SECRET: "example-secret",
  EXAMPLE_PATIENT_PASSWORD: "example-password",
  VITE_MEDPLUM_PROJECT_IDENTIFIER: "example-project",
  VITE_MEDPLUM_SERVER_ADDRESS: "http://localhost:8103/",
};
const DEMO_PATIENT = {
  name: "Eleanor Walsh",
  journey: "Three clinics · one active plan",
  record: "Eczema care, a care review to come, records of every kind.",
  sources: ["Oak Dermatology"],
  email: "eleanor.walsh@example.com",
  password: "example-password",
};
const PATIENT_SIGN_IN = {
  email: "eleanor.walsh@example.com",
  password: "example-password",
};
const SECOND_PATIENT_SIGN_IN = {
  email: "maya.thompson@example.com",
  password: "example-password",
};
const REQUEST_FAILURE = new OperationOutcomeError(
  badRequest("Example failure"),
);
const BREACHED_PASSWORD_FAILURE = new OperationOutcomeError(
  badRequest("Password found in breach database"),
);
const ADMINISTRATION_PATH_PREFIX = "admin/";
const SET_PASSWORD_PATH = "admin/projects/setpassword";
const SIGN_IN_INSTRUCTION =
  "Sign in to the portal with any of these emails and EXAMPLE_PATIENT_PASSWORD.";
const PASSWORD_SET_MESSAGE = "Set their password to EXAMPLE_PATIENT_PASSWORD.";
const MULTI_FACTOR_AUTHENTICATION_RESET_MESSAGE =
  "Turned off the multi-factor authentication on their account.";
const INVITED_MESSAGE = `Invited Eleanor Walsh, eleanor.walsh@example.com. ${PASSWORD_SET_MESSAGE}`;
const RESTORED_MESSAGE = `Eleanor Walsh already has an account, eleanor.walsh@example.com. ${PASSWORD_SET_MESSAGE}`;

const exampleBundles = await readExampleBundles();

const findExampleBundle = (firstName: string): ExampleBundle => {
  const foundBundle = exampleBundles.find(
    ({ bundle }) => readPatientName(bundle).firstName === firstName,
  );
  if (!foundBundle) {
    throw new Error(`No example bundle holds ${firstName}.`);
  }
  return foundBundle;
};

const [dependentBundle] = await readDependentBundles();
const DEPENDENT_LOADED_MESSAGE = `Loaded ${dependentBundle.bundle.entry?.length} example resources for Theo Walsh, a dependent of Eleanor Walsh.`;
const DEPENDENT_GRANTED_MESSAGE =
  "Gave Eleanor Walsh's account family access to Theo Walsh's record.";
const DEPENDENT_FOUND_MESSAGE =
  "Eleanor Walsh's account already has family access to Theo Walsh's record.";
const DEPENDENT_APPROVAL_MESSAGE =
  "Recorded the clinic's approval of Eleanor Walsh's access to Theo Walsh's record, as a parent of a minor.";

const exampleBundle = findExampleBundle("Eleanor");
const secondBundle = findExampleBundle("Maya");
const thirdBundle = findExampleBundle("Liam");

let medplumClient: MockClient;
let project: WithId<Project>;
let portalAccessPolicy: WithId<AccessPolicy>;
let demoPatientAccessPolicy: WithId<AccessPolicy>;
let familyAccessPolicy: WithId<AccessPolicy>;
let limitedFamilyAccessPolicy: WithId<AccessPolicy>;
let settings: ExampleSettings;
let messages: string[];
let shouldUpdateAccessPolicies: boolean;
let wait: Mock<LoadExampleDataParameters["wait"]>;

const copyWithPatientChanges = (
  { bundle, filePath }: ExampleBundle,
  changes: Partial<Patient>,
): ExampleBundle => ({
  bundle: {
    ...bundle,
    entry: bundle.entry?.map((entry) =>
      entry.resource?.resourceType === RESOURCE_TYPE.PATIENT
        ? { ...entry, resource: { ...entry.resource, ...changes } }
        : entry,
    ),
  },
  filePath,
});

const copyWithEmail = (
  patientBundle: ExampleBundle,
  email: string,
): ExampleBundle =>
  copyWithPatientChanges(patientBundle, {
    telecom: [{ system: CONTACT_POINT_SYSTEM.EMAIL, value: email }],
  });

const createPortalAccessPolicy = (): Promise<WithId<AccessPolicy>> =>
  medplumClient.createResource<AccessPolicy>(PORTAL_ACCESS_POLICY);

const readAccountMessage = (): string | undefined => messages.at(-2);

const readMembership = (
  membership: WithId<ProjectMembership>,
): Promise<WithId<ProjectMembership>> =>
  medplumClient.readResource(RESOURCE_TYPE.PROJECT_MEMBERSHIP, membership.id);

const updateProject = async (changes: Partial<Project>): Promise<void> => {
  project = await medplumClient.updateResource({ ...project, ...changes });
};

const createProjectUser = (email: string): Promise<WithId<User>> =>
  medplumClient.createResource<User>({
    resourceType: RESOURCE_TYPE.USER,
    firstName: "Eleanor",
    lastName: "Walsh",
    email: email.toLowerCase(),
    project: createReference(project),
  });

const findOrCreateProjectUser = async (
  email: string,
): Promise<WithId<User>> => {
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
  const [existingUser] = await medplumClient.searchResources(
    searchRequest.resourceType,
    formatSearchQuery(searchRequest),
  );
  return existingUser ?? createProjectUser(email);
};

const createFakeMembership: MockClient["invite"] = async (
  _projectIdentifier,
  request,
) =>
  medplumClient.createResource<ProjectMembership>({
    resourceType: RESOURCE_TYPE.PROJECT_MEMBERSHIP,
    project: createReference(project),
    user: createReference(await findOrCreateProjectUser(request.email ?? "")),
    accessPolicy: OTHER_POLICY,
    ...request.membership,
    profile: request.membership?.profile as Reference<Patient>,
  });

const fakeInvite = () =>
  vi.spyOn(medplumClient, "invite").mockImplementation(createFakeMembership);

const failSearch = (occurrence: number): void => {
  const searchOne = medplumClient.searchOne.bind(medplumClient);
  const search = vi.spyOn(medplumClient, "searchOne");
  for (let index = 1; index < occurrence; index += 1) {
    search.mockImplementationOnce(searchOne);
  }
  search.mockRejectedValueOnce(REQUEST_FAILURE);
};

const failPost = ({
  path,
  occurrence = 1,
  failure = REQUEST_FAILURE,
}: PostFailure): void => {
  const post = medplumClient.post.bind(medplumClient);
  let calls = 0;
  vi.spyOn(medplumClient, "post").mockImplementation((url, ...rest) => {
    if (url.toString() === path) {
      calls += 1;
      if (calls === occurrence) {
        return Promise.reject(failure);
      }
    }
    return post(url, ...rest);
  });
};

const listAdministrationRequests = (
  post: MockInstance<MockClient["post"]>,
): unknown[][] =>
  post.mock.calls
    .filter(([url]) => url.toString().startsWith(ADMINISTRATION_PATH_PREFIX))
    .map(([url, body]) => [url, body]);

const buildMultiFactorAuthenticationResetPath = (
  membership: WithId<ProjectMembership>,
): string => `admin/projects/${project.id}/members/${membership.id}/mfa/reset`;

const enrollInMultiFactorAuthentication = async (
  membership: ProjectMembership,
  changes: Partial<User>,
): Promise<void> => {
  const user = await medplumClient.readReference(
    membership.user as Reference<User>,
  );
  await medplumClient.updateResource({ ...user, ...changes });
};

const load = (
  bundlesToLoad = [exampleBundle],
  dependentsToLoad: ExampleBundle[] = [],
): Promise<void> =>
  loadExampleData({
    day: LOAD_DAY,
    dependentBundles: dependentsToLoad,
    exampleBundles: bundlesToLoad,
    medplumClient,
    report: (message) => messages.push(message),
    settings,
    shouldUpdateAccessPolicies,
    wait,
  });

const loadAndChangeAccount = async (
  changes: Partial<ProjectMembership>,
): Promise<ReturnType<typeof fakeInvite>> => {
  const invite = fakeInvite();
  await load();
  const membership = (await invite.mock.results[0]
    .value) as WithId<ProjectMembership>;
  await medplumClient.updateResource({ ...membership, ...changes });
  messages = [];
  return invite;
};

const loadAccount = async (): Promise<WithId<ProjectMembership>> => {
  const invite = fakeInvite();
  await load();
  messages = [];
  return (await invite.mock.results[0].value) as WithId<ProjectMembership>;
};

beforeAll(() => {
  indexFhirDefinitions();
});

beforeEach(async () => {
  medplumClient = new MockClient({
    cacheTime: NODE_CACHE_TIME_IN_MILLISECONDS,
  });
  const projectIdentifier = medplumClient.getProject()?.id ?? "";
  project = await medplumClient.readResource(
    RESOURCE_TYPE.PROJECT,
    projectIdentifier,
  );
  settings = readSettings({
    environment: {
      ...ENVIRONMENT,
      VITE_MEDPLUM_PROJECT_IDENTIFIER: projectIdentifier,
    },
    mode: DEVELOPMENT_MODE,
  });
  messages = [];
  shouldUpdateAccessPolicies = false;
  wait = vi
    .fn<LoadExampleDataParameters["wait"]>()
    .mockResolvedValue(undefined);
  portalAccessPolicy = await createPortalAccessPolicy();
  demoPatientAccessPolicy = await medplumClient.createResource<AccessPolicy>(
    DEMO_PATIENT_ACCESS_POLICY_FILE,
  );
  familyAccessPolicy = await medplumClient.createResource<AccessPolicy>(
    FAMILY_ACCESS_POLICY_FILE,
  );
  limitedFamilyAccessPolicy = await medplumClient.createResource<AccessPolicy>(
    LIMITED_FAMILY_ACCESS_POLICY_FILE,
  );
  await updateProject({
    defaultAccessPolicies: [
      {
        profileType: RESOURCE_TYPE.PATIENT,
        accessPolicy: OTHER_POLICY,
      },
    ],
  });
});

describe("readSettings", () => {
  it("should read every variable the loader needs", () => {
    expect(
      readSettings({ environment: ENVIRONMENT, mode: DEVELOPMENT_MODE }),
    ).toEqual({
      clientIdentifier: "example-client",
      clientSecret: "example-secret",
      demoPatientEmails: [],
      patientPassword: "example-password",
      portalProjectIdentifier: "example-project",
      serverAddress: "http://localhost:8103/",
    });
  });

  it.each([undefined, ""])(
    "names a variable that is %j, as one copied from .env.example is, and .env.local to set it in",
    (value) => {
      expect(() =>
        readSettings({
          environment: { ...ENVIRONMENT, EXAMPLE_PATIENT_PASSWORD: value },
          mode: DEVELOPMENT_MODE,
        }),
      ).toThrow(
        'Set EXAMPLE_PATIENT_PASSWORD in .env.local. The README\'s "Example data" section says what it holds.',
      );
    },
  );

  it("reads the email of each patient VITE_DEMO_PATIENTS lists, whatever its case", () => {
    expect(
      readSettings({
        environment: {
          ...ENVIRONMENT,
          VITE_DEMO_PATIENTS: JSON.stringify([
            { ...DEMO_PATIENT, email: "Eleanor.Walsh@Example.com" },
            { ...DEMO_PATIENT, email: "maya.thompson@example.com" },
          ]),
        },
        mode: DEVELOPMENT_MODE,
      }).demoPatientEmails,
    ).toEqual(["eleanor.walsh@example.com", "maya.thompson@example.com"]);
  });

  it.each([undefined, ""])(
    "lists no demo patient when VITE_DEMO_PATIENTS is %j, as the README's default leaves it",
    (value) => {
      expect(
        readSettings({
          environment: { ...ENVIRONMENT, VITE_DEMO_PATIENTS: value },
          mode: DEVELOPMENT_MODE,
        }).demoPatientEmails,
      ).toEqual([]);
    },
  );

  it.each<[string, string, string, string]>([
    ["not JSON", "eleanor.walsh@example.com", DEVELOPMENT_MODE, ".env.local"],
    ["an empty list", "[]", DEVELOPMENT_MODE, ".env.local"],
    [
      "a patient with no email",
      JSON.stringify([{ ...DEMO_PATIENT, email: undefined }]),
      DEMO_MODE,
      ".env.demo.local",
    ],
  ])(
    "refuses VITE_DEMO_PATIENTS that is %s, naming the setting and the mode's file",
    (_case, value, mode, fileName) => {
      expect(() =>
        readSettings({
          environment: { ...ENVIRONMENT, VITE_DEMO_PATIENTS: value },
          mode,
        }),
      ).toThrow(
        `Set VITE_DEMO_PATIENTS in ${fileName} to a list of demo patients, or leave it blank. The README's "Getting started" section says what it holds.`,
      );
    },
  );

  it("names the mode's own file for a variable missing in another mode, so a demo value stays out of .env.local", () => {
    expect(() =>
      readSettings({
        environment: { ...ENVIRONMENT, MEDPLUM_CLIENT_SECRET: undefined },
        mode: DEMO_MODE,
      }),
    ).toThrow(
      'Set MEDPLUM_CLIENT_SECRET in .env.demo.local. The README\'s "Example data" section says what it holds.',
    );
  });
});

describe("loadExampleData", () => {
  it("should load the records moved to the load day, invites the patient to their own record with the portal's access policy and the email in their record, and sets their password", async () => {
    const executeBatch = vi.spyOn(medplumClient, "executeBatch");
    const invite = fakeInvite();
    const post = vi.spyOn(medplumClient, "post");

    await load();

    const [[sentBundle]] = executeBatch.mock.calls;
    const patient = findPatient(await executeBatch.mock.results[0].value);
    expect(sentBundle.timestamp).toBe("2026-11-17T00:00:00-06:00");
    expect(invite).toHaveBeenCalledWith(project.id, {
      resourceType: RESOURCE_TYPE.PATIENT,
      firstName: "Eleanor",
      lastName: "Walsh",
      email: "eleanor.walsh@example.com",
      sendEmail: false,
      membership: {
        profile: createReference(patient),
        accessPolicy: createReference(portalAccessPolicy),
      },
    });
    expect(listAdministrationRequests(post)).toEqual([
      [SET_PASSWORD_PATH, PATIENT_SIGN_IN],
    ]);
    expect(messages).toEqual([
      `Loaded ${exampleBundle.bundle.entry?.length} example resources for Eleanor Walsh into project ${project.name}.`,
      INVITED_MESSAGE,
      SIGN_IN_INSTRUCTION,
    ]);
  });

  it("should give a new patient the portal's access policy, not the project's own default, which may grant more", async () => {
    const membership = await loadAccount();

    expect(membership.accessPolicy?.reference).toBe(
      getReferenceString(portalAccessPolicy),
    );
  });

  it("should find the portal's access policy by the exact name in its file", async () => {
    fakeInvite();
    const searchResources = vi.spyOn(medplumClient, "searchResources");

    await load();

    expect(searchResources).toHaveBeenCalledWith(
      RESOURCE_TYPE.ACCESS_POLICY,
      formatSearchQuery({
        resourceType: RESOURCE_TYPE.ACCESS_POLICY,
        filters: [
          {
            code: SEARCH_PARAMETER.NAME,
            operator: Operator.EXACT,
            value: "Patient Portal Access Policy",
          },
        ],
      }),
    );
  });

  it("should load each patient in turn and gives each their own account and password", async () => {
    const executeBatch = vi.spyOn(medplumClient, "executeBatch");
    const invite = fakeInvite();
    const post = vi.spyOn(medplumClient, "post");

    await load([exampleBundle, secondBundle]);

    expect(
      executeBatch.mock.calls.map(([bundle]) => readPatientName(bundle)),
    ).toEqual([
      { firstName: "Eleanor", lastName: "Walsh" },
      { firstName: "Maya", lastName: "Thompson" },
    ]);
    expect(invite.mock.calls.map(([, request]) => request.email)).toEqual([
      "eleanor.walsh@example.com",
      "maya.thompson@example.com",
    ]);
    expect(listAdministrationRequests(post)).toEqual([
      [SET_PASSWORD_PATH, PATIENT_SIGN_IN],
      [SET_PASSWORD_PATH, SECOND_PATIENT_SIGN_IN],
    ]);
    expect(messages).toEqual([
      `Loaded ${exampleBundle.bundle.entry?.length} example resources for Eleanor Walsh into project ${project.name}.`,
      INVITED_MESSAGE,
      `Loaded ${secondBundle.bundle.entry?.length} example resources for Maya Thompson into project ${project.name}.`,
      `Invited Maya Thompson, maya.thompson@example.com. ${PASSWORD_SET_MESSAGE}`,
      SIGN_IN_INSTRUCTION,
    ]);
  });

  it("should stop at the first patient Medplum refuses a record of, before loading the next", async () => {
    const executeBatch = vi
      .spyOn(medplumClient, "executeBatch")
      .mockRejectedValueOnce(REQUEST_FAILURE);

    await expect(load([exampleBundle, secondBundle])).rejects.toThrow(
      REQUEST_FAILURE.message,
    );
    expect(executeBatch).toHaveBeenCalledTimes(1);
  });

  it.each<[string, (invite: ReturnType<typeof fakeInvite>) => void]>([
    [
      "loading their records",
      () => {
        const executeBatch = medplumClient.executeBatch.bind(medplumClient);
        vi.spyOn(medplumClient, "executeBatch")
          .mockImplementationOnce(executeBatch)
          .mockRejectedValueOnce(REQUEST_FAILURE);
      },
    ],
    ["looking for their account", () => failSearch(3)],
    [
      "inviting them",
      (invite) => {
        invite
          .mockImplementationOnce(createFakeMembership)
          .mockRejectedValueOnce(REQUEST_FAILURE);
      },
    ],
    ["looking for their user", () => failSearch(4)],
    [
      "setting their password",
      () => failPost({ path: SET_PASSWORD_PATH, occurrence: 2 }),
    ],
  ])(
    "should stop at a failure while %s for the second patient, keeping the first patient's account and loading no one after",
    async (_step, failRequest) => {
      const invite = fakeInvite();
      failRequest(invite);

      await expect(
        load([exampleBundle, secondBundle, thirdBundle]),
      ).rejects.toThrow(
        /^Loading stopped at Maya Thompson in data\/example\/maya-thompson\.json: .*Example failure/,
      );
      expect(messages.slice(0, 2)).toEqual([
        `Loaded ${exampleBundle.bundle.entry?.length} example resources for Eleanor Walsh into project ${project.name}.`,
        INVITED_MESSAGE,
      ]);
      expect(messages.join(" ")).not.toContain("Liam Carter");
      expect(invite.mock.calls.map(([, request]) => request.email)).toEqual(
        expect.not.arrayContaining(["liam.carter@example.com"]),
      );
    },
  );

  it("should keep the account on a second load, and sets its password again", async () => {
    const invite = fakeInvite();
    await load();
    const post = vi.spyOn(medplumClient, "post");

    await load();

    expect(invite).toHaveBeenCalledTimes(1);
    expect(listAdministrationRequests(post)).toEqual([
      [SET_PASSWORD_PATH, PATIENT_SIGN_IN],
    ]);
    expect(readAccountMessage()).toBe(RESTORED_MESSAGE);
  });

  it("should stop before changing the sign-in of an account whose user is not the project's user with their email", async () => {
    await loadAndChangeAccount({
      user: { reference: `${RESOURCE_TYPE.USER}/another-user` },
    });
    const post = vi.spyOn(medplumClient, "post");

    await expect(load()).rejects.toThrow(
      `Eleanor Walsh's account does not belong to the user with eleanor.walsh@example.com in project ${project.name}, the email in their record, so their sign-in was left as it is.`,
    );
    expect(listAdministrationRequests(post)).toEqual([]);
  });

  it("should stop before changing the sign-in of an account after the email in the patient's record changed", async () => {
    await loadAccount();
    const post = vi.spyOn(medplumClient, "post");

    await expect(
      load([copyWithEmail(exampleBundle, "eleanor.walsh2@example.com")]),
    ).rejects.toThrow(
      `Eleanor Walsh's account does not belong to the user with eleanor.walsh2@example.com in project ${project.name}, the email in their record, so their sign-in was left as it is.`,
    );
    expect(listAdministrationRequests(post)).toEqual([]);
  });

  it("refuses a client application from another project before loading anything", async () => {
    const executeBatch = vi.spyOn(medplumClient, "executeBatch");
    settings = { ...settings, portalProjectIdentifier: "another-project" };

    await expect(load()).rejects.toThrow(
      `The client application belongs to project ${project.id}, not to the portal's project another-project in VITE_MEDPLUM_PROJECT_IDENTIFIER.`,
    );
    expect(executeBatch).not.toHaveBeenCalled();
  });

  it("should refuse a project with no access policy named as the portal's file names it, before loading anything", async () => {
    const executeBatch = vi.spyOn(medplumClient, "executeBatch");
    await medplumClient.deleteResource(
      RESOURCE_TYPE.ACCESS_POLICY,
      portalAccessPolicy.id,
    );

    await expect(load()).rejects.toThrow(
      `Project ${project.name} has no access policy named "Patient Portal Access Policy", the name in data/core/patient-access-policy.json, so the example patients were not loaded`,
    );
    expect(executeBatch).not.toHaveBeenCalled();
  });

  it.each([
    [
      "family",
      () => familyAccessPolicy,
      `no access policy named "Patient Portal Family Access Policy", the name in data/core/family-access-policy.json, so the example patients were not loaded: an account opens a dependent's record through the family policy`,
    ],
    [
      "demo patients'",
      () => demoPatientAccessPolicy,
      `no access policy named "Patient Portal Demo Patient Access Policy", the name in data/core/demo-patient-access-policy.json, so the example patients were not loaded: the account of each patient that VITE_DEMO_PATIENTS lists holds the demo patients' policy, under which no family care request can be sent`,
    ],
    [
      "limited family",
      () => limitedFamilyAccessPolicy,
      `no access policy named "Patient Portal Limited Family Access Policy", the name in data/core/limited-family-access-policy.json, so the example patients were not loaded: an account the clinic gave limited access to a family member's record holds the limited policy`,
    ],
  ])(
    "should refuse a project with no %s access policy, before loading anything",
    async (_policyKind, readAccessPolicy, message) => {
      const executeBatch = vi.spyOn(medplumClient, "executeBatch");
      await medplumClient.deleteResource(
        RESOURCE_TYPE.ACCESS_POLICY,
        readAccessPolicy().id,
      );

      await expect(load()).rejects.toThrow(
        `Project ${project.name} has ${message}`,
      );
      expect(executeBatch).not.toHaveBeenCalled();
    },
  );

  it("should refuse a project with two access policies of the portal's name, since it cannot tell which is the portal's, before loading anything", async () => {
    const executeBatch = vi.spyOn(medplumClient, "executeBatch");
    await createPortalAccessPolicy();

    await expect(load()).rejects.toThrow(
      `Project ${project.name} has 2 access policies named "Patient Portal Access Policy"`,
    );
    expect(executeBatch).not.toHaveBeenCalled();
  });

  it("should refuse a patient with no name before loading anything, even when another patient comes first", async () => {
    const executeBatch = vi.spyOn(medplumClient, "executeBatch");

    await expect(
      load([
        secondBundle,
        copyWithPatientChanges(exampleBundle, { name: undefined }),
      ]),
    ).rejects.toThrow(
      "Loading stopped before writing anything, at data/example/eleanor-walsh.json: The example patient needs a given and a family name",
    );
    expect(executeBatch).not.toHaveBeenCalled();
  });

  it("should refuse a patient with no email in their record before loading anything", async () => {
    const executeBatch = vi.spyOn(medplumClient, "executeBatch");

    await expect(
      load([
        secondBundle,
        copyWithPatientChanges(exampleBundle, { telecom: undefined }),
      ]),
    ).rejects.toThrow(
      "Loading stopped before writing anything, at data/example/eleanor-walsh.json: Example patient Eleanor Walsh needs an email in the telecom of their record",
    );
    expect(executeBatch).not.toHaveBeenCalled();
  });

  it("should refuse a patient whose dates cannot move before loading anything, even when another patient comes first", async () => {
    const executeBatch = vi.spyOn(medplumClient, "executeBatch");

    await expect(
      load([
        secondBundle,
        {
          ...exampleBundle,
          bundle: { ...exampleBundle.bundle, timestamp: undefined },
        },
      ]),
    ).rejects.toThrow(
      "Loading stopped before writing anything, at data/example/eleanor-walsh.json: The example bundle needs a timestamp to move dates from.",
    );
    expect(executeBatch).not.toHaveBeenCalled();
  });

  it("should refuse two patients with one email, whatever its case, before loading anything", async () => {
    const executeBatch = vi.spyOn(medplumClient, "executeBatch");

    await expect(
      load([
        exampleBundle,
        copyWithEmail(secondBundle, "Eleanor.Walsh@example.com"),
      ]),
    ).rejects.toThrow(
      "Eleanor Walsh in data/example/eleanor-walsh.json and Maya Thompson in data/example/maya-thompson.json have the same email, eleanor.walsh@example.com, and each needs an account of their own.",
    );
    expect(executeBatch).not.toHaveBeenCalled();
  });

  it("should stop before the account step when Medplum refuses a record", async () => {
    const invite = fakeInvite();
    vi.spyOn(medplumClient, "executeBatch").mockResolvedValue({
      resourceType: RESOURCE_TYPE.BUNDLE,
      type: BUNDLE_TYPE.TRANSACTION_RESPONSE,
      entry: [
        {
          response: {
            status: String(getStatus(REQUEST_FAILURE.outcome)),
            outcome: REQUEST_FAILURE.outcome,
          },
        },
      ],
    });

    await expect(load()).rejects.toThrow(
      "Loading stopped at Eleanor Walsh in data/example/eleanor-walsh.json: Medplum refused part of the example data: Example failure",
    );
    expect(invite).not.toHaveBeenCalled();
  });

  it("should refuse an account that has no access policy, since it could read every record, before changing its sign-in", async () => {
    const invite = await loadAndChangeAccount({ accessPolicy: undefined });
    const post = vi.spyOn(medplumClient, "post");

    await expect(load()).rejects.toThrow(
      "Eleanor Walsh's records loaded, but their account has no access policy",
    );
    expect(invite).toHaveBeenCalledTimes(1);
    expect(listAdministrationRequests(post)).toEqual([]);
  });

  it.each<[string, Partial<ProjectMembership>]>([
    ["another access policy", { accessPolicy: OTHER_POLICY }],
    [
      "an Access entry with another policy",
      { access: [{ policy: OTHER_POLICY }] },
    ],
  ])(
    "should refuse an account with %s, which may grant more than the portal's, before changing its sign-in",
    async (_case, changes) => {
      await loadAndChangeAccount(changes);
      const post = vi.spyOn(medplumClient, "post");

      await expect(load()).rejects.toThrow(
        `Eleanor Walsh's records loaded, but their account has an access policy other than the portal's "Patient Portal Access Policy", "Patient Portal Demo Patient Access Policy", "Patient Portal Family Access Policy" and "Patient Portal Limited Family Access Policy"`,
      );
      expect(listAdministrationRequests(post)).toEqual([]);
    },
  );

  it("should refuse a project admin account, which can change the portal's access policy and every membership, before changing its sign-in", async () => {
    await loadAndChangeAccount({ admin: true });
    const post = vi.spyOn(medplumClient, "post");

    await expect(load()).rejects.toThrow(
      "Eleanor Walsh's records loaded, but their account is a project admin",
    );
    expect(listAdministrationRequests(post)).toEqual([]);
  });

  it("should keep an account whose access comes from Access entries with the portal's policies, as one opening family members' records with full and limited access does", async () => {
    const invite = await loadAndChangeAccount({
      accessPolicy: undefined,
      access: [
        { policy: createReference(portalAccessPolicy) },
        { policy: createReference(familyAccessPolicy) },
        { policy: createReference(limitedFamilyAccessPolicy) },
      ],
    });

    await load();

    expect(invite).toHaveBeenCalledTimes(1);
    expect(readAccountMessage()).toBe(RESTORED_MESSAGE);
  });

  it("should set the password of the user with the patient's email who is already in the project, which Medplum's invite reuses", async () => {
    fakeInvite();
    const searchOne = vi.spyOn(medplumClient, "searchOne");
    const post = vi.spyOn(medplumClient, "post");
    await createProjectUser("eleanor.walsh@example.com");

    await load();

    expect(searchOne).toHaveBeenCalledWith(
      RESOURCE_TYPE.USER,
      expect.stringContaining(encodeURIComponent("eleanor.walsh@example.com")),
    );
    expect(listAdministrationRequests(post)).toEqual([
      [SET_PASSWORD_PATH, PATIENT_SIGN_IN],
    ]);
    expect(readAccountMessage()).toBe(INVITED_MESSAGE);
  });

  it("should turn off multi-factor authentication a visitor turned on before setting the password, so a refused password still leaves it off", async () => {
    const membership = await loadAccount();
    await enrollInMultiFactorAuthentication(membership, {
      mfaEnrolled: true,
      mfaMethod: [USER_MULTI_FACTOR_AUTHENTICATION_METHOD.TOTP],
    });
    const post = vi.spyOn(medplumClient, "post");

    await load();

    expect(listAdministrationRequests(post)).toEqual([
      [
        buildMultiFactorAuthenticationResetPath(membership),
        { method: USER_MULTI_FACTOR_AUTHENTICATION_METHOD.TOTP },
      ],
      [SET_PASSWORD_PATH, PATIENT_SIGN_IN],
    ]);
    expect(readAccountMessage()).toBe(
      `Eleanor Walsh already has an account, eleanor.walsh@example.com. ${MULTI_FACTOR_AUTHENTICATION_RESET_MESSAGE} ${PASSWORD_SET_MESSAGE}`,
    );
  });

  it("turns off each method of multi-factor authentication, one after the other", async () => {
    const membership = await loadAccount();
    await enrollInMultiFactorAuthentication(membership, {
      mfaEnrolled: true,
      mfaMethod: [
        USER_MULTI_FACTOR_AUTHENTICATION_METHOD.TOTP,
        USER_MULTI_FACTOR_AUTHENTICATION_METHOD.EMAIL,
      ],
    });
    const post = vi.spyOn(medplumClient, "post");

    await load();

    expect(listAdministrationRequests(post)).toEqual([
      [
        buildMultiFactorAuthenticationResetPath(membership),
        { method: USER_MULTI_FACTOR_AUTHENTICATION_METHOD.TOTP },
      ],
      [
        buildMultiFactorAuthenticationResetPath(membership),
        { method: USER_MULTI_FACTOR_AUTHENTICATION_METHOD.EMAIL },
      ],
      [SET_PASSWORD_PATH, PATIENT_SIGN_IN],
    ]);
  });

  it("turns off an authenticator enrolled before Medplum listed methods", async () => {
    const membership = await loadAccount();
    await enrollInMultiFactorAuthentication(membership, { mfaEnrolled: true });
    const post = vi.spyOn(medplumClient, "post");

    await load();

    expect(post).toHaveBeenCalledWith(
      buildMultiFactorAuthenticationResetPath(membership),
      { method: USER_MULTI_FACTOR_AUTHENTICATION_METHOD.TOTP },
    );
  });

  it("should turn off multi-factor authentication on the user with the patient's email who is already in the project", async () => {
    const invite = fakeInvite();
    const user = await createProjectUser("eleanor.walsh@example.com");
    await medplumClient.updateResource({
      ...user,
      mfaEnrolled: true,
      mfaMethod: [USER_MULTI_FACTOR_AUTHENTICATION_METHOD.TOTP],
    });
    const post = vi.spyOn(medplumClient, "post");

    await load();

    const membership = (await invite.mock.results[0]
      .value) as WithId<ProjectMembership>;
    expect(listAdministrationRequests(post)).toEqual([
      [
        buildMultiFactorAuthenticationResetPath(membership),
        { method: USER_MULTI_FACTOR_AUTHENTICATION_METHOD.TOTP },
      ],
      [SET_PASSWORD_PATH, PATIENT_SIGN_IN],
    ]);
    expect(readAccountMessage()).toBe(
      `Invited Eleanor Walsh, eleanor.walsh@example.com. ${MULTI_FACTOR_AUTHENTICATION_RESET_MESSAGE} ${PASSWORD_SET_MESSAGE}`,
    );
  });

  it("should stop before setting a password when Medplum returns no membership for the invitation", async () => {
    vi.spyOn(medplumClient, "invite").mockResolvedValueOnce(
      badRequest("Example failure"),
    );
    const post = vi.spyOn(medplumClient, "post");

    await expect(load()).rejects.toThrow(
      "Medplum invited Eleanor Walsh but did not return their project membership, so their password was not set. Load again to set it.",
    );
    expect(listAdministrationRequests(post)).toEqual([]);
  });

  it("should stop the first load when Medplum refuses the password, as it refuses one found in a breach database, and names the variable to change", async () => {
    fakeInvite();
    failPost({
      path: SET_PASSWORD_PATH,
      failure: BREACHED_PASSWORD_FAILURE,
    });

    await expect(load()).rejects.toMatchObject({
      message:
        "Loading stopped at Eleanor Walsh in data/example/eleanor-walsh.json: Medplum did not set Eleanor Walsh's password to EXAMPLE_PATIENT_PASSWORD, and answered: Password found in breach database. If it found the password in a breach database, choose another one, then load again.",
      cause: { cause: BREACHED_PASSWORD_FAILURE },
    });
  });

  it.each([
    [
      "reading the project",
      () =>
        vi
          .spyOn(medplumClient, "readResource")
          .mockRejectedValueOnce(REQUEST_FAILURE),
    ],
    [
      "looking for the portal's access policy",
      () =>
        vi
          .spyOn(medplumClient, "searchResources")
          .mockRejectedValueOnce(REQUEST_FAILURE),
    ],
    [
      "loading the records",
      () =>
        vi
          .spyOn(medplumClient, "executeBatch")
          .mockRejectedValueOnce(REQUEST_FAILURE),
    ],
    ["looking for their account", () => failSearch(1)],
    [
      "inviting them",
      () =>
        vi
          .spyOn(medplumClient, "invite")
          .mockRejectedValueOnce(REQUEST_FAILURE),
    ],
    ["looking for their user", () => failSearch(2)],
    ["setting their password", () => failPost({ path: SET_PASSWORD_PATH })],
  ])(
    "should report a failure while %s on the first load",
    async (_step, failRequest) => {
      fakeInvite();
      failRequest();

      await expect(load()).rejects.toThrow(REQUEST_FAILURE.message);
    },
  );

  it.each<[string, (membership: WithId<ProjectMembership>) => void]>([
    ["looking for their user", () => failSearch(2)],
    [
      "turning off their first method of multi-factor authentication",
      (membership) =>
        failPost({ path: buildMultiFactorAuthenticationResetPath(membership) }),
    ],
    [
      "turning off their second method of multi-factor authentication",
      (membership) =>
        failPost({
          path: buildMultiFactorAuthenticationResetPath(membership),
          occurrence: 2,
        }),
    ],
    ["setting their password", () => failPost({ path: SET_PASSWORD_PATH })],
  ])(
    "should report a failure while %s on a reload",
    async (_step, failRequest) => {
      const membership = await loadAccount();
      await enrollInMultiFactorAuthentication(membership, {
        mfaEnrolled: true,
        mfaMethod: [
          USER_MULTI_FACTOR_AUTHENTICATION_METHOD.TOTP,
          USER_MULTI_FACTOR_AUTHENTICATION_METHOD.EMAIL,
        ],
      });
      failRequest(membership);

      await expect(load()).rejects.toThrow(REQUEST_FAILURE.message);
    },
  );
});

describe("loadExampleData with a dependent", () => {
  const loadWithDependent = (
    bundlesToLoad = [exampleBundle, secondBundle],
  ): Promise<void> => load(bundlesToLoad, [dependentBundle]);

  const loadAccountWithDependent = async (): Promise<
    WithId<ProjectMembership>
  > => {
    const invite = fakeInvite();
    await loadWithDependent();
    messages = [];
    return (await invite.mock.results[0].value) as WithId<ProjectMembership>;
  };

  it("should load the dependent's records, moved to the load day, right after the account of the patient their contact names, and report it", async () => {
    const executeBatch = vi.spyOn(medplumClient, "executeBatch");
    fakeInvite();

    await loadWithDependent();

    expect(
      executeBatch.mock.calls.map(([bundle]) => readPatientName(bundle)),
    ).toEqual([
      { firstName: "Eleanor", lastName: "Walsh" },
      { firstName: "Theo", lastName: "Walsh" },
      { firstName: "Maya", lastName: "Thompson" },
    ]);
    expect(executeBatch.mock.calls[1][0].timestamp).toBe(
      "2026-11-17T00:00:00-06:00",
    );
    expect(messages).toEqual([
      `Loaded ${exampleBundle.bundle.entry?.length} example resources for Eleanor Walsh into project ${project.name}.`,
      INVITED_MESSAGE,
      DEPENDENT_LOADED_MESSAGE,
      DEPENDENT_GRANTED_MESSAGE,
      DEPENDENT_APPROVAL_MESSAGE,
      `Loaded ${secondBundle.bundle.entry?.length} example resources for Maya Thompson into project ${project.name}.`,
      `Invited Maya Thompson, maya.thompson@example.com. ${PASSWORD_SET_MESSAGE}`,
      SIGN_IN_INSTRUCTION,
    ]);
  });

  it("should give that account the family access policy, with the dependent as its patient, and give no other account the dependent", async () => {
    const executeBatch = vi.spyOn(medplumClient, "executeBatch");
    const invite = fakeInvite();

    await loadWithDependent();

    const dependent = findPatient(await executeBatch.mock.results[1].value);
    const [eleanorMembership, mayaMembership] = (await Promise.all(
      invite.mock.results.map(({ value }) => value),
    )) as WithId<ProjectMembership>[];
    const grantedMembership = await readMembership(eleanorMembership);
    expect(grantedMembership.accessPolicy).toEqual(
      createReference(portalAccessPolicy),
    );
    expect(grantedMembership.access).toEqual([
      {
        policy: createReference(familyAccessPolicy),
        parameter: [
          {
            name: ACCESS_POLICY_PARAMETER.PATIENT,
            valueReference: createReference(dependent),
          },
        ],
      },
    ]);
    expect((await readMembership(mayaMembership)).access).toBeUndefined();
  });

  it("should record the clinic's approval of that account's access to the dependent, as their parent, as a parent of a minor until they turn eighteen", async () => {
    const executeBatch = vi.spyOn(medplumClient, "executeBatch");
    fakeInvite();

    await loadWithDependent();

    const accountPatient = findPatient(
      await executeBatch.mock.results[0].value,
    );
    const dependent = findPatient(await executeBatch.mock.results[1].value);
    const approvals = await medplumClient.searchResources(
      RESOURCE_TYPE.CONSENT,
      { [SEARCH_PARAMETER.PATIENT]: getReferenceString(dependent) },
    );
    expect(approvals).toHaveLength(1);
    expect(() => validateResource(approvals[0])).not.toThrow();
    expect(approvals[0]).toMatchObject({
      status: CONSENT_STATUS.ACTIVE,
      scope: { coding: [CONSENT_CODING.PRIVACY_CONSENT] },
      category: [{ coding: [CONSENT_CODING.PATIENT_CONSENT] }],
      policyRule: { coding: [CONSENT_CODING.OPT_IN] },
      policy: [{ uri: FAMILY_ACCESS_POLICY.FULL }],
      patient: { reference: getReferenceString(dependent) },
      dateTime: "2026-11-17",
      sourceAttachment: { title: "Parent of a minor" },
      provision: {
        period: {
          start: "2026-11-17",
          end: Temporal.PlainDate.from(dependent.birthDate ?? "")
            .add({ years: 18 })
            .toString(),
        },
        actor: [
          {
            role: { coding: [FAMILY_ROLE.PARENT] },
            reference: { reference: getReferenceString(accountPatient) },
          },
        ],
      },
    });
  });

  it("should record the clinic's approval once, however often it loads", async () => {
    await loadAccountWithDependent();

    await loadWithDependent();

    expect(
      await medplumClient.searchResources(RESOURCE_TYPE.CONSENT, {}),
    ).toHaveLength(1);
    expect(messages).toContain(DEPENDENT_APPROVAL_MESSAGE);
  });

  it("should update only its own approval when another consent about the dependent names the account, such as a request the clinic approved", async () => {
    const executeBatch = vi.spyOn(medplumClient, "executeBatch");
    await loadAccountWithDependent();
    const accountPatient = findPatient(
      await executeBatch.mock.results[0].value,
    );
    const dependent = findPatient(await executeBatch.mock.results[1].value);
    await medplumClient.createResource<Consent>({
      resourceType: RESOURCE_TYPE.CONSENT,
      status: CONSENT_STATUS.ACTIVE,
      scope: { coding: [CONSENT_CODING.PRIVACY_CONSENT] },
      category: [{ coding: [CONSENT_CODING.PATIENT_CONSENT] }],
      policyRule: { coding: [CONSENT_CODING.OPT_IN] },
      patient: createReference(dependent),
      provision: {
        actor: [
          {
            role: { coding: [FAMILY_ROLE.PARENT] },
            reference: createReference(accountPatient),
          },
        ],
      },
    });

    await loadWithDependent();

    expect(
      await medplumClient.searchResources(RESOURCE_TYPE.CONSENT, {}),
    ).toHaveLength(2);
    expect(messages).toContain(DEPENDENT_APPROVAL_MESSAGE);
  });

  it("should give the account the dependent once, however often it loads, and keep restoring its sign-in", async () => {
    const membership = await loadAccountWithDependent();

    await loadWithDependent();

    expect((await readMembership(membership)).access).toHaveLength(1);
    expect(messages).toContain(RESTORED_MESSAGE);
    expect(messages).toContain(DEPENDENT_FOUND_MESSAGE);
  });

  it("should move a dependent the account opened through the portal's own policy to the family policy, which leaves out restricted records", async () => {
    const membership = await loadAccountWithDependent();
    const [familyEntry] = (await readMembership(membership)).access ?? [];
    await medplumClient.updateResource({
      ...(await readMembership(membership)),
      access: [{ ...familyEntry, policy: createReference(portalAccessPolicy) }],
    });

    await loadWithDependent();

    expect((await readMembership(membership)).access).toEqual([familyEntry]);
    expect(messages).toContain(DEPENDENT_GRANTED_MESSAGE);
  });

  it("should give the dependent only if the account is still the version it read, so a change made meanwhile is not overwritten", async () => {
    const membership = await loadAccountWithDependent();
    await medplumClient.updateResource({
      ...(await readMembership(membership)),
      access: [],
    });
    const readVersion = (await readMembership(membership)).meta?.versionId;
    const updateResource = vi.spyOn(medplumClient, "updateResource");

    await loadWithDependent();

    const membershipUpdates = updateResource.mock.calls.filter(
      ([resource]) =>
        resource.resourceType === RESOURCE_TYPE.PROJECT_MEMBERSHIP,
    );
    expect(membershipUpdates).toHaveLength(1);
    expect(membershipUpdates[0][1]).toMatchObject({
      headers: { "If-Match": `W/"${readVersion}"` },
    });
  });

  it("should stop, and not report that the account already has access, when the entry naming the dependent has a policy other than the portal's", async () => {
    const membership = await loadAccountWithDependent();
    const grantedMembership = await readMembership(membership);
    const [dependentAccess] = grantedMembership.access ?? [];
    await medplumClient.updateResource({
      ...grantedMembership,
      access: [{ ...dependentAccess, policy: OTHER_POLICY }],
    });

    await expect(loadWithDependent()).rejects.toThrow(
      `Eleanor Walsh's records loaded, but their account has an access policy other than the portal's`,
    );
    expect(messages).not.toContain(DEPENDENT_FOUND_MESSAGE);
    expect((await readMembership(membership)).access).toEqual([
      { ...dependentAccess, policy: OTHER_POLICY },
    ]);
  });

  it("should keep the access entries the account already had when it gives the dependent", async () => {
    const membership = await loadAccountWithDependent();
    const otherDependentAccess: ProjectMembershipAccess = {
      policy: createReference(portalAccessPolicy),
      parameter: [
        {
          name: ACCESS_POLICY_PARAMETER.PATIENT,
          valueReference: {
            reference: `${RESOURCE_TYPE.PATIENT}/another-dependent`,
          },
        },
      ],
    };
    await medplumClient.updateResource({
      ...(await readMembership(membership)),
      access: [otherDependentAccess],
    });

    await loadWithDependent();

    const grantedMembership = await readMembership(membership);
    expect(grantedMembership.access?.[0]).toEqual(otherDependentAccess);
    expect(grantedMembership.access).toHaveLength(2);
    expect(messages).toContain(DEPENDENT_GRANTED_MESSAGE);
  });

  it("should give no access to the dependent, record no approval and load no later patient, when Medplum refuses one of the dependent's records", async () => {
    const executeBatch = medplumClient.executeBatch.bind(medplumClient);
    const failingBatch = vi
      .spyOn(medplumClient, "executeBatch")
      .mockImplementationOnce(executeBatch)
      .mockResolvedValueOnce({
        resourceType: RESOURCE_TYPE.BUNDLE,
        type: BUNDLE_TYPE.TRANSACTION_RESPONSE,
        entry: [
          {
            response: {
              status: String(getStatus(REQUEST_FAILURE.outcome)),
              outcome: REQUEST_FAILURE.outcome,
            },
          },
        ],
      });
    const invite = fakeInvite();

    await expect(loadWithDependent()).rejects.toThrow(
      "Loading stopped at Theo Walsh in data/example/dependents/theo-walsh.json: Medplum refused part of the example data: Example failure",
    );
    const membership = (await invite.mock.results[0]
      .value) as WithId<ProjectMembership>;
    expect((await readMembership(membership)).access).toBeUndefined();
    expect(
      await medplumClient.searchResources(RESOURCE_TYPE.CONSENT, {}),
    ).toHaveLength(0);
    expect(failingBatch).toHaveBeenCalledTimes(2);
  });

  it.each<[string, Partial<Patient>]>([
    ["no contact", { contact: undefined }],
    [
      "two contact emails",
      {
        contact: [
          {
            telecom: [
              {
                system: CONTACT_POINT_SYSTEM.EMAIL,
                value: "eleanor.walsh@example.com",
              },
            ],
          },
          {
            telecom: [
              {
                system: CONTACT_POINT_SYSTEM.EMAIL,
                value: "maya.thompson@example.com",
              },
            ],
          },
        ],
      },
    ],
  ])(
    "should refuse a dependent with %s before loading anything",
    async (_case, changes) => {
      const executeBatch = vi.spyOn(medplumClient, "executeBatch");

      await expect(
        load(
          [exampleBundle],
          [copyWithPatientChanges(dependentBundle, changes)],
        ),
      ).rejects.toThrow(
        "Loading stopped before writing anything, at data/example/dependents/theo-walsh.json: Example patient Theo Walsh needs one email among the contacts of their record",
      );
      expect(executeBatch).not.toHaveBeenCalled();
    },
  );

  it("should refuse a dependent whose contact is no example patient before loading anything", async () => {
    const executeBatch = vi.spyOn(medplumClient, "executeBatch");

    await expect(load([secondBundle], [dependentBundle])).rejects.toThrow(
      "Loading stopped before writing anything, at data/example/dependents/theo-walsh.json: their contact's email, eleanor.walsh@example.com, belongs to no example patient",
    );
    expect(executeBatch).not.toHaveBeenCalled();
  });

  it("should find the account by the contact's email whatever its case", async () => {
    fakeInvite();

    await load(
      [exampleBundle],
      [
        copyWithPatientChanges(dependentBundle, {
          contact: [
            {
              telecom: [
                {
                  system: CONTACT_POINT_SYSTEM.EMAIL,
                  value: "Eleanor.Walsh@Example.com",
                },
              ],
            },
          ],
        }),
      ],
    );

    expect(messages).toContain(DEPENDENT_GRANTED_MESSAGE);
  });
});

describe("loadExampleData updating the access policies", () => {
  const outdateAccessPolicy = (
    accessPolicy: WithId<AccessPolicy>,
  ): Promise<WithId<AccessPolicy>> =>
    medplumClient.updateResource({
      ...accessPolicy,
      resource: accessPolicy.resource?.slice(1),
    });

  const readAccessPolicy = (
    accessPolicy: WithId<AccessPolicy>,
  ): Promise<WithId<AccessPolicy>> =>
    medplumClient.readResource(RESOURCE_TYPE.ACCESS_POLICY, accessPolicy.id);

  beforeEach(() => {
    shouldUpdateAccessPolicies = true;
  });

  it("should find in each JSON file of data/core an access policy with a name no other file uses, since it updates the project's one policy of that name", async () => {
    const fileNames = (await readdir(CORE_DATA_FOLDER)).filter(
      (fileName) => extname(fileName) === JSON_FILE_EXTENSION,
    );

    const accessPolicies = await Promise.all(
      fileNames.map(readAccessPolicyFile),
    );

    expect(accessPolicies).toEqual(
      fileNames.map(() =>
        expect.objectContaining({
          resourceType: RESOURCE_TYPE.ACCESS_POLICY,
          name: expect.any(String),
        }),
      ),
    );
    expect(new Set(accessPolicies.map(({ name }) => name)).size).toBe(
      fileNames.length,
    );
  });

  it("should leave every access policy as it is without --update-access-policies", async () => {
    shouldUpdateAccessPolicies = false;
    fakeInvite();
    const outdatedAccessPolicy = await outdateAccessPolicy(portalAccessPolicy);

    await load();

    expect(await readAccessPolicy(portalAccessPolicy)).toEqual(
      outdatedAccessPolicy,
    );
    expect(messages).toEqual([
      expect.stringMatching(/^Loaded /),
      INVITED_MESSAGE,
      SIGN_IN_INSTRUCTION,
    ]);
  });

  it("should update an outdated access policy in place from its file, keeping its identifier, before loading anything", async () => {
    fakeInvite();
    const outdatedAccessPolicy = await outdateAccessPolicy(portalAccessPolicy);
    const updateResource = vi.spyOn(medplumClient, "updateResource");
    const executeBatch = vi.spyOn(medplumClient, "executeBatch");

    await load();

    const updatedAccessPolicy = await readAccessPolicy(portalAccessPolicy);
    expect(updatedAccessPolicy.resource).toEqual(PORTAL_ACCESS_POLICY.resource);
    expect(updateResource).toHaveBeenCalledOnce();
    expect(updateResource.mock.calls[0][0].id).toBe(portalAccessPolicy.id);
    expect(updateResource.mock.calls[0][1]).toMatchObject({
      headers: { "If-Match": `W/"${outdatedAccessPolicy.meta?.versionId}"` },
    });
    expect(updateResource.mock.invocationCallOrder[0]).toBeLessThan(
      executeBatch.mock.invocationCallOrder[0],
    );
    expect(messages.slice(0, 4)).toEqual([
      'The access policy "Patient Portal Demo Patient Access Policy" already matches data/core/demo-patient-access-policy.json.',
      'The access policy "Patient Portal Family Access Policy" already matches data/core/family-access-policy.json.',
      'The access policy "Patient Portal Limited Family Access Policy" already matches data/core/limited-family-access-policy.json.',
      'Updated the access policy "Patient Portal Access Policy" from data/core/patient-access-policy.json.',
    ]);
  });

  it("should create an access policy the project lacks, and give it to the accounts that need it", async () => {
    fakeInvite();
    await medplumClient.deleteResource(
      RESOURCE_TYPE.ACCESS_POLICY,
      portalAccessPolicy.id,
    );

    const membership = await loadAccount();

    const [createdAccessPolicy] = await medplumClient.searchResources(
      RESOURCE_TYPE.ACCESS_POLICY,
      formatSearchQuery({
        resourceType: RESOURCE_TYPE.ACCESS_POLICY,
        filters: [
          {
            code: SEARCH_PARAMETER.NAME,
            operator: Operator.EXACT,
            value: "Patient Portal Access Policy",
          },
        ],
      }),
    );
    expect(createdAccessPolicy.resource).toEqual(PORTAL_ACCESS_POLICY.resource);
    expect(membership.accessPolicy?.reference).toBe(
      getReferenceString(createdAccessPolicy),
    );
  });

  it("should report that it created an access policy the project lacks", async () => {
    fakeInvite();
    await medplumClient.deleteResource(
      RESOURCE_TYPE.ACCESS_POLICY,
      limitedFamilyAccessPolicy.id,
    );

    await load();

    expect(messages).toContain(
      'Created the access policy "Patient Portal Limited Family Access Policy" from data/core/limited-family-access-policy.json.',
    );
  });

  it("should write no access policy and load nothing when two access policies have a file's name", async () => {
    const executeBatch = vi.spyOn(medplumClient, "executeBatch");
    const outdatedAccessPolicy = await outdateAccessPolicy(familyAccessPolicy);
    await createPortalAccessPolicy();

    await expect(load()).rejects.toThrow(
      `Project ${project.name} has 2 access policies named "Patient Portal Access Policy", the name in data/core/patient-access-policy.json, so no access policy was updated and the example patients were not loaded. Keep exactly one, then load again.`,
    );
    expect(executeBatch).not.toHaveBeenCalled();
    expect(await readAccessPolicy(familyAccessPolicy)).toEqual(
      outdatedAccessPolicy,
    );
  });
});

describe("loadExampleData with a subscription on the records it writes", () => {
  const createSubscription = (
    criteria: string,
    interactions: string[],
  ): Promise<WithId<Subscription>> =>
    medplumClient.createResource<Subscription>({
      resourceType: RESOURCE_TYPE.SUBSCRIPTION,
      status: SUBSCRIPTION_STATUS.ACTIVE,
      reason: "Tell the clinic's other systems about changed records",
      criteria,
      channel: {
        type: SUBSCRIPTION_CHANNEL_TYPE.REST_HOOK,
        endpoint: "https://systems.example.com/records",
      },
      extension: interactions.map((interaction) => ({
        url: SUBSCRIPTION_EXTENSION.SUPPORTED_INTERACTION,
        valueCode: interaction,
      })),
    });

  const createVisitSubscription = (
    interactions: string[],
  ): Promise<WithId<Subscription>> =>
    createSubscription(RESOURCE_TYPE.APPOINTMENT, interactions);

  const recordDelivery = (
    subscription: WithId<Subscription>,
    record: WithId<Resource>,
  ): Promise<WithId<AuditEvent>> =>
    medplumClient.createResource<AuditEvent>({
      resourceType: RESOURCE_TYPE.AUDIT_EVENT,
      type: {},
      recorded: new Date().toISOString(),
      agent: [{ requestor: false }],
      source: { observer: createReference(subscription) },
      entity: [
        { what: createReference(record) },
        { what: createReference(subscription) },
      ],
    });

  const listVisits = (): Promise<WithId<Appointment>[]> => {
    const searchRequest: SearchRequest<Appointment> = {
      resourceType: RESOURCE_TYPE.APPOINTMENT,
    };
    return medplumClient.searchResources(
      searchRequest.resourceType,
      formatSearchQuery(searchRequest),
    );
  };

  const listVisitIdentifiers = async (): Promise<string[]> =>
    (await listVisits()).map(({ id }) => id);

  it("should delete each example visit and create it again before loading its patient, so a subscription told only of updates hears of none", async () => {
    fakeInvite();
    await load();
    const firstVisitIdentifiers = await listVisitIdentifiers();
    const subscription = await createVisitSubscription([
      SUBSCRIPTION_INTERACTION.UPDATE,
    ]);
    messages = [];
    const deleteResource = vi.spyOn(medplumClient, "deleteResource");
    const executeBatch = vi.spyOn(medplumClient, "executeBatch");

    await load();

    const secondVisitIdentifiers = await listVisitIdentifiers();
    expect(secondVisitIdentifiers).toHaveLength(firstVisitIdentifiers.length);
    expect(
      secondVisitIdentifiers.filter((identifier) =>
        firstVisitIdentifiers.includes(identifier),
      ),
    ).toEqual([]);
    expect(
      deleteResource.mock.calls.map(([, identifier]) => identifier).sort(),
    ).toEqual([...firstVisitIdentifiers].sort());
    expect(Math.max(...deleteResource.mock.invocationCallOrder)).toBeLessThan(
      executeBatch.mock.invocationCallOrder[0],
    );
    expect(messages[0]).toBe(
      `${getReferenceString(subscription)} is notified when Appointment records are updated, so the example Appointment records are deleted and created again instead.`,
    );
    expect(wait).toHaveBeenCalledOnce();
    expect(messages.at(-1)).toBe(SIGN_IN_INSTRUCTION);
  });

  it("should stop before writing anything, access policies included, when a subscription hears of each new visit", async () => {
    shouldUpdateAccessPolicies = true;
    const outdatedAccessPolicy = await medplumClient.updateResource({
      ...portalAccessPolicy,
      resource: portalAccessPolicy.resource?.slice(1),
    });
    const subscription = await createVisitSubscription([
      SUBSCRIPTION_INTERACTION.CREATE,
    ]);
    const executeBatch = vi.spyOn(medplumClient, "executeBatch");

    await expect(load()).rejects.toThrow(
      `Loading stopped before writing anything: ${getReferenceString(subscription)} is notified when Appointment records are created or deleted, and loading writes Appointment records.`,
    );
    expect(executeBatch).not.toHaveBeenCalled();
    expect(
      await medplumClient.readResource(
        RESOURCE_TYPE.ACCESS_POLICY,
        portalAccessPolicy.id,
      ),
    ).toEqual(outdatedAccessPolicy);
  });

  it.each([
    [RESOURCE_TYPE.CONSENT],
    [RESOURCE_TYPE.PROJECT_MEMBERSHIP],
    [RESOURCE_TYPE.USER],
    [RESOURCE_TYPE.USER_SECURITY_REQUEST],
  ])(
    "should stop before writing anything when a subscription hears of updates to %s records, which loading the accounts writes",
    async (resourceType) => {
      const subscription = await createSubscription(resourceType, [
        SUBSCRIPTION_INTERACTION.UPDATE,
      ]);
      const executeBatch = vi.spyOn(medplumClient, "executeBatch");

      await expect(load()).rejects.toThrow(
        `Loading stopped before writing anything: ${getReferenceString(subscription)} is notified when ${resourceType} records are updated, and loading updates ${resourceType} records that it cannot delete and create again.`,
      );
      expect(executeBatch).not.toHaveBeenCalled();
    },
  );

  it("should fail the load when a watched subscription is notified of a visit it wrote", async () => {
    fakeInvite();
    const subscription = await createVisitSubscription([
      SUBSCRIPTION_INTERACTION.UPDATE,
    ]);
    wait.mockImplementation(async () => {
      const [writtenVisit] = await listVisits();
      return recordDelivery(subscription, writtenVisit);
    });

    await expect(load()).rejects.toThrow(
      `${getReferenceString(subscription)} was notified of a record the example data loaded, in AuditEvent/`,
    );
    expect(messages).not.toContain(SIGN_IN_INSTRUCTION);
  });

  it("should finish the load when a watched subscription is notified meanwhile only of a record it did not write, such as in a retry of an earlier delivery", async () => {
    fakeInvite();
    const subscription = await createVisitSubscription([
      SUBSCRIPTION_INTERACTION.UPDATE,
    ]);
    const otherVisit = await medplumClient.createResource<Appointment>({
      resourceType: RESOURCE_TYPE.APPOINTMENT,
      status: APPOINTMENT_STATUS.BOOKED,
      participant: [{ status: APPOINTMENT_PARTICIPANT_STATUS.ACCEPTED }],
    });
    wait.mockImplementation(() => recordDelivery(subscription, otherVisit));

    await load();

    expect(wait).toHaveBeenCalledOnce();
    expect(messages.at(-1)).toBe(SIGN_IN_INSTRUCTION);
  });

  it("should not wait for deliveries when no subscription hears of the records it writes", async () => {
    fakeInvite();

    await load();

    expect(wait).not.toHaveBeenCalled();
  });
});

describe("loadExampleData with demo patients", () => {
  const REQUESTED_PERSON = "person";
  const TREATMENT_SCOPE = {
    system: CODE_SYSTEM.CONSENT_SCOPE,
    code: "treatment",
    display: "Treatment",
  };
  const OFFSET_PARAMETER = "_offset";
  const PAGE_SIZE = 10;
  const MORE_REQUESTS_THAN_ONE_PAGE = 25;
  const NO_REQUEST_DELETED_MESSAGE =
    "Family care requests deleted from Eleanor Walsh's account, which VITE_DEMO_PATIENTS lists: 0.";
  const DEMO_PATIENT_POLICY_MESSAGE =
    "Gave their account the demo patients' access policy, under which no family care request can be sent, since VITE_DEMO_PATIENTS lists them.";
  const PORTAL_POLICY_MESSAGE =
    "Gave their account the portal's access policy back, since VITE_DEMO_PATIENTS does not list them.";

  const listAsDemoPatients = (...emails: string[]): void => {
    settings = { ...settings, demoPatientEmails: emails };
  };

  const loadPatients = async (): Promise<WithId<Patient>[]> => {
    const executeBatch = vi.spyOn(medplumClient, "executeBatch");
    fakeInvite();
    await load([exampleBundle, secondBundle]);
    messages = [];
    const patients = await Promise.all(
      executeBatch.mock.results.map(async ({ value }) =>
        findPatient(await value),
      ),
    );
    executeBatch.mockRestore();
    return patients;
  };

  const createConsent = (
    actor: WithId<Patient>,
    changes: Partial<Consent> = {},
  ): Promise<WithId<Consent>> => {
    const consent: Consent = {
      resourceType: RESOURCE_TYPE.CONSENT,
      status: CONSENT_STATUS.PROPOSED,
      scope: { coding: [CONSENT_CODING.PRIVACY_CONSENT] },
      category: [{ coding: [CONSENT_CODING.PATIENT_CONSENT] }],
      policyRule: { coding: [CONSENT_CODING.OPT_IN] },
      contained: [
        {
          resourceType: RESOURCE_TYPE.PATIENT,
          id: REQUESTED_PERSON,
          name: [{ given: ["Ruth"], family: "Sample" }],
          birthDate: "1951-03-04",
        },
      ],
      patient: {
        reference: `${CONTAINED_REFERENCE_PREFIX}${REQUESTED_PERSON}`,
      },
      dateTime: "2026-11-16T15:00:00.000Z",
      provision: {
        actor: [
          {
            role: { coding: [FAMILY_ROLE.CHILD] },
            reference: createReference(actor),
          },
        ],
      },
      meta: { author: createReference(actor) },
      ...changes,
    };
    validateResource(consent);
    return medplumClient.createResource(consent);
  };

  const listConsentIdentifiers = async (): Promise<string[]> =>
    (
      await medplumClient.searchResources(RESOURCE_TYPE.CONSENT, {
        _count: "1000",
      })
    )
      .map(({ id }) => id)
      .toSorted();

  const answerConsentsInPages = (failingPage = 0): void => {
    const search = medplumClient.search.bind(medplumClient);
    let pageCount = 0;
    const answerPage = async (
      ...[resourceType, query, options]: Parameters<MockClient["search"]>
    ): Promise<Bundle> => {
      pageCount += 1;
      if (pageCount === failingPage) {
        throw REQUEST_FAILURE;
      }
      const url = medplumClient.fhirSearchUrl(resourceType, query);
      const offset = Number(url.searchParams.get(OFFSET_PARAMETER) ?? 0);
      url.searchParams.delete(OFFSET_PARAMETER);
      const { entry = [], ...answer } = await search(
        resourceType,
        url.searchParams,
        options,
      );
      url.searchParams.set(OFFSET_PARAMETER, String(offset + PAGE_SIZE));
      return {
        ...answer,
        entry: entry.slice(offset, offset + PAGE_SIZE),
        link:
          offset + PAGE_SIZE < entry.length
            ? [{ relation: BUNDLE_LINK_RELATION.NEXT, url: url.toString() }]
            : [],
      };
    };
    vi.spyOn(medplumClient, "search").mockImplementation(((
      resourceType,
      query,
      options,
    ) =>
      resourceType === RESOURCE_TYPE.CONSENT
        ? answerPage(resourceType, query, options)
        : search(resourceType, query, options)) as MockClient["search"]);
  };

  const isDeletion = (bundle: Bundle): boolean =>
    Boolean(
      bundle.entry?.every(
        ({ request }) => request?.method === BUNDLE_REQUEST_METHOD.DELETE,
      ),
    );

  it("should invite a patient VITE_DEMO_PATIENTS lists with the demo patients' access policy, and every other patient with the portal's", async () => {
    listAsDemoPatients("eleanor.walsh@example.com");
    const invite = fakeInvite();

    await load([exampleBundle, secondBundle]);

    expect(
      invite.mock.calls.map(([, request]) => [
        request.email,
        request.membership?.accessPolicy,
      ]),
    ).toEqual([
      ["eleanor.walsh@example.com", createReference(demoPatientAccessPolicy)],
      ["maya.thompson@example.com", createReference(portalAccessPolicy)],
    ]);
    expect(messages).toEqual([
      `Loaded ${exampleBundle.bundle.entry?.length} example resources for Eleanor Walsh into project ${project.name}.`,
      INVITED_MESSAGE,
      NO_REQUEST_DELETED_MESSAGE,
      `Loaded ${secondBundle.bundle.entry?.length} example resources for Maya Thompson into project ${project.name}.`,
      `Invited Maya Thompson, maya.thompson@example.com. ${PASSWORD_SET_MESSAGE}`,
      SIGN_IN_INSTRUCTION,
    ]);
  });

  it("should move an account from the portal's policy to the demo patients' once VITE_DEMO_PATIENTS lists it, in its Access entries too, and leave the family policies as they are", async () => {
    const membership = await loadAccount();
    const dependentReference = {
      reference: `${RESOURCE_TYPE.PATIENT}/synthetic-dependent`,
    };
    const portalEntry: ProjectMembershipAccess = {
      policy: createReference(portalAccessPolicy),
    };
    const familyEntry: ProjectMembershipAccess = {
      policy: createReference(familyAccessPolicy),
      parameter: [
        {
          name: ACCESS_POLICY_PARAMETER.PATIENT,
          valueReference: dependentReference,
        },
      ],
    };
    const limitedEntry: ProjectMembershipAccess = {
      ...familyEntry,
      policy: createReference(limitedFamilyAccessPolicy),
    };
    await medplumClient.updateResource({
      ...(await readMembership(membership)),
      access: [portalEntry, familyEntry, limitedEntry],
    });
    listAsDemoPatients("eleanor.walsh@example.com");

    await load();

    const movedMembership = await readMembership(membership);
    expect(movedMembership.accessPolicy).toEqual(
      createReference(demoPatientAccessPolicy),
    );
    expect(movedMembership.access).toEqual([
      { policy: createReference(demoPatientAccessPolicy) },
      familyEntry,
      limitedEntry,
    ]);
    expect(messages.at(-3)).toBe(
      `Eleanor Walsh already has an account, eleanor.walsh@example.com. ${DEMO_PATIENT_POLICY_MESSAGE} ${PASSWORD_SET_MESSAGE}`,
    );
  });

  it("should create the demo patients' policy that the project lacks and move the account to it in the same load with --update-access-policies, as the demo's first load with that policy does", async () => {
    const membership = await loadAccount();
    await medplumClient.deleteResource(
      RESOURCE_TYPE.ACCESS_POLICY,
      demoPatientAccessPolicy.id,
    );
    listAsDemoPatients("eleanor.walsh@example.com");
    shouldUpdateAccessPolicies = true;

    await load();

    const [createdAccessPolicy] = await medplumClient.searchResources(
      RESOURCE_TYPE.ACCESS_POLICY,
      formatSearchQuery({
        resourceType: RESOURCE_TYPE.ACCESS_POLICY,
        filters: [
          {
            code: SEARCH_PARAMETER.NAME,
            operator: Operator.EXACT,
            value: "Patient Portal Demo Patient Access Policy",
          },
        ],
      }),
    );
    expect(createdAccessPolicy.resource).toEqual(
      DEMO_PATIENT_ACCESS_POLICY_FILE.resource,
    );
    expect((await readMembership(membership)).accessPolicy).toEqual(
      createReference(createdAccessPolicy),
    );
  });

  it("should move an account whose own policy is only an Access entry, as one that opens family members' records may have", async () => {
    const membership = await loadAccount();
    await medplumClient.updateResource({
      ...(await readMembership(membership)),
      accessPolicy: undefined,
      access: [{ policy: createReference(portalAccessPolicy) }],
    });
    listAsDemoPatients("eleanor.walsh@example.com");

    await load();

    const movedMembership = await readMembership(membership);
    expect(movedMembership.accessPolicy).toBeUndefined();
    expect(movedMembership.access).toEqual([
      { policy: createReference(demoPatientAccessPolicy) },
    ]);
  });

  it("should give the portal's policy back to an account VITE_DEMO_PATIENTS no longer lists", async () => {
    listAsDemoPatients("eleanor.walsh@example.com");
    const membership = await loadAccount();
    listAsDemoPatients();

    await load();

    expect((await readMembership(membership)).accessPolicy).toEqual(
      createReference(portalAccessPolicy),
    );
    expect(readAccountMessage()).toBe(
      `Eleanor Walsh already has an account, eleanor.walsh@example.com. ${PORTAL_POLICY_MESSAGE} ${PASSWORD_SET_MESSAGE}`,
    );
  });

  it("should leave a demo patient's account as it is on a later load", async () => {
    listAsDemoPatients("eleanor.walsh@example.com");
    const membership = await loadAccount();
    const readVersion = (await readMembership(membership)).meta?.versionId;

    await load();

    expect((await readMembership(membership)).meta?.versionId).toBe(
      readVersion,
    );
    expect(messages.at(-3)).toBe(RESTORED_MESSAGE);
  });

  it("should change the account's policy only if it is still the version it read, so a change made meanwhile is not overwritten", async () => {
    const membership = await loadAccount();
    const readVersion = (await readMembership(membership)).meta?.versionId;
    listAsDemoPatients("eleanor.walsh@example.com");
    const updateResource = vi.spyOn(medplumClient, "updateResource");

    await load();

    const membershipUpdates = updateResource.mock.calls.filter(
      ([resource]) =>
        resource.resourceType === RESOURCE_TYPE.PROJECT_MEMBERSHIP,
    );
    expect(membershipUpdates).toHaveLength(1);
    expect(membershipUpdates[0][1]).toMatchObject({
      headers: { "If-Match": `W/"${readVersion}"` },
    });
  });

  it("should delete only the waiting family care requests that a listed patient's account sent, keeping requests that staff wrote for them or that name no author, their approvals, their declined requests, other kinds of consent and other patients' requests", async () => {
    listAsDemoPatients("eleanor.walsh@example.com");
    const [eleanor, maya] = await loadPatients();
    await createConsent(eleanor);
    await createConsent(eleanor);
    const kept = await Promise.all([
      createConsent(eleanor, {
        status: CONSENT_STATUS.ACTIVE,
        patient: { reference: `${RESOURCE_TYPE.PATIENT}/synthetic-dependent` },
        contained: undefined,
      }),
      createConsent(eleanor, { status: CONSENT_STATUS.REJECTED }),
      createConsent(eleanor, { scope: { coding: [TREATMENT_SCOPE] } }),
      createConsent(eleanor, {
        meta: {
          author: {
            reference: `${RESOURCE_TYPE.PRACTITIONER}/synthetic-clinician`,
          },
        },
      }),
      createConsent(eleanor, { meta: undefined }),
      createConsent(maya),
    ]);

    await load([exampleBundle, secondBundle]);

    expect(await listConsentIdentifiers()).toEqual(
      kept.map(({ id }) => id).toSorted(),
    );
    expect(messages).toContain(
      "Family care requests deleted from Eleanor Walsh's account, which VITE_DEMO_PATIENTS lists: 2.",
    );
    expect(messages.join(" ")).not.toContain("Maya Thompson's account");
  });

  it("should delete the waiting requests of every listed patient, from every page of the answer", async () => {
    listAsDemoPatients(
      "eleanor.walsh@example.com",
      "maya.thompson@example.com",
    );
    const [eleanor, maya] = await loadPatients();
    for (let index = 0; index < MORE_REQUESTS_THAN_ONE_PAGE; index += 1) {
      await createConsent(eleanor);
    }
    await createConsent(maya);
    answerConsentsInPages();

    await load([exampleBundle, secondBundle]);

    vi.mocked(medplumClient.search).mockRestore();
    expect(await listConsentIdentifiers()).toEqual([]);
    expect(messages).toContain(
      `Family care requests deleted from Eleanor Walsh's account, which VITE_DEMO_PATIENTS lists: ${MORE_REQUESTS_THAN_ONE_PAGE}.`,
    );
    expect(messages).toContain(
      "Family care requests deleted from Maya Thompson's account, which VITE_DEMO_PATIENTS lists: 1.",
    );
  });

  it("should delete after moving the account to the demo patients' policy, so no request can be sent in between", async () => {
    const [eleanor] = await loadPatients();
    await createConsent(eleanor);
    listAsDemoPatients("eleanor.walsh@example.com");
    const updateResource = vi.spyOn(medplumClient, "updateResource");
    const executeBatch = vi.spyOn(medplumClient, "executeBatch");

    await load();

    const membershipUpdateOrder = updateResource.mock.calls.findIndex(
      ([resource]) =>
        resource.resourceType === RESOURCE_TYPE.PROJECT_MEMBERSHIP,
    );
    const deletionOrder = executeBatch.mock.calls.findIndex(([bundle]) =>
      isDeletion(bundle),
    );
    expect(
      updateResource.mock.invocationCallOrder[membershipUpdateOrder],
    ).toBeLessThan(executeBatch.mock.invocationCallOrder[deletionOrder]);
    expect(await listConsentIdentifiers()).toEqual([]);
  });

  it.each<[string, () => void, string]>([
    [
      "Medplum refuses to delete a request",
      () => {
        const executeBatch = medplumClient.executeBatch.bind(medplumClient);
        vi.spyOn(medplumClient, "executeBatch").mockImplementation(
          async (bundle, ...rest) =>
            isDeletion(bundle)
              ? {
                  resourceType: RESOURCE_TYPE.BUNDLE,
                  type: BUNDLE_TYPE.BATCH_RESPONSE,
                  entry: [
                    { response: { status: "200" } },
                    {
                      response: {
                        status: String(getStatus(REQUEST_FAILURE.outcome)),
                        outcome: REQUEST_FAILURE.outcome,
                      },
                    },
                  ],
                }
              : executeBatch(bundle, ...rest),
        );
      },
      "Medplum did not delete every family care request sent from Eleanor Walsh's account, and answered: Example failure. Load again to delete the rest.",
    ],
    [
      "the search for requests fails on a later page",
      () => answerConsentsInPages(2),
      "Example failure",
    ],
  ])(
    "should stop with a message that names the patient when %s, and load no one after",
    async (_case, failRequest, answer) => {
      listAsDemoPatients("eleanor.walsh@example.com");
      const [eleanor] = await loadPatients();
      for (let index = 0; index < MORE_REQUESTS_THAN_ONE_PAGE; index += 1) {
        await createConsent(eleanor);
      }
      failRequest();

      await expect(load([exampleBundle, secondBundle])).rejects.toThrow(
        `Loading stopped at Eleanor Walsh in ${exampleBundle.filePath}: ${answer}`,
      );
      expect(messages.join(" ")).not.toContain("Maya Thompson");
      expect(messages.join(" ")).not.toContain("Family care requests deleted");
    },
  );

  it("should keep the clinic's approval of a dependent's record, however often it loads", async () => {
    listAsDemoPatients("eleanor.walsh@example.com");
    fakeInvite();
    await load([exampleBundle], [dependentBundle]);

    await load([exampleBundle], [dependentBundle]);

    const consents = await medplumClient.searchResources(
      RESOURCE_TYPE.CONSENT,
      {},
    );
    expect(consents).toHaveLength(1);
    expect(consents[0].status).toBe(CONSENT_STATUS.ACTIVE);
    expect(messages).toContain(DEPENDENT_APPROVAL_MESSAGE);
  });

  it("should stop before writing anything when VITE_DEMO_PATIENTS lists an email of no example patient, whose account it cannot keep from sending requests", async () => {
    listAsDemoPatients("someone.else@example.com");
    shouldUpdateAccessPolicies = true;
    const executeBatch = vi.spyOn(medplumClient, "executeBatch");
    const createResource = vi.spyOn(medplumClient, "createResource");
    const updateResource = vi.spyOn(medplumClient, "updateResource");

    await expect(load()).rejects.toThrow(
      "Loading stopped before writing anything: VITE_DEMO_PATIENTS lists someone.else@example.com, which belongs to no example patient, so the loader cannot keep that account from sending family care requests.",
    );
    expect(executeBatch).not.toHaveBeenCalled();
    expect(createResource).not.toHaveBeenCalled();
    expect(updateResource).not.toHaveBeenCalled();
  });
});
