import { screen } from "@testing-library/react";

import { ROUTE_SEARCH_PARAMETER } from "./constants/routes";

export const buildRecordListSearch = (
  tabKey: string,
  openedRecord: Record<string, string> = {},
) =>
  `?${new URLSearchParams({ [ROUTE_SEARCH_PARAMETER.TAB]: tabKey, ...openedRecord })}`;

export const readShownAddressSearch = () =>
  screen.getByTestId("shown-address-search").textContent;
