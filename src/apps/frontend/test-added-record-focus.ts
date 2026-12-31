import { screen, waitFor } from "@testing-library/react";
import { expect } from "vitest";

import constant from "./constants";

export const expectFocusOnRecord = (
  tabKey: string,
  recordIndex: number = constant.SEARCH_PAGE_SIZE,
) =>
  waitFor(() => {
    const record = screen.getAllByTestId(`${tabKey}-record`)[recordIndex];
    const title = document.activeElement;
    expect(record).toContainElement(title as HTMLElement);
    expect(title).toHaveAttribute("tabindex", "-1");
    expect(title?.textContent).not.toBe("");
    expect(record.textContent?.startsWith(title?.textContent ?? "")).toBe(true);
  });
