export type SourceShade = "darkest" | "dark" | "light" | "lightest";

export interface IllustrationSource {
  initials: string;
  name: string;
  shade: SourceShade;
}

export interface FloatingRecord {
  source: IllustrationSource;
  record: string;
  left: number;
  top: number;
}

export interface GatheredRecord {
  source: IllustrationSource;
  record: string;
}

const OAK_DERMATOLOGY: IllustrationSource = {
  initials: "OD",
  name: "Oak Dermatology",
  shade: "darkest",
};

const HARBOR_LABORATORY: IllustrationSource = {
  initials: "HL",
  name: "Harbor Laboratory",
  shade: "dark",
};

const MAPLE_DENTAL: IllustrationSource = {
  initials: "MD",
  name: "Maple Dental",
  shade: "light",
};

const PINE_FAMILY_CLINIC: IllustrationSource = {
  initials: "PF",
  name: "Pine Family Clinic",
  shade: "lightest",
};

export const FLOATING_RECORDS: FloatingRecord[] = [
  {
    source: MAPLE_DENTAL,
    record: "Checkup · Apr 8",
    left: 24,
    top: 230,
  },
  {
    source: OAK_DERMATOLOGY,
    record: "Care plan · Oct 20",
    left: 150,
    top: 48,
  },
  {
    source: HARBOR_LABORATORY,
    record: "Vitamin D · Oct 18",
    left: 373,
    top: 48,
  },
  {
    source: PINE_FAMILY_CLINIC,
    record: "Vaccine · Oct 6",
    left: 499,
    top: 230,
  },
];

export const GATHERED_PATIENT = {
  name: "Eleanor Walsh",
  initials: "EW",
  summary: "One account · 4 sources",
};

export const GATHERED_RECORDS: GatheredRecord[] = [
  { source: OAK_DERMATOLOGY, record: "Eczema care" },
  { source: HARBOR_LABORATORY, record: "Vitamin D" },
  { source: PINE_FAMILY_CLINIC, record: "Influenza vaccine" },
];
