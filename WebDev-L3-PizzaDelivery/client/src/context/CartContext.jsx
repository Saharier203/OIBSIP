import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

const CartContext = createContext(null);

const STORAGE_KEY = 'pizza_cart_v1';
const MAX_QUANTITY = 100;

export function cartKey(itemType, itemId) {
  return `${itemType}:${itemId}`;
}

function clampQuantity(value) {
  const number = Number(value);
  if (!Number.isSafeInteger(number) || number < 1) {
    return 1;
  }
  return Math.min(number, MAX_QUANTITY);
}

function sanitizeItem(raw) {
  if (!raw || typeof raw !== 'object') return null;
  if (!raw.itemId || !['pizza', 'ingredient'].includes(raw.itemType)) return null;

  const quantity = clampQuantity(raw.quantity);
  return {
    key: cartKey(raw.itemType, raw.itemId),
    itemType: raw.itemType,
    itemId: String(raw.itemId),
    name: String(raw.name || ''),
    price: Number.isFinite(Number(raw.price)) ? Number(raw.price) : 0,
    category: raw.category || '',
    stockUnit: raw.stockUnit || '',
    stock: Number.isFinite(Number(raw.stock)) ? Number(raw.stock) : null,
    quantity,
  };
}

function loadCart() {
  try {
    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
    if (!Array.isArray(stored)) return [];
    return stored.map(sanitizeItem).filter(Boolean);
  } catch {
    return [];
  }
}

export const CartProvider = ({ children }) => {
  const [items, setItems] = useState(loadCart);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
    } catch {
      // Ignore storage failures (private mode / quota).
    }
  }, [items]);

  const addItem = useCallback((item, quantity = 1) => {
    if (!item || !item.itemId) return;

    const key = cartKey(item.itemType, item.itemId);
    const maxStock =
      item.itemType === 'ingredient' && Number.isFinite(Number(item.stock))
        ? Math.max(0, Math.floor(Number(item.stock)))
        : MAX_QUANTITY;

    setItems((prev) => {
      const existing = prev.find((line) => line.key === key);
      const requested = clampQuantity(quantity);
      const limit = Math.max(1, Math.min(maxStock, MAX_QUANTITY));

      if (existing) {
        const nextQuantity = Math.min(existing.quantity + requested, limit);
        return prev.map((line) =>
          line.key === key ? { ...line, quantity: nextQuantity } : line
        );
      }

      if (maxStock < 1) return prev;

      return [
        ...prev,
        {
          key,
          itemType: item.itemType,
          itemId: String(item.itemId),
          name: String(item.name || ''),
          price: Number.isFinite(Number(item.price)) ? Number(item.price) : 0,
          category: item.category || '',
          stockUnit: item.stockUnit || '',
          stock: Number.isFinite(Number(item.stock)) ? Number(item.stock) : null,
          quantity: Math.min(requested, limit),
        },
      ];
    });
  }, []);

  const updateQuantity = useCallback((key, quantity) => {
    setItems((prev) =>
      prev.map((line) => {
        if (line.key !== key) return line;
        const stockLimit =
          line.itemType === 'ingredient' && Number.isFinite(line.stock)
            ? Math.max(1, Math.min(Math.floor(line.stock), MAX_QUANTITY))
            : MAX_QUANTITY;
        return { ...line, quantity: Math.min(clampQuantity(quantity), stockLimit) };
      })
    );
  }, []);

  const removeItem = useCallback((key) => {
    setItems((prev) => prev.filter((line) => line.key !== key));
  }, []);

  const clearCart = useCallback(() => setItems([]), []);

  const subtotal = useMemo(
    () => Math.round(items.reduce((sum, line) => sum + line.price * line.quantity, 0) * 100) / 100,
    [items]
  );

  const count = useMemo(
    () => items.reduce((sum, line) => sum + line.quantity, 0),
    [items]
  );

  const value = {
    items,
    count,
    subtotal,
    addItem,
    updateQuantity,
    removeItem,
    clearCart,
  };

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
};

export const useCart = () => {
  const ctx = useContext(CartContext);
  if (!ctx) {
    throw new Error('useCart must be used within a CartProvider');
  }
  return ctx;
};
