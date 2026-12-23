import { lazy } from "react";

import ApplicationError from "./application-error/application-error.page";
import ApplicationLayout from "./application-layout/application-layout";
import RecordChoiceOutlet from "./application-layout/record-choice-outlet";
import Appointments from "./appointments/appointments.page";
import BookAppointment from "./book-appointment/book-appointment.page";
import CarePlans from "./care-plans/care-plans.page";
import ForgotPassword from "./forgot-password/forgot-password.page";
import HealthProfile from "./health-profile/health-profile.page";
import HealthRecords from "./health-records/health-records.page";
import Home from "./home/home.page";
import Medications from "./medications/medications.page";
import NotFound from "./not-found/not-found.page";
import PageError from "./page-error/page-error.page";
import PeopleAndAccess from "./people-and-access/people-and-access.page";
import ResetPassword from "./reset-password/reset-password.page";
import SessionLoading from "./session-loading/session-loading.page";
import SignIn from "./sign-in/sign-in.page";
import SignUp from "./sign-up/sign-up.page";
import TestResults from "./test-results/test-results.page";

const Landing = lazy(() => import("./landing/landing.page"));

export {
  ApplicationError,
  ApplicationLayout,
  Appointments,
  BookAppointment,
  CarePlans,
  ForgotPassword,
  HealthProfile,
  HealthRecords,
  Home,
  Landing,
  Medications,
  NotFound,
  PageError,
  PeopleAndAccess,
  RecordChoiceOutlet,
  ResetPassword,
  SessionLoading,
  SignIn,
  SignUp,
  TestResults,
};
