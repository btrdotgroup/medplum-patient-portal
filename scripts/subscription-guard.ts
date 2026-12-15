import {
  formatSearchQuery,
  getReferenceString,
  type MedplumClient,
  Operator,
  parseSearchRequest,
  type SearchRequest,
  type WithId,
} from "@medplum/core";
import type {
  AuditEvent,
  Bundle,
  BundleEntry,
  BundleEntryRequest,
  Resource,
  Subscription,
} from "@medplum/fhirtypes";

import {
  BUNDLE_REQUEST_METHOD,
  REFERENCE_SEGMENT_SEPARATOR,
  RESOURCE_TYPE,
  SEARCH_PARAMETER,
  SEARCH_VALUE_SEPARATOR,
  SUBSCRIPTION_EXTENSION,
  SUBSCRIPTION_INTERACTION,
  SUBSCRIPTION_STATUS,
} from "../src/apps/frontend/constants/fhir.ts";

export interface SubscriptionGuard {
  replacedResourceTypes: ReadonlySet<string>;
  watchedSubscriptions: WatchedSubscription[];
}

export interface GuardSubscriptionsParameters {
  bundles: Bundle[];
  medplumClient: MedplumClient;
  otherWrittenResourceTypes: readonly string[];
}

export interface DeleteReplacedRecordsParameters {
  bundle: Bundle;
  guard: SubscriptionGuard;
  medplumClient: MedplumClient;
}

export interface AssertNoSubscriptionNotifiedParameters {
  bundles: Bundle[];
  guard: SubscriptionGuard;
  medplumClient: MedplumClient;
  wait: (milliseconds: number) => Promise<unknown>;
}

interface WatchedSubscription {
  resourceType: string;
  subscription: WithId<Subscription>;
}

interface ConditionalUpdateEntry extends BundleEntry {
  request: BundleEntryRequest;
  resource: Resource;
}

interface ReplacedEntryMatches {
  matches: WithId<Resource>[];
  resourceType: string;
  url: string;
}

interface WrittenResourceTypes {
  replaceable: ReadonlySet<string>;
  written: ReadonlySet<string>;
}

const DELIVERY_WAIT_IN_MILLISECONDS = 30 * 1000;

const CONDITIONAL_URL_SEPARATOR = "?";

const REFERENCE_PROPERTY = "reference";

const listEntries = (bundles: Bundle[]): BundleEntry[] =>
  bundles.flatMap(({ entry }) => entry ?? []);

const listReferences = (value: unknown): string[] => {
  if (Array.isArray(value)) {
    return value.flatMap(listReferences);
  }
  if (typeof value !== "object" || value === null) {
    return [];
  }
  return Object.entries(value).flatMap(([key, propertyValue]) =>
    key === REFERENCE_PROPERTY && typeof propertyValue === "string"
      ? [propertyValue]
      : listReferences(propertyValue),
  );
};

const readReferencedResourceType = (
  reference: string,
  resourceTypeByFullUrl: ReadonlyMap<string, string>,
): string => {
  const [literalReference] = reference.split(CONDITIONAL_URL_SEPARATOR);
  const [resourceType] = literalReference.split(REFERENCE_SEGMENT_SEPARATOR);
  return resourceTypeByFullUrl.get(reference) ?? resourceType;
};

const listReferencedResourceTypes = (entries: BundleEntry[]): Set<string> => {
  const resourceTypeByFullUrl = new Map(
    entries.flatMap(({ fullUrl, resource }) =>
      fullUrl && resource ? [[fullUrl, resource.resourceType]] : [],
    ),
  );
  return new Set(
    entries
      .flatMap(({ resource }) => listReferences(resource))
      .map((reference) =>
        readReferencedResourceType(reference, resourceTypeByFullUrl),
      ),
  );
};

