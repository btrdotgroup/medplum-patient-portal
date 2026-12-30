import { SignOutWarning } from "../components";
import { configuration } from "../configuration";
import routes from "../constants/routes";
import {
  ApplicationError,
  ApplicationLayout,
  Appointments,
  BookAppointment,
  CarePlans,
  ForgotPassword,
  HealthProfile,
  HealthRecords,
  Home,
  Medications,
  NotFound,
  PageError,
  PeopleAndAccess,
  RecordChoiceOutlet,
  ResetPassword,
  SignIn,
  SignUp,
  TestResults,
} from "../pages";
import {
  AllergyIntoleranceProvider,
  AppointmentListProvider,
  AppointmentProvider,
  BookingAccessProvider,
  BookingProvider,
  CarePlanListProvider,
  CarePlanProvider,
  CareTeamProvider,
  ConditionProvider,
  DeviceProvider,
  DiagnosticReportProvider,
  FamilyCareProvider,
  FamilyMemberHistoryProvider,
  GoalProvider,
  HealthRecordAccessProvider,
  ImmunizationProvider,
  InactivityProvider,
  MedicationRequestProvider,
  ObservationProvider,
  PasswordResetProvider,
  PatientProvider,
  ProcedureProvider,
  RecordSourceProvider,
  ServiceRequestProvider,
} from "../providers";
import { FreshPageAfterRecaptcha } from "./guards/fresh-page-after-recaptcha";
import { ProtectedRoute } from "./guards/protected-route";
import { PublicRoute } from "./guards/public-route";

const FORGOT_PASSWORD_ROUTES = [
  {
    path: routes.FORGOT_PASSWORD,
    element: (
      <PasswordResetProvider>
        <ForgotPassword />
      </PasswordResetProvider>
    ),
  },
];

const RESET_PASSWORD_ROUTES = [
  {
    path: routes.RESET_PASSWORD,
    element: (
      <PasswordResetProvider>
        <ResetPassword />
      </PasswordResetProvider>
    ),
  },
];

export const routeObjects = [
  {
    element: (
      <InactivityProvider>
        <FreshPageAfterRecaptcha />
        <SignOutWarning />
      </InactivityProvider>
    ),
    errorElement: <ApplicationError />,
    children: [
      {
        errorElement: <ApplicationError />,
        children: [
          {
            element: <PublicRoute />,
            children: [
              { path: routes.SIGN_IN, element: <SignIn /> },
              ...(configuration.isSignUpEnabled
                ? [{ path: routes.SIGN_UP, element: <SignUp /> }]
                : []),
              ...(configuration.isPasswordResetEnabled
                ? FORGOT_PASSWORD_ROUTES
                : []),
            ],
          },
          ...(configuration.isPasswordResetEnabled
            ? RESET_PASSWORD_ROUTES
            : []),
          {
            element: <ProtectedRoute />,
            children: [
              {
                element: (
                  <PatientProvider>
                    <FamilyCareProvider>
                      <BookingAccessProvider>
                        <ApplicationLayout>
                          <CarePlanProvider>
                            <AppointmentProvider>
                              <RecordSourceProvider>
                                <HealthRecordAccessProvider>
                                  <RecordChoiceOutlet />
                                </HealthRecordAccessProvider>
                              </RecordSourceProvider>
                            </AppointmentProvider>
                          </CarePlanProvider>
                        </ApplicationLayout>
                      </BookingAccessProvider>
                    </FamilyCareProvider>
                  </PatientProvider>
                ),
                children: [
                  {
                    errorElement: <PageError />,
                    children: [
                      { path: routes.HOME, element: <Home /> },
                      {
                        path: routes.HEALTH_PROFILE,
                        element: (
                          <MedicationRequestProvider
                            key={routes.HEALTH_PROFILE}
                          >
                            <AllergyIntoleranceProvider>
                              <HealthProfile />
                            </AllergyIntoleranceProvider>
                          </MedicationRequestProvider>
                        ),
                      },
                      {
                        path: routes.MEDICATIONS,
                        element: (
                          <MedicationRequestProvider key={routes.MEDICATIONS}>
                            <Medications />
                          </MedicationRequestProvider>
                        ),
                      },
                      {
                        path: routes.TEST_RESULTS,
                        element: (
                          <DiagnosticReportProvider>
                            <TestResults />
                          </DiagnosticReportProvider>
                        ),
                      },
                      {
                        path: routes.HEALTH_RECORDS,
                        element: (
                          <ConditionProvider>
                            <AllergyIntoleranceProvider>
                              <ProcedureProvider>
                                <ImmunizationProvider>
                                  <ObservationProvider>
                                    <FamilyMemberHistoryProvider>
                                      <DeviceProvider>
                                        <HealthRecords />
                                      </DeviceProvider>
                                    </FamilyMemberHistoryProvider>
                                  </ObservationProvider>
                                </ImmunizationProvider>
                              </ProcedureProvider>
                            </AllergyIntoleranceProvider>
                          </ConditionProvider>
                        ),
                      },
                      {
                        path: routes.APPOINTMENTS,
                        element: (
                          <AppointmentListProvider>
                            <Appointments />
                          </AppointmentListProvider>
                        ),
                      },
                      {
                        path: routes.BOOK_APPOINTMENT,
                        element: (
                          <BookingProvider>
                            <BookAppointment />
                          </BookingProvider>
                        ),
                      },
                      {
                        path: routes.CARE_PLANS,
                        element: (
                          <CarePlanListProvider>
                            <GoalProvider>
                              <ServiceRequestProvider>
                                <CareTeamProvider>
                                  <CarePlans />
                                </CareTeamProvider>
                              </ServiceRequestProvider>
                            </GoalProvider>
                          </CarePlanListProvider>
                        ),
                      },
                      {
                        path: routes.PEOPLE_AND_ACCESS,
                        element: <PeopleAndAccess />,
                      },
                      { path: "*", element: <NotFound /> },
                    ],
                  },
                ],
              },
            ],
          },
        ],
      },
    ],
  },
];
