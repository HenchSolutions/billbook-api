import { ApiError, ErrorCode } from "../../constants/index.js";
import { itemRepository } from "../inventory/repository.js";
import { alertRepository, ALERT_TYPE_LOW_STOCK } from "./repository.js";

/**
 * Check if item's current stock is below its min_stock_threshold and create an alert if so.
 * Only creates one unread LOW_STOCK alert per item (no duplicate spam).
 */
export async function checkLowStockAlert(businessId: number, itemId: number): Promise<void> {
  const item = await itemRepository.getItemByIdAndBusiness(itemId, businessId);
  if (!item || item.type !== "STOCK") return;

  const thresholdRaw = item.min_stock_threshold;
  if (thresholdRaw == null) return;

  const threshold = parseFloat(String(thresholdRaw));
  if (Number.isNaN(threshold)) return;

  const currentStock = await itemRepository.getCurrentStock(itemId);
  if (currentStock >= threshold) return;

  const alreadyHas = await alertRepository.hasUnreadLowStockForItem(businessId, itemId);
  if (alreadyHas) return;

  const message = `Low stock: ${item.name} (current: ${currentStock.toFixed(2)}, threshold: ${threshold.toFixed(2)})`;
  await alertRepository.create({
    businessId,
    itemId,
    type: ALERT_TYPE_LOW_STOCK,
    message,
  });
}

export class AlertService {
  async listAlerts(businessId: number, unreadOnly?: boolean) {
    return alertRepository.listByBusiness(businessId, { unreadOnly });
  }

  async markAsRead(alertId: number, businessId: number) {
    const updated = await alertRepository.markAsRead(alertId, businessId);
    if (!updated) {
      throw new ApiError(404, "Alert not found", { code: ErrorCode.NOT_FOUND });
    }
    return updated;
  }
}

export const alertService = new AlertService();
