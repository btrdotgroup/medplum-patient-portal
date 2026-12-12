import { createDarkTheme, createLightTheme, LightTheme } from "baseui";

const SANS_SERIF =
  '"Inter", system-ui, "Helvetica Neue", Helvetica, Arial, sans-serif';
const MONOSPACE =
  '"JetBrains Mono", ui-monospace, "SFMono-Regular", Menlo, Consolas, monospace';

const font = (
  fontSize: string,
  fontWeight: number,
  lineHeight: number | string,
  fontFamily: string = SANS_SERIF,
) => ({ fontFamily, fontSize, fontWeight, lineHeight });

const BASE_WEB_TYPOGRAPHY_IN_THE_DESIGN_FONTS = Object.fromEntries(
  Object.entries(LightTheme.typography).map(([name, typeface]) => [
    name,
    {
      ...typeface,
      fontFamily: name.startsWith("Mono") ? MONOSPACE : SANS_SERIF,
    },
  ]),
);

const DESIGN_TYPOGRAPHY = {
  landingBody: font("16px", 400, 1.6),
  landingDisplay: font("clamp(40px, 5.6vw, 76px)", 700, 1.02),
  landingSectionHeading: font("clamp(28px, 3.4vw, 40px)", 700, 1.12),
  landingLede: font("20px", 400, 1.5),
  landingLedeSmall: font("18px", 400, 1.5),
  landingSubheading: font("18px", 400, 1.6),
  landingBrand: font("18px", 700, 1.6),
  landingBrandSmall: font("16px", 700, 1.6),
  landingNavigation: font("15px", 500, 1.6),
  landingLabel: font("14px", 600, 1.6),
  landingSmall: font("14px", 400, 1.6),
  landingSmaller: font("13px", 400, 1.6),
  landingSmallerStrong: font("13px", 600, 1.6),
  landingStageLine: font("17px", 400, 1.6),
  landingStageLineName: font("17px", 600, 1.6),
  landingFrameTitle: font("13px", 600, 1.6),
  landingFrameNote: font("12px", 400, 1.6),
  landingCaption: font("12px", 600, 1.6),
  landingDrawingStrong: font("14px", 600, 1.6),
  landingDrawingRegular: font("14px", 400, 1.6),
  landingDrawingText: font("13.5px", 400, 1.6),
  landingDrawingTextStrong: font("13.5px", 600, 1.6),
  landingDrawingSmall: font("12.5px", 400, 1.6),
  landingDrawingTitle: font("20px", 700, 1.2),
  landingDrawingTime: font("15px", 600, 1.6),
  landingDrawingNumber: font("34px", 700, 1.05),
  landingDrawingNumberSmall: font("20px", 700, 1.3),
  landingDrawingValue: font("30px", 700, 1.1),
  landingDrawingUnit: font("14px", 500, 1.1),
  landingDrawingRow: font("14px", 600, 1.6),
  landingDrawingRowSmall: font("13px", 600, 1.2),
  landingBadge: font("12px", 600, 1.25),
  landingPatientHeading: font("26px", 600, 1.3),
  landingPatientName: font("16px", 600, 1.35),
  landingPatientJourney: font("13px", 400, 1.35),
  landingPatientRecord: font("15px", 400, 1.6),
  landingStepNumber: font("16px", 700, 1.6),
  landingArchitectureTitle: font("17px", 700, 1.6),
  landingMonoStep: font("14px", 500, 1.4, MONOSPACE),
  landingMonoEmail: font("12px", 500, 1.4, MONOSPACE),
} as const;

