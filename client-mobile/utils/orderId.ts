export const formatOrderId = (
    orderId: string | null | undefined,
    displayId?: string | null,
): string => {
    if (displayId) return displayId.startsWith("#") ? displayId : `#${displayId}`;
    if (!orderId) return "—";
    return `#${String(orderId).slice(-6).toUpperCase()}`;
};
