import {
  createReference,
  formatSearchQuery,
  getReferenceString,
  Operator,
  type SearchRequest,
  type WithId,
} from "@medplum/core";
import type {
  Appointment,
  AuditEvent,
  Bundle,
  Resource,
  Subscription,
} from "@medplum/fhirtypes";
import { MockClient } from "@medplum/mock";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import {
  APPOINTMENT_PARTICIPANT_STATUS,
  APPOINTMENT_STATUS,
  BUNDLE_REQUEST_METHOD,
  RESOURCE_TYPE,
  SEARCH_PARAMETER,
  SUBSCRIPTION_CHANNEL_TYPE,
  SUBSCRIPTION_EXTENSION,
  SUBSCRIPTION_INTERACTION,
  SUBSCRIPTION_STATUS,
} from "../src/apps/frontend/constants/fhir.ts";
import {
  indexFhirDefinitions,
  readDependentBundles,
  readExampleBundles,
} from "./example-data.ts";
import {
  assertNoSubscriptionNotified,
  deleteReplacedRecords,
  describeSubscriptionGuard,
  guardSubscriptions,
  type SubscriptionGuard,
} from "./subscription-guard.ts";

const ACCOUNT_RESOURCE_TYPES = [
  RESOURCE_TYPE.CONSENT,
  RESOURCE_TYPE.PROJECT_MEMBERSHIP,
  RESOURCE_TYPE.USER,
  RESOURCE_TYPE.USER_SECURITY_REQUEST,
];
const DELIVERY_WAIT_IN_MILLISECONDS = 30 * 1000;
const NODE_CACHE_TIME_IN_MILLISECONDS = 0;
const DELIVERY_TIME = "2026-12-15T08:00:00Z";
const VISIT_IDENTIFIER_SYSTEM =
  "https://fhir.oak-dermatology.example/Appointment";
const BOOKED_VISIT_IDENTIFIER = "care-review";
const OTHER_VISIT_IDENTIFIER = "follow-up-booked-online";
const DENTAL_VISIT_IDENTIFIER_SYSTEM =
  "https://fhir.maple-dental.example/Appointment";
const DENTAL_VISIT_IDENTIFIER = "dental-checkup";

const exampleBundles = await readExampleBundles();
const [dependentBundle] = await readDependentBundles();
const bundles = [...exampleBundles, dependentBundle].map(
  ({ bundle }) => bundle,
);
const [eleanorBundle] = exampleBundles
  .filter(({ filePath }) => filePath.endsWith("eleanor-walsh.json"))
  .map(({ bundle }) => bundle);

let medplumClient: MockClient;

const supportInteractions = (
  ...interactions: string[]
): Subscription["extension"] =>
  interactions.map((interaction) => ({
    url: SUBSCRIPTION_EXTENSION.SUPPORTED_INTERACTION,
    valueCode: interaction,
  }));

const createSubscription = (
  changes: Partial<Subscription>,
): Promise<WithId<Subscription>> =>
  medplumClient.createResource<Subscription>({
    resourceType: RESOURCE_TYPE.SUBSCRIPTION,
    status: SUBSCRIPTION_STATUS.ACTIVE,
    reason: "Tell the clinic's scheduling system about changed visits",
    criteria: RESOURCE_TYPE.APPOINTMENT,
    channel: {
      type: SUBSCRIPTION_CHANNEL_TYPE.REST_HOOK,
      endpoint: "https://scheduling.example.com/visits",
    },
    ...changes,
  });

const createUpdateSubscription = (): Promise<WithId<Subscription>> =>
  createSubscription({
    criteria: `${RESOURCE_TYPE.APPOINTMENT}${formatSearchQuery({
      resourceType: RESOURCE_TYPE.APPOINTMENT,
      filters: [
        {
          code: SEARCH_PARAMETER.STATUS,
          operator: Operator.EQUALS,
          value: APPOINTMENT_STATUS.BOOKED,
        },
      ],
    })}`,
    extension: supportInteractions(SUBSCRIPTION_INTERACTION.UPDATE),
  });

