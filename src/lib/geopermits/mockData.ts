import { MockContractor, MockParcel } from "./types";

export const MOCK_PARCELS: MockParcel[] = [
  {
    ParcelID: "211-30-0",
    Address: "123 NORTH HATFIELD RD",
    City: "Hatfield",
    State: "MA",
    Zip: "01038",
    OwnerName: "OMASTA GREGORY J",
    OwnerAddress: "123 NORTH HATFIELD RD",
    OwnerCity: "Hatfield",
    OwnerState: "MA",
    OwnerZip: "01038",
    OwnerPhone: "413-555-0142",
    OwnerEmail: "gregory.omasta@example.com",
    Acres: "1.450",
    Zoning: "R-1",
    Map: "211",
    Block: "30",
    Lot: "0",
    BookPage: "14201 / 88",
  },
  {
    ParcelID: "223-67-0",
    Address: "123 ELM ST",
    City: "Hatfield",
    State: "MA",
    Zip: "01038",
    OwnerName: "LEVIN MATTHEW L",
    OwnerAddress: "123 ELM ST",
    OwnerCity: "Hatfield",
    OwnerState: "MA",
    OwnerZip: "01038",
    OwnerPhone: "413-555-0198",
    OwnerEmail: "m.levin@example.com",
    Acres: "0.750",
    Zoning: "C-1",
    Map: "223",
    Block: "67",
    Lot: "0",
    BookPage: "11890 / 214",
  },
  {
    ParcelID: "206-116-0",
    Address: "123 DEPOT RD",
    City: "Hatfield",
    State: "MA",
    Zip: "01038",
    OwnerName: "JAGODZINSKI DAVID",
    OwnerAddress: "123 DEPOT RD",
    OwnerCity: "Hatfield",
    OwnerState: "MA",
    OwnerZip: "01038",
    OwnerPhone: "413-555-0165",
    OwnerEmail: "d.jagodzinski@example.com",
    Acres: "2.120",
    Zoning: "IND",
    Map: "206",
    Block: "116",
    Lot: "0",
    BookPage: "09834 / 12",
  },
  {
    ParcelID: "105-44-2",
    Address: "59 MAIN ST",
    City: "Ludlow",
    State: "MA",
    Zip: "01056",
    OwnerName: "TOWN OF LUDLOW / MUNICIPAL COMPLEX",
    OwnerAddress: "488 CHAPIN ST",
    OwnerCity: "Ludlow",
    OwnerState: "MA",
    OwnerZip: "01056",
    OwnerPhone: "413-583-5600",
    OwnerEmail: "permits@example.gov",
    Acres: "3.400",
    Zoning: "B-1",
    Map: "105",
    Block: "44",
    Lot: "2",
    BookPage: "20112 / 401",
  },
];

export const MOCK_CONTRACTORS: MockContractor[] = [
  {
    id: "ctr-1",
    BUSINESS_NAME: "Pioneer Valley Builders LLC",
    CONTACT_NAME: "Marcus Vance",
    PROF_LIC_NUM: "CS-108492",
    PROF_HIC_NUM: "HIC-194022",
    EMAIL: "mvance@pvbuilders.example.com",
    PHONE: "413-555-0211",
    ADDRESS: "410 Industrial Pkwy",
    CITY: "Northampton",
    STATE: "MA",
    ZIP: "01060",
    TYPES: [
      "Licensed Construction Supervisor (CSL)",
      "General Contractor",
      "Home Improvement Contractor",
    ],
  },
  {
    id: "ctr-2",
    BUSINESS_NAME: "New England Spark & Wire Inc.",
    CONTACT_NAME: "Elena Rostova",
    PROF_LIC_NUM: "EL-44219-M",
    PROF_HIC_NUM: "",
    EMAIL: "elena@nespark.example.com",
    PHONE: "413-555-0349",
    ADDRESS: "88 River Rd",
    CITY: "Springfield",
    STATE: "MA",
    ZIP: "01103",
    TYPES: [
      "Master Electrician",
      "Journeyman Electrician",
      "Electrical Contractor",
    ],
  },
  {
    id: "ctr-3",
    BUSINESS_NAME: "Hampshire Mechanical & Plumbing",
    CONTACT_NAME: "Daniel Mercer",
    PROF_LIC_NUM: "PL-29104",
    PROF_HIC_NUM: "SM-8831",
    EMAIL: "dmercer@hampshiremech.example.com",
    PHONE: "413-555-0782",
    ADDRESS: "19 Mill Valley Rd",
    CITY: "Hadley",
    STATE: "MA",
    ZIP: "01035",
    TYPES: ["Master Plumber", "Gas Fitter", "Sheet Metal", "HVAC / Mechanical"],
  },
];

export const DEFAULT_APPLICANT_PROFILE = {
  APPLICANT_FULL_NAME: "Michael Anderson",
  APPLICANT_FIRST_NAME: "Michael",
  APPLICANT_LAST_NAME: "Anderson",
  APPLICANT_STREET_ADDRESS: "2458 Maple Avenue",
  APPLICANT_CITY: "Austin",
  APPLICANT_STATE: "Texas",
  APPLICANT_ZIP: "78701",
  APPLICANT_PHONE_NUMBER: "555-555-5555",
  APPLICANT_EMAIL_ADDRESS: "michael.anderson@example.com",
  APPLICANT_USERNAME: "michaelanderson",
};

export function createPlaceholderSignatureDataUrl(
  name = "Authorized Signature",
): string {
  const safe = name.replace(/[<>&"']/g, "");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="240" height="60" viewBox="0 0 240 60">
    <rect width="240" height="60" fill="transparent"/>
    <path d="M16,42 C30,18 42,46 56,28 C68,14 74,44 92,30 C110,16 122,40 144,32 C164,24 185,38 220,34" stroke="#1e293b" stroke-width="2.2" fill="none" stroke-linecap="round"/>
    <text x="16" y="55" font-family="Georgia, serif" font-style="italic" font-size="11" fill="#475569">${safe}</text>
  </svg>`;
  if (typeof window !== "undefined" && typeof btoa === "function") {
    return `data:image/svg+xml;base64,${btoa(unescape(encodeURIComponent(svg)))}`;
  }
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}
