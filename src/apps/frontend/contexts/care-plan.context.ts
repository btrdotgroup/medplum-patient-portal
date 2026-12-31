import type { WithId } from "@medplum/core";
import type { CarePlan } from "@medplum/fhirtypes";
import { createContext, useContext, useMemo } from "react";

import useReader from "../hooks/reader.hook";
import type {
  AsynchronousResultState,
  CarePlanSearch,
  ListCarePlanPreviewParameters,
  Nullable,
} from "../types";

type CarePlanContextType = {
  activeCarePlanCountState: AsynchronousResultState<number>;
  carePlanPreviewState: AsynchronousResultState<WithId<CarePlan>[]>;
  countActiveCarePlans: (patientReference: string) => Promise<Nullable<number>>;
  listCarePlanPreview: (
    parameters: ListCarePlanPreviewParameters,
  ) => Promise<Nullable<WithId<CarePlan>[]>>;
};

type CarePlanListContextType = {
  currentCarePlans: CarePlanSearch;
  pastCarePlans: CarePlanSearch;
};

export const CarePlanContext =
  createContext<Nullable<CarePlanContextType>>(null);

export const useCarePlanContext = () => {
  const carePlanContext = useContext(CarePlanContext);
  if (!carePlanContext) {
    throw new Error("useCarePlanContext must be used inside CarePlanProvider");
  }
  const {
    activeCarePlanCountState,
    carePlanPreviewState,
    countActiveCarePlans,
    listCarePlanPreview,
  } = carePlanContext;
  const activeCarePlanCountReader = useReader(activeCarePlanCountState);
  const carePlanPreviewReader = useReader(carePlanPreviewState);
  return useMemo(
    () => ({
      activeCarePlanCount: activeCarePlanCountReader.result,
      activeCarePlanCountError: activeCarePlanCountReader.error,
      carePlanPreview: carePlanPreviewReader.result,
      carePlanPreviewError: carePlanPreviewReader.error,
      countActiveCarePlans,
      hasActiveCarePlanCountAnswer: activeCarePlanCountReader.hasAnswer,
      hasCarePlanPreviewAnswer: carePlanPreviewReader.hasAnswer,
      isActiveCarePlanCountLoading: activeCarePlanCountReader.isLoading,
      isActiveCarePlanCountRequesting: activeCarePlanCountReader.isRequesting,
      isCarePlanPreviewLoading: carePlanPreviewReader.isLoading,
      listCarePlanPreview,
    }),
    [
      activeCarePlanCountReader.error,
      activeCarePlanCountReader.hasAnswer,
      activeCarePlanCountReader.isLoading,
      activeCarePlanCountReader.isRequesting,
      activeCarePlanCountReader.result,
      carePlanPreviewReader.error,
      carePlanPreviewReader.hasAnswer,
      carePlanPreviewReader.isLoading,
      carePlanPreviewReader.result,
      countActiveCarePlans,
      listCarePlanPreview,
    ],
  );
};

export const CarePlanListContext =
  createContext<Nullable<CarePlanListContextType>>(null);

export const useCarePlanListContext = (): CarePlanListContextType => {
  const carePlanListContext = useContext(CarePlanListContext);
  if (!carePlanListContext) {
    throw new Error(
      "useCarePlanListContext must be used inside CarePlanListProvider",
    );
  }
  return carePlanListContext;
};