const isConditionalUpdate = (
  entry: BundleEntry,
): entry is ConditionalUpdateEntry =>
  entry.request?.method === BUNDLE_REQUEST_METHOD.PUT &&
  entry.resource !== undefined &&
  entry.request.url.startsWith(
    `${entry.resource.resourceType}${CONDITIONAL_URL_SEPARATOR}`,
  );

const listWrittenResourceTypes = (bundles: Bundle[]): WrittenResourceTypes => {
  const entries = listEntries(bundles);
  const written = new Set(
    entries.flatMap(({ resource }) =>
      resource ? [resource.resourceType] : [],
    ),
  );
  const referenced = listReferencedResourceTypes(entries);
  const replaceable = new Set(
    [...written].filter(
      (resourceType) =>
        !referenced.has(resourceType) &&
        entries
          .filter(({ resource }) => resource?.resourceType === resourceType)
          .every(isConditionalUpdate),
    ),
  );
  return { replaceable, written };
};

const searchActiveSubscriptions = async (
  medplumClient: MedplumClient,
): Promise<WithId<Subscription>[]> => {
  const searchRequest: SearchRequest<Subscription> = {
    resourceType: RESOURCE_TYPE.SUBSCRIPTION,
    filters: [
      {
        code: SEARCH_PARAMETER.STATUS,
        operator: Operator.EQUALS,
        value: SUBSCRIPTION_STATUS.ACTIVE,
      },
    ],
  };
  const subscriptions: WithId<Subscription>[] = [];
  for await (const page of medplumClient.searchResourcePages(
    searchRequest.resourceType,
    formatSearchQuery(searchRequest),
  )) {
    subscriptions.push(...page);
  }
  return subscriptions;
};

const readSubscribedResourceType = ({
  criteria,
}: Subscription): string | undefined =>
  criteria ? parseSearchRequest(criteria).resourceType : undefined;

const firesOnlyOnUpdate = ({ extension }: Subscription): boolean => {
  const interactions = (extension ?? [])
    .filter(({ url }) => url === SUBSCRIPTION_EXTENSION.SUPPORTED_INTERACTION)
    .map(({ valueCode }) => valueCode);
  return (
    interactions.length > 0 &&
    interactions.every(
      (interaction) => interaction === SUBSCRIPTION_INTERACTION.UPDATE,
    )
  );
};

const searchDeliveryOfRecords = async (
  medplumClient: MedplumClient,
  subscription: WithId<Subscription>,
  records: WithId<Resource>[],
): Promise<WithId<AuditEvent> | undefined> => {
  if (!records.length) {
    return undefined;
  }
  const searchRequest: SearchRequest<AuditEvent> = {
    resourceType: RESOURCE_TYPE.AUDIT_EVENT,
    filters: [
      {
        code: SEARCH_PARAMETER.ENTITY,
        operator: Operator.EQUALS,
        value: getReferenceString(subscription),
      },
      {
        code: SEARCH_PARAMETER.ENTITY,
        operator: Operator.EQUALS,
        value: records
          .map((record) => getReferenceString(record))
          .join(SEARCH_VALUE_SEPARATOR),
      },
    ],
    sortRules: [{ code: SEARCH_PARAMETER.DATE, descending: true }],
    count: 1,
  };
  return medplumClient.searchOne(
    searchRequest.resourceType,
    formatSearchQuery(searchRequest),
  );
};

const searchReplacedEntries = (
  medplumClient: MedplumClient,
  guard: SubscriptionGuard,
  bundle: Bundle,
): Promise<ReplacedEntryMatches[]> =>
  Promise.all(
    listEntries([bundle])
      .filter(isConditionalUpdate)
      .filter(({ resource }) =>
        guard.replacedResourceTypes.has(resource.resourceType),
      )
      .map(async ({ request }) => {
        const searchRequest = parseSearchRequest(request.url);
        return {
          matches: await medplumClient.searchResources(
            searchRequest.resourceType,
            formatSearchQuery(searchRequest),
          ),
          resourceType: searchRequest.resourceType,
          url: request.url,
        };
      }),
  );

