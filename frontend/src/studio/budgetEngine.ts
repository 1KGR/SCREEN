// src/studio/budgetEngine.ts
import type { StripboardScene } from "./stripboardEngine";

export type BudgetCurrency = "INR" | "USD";

export type BudgetDepartment =
  | "CAMERA_LIGHTING"
  | "CAST_CREW"
  | "ART_PROPS_WARDROBE"
  | "LOCATIONS_LOGISTICS"
  | "POST_PRODUCTION";

export interface BudgetLineItem {
  id: string;
  department: BudgetDepartment;
  label: string;
  unit: "days" | "units" | "flat";
  quantity: number;
  rate: number;
}

export const DEPARTMENT_LABELS: Record<BudgetDepartment, string> = {
  CAMERA_LIGHTING: "Camera, Lenses & Lighting Kit",
  CAST_CREW: "Cast & Direction Crew",
  ART_PROPS_WARDROBE: "Art, Props, Wardrobe & SFX",
  LOCATIONS_LOGISTICS: "Locations, Food & Transport",
  POST_PRODUCTION: "Edit, DI Color & Sound Mix",
};

/**
 * Generates realistic starter line items directly from the 1st AD Stripboard.
 * Defaults to practical South Indian indie rates in INR (₹) or USD ($).
 */
export function buildAutoBudgetFromStripboard(
  strips: StripboardScene[],
  currency: BudgetCurrency = "INR"
): BudgetLineItem[] {
  const shootDays = Math.max(1, new Set(strips.map((s) => s.shootDay)).size);
  const uniqueLocations = Math.max(1, new Set(strips.map((s) => s.location)).size);
  const uniqueCast = Math.max(1, new Set(strips.flatMap((s) => s.cast)).size);
  const allTags = strips.flatMap((s) => s.crewTags);
  const propCount = allTags.filter(
    (t) => t.startsWith("PROP:") || t.startsWith("WARDROBE:")
  ).length;
  const stuntOrVehicleCount = allTags.filter(
    (t) => t.startsWith("STUNT:") || t.startsWith("VEHICLE:")
  ).length;

  const isInr = currency === "INR";
  const r = (inr: number, usd: number) => (isInr ? inr : usd);

  const items: BudgetLineItem[] = [
    {
      id: "cam-1",
      department: "CAMERA_LIGHTING",
      label: "Cinema Camera + Prime Lens Package (35/50/85mm)",
      unit: "days",
      quantity: shootDays,
      rate: r(8500, 350),
    },
    {
      id: "cam-2",
      department: "CAMERA_LIGHTING",
      label: "Lighting, Stands, Reflectors & Gen-Set",
      unit: "days",
      quantity: shootDays,
      rate: r(6000, 220),
    },
    {
      id: "crew-1",
      department: "CAST_CREW",
      label: `Principal Cast (${uniqueCast} tagged characters)`,
      unit: "days",
      quantity: shootDays * uniqueCast,
      rate: r(3000, 150),
    },
    {
      id: "crew-2",
      department: "CAST_CREW",
      label: "DoP, Sound Recordist & Assistant Directors",
      unit: "days",
      quantity: shootDays,
      rate: r(12000, 450),
    },
    {
      id: "art-1",
      department: "ART_PROPS_WARDROBE",
      label: `Props & Wardrobe (${Math.max(1, propCount)} tagged items)`,
      unit: "flat",
      quantity: 1,
      rate: r(Math.max(4000, propCount * 1200), Math.max(120, propCount * 35)),
    },
    {
      id: "loc-1",
      department: "LOCATIONS_LOGISTICS",
      label: `Location Permissions (${uniqueLocations} unique locations)`,
      unit: "units",
      quantity: uniqueLocations,
      rate: r(5000, 250),
    },
    {
      id: "loc-2",
      department: "LOCATIONS_LOGISTICS",
      label: "Crew Catering, Tea & Local Transport",
      unit: "days",
      quantity: shootDays,
      rate: r(4500, 160),
    },
    {
      id: "post-1",
      department: "POST_PRODUCTION",
      label: "Offline Edit, DI Color Grading & 5.1/Stereo Mix",
      unit: "flat",
      quantity: 1,
      rate: r(18000, 600),
    },
  ];

  if (stuntOrVehicleCount > 0) {
    items.push({
      id: "art-2",
      department: "ART_PROPS_WARDROBE",
      label: `Stunts / Picture Vehicles (${stuntOrVehicleCount} tagged)`,
      unit: "units",
      quantity: stuntOrVehicleCount,
      rate: r(7500, 300),
    });
  }

  return items;
}

export function formatMoney(amount: number, currency: BudgetCurrency): string {
  return new Intl.NumberFormat(currency === "INR" ? "en-IN" : "en-US", {
    style: "currency",
    currency,
    maximumFractionDigits: 0,
  }).format(amount);
}

export function budgetToCsv(
  items: BudgetLineItem[],
  contingencyPercent: number,
  currency: BudgetCurrency
): string {
  const subtotal = items.reduce((sum, i) => sum + i.quantity * i.rate, 0);
  const contingency = Math.round((subtotal * contingencyPercent) / 100);
  const grandTotal = subtotal + contingency;

  const header = `Department,Line Item,Unit,Qty,Rate (${currency}),Total (${currency})`;
  const rows = items.map(
    (i) =>
      `"${DEPARTMENT_LABELS[i.department]}","${i.label.replace(/"/g, '""')}",${i.unit},${
        i.quantity
      },${i.rate},${i.quantity * i.rate}`
  );
  rows.push(`"Subtotal","",flat,1,${subtotal},${subtotal}`);
  rows.push(`"Contingency (${contingencyPercent}%)","",flat,1,${contingency},${contingency}`);
  rows.push(`"GRAND TOTAL","",flat,1,${grandTotal},${grandTotal}`);

  return [header, ...rows].join("\n");
}
