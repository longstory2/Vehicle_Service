import Order from "../models/order.js";

export const TECHNICIAN_OFFER_TIMEOUT_MS = 60_000;

export const expireTimedOutCustomerSelectedOffers = async (
  orderId = null,
  now = new Date(),
) => {
  const query = {
    status: "PENDING",
    customerSelectedTechnician: true,
    offers: {
      $elemMatch: {
        response: "PENDING",
        offeredAt: { $lte: new Date(now.getTime() - TECHNICIAN_OFFER_TIMEOUT_MS) },
      },
    },
  };
  if (orderId) query._id = orderId;

  const result = await Order.updateMany(
    query,
    { $set: { "offers.$[offer].response": "EXPIRED" } },
    {
      arrayFilters: [
        {
          "offer.response": "PENDING",
          "offer.offeredAt": {
            $lte: new Date(now.getTime() - TECHNICIAN_OFFER_TIMEOUT_MS),
          },
        },
      ],
    },
  );

  return result.modifiedCount;
};
