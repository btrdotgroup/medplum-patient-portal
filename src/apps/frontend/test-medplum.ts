import {
  AccessPolicyInteraction,
  ContentType,
  createReference,
  evalFhirPath,
  FhirFilterComparison,
  FhirFilterConnective,
  formatSearchQuery,
  getExpressionForResourceType,
  getSearchParameter,
  getSearchParameterDetails,
  indexStructureDefinitionBundle,
  isResource,
  Operator,
  parseFilterParameter,
  parseSearchRequest,
  splitSearchOnComma,
  toPeriod,
  tryParseReference,
  type FetchLike,
  type FhirFilterExpression,
  type Filter,
  type QueryTypes,
  type SearchRequest,
  validateResource,
  type WithId,
} from "@medplum/core";
import { readJson } from "@medplum/definitions";
import type {
  AccessPolicy,
  AllergyIntolerance,
  Appointment,
  Bundle,
  BundleEntry,
  CarePlan,
  CodeableConcept,
  DiagnosticReport,
  List,
  MedicationRequest,
  Observation,
  Organization,
  Patient,
  Reference,
  Resource,
  ResourceType,
} from "@medplum/fhirtypes";
import { HomerSimpson, MockClient } from "@medplum/mock";
import { onTestFinished, vi } from "vitest";

import patientAccessPolicy from "../../../data/core/patient-access-policy.json";
import {
  ALLERGY_INTOLERANCE_CLINICAL_STATUS,
  ALLERGY_INTOLERANCE_VERIFICATION_STATUS,
  APPOINTMENT_PARTICIPANT_STATUS,
  BUNDLE_LINK_RELATION,
  BUNDLE_TYPE,
  CARE_PLAN_INTENT,
  CODE_SYSTEM,
  DIAGNOSTIC_REPORT_STATUS,
  ELEMENT_TYPE,
  IDENTIFIER_SYSTEM,
  LABORATORY_SERVICE_SECTION,
  LIST_MODE,
  LIST_STATUS,
  MEDICATION_REQUEST_INTENT,
  MEDICATION_REQUEST_STATUS,
  OBSERVATION_STATUS,
  RESOURCE_TYPE,
  SEARCH_ENTRY_MODE,
  SEARCH_FILTER_OPERATOR,
  SEARCH_FILTER_PARAMETER,
  SEARCH_PARAMETER_TYPE,
  STRUCTURE_DEFINITION_FILES,
} from "./constants/fhir";

export const portalPolicy = patientAccessPolicy as AccessPolicy;

export const buildPolicyWithout = (
  leftOutResourceType: ResourceType,
): AccessPolicy => ({
  ...portalPolicy,
  resource: portalPolicy.resource?.filter(
    ({ resourceType }) => resourceType !== leftOutResourceType,
  ),
});

export const bookingPolicy: AccessPolicy = {
  ...portalPolicy,
  resource: [
    ...(portalPolicy.resource ?? []),
    ...[
      RESOURCE_TYPE.HEALTHCARE_SERVICE,
      RESOURCE_TYPE.SCHEDULE,
      RESOURCE_TYPE.SLOT,
    ].map((resourceType) => ({
      resourceType,
      interaction: [
        AccessPolicyInteraction.READ,
        AccessPolicyInteraction.SEARCH,
      ],
    })),
    {
      resourceType: RESOURCE_TYPE.SLOT,
      interaction: [AccessPolicyInteraction.CREATE],
    },
    {
      resourceType: RESOURCE_TYPE.APPOINTMENT,
      interaction: [AccessPolicyInteraction.CREATE],
    },
  ],
};

let areStructureDefinitionsIndexed = false;

const indexStructureDefinitions = () => {
  if (!areStructureDefinitionsIndexed) {
    for (const fileName of STRUCTURE_DEFINITION_FILES) {
      indexStructureDefinitionBundle(readJson(fileName) as Bundle);
    }
    areStructureDefinitionsIndexed = true;
  }
};

export const assertValidResource = <Type extends Resource>(
  resource: Type,
): Type => {
  indexStructureDefinitions();
  validateResource(resource);
  return resource;
};

export const doctor = { display: "Dr. Mira Synthetic" };

export const laboratory = { display: "Harbor Synthetic Laboratory" };

export const oakDermatology = {
  address: "https://fhir.oak-dermatology.example",
  name: "Oak Synthetic Dermatology",
};

export const mapleDental = {
  address: "https://fhir.maple-dental.example",
  name: "Maple Synthetic Dental",
};

export const harborLaboratory = {
  address: "https://fhir.harbor-laboratory.example",
  name: laboratory.display,
};

