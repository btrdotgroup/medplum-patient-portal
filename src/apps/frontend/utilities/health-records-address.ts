import type { Key } from "react";

import routes, {
  ALL_HEALTH_RECORDS_TAB,
  ROUTE_SEARCH_PARAMETER,
  type HealthRecordsKindTab,
} from "../constants/routes";

type HealthRecordsTabKey =
  typeof ALL_HEALTH_RECORDS_TAB.key | HealthRecordsKindTab["key"];

export const buildHealthRecordsTabSearch = (
  tabKey: Key,
  search: URLSearchParams = new URLSearchParams(),
): URLSearchParams => {
  const tabSearch = new URLSearchParams(search);
  tabSearch.set(ROUTE_SEARCH_PARAMETER.TAB, String(tabKey));
  return tabSearch;
};

export const buildHealthRecordsTabPath = (
  tabKey: HealthRecordsTabKey,
): string => `${routes.HEALTH_RECORDS}?${buildHealthRecordsTabSearch(tabKey)}`;

export const readHealthRecordsTabKey = (
  search: URLSearchParams,
  kindTabs: HealthRecordsKindTab[],
): HealthRecordsTabKey => {
  const requestedTabKey = search.get(ROUTE_SEARCH_PARAMETER.TAB);
  return (
    kindTabs.find(({ key }) => key === requestedTabKey)?.key ??
    ALL_HEALTH_RECORDS_TAB.key
  );
};
