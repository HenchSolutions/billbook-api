import { InferSelectModel } from "drizzle-orm";
import { alerts } from "../db/schema/index.js";

type AlertRow = InferSelectModel<typeof alerts>;

export interface AlertResponseDto {
  id: number;
  businessId: number;
  itemId: number | null;
  type: string;
  message: string;
  isRead: boolean;
  createdAt: Date;
}

export function toAlertResponseDto(row: AlertRow): AlertResponseDto {
  return {
    id: row.id,
    businessId: row.business_id,
    itemId: row.item_id,
    type: row.type,
    message: row.message,
    isRead: row.is_read,
    createdAt: row.created_at,
  };
}
