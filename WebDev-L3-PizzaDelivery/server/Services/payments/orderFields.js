export function getProviderOrderId(order) {
  return order?.providerOrderId || order?.razorpayOrderId || null;
}

export function getProviderPaymentId(order) {
  return order?.providerPaymentId || order?.razorpayPaymentId || null;
}

export function getProviderRefundId(order) {
  return order?.providerRefundId || order?.razorpayRefundId || null;
}

export function setProviderIdFields(providerName, kind, value) {
  const patch = { [`provider${kind}Id`]: value };

  if (providerName === 'razorpay') {
    patch[`razorpay${kind}Id`] = value;
  }

  return patch;
}

export function getStoredProviderOrderFilter(order) {
  if (order?.providerOrderId) {
    return { providerOrderId: order.providerOrderId };
  }
  return { razorpayOrderId: order?.razorpayOrderId ?? null };
}