const DESIGN_COLORS = {
  contentSecondary: "#545454",
  contentNegative: "#AB1300",
  backgroundSecondary: "#F6F6F6",
  backgroundTertiary: "#EEEEEE",
  borderOpaque: "#E2E2E2",
  buttonPrimaryHover: "#333333",
  buttonSecondaryFill: "#EEEEEE",
  buttonSecondaryHover: "#E2E2E2",
  landingGray300: "#CBCBCB",
  landingDarkSurface: "#1F1F1F",
  landingDarkBorder: "#333333",
  landingSourceShade0: "#000000",
  landingSourceShade1: "#3A3A3A",
  landingSourceShade2: "#A6A6A6",
  landingSourceShade3: "#6B6B6B",
  landingSourceShade4: "#D4D4D4",
  landingSourceShade5: "#FFFFFF",
} as const;

const DESIGN_DARK_COLORS = {
  backgroundPrimary: "#000000",
  backgroundInversePrimary: "#FFFFFF",
  contentInversePrimary: "#000000",
  contentSecondary: "#CBCBCB",
  backgroundSecondary: "#1F1F1F",
  borderOpaque: "#333333",
  buttonSecondaryFill: "#1F1F1F",
  buttonSecondaryHover: "#333333",
} as const;

const DESIGN_SIZES = {
  landingPageContent: "1136px",
  landingGutter: "32px",
  landingGutterTablet: "20px",
  landingSection: "112px",
  landingSectionTablet: "80px",
  landingHeaderHeight: "64px",
  landingHeroTop: "72px",
  landingHeroBottom: "88px",
  landingHeroTopTablet: "48px",
  landingHeroBottomTablet: "64px",
  landingHeroFigure: "640px",
  landingDisplayWidth: "10ch",
  landingLedeWidth: "28ch",
  landingCaptionWidth: "52ch",
  landingStageLineWidth: "60ch",
  landingRecordWidth: "44ch",
  landingTourTabs: "226px",
  landingFrameMinimum: "360px",
  landingPickerList: "400px",
  landingNetwork: "300px",
  landingArchitecture: "900px",
  landingDot: "10px",
  landingAvatar: "52px",
  landingAvatarRow: "44px",
  landingAvatarTab: "36px",
  landingSpace2: "2px",
  landingSpace4: "4px",
  landingSpace6: "6px",
  landingSpace8: "8px",
  landingSpace10: "10px",
  landingSpace12: "12px",
  landingSpace14: "14px",
  landingSpace16: "16px",
  landingSpace18: "18px",
  landingSpace20: "20px",
  landingSpace22: "22px",
  landingSpace24: "24px",
  landingSpace28: "28px",
  landingSpace32: "32px",
  landingSpace40: "40px",
  landingSpace48: "48px",
  landingSpace56: "56px",
  landingSpace96: "96px",
} as const;

export const TOUR_STEP_MILLISECONDS = 4200;
export const TOUR_PROGRESS_TICK_MILLISECONDS = 100;

const DESIGN_THEME = {
  breakpoints: { small: 641, medium: 961, large: 1081 },
  sizing: DESIGN_SIZES,
  typography: {
    ...BASE_WEB_TYPOGRAPHY_IN_THE_DESIGN_FONTS,
    ...DESIGN_TYPOGRAPHY,
  },
  borders: {
    buttonBorderRadius: "8px",
    radius200: "8px",
    radius300: "8px",
    radius400: "12px",
    surfaceBorderRadius: "16px",
  },
};

export const landingTheme = createLightTheme({
  ...DESIGN_THEME,
  colors: DESIGN_COLORS,
});

export const landingDarkTheme = createDarkTheme({
  ...DESIGN_THEME,
  colors: DESIGN_DARK_COLORS,
});

export const landingDarkSurfaceTheme = createDarkTheme({
  ...DESIGN_THEME,
  colors: {
    ...DESIGN_DARK_COLORS,
    backgroundPrimary: DESIGN_DARK_COLORS.backgroundSecondary,
  },
});

export const SOURCE_SHADES = [
  "landingSourceShade0",
  "landingSourceShade1",
  "landingSourceShade2",
  "landingSourceShade3",
  "landingSourceShade4",
  "landingSourceShade5",
] as const satisfies (keyof typeof DESIGN_COLORS)[];
