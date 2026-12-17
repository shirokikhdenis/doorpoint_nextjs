export type HardwareKitPart = {
  id: number;
  sku?: string;
  slug?: string | null;
  name: string;
  price: number;
  image: string;
};

export type HardwareKitQuoteLine = {
  role: string;
  label: string;
  quantity: number;
  part: HardwareKitPart | null;
  missing: boolean;
  sum: number;
};

export type HardwareKitQuote = {
  doorCount: number;
  fixatorCount: number;
  lines: HardwareKitQuoteLine[];
  canAdd: boolean;
  total: number;
};

export function buildHardwareKitQuote(input: {
  doorCount: number;
  fixatorCount: number;
  hingeType: "butterfly" | "hidden" | string;
  butterflyHingesPerDoor: number;
  hiddenHingesPerDoor: number;
  handle: HardwareKitPart | null;
  magneticLatch: HardwareKitPart | null;
  fixator: HardwareKitPart | null;
  butterflyHinge: HardwareKitPart | null;
  hiddenHinge: HardwareKitPart | null;
}): HardwareKitQuote;
