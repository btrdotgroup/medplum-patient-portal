import { useContext, type Key } from "react";
import {
  UNSAFE_DataRouterContext as DataRouterContext,
  useLocation,
  useNavigate,
  useSearchParams,
} from "react-router";

import { ROUTE_SEARCH_PARAMETER } from "../constants/routes";
import type { Nullable } from "../types";
import useRecordAddress from "./record-address.hook";

type RouteSearchParameter =
  (typeof ROUTE_SEARCH_PARAMETER)[keyof typeof ROUTE_SEARCH_PARAMETER];

interface RecordListAddressSource<TabKey extends string> {
  defaultTabKey: TabKey;
  recordParameter: RouteSearchParameter;
  tabKeys: readonly TabKey[];
}

const useShownAddress = () => {
  const dataRouter = useContext(DataRouterContext);
  const { pathname, search } = useLocation();
  return {
    isShownAddressCurrent: () => {
      const currentLocation = dataRouter?.router.state.location;
      return (
        currentLocation?.pathname === pathname &&
        currentLocation.search === search
      );
    },
  };
};

const useRecordListAddress = <TabKey extends string>({
  defaultTabKey,
  recordParameter,
  tabKeys,
}: RecordListAddressSource<TabKey>) => {
  const { hash } = useLocation();
  const navigate = useNavigate();
  const [searchParameters] = useSearchParams();
  const { entryState } = useRecordAddress();
  const { isShownAddressCurrent } = useShownAddress();
  const requestedTabKey = searchParameters.get(ROUTE_SEARCH_PARAMETER.TAB);
  const activeTabKey =
    tabKeys.find((tabKey) => tabKey === requestedTabKey) ?? defaultTabKey;

  const changeAddress = (change: Record<string, Nullable<string>>) => {
    const search = new URLSearchParams(searchParameters);
    for (const [name, value] of Object.entries(change)) {
      if (value === null) {
        search.delete(name);
      } else {
        search.set(name, value);
      }
    }
    void navigate(
      { hash, search: search.toString() },
      { replace: true, state: entryState },
    );
  };
  const closeRecord = () => changeAddress({ [recordParameter]: null });

  return {
    activeTabKey,
    closeRecord,
    forgetRecord: () => {
      if (isShownAddressCurrent()) {
        closeRecord();
      }
    },
    openRecord: (identifier: string) =>
      changeAddress({ [recordParameter]: identifier }),
    openTab: (tabKey: Key) =>
      changeAddress({
        [recordParameter]: null,
        [ROUTE_SEARCH_PARAMETER.TAB]: String(tabKey),
      }),
    openedRecordIdentifier: searchParameters.get(recordParameter),
  };
};

export default useRecordListAddress;
