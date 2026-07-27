import { ApiError, ErrorCode } from "../../constants/index.js";
import { emailService } from "../../utils/email.js";
import { formatQuantityForDisplay } from "../../utils/format-quantity.js";
import { businessRepository } from "../business/repository.js";
import { itemRepository } from "../inventory/repository.js";
import { alertRepository, ALERT_TYPE_LOW_STOCK } from "./repository.js";

export async function checkLowStockAlert(businessId: number, itemId: number): Promise<void> {
  const item = await itemRepository.getItemByIdAndBusiness(itemId, businessId);
  if (!item || item.type !== "STOCK") {
    await alertRepository.markUnreadLowStockAsReadForItem(businessId, itemId);
    return;
  }

  const thresholdRaw = item.min_stock_threshold;
  if (thresholdRaw == null) {
    await alertRepository.markUnreadLowStockAsReadForItem(businessId, itemId);
    return;
  }

  const threshold = parseFloat(String(thresholdRaw));
  if (Number.isNaN(threshold)) {
    await alertRepository.markUnreadLowStockAsReadForItem(businessId, itemId);
    return;
  }

  const currentStock = await itemRepository.getCurrentStock(itemId, businessId);
  if (currentStock >= threshold) {
    await alertRepository.markUnreadLowStockAsReadForItem(businessId, itemId);
    return;
  }

  const alreadyHas = await alertRepository.hasUnreadLowStockForItem(businessId, itemId);
  if (alreadyHas) return;

  const qtyStr = formatQuantityForDisplay(currentStock);
  const minStr = formatQuantityForDisplay(threshold);
  const message = `Low stock: ${item.name} (current: ${qtyStr}, minimum stock: ${minStr})`;
  await alertRepository.create({
    businessId,
    itemId,
    type: ALERT_TYPE_LOW_STOCK,
    message,
  });

  try {
    const ownerInfo = await businessRepository.getOwnerEmailAndBusinessName(businessId);
    if (ownerInfo?.ownerEmail) {
      await emailService.sendLowStockAlertEmail({
        email: ownerInfo.ownerEmail,
        itemName: item.name,
        currentStock: qtyStr,
        minimumStock: minStr,
        businessName: ownerInfo.businessName,
      });
    }
  } catch (err) {
    console.error("[checkLowStockAlert] Failed to send owner email:", err);
  }
}

/** Clears stale unread LOW_STOCK rows left after stock was replenished. */
export async function reconcileLowStockAlerts(businessId: number): Promise<void> {
  const itemIds = await alertRepository.listUnreadLowStockItemIds(businessId);
  if (itemIds.length === 0) return;
  await Promise.all(itemIds.map((itemId) => checkLowStockAlert(businessId, itemId)));
}

export class AlertService {
  async listAlerts(businessId: number, unreadOnly?: boolean) {
    await reconcileLowStockAlerts(businessId);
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
