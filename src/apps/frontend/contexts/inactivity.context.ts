import { createContext, useContext } from "react";

import type { Nullable } from "../types";

type InactivityContextType = {
  isSignOutWarningOpen: boolean;
  staySignedIn: () => void;
};

export const InactivityContext =
  createContext<Nullable<InactivityContextType>>(null);

export const useInactivityContext = (): InactivityContextType => {
  const inactivityContext = useContext(InactivityContext);
  if (!inactivityContext) {
    throw new Error(
      "useInactivityContext must be used inside InactivityProvider",
    );
  }
  return inactivityContext;
};
