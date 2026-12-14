import type { KeyboardEvent } from "react";

const findTabIdentifier = (tabsIdentifier: string, index: number) =>
  `tabs-${tabsIdentifier}-tab-${index}`;

const useTabListEnds = (
  tabsIdentifier: string,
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
    document.getElementById(findTabIdentifier(tabsIdentifier, index))?.focus();
  };

  return { jumpToEnd };
};

export default useTabListEnds;
