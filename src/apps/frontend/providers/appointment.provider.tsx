import { useMedplumContext } from "@medplum/react-hooks";
import {
  useCallback,
  useMemo,
  useState,
  type FC,
  type PropsWithChildren,
} from "react";

import { AppointmentContext, AppointmentListContext } from "../contexts";
import { useAsynchronousResult, useRecordSearch } from "../hooks";
import { AppointmentService } from "../services";
import type {
  AppointmentPage,
  AppointmentSearch,
  ListRecordsParameters,
} from "../types";

export const AppointmentProvider: FC<PropsWithChildren> = ({ children }) => {
  const { medplum } = useMedplumContext();
  const appointmentService = useMemo(
    () => new AppointmentService(medplum),
    [medplum],
  );

  const { error, hasAnswer, isRequesting, load, requestNumber, result } =
    useAsynchronousResult(appointmentService.getNextAppointment);

  const value = useMemo(
    () => ({
      getNextAppointment: load,
      nextAppointmentState: {
        error,
        hasAnswer,
        isRequesting,
        requestNumber,
        result,
      },
    }),
    [error, hasAnswer, isRequesting, load, requestNumber, result],
  );

  return (
    <AppointmentContext.Provider value={value}>
      {children}
    </AppointmentContext.Provider>
  );
};

export const AppointmentListProvider: FC<PropsWithChildren> = ({
  children,
}) => {
  const { medplum } = useMedplumContext();
  const appointmentService = useMemo(
    () => new AppointmentService(medplum),
    [medplum],
  );
  const [asOf] = useState(() => new Date().toISOString());
  const listUpcomingAppointments = useCallback(
    (parameters: ListRecordsParameters<AppointmentPage>) =>
      appointmentService.listUpcomingAppointments({ ...parameters, asOf }),
    [appointmentService, asOf],
  );
  const listPastAppointments = useCallback(
    (parameters: ListRecordsParameters<AppointmentPage>) =>
      appointmentService.listPastAppointments({ ...parameters, asOf }),
    [appointmentService, asOf],
  );
  const upcomingAppointments: AppointmentSearch = useRecordSearch(
    listUpcomingAppointments,
  );
  const pastAppointments: AppointmentSearch =
    useRecordSearch(listPastAppointments);

  const value = useMemo(
    () => ({ pastAppointments, upcomingAppointments }),
    [pastAppointments, upcomingAppointments],
  );

  return (
    <AppointmentListContext.Provider value={value}>
      {children}
    </AppointmentListContext.Provider>
  );
};
