/**
 * Common measuring units for items. Quantity in stock and on invoices is always expressed in the item's unit.
 * - Solid/weight: kg, g, tonne
 * - Liquid: litre, ml, gallon
 * - Pieces: nos, pcs, box, dozen, metre, sq metre, etc.
 */
export const COMMON_MEASURING_UNITS = [
  "nos",
  "pcs",
  "kg",
  "g",
  "litre",
  "ml",
  "metre",
  "sq metre",
  "box",
  "dozen",
  "tonne",
  "gallon",
] as const;

export type CommonMeasuringUnit = (typeof COMMON_MEASURING_UNITS)[number];

/** Default unit when not specified (pieces). */
export const DEFAULT_ITEM_UNIT = "nos";