const recordDelivery = (
  subscription: WithId<Subscription>,
  record: WithId<Resource>,
): Promise<WithId<AuditEvent>> =>
  medplumClient.createResource<AuditEvent>({
    resourceType: RESOURCE_TYPE.AUDIT_EVENT,
    type: {},
    recorded: DELIVERY_TIME,
    agent: [{ requestor: false }],
    source: { observer: createReference(subscription) },
    entity: [
      { what: createReference(record) },
      { what: createReference(subscription) },
    ],
  });

const guard = (
  otherWrittenResourceTypes: readonly string[] = ACCOUNT_RESOURCE_TYPES,
  bundlesToGuard: Bundle[] = bundles,
): Promise<SubscriptionGuard> =>
  guardSubscriptions({
    bundles: bundlesToGuard,
    medplumClient,
    otherWrittenResourceTypes,
  });

const createVisit = (
  identifier: string,
  system = VISIT_IDENTIFIER_SYSTEM,
): Promise<WithId<Appointment>> =>
  medplumClient.createResource<Appointment>({
    resourceType: RESOURCE_TYPE.APPOINTMENT,
    status: APPOINTMENT_STATUS.BOOKED,
    identifier: [{ system, value: identifier }],
    participant: [{ status: APPOINTMENT_PARTICIPANT_STATUS.ACCEPTED }],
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

beforeAll(() => {
  indexFhirDefinitions();
});

beforeEach(() => {
  medplumClient = new MockClient({
    cacheTime: NODE_CACHE_TIME_IN_MILLISECONDS,
  });
});

describe("guardSubscriptions", () => {
  it("should replace the records of a type a subscription hears of only when they are updated, since the example data writes each by a conditional update and no record refers to them", async () => {
    const subscription = await createUpdateSubscription();

    const subscriptionGuard = await guard();

    expect([...subscriptionGuard.replacedResourceTypes]).toEqual([
      RESOURCE_TYPE.APPOINTMENT,
    ]);
    expect(subscriptionGuard.watchedSubscriptions).toEqual([
      { resourceType: RESOURCE_TYPE.APPOINTMENT, subscription },
    ]);
    expect(describeSubscriptionGuard(subscriptionGuard)).toEqual([
      `${getReferenceString(subscription)} is notified when Appointment records are updated, so the example Appointment records are deleted and created again instead.`,
    ]);
  });

  it.each([
    ["created", [SUBSCRIPTION_INTERACTION.CREATE]],
    ["deleted", [SUBSCRIPTION_INTERACTION.DELETE]],
    [
      "updated or created",
      [SUBSCRIPTION_INTERACTION.UPDATE, SUBSCRIPTION_INTERACTION.CREATE],
    ],
    ["changed in any way, since it names no interaction", []],
  ])(
    "should stop before anything is written when a subscription hears of records the example data writes being %s",
    async (_interactionName, interactions) => {
      const subscription = await createSubscription({
        extension: supportInteractions(...interactions),
      });

      await expect(guard()).rejects.toThrow(
        `Loading stopped before writing anything: ${getReferenceString(subscription)} is notified when Appointment records are created or deleted, and loading writes Appointment records.`,
      );
    },
  );

  it.each([
    ["records refer to", RESOURCE_TYPE.PATIENT],
    ["the accounts are written with", RESOURCE_TYPE.PROJECT_MEMBERSHIP],
    [
      "Medplum writes when it invites a patient",
      RESOURCE_TYPE.USER_SECURITY_REQUEST,
    ],
  ])(
    "should stop before anything is written when a subscription hears of updates to a type %s, which cannot be deleted and created again",
    async (_reason, resourceType) => {
      const subscription = await createSubscription({
        criteria: resourceType,
        extension: supportInteractions(SUBSCRIPTION_INTERACTION.UPDATE),
      });

      await expect(guard()).rejects.toThrow(
        `Loading stopped before writing anything: ${getReferenceString(subscription)} is notified when ${resourceType} records are updated, and loading updates ${resourceType} records that it cannot delete and create again.`,
      );
    },
  );

  it.each([
    ["by a literal reference", `${RESOURCE_TYPE.APPOINTMENT}/example-visit`],
    [
      "by a conditional reference",
      `${RESOURCE_TYPE.APPOINTMENT}?identifier=${VISIT_IDENTIFIER_SYSTEM}|${BOOKED_VISIT_IDENTIFIER}`,
    ],
  ])(
    "should stop before anything is written when a record of the example data refers to a visit %s, which would lose it if the visit were created again",
    async (_form, reference) => {
      const subscription = await createUpdateSubscription();
      const bundleWithPlannedVisit: Bundle = {
        ...eleanorBundle,
        entry: eleanorBundle.entry?.map((entry) =>
          entry.resource?.resourceType === RESOURCE_TYPE.CARE_PLAN
            ? {
                ...entry,
                resource: {
                  ...entry.resource,
                  activity: [
                    ...(entry.resource.activity ?? []),
                    { reference: { reference } },
                  ],
                },
              }
            : entry,
        ),
      };

      await expect(
        guard(ACCOUNT_RESOURCE_TYPES, [bundleWithPlannedVisit]),
      ).rejects.toThrow(
        `${getReferenceString(subscription)} is notified when Appointment records are updated, and loading updates Appointment records that it cannot delete and create again.`,
      );
    },
  );

  it("should stop before anything is written when the example data writes a record of the type without a conditional update", async () => {
    const subscription = await createUpdateSubscription();
    const bundleWithVisitById: Bundle = {
      ...eleanorBundle,
      entry: eleanorBundle.entry?.map((entry) =>
        entry.resource?.resourceType === RESOURCE_TYPE.APPOINTMENT
          ? {
              ...entry,
              request: {
                method: BUNDLE_REQUEST_METHOD.PUT,
                url: `${RESOURCE_TYPE.APPOINTMENT}/example-visit`,
              },
            }
          : entry,
      ),
    };

    await expect(
      guard(ACCOUNT_RESOURCE_TYPES, [bundleWithVisitById]),
    ).rejects.toThrow(
      `${getReferenceString(subscription)} is notified when Appointment records are updated, and loading updates Appointment records that it cannot delete and create again.`,
    );
  });

  it("should stop on a subscription to access policies only when the access policies are written too", async () => {
    const subscription = await createSubscription({
      criteria: RESOURCE_TYPE.ACCESS_POLICY,
    });

    await expect(guard()).resolves.toEqual({
      replacedResourceTypes: new Set(),
      watchedSubscriptions: [],
    });
    await expect(
      guard([...ACCOUNT_RESOURCE_TYPES, RESOURCE_TYPE.ACCESS_POLICY]),
    ).rejects.toThrow(
      `${getReferenceString(subscription)} is notified when AccessPolicy records are created or deleted`,
    );
  });

  it("should ignore a subscription that is off and one on records the load does not write", async () => {
    await createSubscription({ status: SUBSCRIPTION_STATUS.OFF });
    await createSubscription({ criteria: RESOURCE_TYPE.DOCUMENT_REFERENCE });

    await expect(guard()).resolves.toEqual({
      replacedResourceTypes: new Set(),
      watchedSubscriptions: [],
    });
  });

  it("should read every active subscription, past the first page of results", async () => {
    for (let index = 0; index < 25; index += 1) {
      await createSubscription({ criteria: RESOURCE_TYPE.DOCUMENT_REFERENCE });
    }
    const subscription = await createSubscription({});

    await expect(guard()).rejects.toThrow(getReferenceString(subscription));
  });
});

describe("deleteReplacedRecords", () => {
  it("should delete each record a replaced entry's conditional URL matches, and leave every other record", async () => {
    await medplumClient.executeBatch(eleanorBundle);
    const otherVisit = await createVisit(OTHER_VISIT_IDENTIFIER);
    const patientCount = (
      await medplumClient.searchResources(RESOURCE_TYPE.PATIENT)
    ).length;
    await createUpdateSubscription();

    await deleteReplacedRecords({
      bundle: eleanorBundle,
      guard: await guard(),
      medplumClient,
    });

    expect(await listVisitIdentifiers()).toEqual([otherVisit.id]);
    expect(
      await medplumClient.searchResources(RESOURCE_TYPE.PATIENT),
    ).toHaveLength(patientCount);
  });

  it("should delete nothing when no subscription needs a type replaced", async () => {
    await medplumClient.executeBatch(eleanorBundle);
    const visitIdentifiers = await listVisitIdentifiers();

    await deleteReplacedRecords({
      bundle: eleanorBundle,
      guard: await guard(),
      medplumClient,
    });

    expect(await listVisitIdentifiers()).toEqual(visitIdentifiers);
  });

  it("should delete neither record when two match one conditional URL", async () => {
    const visits = [
      await createVisit(BOOKED_VISIT_IDENTIFIER),
      await createVisit(BOOKED_VISIT_IDENTIFIER),
    ];
    await createUpdateSubscription();

    await expect(
      deleteReplacedRecords({
        bundle: eleanorBundle,
        guard: await guard(),
        medplumClient,
      }),
    ).rejects.toThrow(
      `2 Appointment records match Appointment?identifier=${VISIT_IDENTIFIER_SYSTEM}|${BOOKED_VISIT_IDENTIFIER}, so none of this patient's records was deleted.`,
    );
    expect(await listVisitIdentifiers()).toEqual(visits.map(({ id }) => id));
  });

  it("should delete none of the patient's visits when a later visit's conditional URL matches two, so none is lost when the load stops", async () => {
    await medplumClient.executeBatch(eleanorBundle);
    await createVisit(DENTAL_VISIT_IDENTIFIER, DENTAL_VISIT_IDENTIFIER_SYSTEM);
    const visitIdentifiers = await listVisitIdentifiers();
    await createUpdateSubscription();

    await expect(
      deleteReplacedRecords({
        bundle: eleanorBundle,
        guard: await guard(),
        medplumClient,
      }),
    ).rejects.toThrow(
      `2 Appointment records match Appointment?identifier=${DENTAL_VISIT_IDENTIFIER_SYSTEM}|${DENTAL_VISIT_IDENTIFIER}, so none of this patient's records was deleted.`,
    );
    expect(await listVisitIdentifiers()).toEqual(visitIdentifiers);
  });
});

describe("assertNoSubscriptionNotified", () => {
  it("should not wait when no subscription is watched", async () => {
    const wait = vi.fn().mockResolvedValue(undefined);

    await assertNoSubscriptionNotified({
      bundles,
      guard: await guard(),
      medplumClient,
      wait,
    });

    expect(wait).not.toHaveBeenCalled();
  });

  it("should wait for late deliveries, then pass when the subscription was notified only of a record the load did not write, such as in a retry of an earlier delivery", async () => {
    const subscription = await createUpdateSubscription();
    const subscriptionGuard = await guard();
    const otherVisit = await createVisit(OTHER_VISIT_IDENTIFIER);
    await medplumClient.executeBatch(eleanorBundle);
    await recordDelivery(subscription, otherVisit);
    const wait = vi.fn().mockResolvedValue(undefined);

    await assertNoSubscriptionNotified({
      bundles,
      guard: subscriptionGuard,
      medplumClient,
      wait,
    });

    expect(wait).toHaveBeenCalledExactlyOnceWith(DELIVERY_WAIT_IN_MILLISECONDS);
  });

  it("should pass without looking for deliveries when no record the load wrote is left to look them up by", async () => {
    await createUpdateSubscription();
    const subscriptionGuard = await guard();
    const searchOne = vi.spyOn(medplumClient, "searchOne");

    await assertNoSubscriptionNotified({
      bundles,
      guard: subscriptionGuard,
      medplumClient,
      wait: vi.fn().mockResolvedValue(undefined),
    });

    expect(searchOne).not.toHaveBeenCalled();
  });

  it.each([
    ["an account's patient", eleanorBundle],
    ["a dependent", dependentBundle.bundle],
  ])(
    "should fail when a watched subscription was notified of a visit the load wrote for %s",
    async (_patient, loadedBundle) => {
      const subscription = await createUpdateSubscription();
      const subscriptionGuard = await guard();
      await medplumClient.executeBatch(loadedBundle);
      const [writtenVisit] = await listVisits();
      const delivery = await recordDelivery(subscription, writtenVisit);

      await expect(
        assertNoSubscriptionNotified({
          bundles,
          guard: subscriptionGuard,
          medplumClient,
          wait: vi.fn().mockResolvedValue(undefined),
        }),
      ).rejects.toThrow(
        `${getReferenceString(subscription)} was notified of a record the example data loaded, in ${getReferenceString(delivery)}.`,
      );
    },
  );
});