export const MINUTE_IN_MILLISECONDS = 60 * 1000;

export const DAY_IN_MILLISECONDS = 24 * 60 * MINUTE_IN_MILLISECONDS;

export const networkFailure = () => new TypeError("Failed to fetch");

export const internalServerErrorResponse = () =>
  new Response(JSON.stringify({ msg: "Internal Server Error" }), {
    status: 500,
    headers: { "content-type": ContentType.JSON },
  });

export const interceptFetch = (
  medplum: MockClient,
  intercept: (
    fetch: FetchLike,
    url: string,
    options: Parameters<FetchLike>[1],
  ) => Promise<Response>,
): void => {
  const clientWithFetch = medplum as unknown as { fetch: FetchLike };
  const fetchFromMedplum = clientWithFetch.fetch.bind(medplum);
  clientWithFetch.fetch = (url, options) =>
    intercept(
      (nextUrl, nextOptions) => fetchFromMedplum(nextUrl, nextOptions),
      url,
      options,
    );
};

export const newPatient: Patient = {
  resourceType: RESOURCE_TYPE.PATIENT,
  id: "synthetic-new-patient",
  name: [{ given: ["Riley"], family: "Synthetic" }],
};

export const createPatient = (
  identifier: string,
  name: Patient["name"],
): WithId<Patient> => ({
  resourceType: RESOURCE_TYPE.PATIENT,
  id: identifier,
  name,
});

export const codeFrom = (system: string, code: string): CodeableConcept => ({
  coding: [{ system, code }],
});

export const createAllergyIntolerance = (
  medplum: MockClient,
  code: CodeableConcept | undefined,
  recordedDate: string | undefined,
  overrides: Partial<AllergyIntolerance> = {},
): Promise<AllergyIntolerance> =>
  medplum.createResource<AllergyIntolerance>({
    resourceType: RESOURCE_TYPE.ALLERGY_INTOLERANCE,
    patient: createReference(HomerSimpson),
    code,
    recordedDate,
    recorder: doctor,
    clinicalStatus: codeFrom(
      CODE_SYSTEM.ALLERGY_INTOLERANCE_CLINICAL,
      ALLERGY_INTOLERANCE_CLINICAL_STATUS.ACTIVE,
    ),
    verificationStatus: codeFrom(
      CODE_SYSTEM.ALLERGY_INTOLERANCE_VERIFICATION,
      ALLERGY_INTOLERANCE_VERIFICATION_STATUS.UNCONFIRMED,
    ),
    ...overrides,
  });

export const createAppointment = (
  medplum: MockClient,
  status: Appointment["status"],
  start: Date,
  overrides: Partial<Appointment> = {},
): Promise<Appointment> =>
  medplum.createResource<Appointment>({
    resourceType: RESOURCE_TYPE.APPOINTMENT,
    status,
    start: start.toISOString(),
    end: new Date(start.getTime() + 30 * 60 * 1000).toISOString(),
    participant: [
      {
        actor: createReference(HomerSimpson),
        status: APPOINTMENT_PARTICIPANT_STATUS.ACCEPTED,
      },
    ],
    ...overrides,
  });

export const createCarePlan = (
  medplum: MockClient,
  status: CarePlan["status"],
  overrides: Partial<CarePlan> = {},
): Promise<WithId<CarePlan>> =>
  medplum.createResource<CarePlan>({
    resourceType: RESOURCE_TYPE.CARE_PLAN,
    status,
    intent: CARE_PLAN_INTENT.PLAN,
    subject: createReference(HomerSimpson),
    ...overrides,
  });

export const createMedicationRequest = (
  medplum: MockClient,
  name: string,
  authoredOn: string | undefined,
  overrides: Partial<MedicationRequest> = {},
): Promise<MedicationRequest> =>
  medplum.createResource<MedicationRequest>({
    resourceType: RESOURCE_TYPE.MEDICATION_REQUEST,
    status: MEDICATION_REQUEST_STATUS.ACTIVE,
    intent: MEDICATION_REQUEST_INTENT.ORDER,
    subject: createReference(HomerSimpson),
    medicationCodeableConcept: { text: name },
    authoredOn,
    requester: doctor,
    ...overrides,
  });

export const createReportResult = (
  medplum: MockClient,
  name: string,
  overrides: Partial<Observation> = {},
): Promise<WithId<Observation>> =>
  medplum.createResource<Observation>({
    resourceType: RESOURCE_TYPE.OBSERVATION,
    status: OBSERVATION_STATUS.FINAL,
    code: { text: name },
    subject: createReference(HomerSimpson),
    ...overrides,
  });

