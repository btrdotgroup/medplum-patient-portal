import type { KeyboardEvent } from "react";

const findTabIdentifier = (uid: string, index: number) =>
  `tabs-${uid}-tab-${index}`;

const useTabListEnds = (
  uid: string,
  tabCount: number,
  chooseTab: (index: number) => void,
) => {
  const jumpToEnd = (event: KeyboardEvent) => {
    const index = { Home: 0, End: tabCount - 1 }[event.key];
    if (index === undefined) {
      return;
    }
    event.preventDefault();
    chooseTab(index);
    document.getElementById(findTabIdentifier(uid, index))?.focus();
  };

  return { jumpToEnd };
};

export default useTabListEnds;
