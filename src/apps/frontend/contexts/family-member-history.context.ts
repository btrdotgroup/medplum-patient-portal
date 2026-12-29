import { createContext, useContext } from "react";

import type { FamilyMemberHistorySearch, Nullable } from "../types";

type FamilyMemberHistoryAccessContextType = {
  isFamilyHistoryAllowed: boolean;
};

type FamilyMemberHistoryContextType = {
  familyMemberHistories: FamilyMemberHistorySearch;
};

export const FamilyMemberHistoryAccessContext =
  createContext<Nullable<FamilyMemberHistoryAccessContextType>>(null);

export const useFamilyMemberHistoryAccessContext =
  (): FamilyMemberHistoryAccessContextType => {
    const familyMemberHistoryAccessContext = useContext(
      FamilyMemberHistoryAccessContext,
    );
    if (!familyMemberHistoryAccessContext) {
      throw new Error(
        "useFamilyMemberHistoryAccessContext must be used inside FamilyMemberHistoryAccessProvider",
      );
    }
    return familyMemberHistoryAccessContext;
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