export const createDiagnosticReport = (
  medplum: MockClient,
  name: string,
  effectiveDateTime: string | undefined,
  results: Observation[],
  overrides: Partial<DiagnosticReport> = {},
): Promise<DiagnosticReport> =>
  medplum.createResource<DiagnosticReport>({
    resourceType: RESOURCE_TYPE.DIAGNOSTIC_REPORT,
    status: DIAGNOSTIC_REPORT_STATUS.FINAL,
    category: [
      codeFrom(
        CODE_SYSTEM.DIAGNOSTIC_SERVICE_SECTION,
        LABORATORY_SERVICE_SECTION.LABORATORY,
      ),
    ],
    code: { text: name },
    subject: createReference(HomerSimpson),
    effectiveDateTime,
    performer: [laboratory],
    result: results.map((result) => createReference(result)),
    ...overrides,
  });

export const readSearchRequest = (
  medplum: MockClient,
  resourceType: ResourceType,
  query: QueryTypes,
): SearchRequest =>
  parseSearchRequest(medplum.fhirSearchUrl(resourceType, query));

export const failSearches = (
  medplum: MockClient,
  shouldFail: (searchRequest: SearchRequest) => boolean,
) =>
  vi
    .spyOn(medplum, "search")
    .mockImplementation(((resourceType, query, options) =>
      shouldFail(readSearchRequest(medplum, resourceType, query))
        ? Promise.reject(networkFailure())
        : MockClient.prototype.search.call(
            medplum,
            resourceType,
            query,
            options,
          )) as typeof medplum.search);

export const interceptSearches = (
  medplum: MockClient,
  intercept: (
    search: () => Promise<Bundle>,
    resourceType: string,
    query: Parameters<MockClient["search"]>[1],
    options: Parameters<MockClient["search"]>[2],
  ) => Promise<Bundle>,
) => {
  const search = medplum.search.bind(medplum);
  return vi
    .spyOn(medplum, "search")
    .mockImplementation(((resourceType, query, options) =>
      intercept(
        () => search(resourceType, query, options),
        resourceType,
        query,
        options,
      )) as typeof medplum.search);
};

export const answerPatientPage = (
  medplum: MockClient,
  query: Parameters<MockClient["search"]>[1],
  patients: WithId<Patient>[],
  pageSize: number,
): Bundle => {
  const searchRequest = readSearchRequest(
    medplum,
    RESOURCE_TYPE.PATIENT,
    query,
  );
  const offset = searchRequest.offset ?? 0;
  const nextOffset = offset + pageSize;
  const nextPage = medplum.fhirSearchUrl(
    RESOURCE_TYPE.PATIENT,
    formatSearchQuery({ ...searchRequest, offset: nextOffset }),
  );
  return {
    resourceType: RESOURCE_TYPE.BUNDLE,
    type: BUNDLE_TYPE.SEARCHSET,
    entry: patients.slice(offset, nextOffset).map((resource) => ({ resource })),
    link:
      nextOffset < patients.length
        ? [{ relation: BUNDLE_LINK_RELATION.NEXT, url: nextPage.toString() }]
        : [],
  };
};

export const answerPatientSearches = (
  medplum: MockClient,
  patients: WithId<Patient>[],
  {
    failingSearchCount = 0,
    pageSize = patients.length,
  }: { failingSearchCount?: number; pageSize?: number } = {},
) => {
  let patientSearchCount = 0;
  return interceptSearches(medplum, async (search, resourceType, query) => {
    if (resourceType !== RESOURCE_TYPE.PATIENT) {
      return search();
    }
    patientSearchCount += 1;
    if (patientSearchCount <= failingSearchCount) {
      throw networkFailure();
    }
    return answerPatientPage(medplum, query, patients, pageSize);
  });
};

const EVERY_CANDIDATE_COUNT = 1000;

const listSearchedValues = (
  resource: Resource,
  searchParameterName: string,
): unknown[] => {
  const expression = getSearchParameter(
    resource.resourceType,
    searchParameterName,
  )?.expression;
  const resourceExpression =
    expression &&
    getExpressionForResourceType(resource.resourceType, expression);
  return resourceExpression ? evalFhirPath(resourceExpression, resource) : [];
};

const listCodeNames = (
  resource: Resource,
  searchParameterName: string,
): string[] =>
  (
    listSearchedValues(resource, searchParameterName) as (
      CodeableConcept | string
    )[]
  )
    .flatMap((value) =>
      typeof value === "string"
        ? [value]
        : [value.text, ...(value.coding ?? []).map(({ display }) => display)],
    )
    .filter((name): name is string => Boolean(name))
    .map((name) => name.toLowerCase());

