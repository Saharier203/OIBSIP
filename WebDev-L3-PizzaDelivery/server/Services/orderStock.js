import mongoose from 'mongoose';
import InventoryItem from '../Models/InventoryItem.js';

export class OrderStockError extends Error {
  constructor(status, message) {
    super(message);
    this.name = 'OrderStockError';
    this.status = status;
  }
}

function createError(makeError, status, message) {
  if (typeof makeError === 'function') {
    return makeError(status, message);
  }
  return new OrderStockError(status, message);
}

export async function restoreIngredientStock(order, session, makeError) {
  const quantities = new Map();

  for (const line of order.items) {
    if (line.itemType !== 'ingredient') {
      continue;
    }
    if (!line.itemId || !mongoose.isValidObjectId(line.itemId)) {
      throw createError(
        makeError,
        409,
        `Cannot cancel order: invalid inventory reference for "${line.name}"`
      );
    }
    if (!Number.isSafeInteger(line.quantity) || line.quantity < 1) {
      throw createError(
        makeError,
        409,
        `Cannot cancel order: invalid ingredient quantity for "${line.name}"`
      );
    }

    const key = line.itemId.toString();
    const existing = quantities.get(key);
    if (existing) {
      existing.quantity += line.quantity;
    } else {
      quantities.set(key, {
        id: line.itemId,
        name: line.name,
        quantity: line.quantity,
      });
    }
  }

  for (const item of quantities.values()) {
    const updated = await InventoryItem.findOneAndUpdate(
      { _id: item.id },
      { $inc: { stock: item.quantity } },
      { returnDocument: 'after', session }
    );

    if (!updated) {
      throw createError(
        makeError,
        409,
        `Cannot cancel order: inventory item "${item.name}" no longer exists`
      );
    }
    if (!Number.isFinite(updated.stock)) {
      throw createError(
        makeError,
        409,
        `Cannot cancel order: inventory item "${item.name}" has invalid stock`
      );
    }
  }
}