const describeUnavoidableNotification = (
  subscription: WithId<Subscription>,
  resourceType: string,
): string =>
  firesOnlyOnUpdate(subscription)
    ? `${getReferenceString(subscription)} is notified when ${resourceType} records are updated, and loading updates ${resourceType} records that it cannot delete and create again`
    : `${getReferenceString(subscription)} is notified when ${resourceType} records are created or deleted, and loading writes ${resourceType} records`;

export const guardSubscriptions = async ({
  bundles,
  medplumClient,
  otherWrittenResourceTypes,
}: GuardSubscriptionsParameters): Promise<SubscriptionGuard> => {
  const { replaceable, written } = listWrittenResourceTypes(bundles);
  const replacedResourceTypes = new Set<string>();
  const watchedSubscriptions: WatchedSubscription[] = [];
  for (const subscription of await searchActiveSubscriptions(medplumClient)) {
    const resourceType = readSubscribedResourceType(subscription);
    const isWritten =
      resourceType !== undefined &&
      (written.has(resourceType) ||
        otherWrittenResourceTypes.includes(resourceType));
    if (!isWritten) {
      continue;
    }
    const canReplace =
      firesOnlyOnUpdate(subscription) &&
      replaceable.has(resourceType) &&
      !otherWrittenResourceTypes.includes(resourceType);
    if (!canReplace) {
      throw new Error(
        `Loading stopped before writing anything: ${describeUnavoidableNotification(subscription, resourceType)}.`,
      );
    }
    replacedResourceTypes.add(resourceType);
    watchedSubscriptions.push({ resourceType, subscription });
  }
  return { replacedResourceTypes, watchedSubscriptions };
};

export const describeSubscriptionGuard = ({
  watchedSubscriptions,
}: SubscriptionGuard): string[] =>
  watchedSubscriptions.map(
    ({ resourceType, subscription }) =>
      `${getReferenceString(subscription)} is notified when ${resourceType} records are updated, so the example ${resourceType} records are deleted and created again instead.`,
  );

export const deleteReplacedRecords = async ({
  bundle,
  guard,
  medplumClient,
}: DeleteReplacedRecordsParameters): Promise<void> => {
  const replacedEntries = await searchReplacedEntries(
    medplumClient,
    guard,
    bundle,
  );
  const duplicatedEntry = replacedEntries.find(
    ({ matches }) => matches.length > 1,
  );
  if (duplicatedEntry) {
    throw new Error(
      `${duplicatedEntry.matches.length} ${duplicatedEntry.resourceType} records match ${duplicatedEntry.url}, so none of this patient's records was deleted.`,
    );
  }
  for (const { matches } of replacedEntries) {
    for (const match of matches) {
      await medplumClient.deleteResource(match.resourceType, match.id);
    }
  }
};

export const assertNoSubscriptionNotified = async ({
  bundles,
  guard,
  medplumClient,
  wait,
}: AssertNoSubscriptionNotifiedParameters): Promise<void> => {
  if (!guard.watchedSubscriptions.length) {
    return;
  }
  await wait(DELIVERY_WAIT_IN_MILLISECONDS);
  const replacedEntries = await Promise.all(
    bundles.map((bundle) =>
      searchReplacedEntries(medplumClient, guard, bundle),
    ),
  );
  const writtenRecords = replacedEntries
    .flat()
    .flatMap(({ matches }) => matches);
  for (const { resourceType, subscription } of guard.watchedSubscriptions) {
    const delivery = await searchDeliveryOfRecords(
      medplumClient,
      subscription,
      writtenRecords.filter((record) => record.resourceType === resourceType),
    );
    if (delivery) {
      throw new Error(
        `${getReferenceString(subscription)} was notified of a record the example data loaded, in ${getReferenceString(delivery)}.`,
      );
    }
  }
};