// MockClient compares a code exactly and ignores :text, while Medplum's server matches any part of the coded element's text or of a coding's display, ignoring case and the spaces around each value (buildTokenColumnsWhereConditionTextAndContains in token-column.ts).
const matchesCodeTextAsServer = (
  resource: Resource,
  { code, value }: Pick<Filter, "code" | "value">,
) =>
  listCodeNames(resource, code).some((name) =>
    splitSearchOnComma(value).some((text) =>
      name.includes(text.trim().toLowerCase()),
    ),
  );

const matchesFilterExpressionAsServer = (
  resource: Resource,
  expression: FhirFilterExpression,
): boolean => {
  if (expression instanceof FhirFilterConnective) {
    const sides = [expression.left, expression.right];
    const matchesSide = (side: FhirFilterExpression) =>
      matchesFilterExpressionAsServer(resource, side);
    return expression.keyword === SEARCH_FILTER_OPERATOR.OR
      ? sides.some(matchesSide)
      : sides.every(matchesSide);
  }
  if (
    expression instanceof FhirFilterComparison &&
    expression.operator === Operator.CONTAINS
  ) {
    return matchesCodeTextAsServer(resource, {
      code: expression.path,
      value: expression.value,
    });
  }
  throw new Error("This test server reads no such _filter expression.");
};

const hasDateAsServer = (resource: Resource, searchParameterName: string) =>
  listSearchedValues(resource, searchParameterName).some(
    (value) => toPeriod(value) !== undefined,
  );

const matchesMissingDateAsServer = (
  resource: Resource,
  { code, value }: Filter,
) => hasDateAsServer(resource, code) !== (value === String(true));

const isNotOneOfSeveral = ({ operator, value }: Filter) =>
  operator === Operator.NOT && splitSearchOnComma(value).length > 1;

const isCodeElement = (resourceType: ResourceType, code: string) => {
  indexStructureDefinitions();
  const searchParameter = getSearchParameter(resourceType, code);
  const elementDefinitions = searchParameter
    ? (getSearchParameterDetails(resourceType, searchParameter)
        .elementDefinitions ?? [])
    : [];
  return elementDefinitions.some(({ type }) =>
    type.some(({ code: typeCode }) => typeCode === ELEMENT_TYPE.CODE),
  );
};

const listSearchedCodes = (resource: Resource, code: string): string[] =>
  listSearchedValues(resource, code).flatMap((searchedValue) =>
    typeof searchedValue === "string"
      ? [searchedValue]
      : ((searchedValue as CodeableConcept).coding ?? []).flatMap(
          ({ code: codingCode }) => (codingCode ? [codingCode] : []),
        ),
  );

const matchesNotOneOfSeveralAsServer = (
  resource: Resource,
  { code, value }: Filter,
) => {
  const codes = listSearchedCodes(resource, code);
  const leftOutCodes = splitSearchOnComma(value);
  const isMissingKept = !isCodeElement(resource.resourceType, code);
  return (
    (codes.length > 0 || isMissingKept) &&
    codes.every((searchedCode) => !leftOutCodes.includes(searchedCode))
  );
};

const isDateParameter = (resourceType: ResourceType, code: string) =>
  getSearchParameter(resourceType, code)?.type === SEARCH_PARAMETER_TYPE.DATE;

const isAnsweredByServerOnly =
  (resourceType: ResourceType) => (filter: Filter) =>
    filter.code === SEARCH_FILTER_PARAMETER ||
    filter.operator === Operator.TEXT ||
    isNotOneOfSeveral(filter) ||
    (filter.operator === Operator.MISSING &&
      isDateParameter(resourceType, filter.code));

const matchesAsServer = (resource: Resource, filter: Filter) => {
  if (filter.code === SEARCH_FILTER_PARAMETER) {
    return matchesFilterExpressionAsServer(
      resource,
      parseFilterParameter(filter.value),
    );
  }
  if (filter.operator === Operator.TEXT) {
    return matchesCodeTextAsServer(resource, filter);
  }
  return isNotOneOfSeveral(filter)
    ? matchesNotOneOfSeveralAsServer(resource, filter)
    : matchesMissingDateAsServer(resource, filter);
};

const matchesEveryFilterAsServer = (
  resource: Resource | undefined,
  filters: Filter[],
) =>
  resource !== undefined &&
  filters.every((filter) => matchesAsServer(resource, filter));

const isIncludedEntry = ({ search }: BundleEntry) =>
  search?.mode === SEARCH_ENTRY_MODE.INCLUDE;

