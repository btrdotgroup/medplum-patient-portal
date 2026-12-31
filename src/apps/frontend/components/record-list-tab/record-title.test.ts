import { describe, expect, it } from "vitest";

import { buildRecordTitleProperties, findRecordTitle } from "./record-title";

const drawTitles = (...recordIdentifiers: string[]) => {
  const recordList = document.createElement("div");
  recordIdentifiers.forEach((recordIdentifier) => {
    const title = document.createElement("h2");
    Object.entries(buildRecordTitleProperties(recordIdentifier)).forEach(
      ([name, value]) => title.setAttribute(name, String(value)),
    );
    title.textContent = `Title of ${recordIdentifier}`;
    recordList.append(title);
  });
  return recordList;
};

describe("findRecordTitle", () => {
  it.each(["first", 'with "quotes" and ] brackets'])(
    "finds the title of the record %s, however the list is drawn",
    (recordIdentifier) => {
      const recordList = drawTitles("another", recordIdentifier);

      expect(findRecordTitle(recordList, recordIdentifier)?.textContent).toBe(
        `Title of ${recordIdentifier}`,
      );
    },
  );

  it("finds nothing, and does not throw, when the list marks no title or is not drawn", () => {
    expect(findRecordTitle(drawTitles(), "first")).toBeNull();
    expect(findRecordTitle(null, "first")).toBeNull();
  });

  it("marks no title that is not one of a list", () => {
    expect(buildRecordTitleProperties()).toEqual({});
  });
});
