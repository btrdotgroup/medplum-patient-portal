import { createContext, useContext } from "react";

import type { FamilyMemberHistorySearch, Nullable } from "../types";

type FamilyMemberHistoryContextType = {
  familyMemberHistories: FamilyMemberHistorySearch;
};

export const FamilyMemberHistoryContext =
  createContext<Nullable<FamilyMemberHistoryContextType>>(null);

export const useFamilyMemberHistoryContext =
  (): FamilyMemberHistoryContextType => {
    const familyMemberHistoryContext = useContext(FamilyMemberHistoryContext);
    if (!familyMemberHistoryContext) {
      throw new Error(
        "useFamilyMemberHistoryContext must be used inside FamilyMemberHistoryProvider",
      );
    }
    return familyMemberHistoryContext;
  };