export const searchAsServer = async (
  medplum: MockClient,
  resourceType: string,
  query: QueryTypes,
  options: Parameters<MockClient["search"]>[2],
): Promise<Bundle> => {
  const searchRequest = readSearchRequest(
    medplum,
    resourceType as ResourceType,
    query,
  );
  const serverOnlyFilters = (searchRequest.filters ?? []).filter(
    isAnsweredByServerOnly(resourceType as ResourceType),
  );
  if (serverOnlyFilters.length === 0) {
    return MockClient.prototype.search.call(
      medplum,
      resourceType as ResourceType,
      query,
      options,
    );
  }
  const everyCandidate = await MockClient.prototype.search.call(
    medplum,
    resourceType as ResourceType,
    formatSearchQuery({
      ...searchRequest,
      filters: searchRequest.filters?.filter(
        (filter) => !serverOnlyFilters.includes(filter),
      ),
      offset: 0,
      count: EVERY_CANDIDATE_COUNT,
    }),
    options,
  );
  const everyEntry = everyCandidate.entry ?? [];
  const matches = everyEntry.filter(
    (entry) =>
      !isIncludedEntry(entry) &&
      matchesEveryFilterAsServer(entry.resource, serverOnlyFilters),
  );
  const offset = searchRequest.offset ?? 0;
  return {
    ...everyCandidate,
    total: matches.length,
    entry: [
      ...matches.slice(
        offset,
        offset + (searchRequest.count ?? matches.length),
      ),
      ...everyEntry.filter(isIncludedEntry),
    ],
  };
};

export const interceptBatches = (
  medplum: MockClient,
  intercept: (executeBatch: () => Promise<Bundle>) => Promise<Bundle>,
) => {
  const executeBatch = medplum.executeBatch.bind(medplum);
  return vi
    .spyOn(medplum, "executeBatch")
    .mockImplementation(((bundle, options) =>
      intercept(() =>
        executeBatch(bundle, options),
      )) as typeof medplum.executeBatch);
};

export const leaveOutReceivedRecords = (response: Bundle): Bundle => ({
  ...response,
  entry: (response.entry ?? []).map((entry) => ({
    ...entry,
    resource: { ...(entry.resource as Bundle), entry: [] },
  })),
});

export const RECEIVED_AT = "2026-10-28T21:10:00.000Z";

export const receiveRecordsAt = (instant: string) => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(instant);
  onTestFinished(() => {
    vi.useRealTimers();
  });
};

export const createRecordSources = async (
  medplum: MockClient,
  sources: (typeof oakDermatology)[],
  subject: Reference<Patient> = createReference(HomerSimpson),
): Promise<List> => {
  const organizations = await Promise.all(
    sources.map(({ address, name }) =>
      medplum.createResource<Organization>({
        resourceType: RESOURCE_TYPE.ORGANIZATION,
        identifier: [{ system: IDENTIFIER_SYSTEM.URI, value: address }],
        name,
      }),
    ),
  );
  return medplum.createResource<List>({
    resourceType: RESOURCE_TYPE.LIST,
    status: LIST_STATUS.CURRENT,
    mode: LIST_MODE.WORKING,
    subject,
    entry: organizations.map((organization) => ({
      item: createReference(organization),
    })),
  });
};

// MockClient leaves out what List:item names, while Medplum's server includes each Organization the patient may read (search-include.ts).
export const addListedOrganizations = async (
  medplum: MockClient,
  bundle: Bundle,
  resourceType: string,
): Promise<Bundle> => {
  if (resourceType !== RESOURCE_TYPE.LIST) {
    return bundle;
  }
  const organizationReferences = (bundle.entry ?? [])
    .flatMap(({ resource }) =>
      isResource<List>(resource, RESOURCE_TYPE.LIST)
        ? (resource.entry ?? [])
        : [],
    )
    .map(({ item }) => item as Reference<Organization>)
    .filter(
      (item) => tryParseReference(item)?.[0] === RESOURCE_TYPE.ORGANIZATION,
    );
  const organizations = await Promise.all(
    organizationReferences.map((item) => medplum.readReference(item)),
  );
  return {
    ...bundle,
    entry: [
      ...(bundle.entry ?? []),
      ...organizations.map((resource) => ({
        resource,
        search: { mode: SEARCH_ENTRY_MODE.INCLUDE },
      })),
    ],
  };
};

export const includeListedOrganizations = (medplum: MockClient) =>
  interceptSearches(medplum, async (search, resourceType) =>
    addListedOrganizations(medplum, await search(), resourceType),
  );
