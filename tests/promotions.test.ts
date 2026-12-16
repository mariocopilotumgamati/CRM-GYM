import test from "node:test";
import assert from "node:assert/strict";
import {
  bestPromotionQuote,
  discountedUnitPrices,
  isPromotionCurrent,
  type PromotionOffer,
} from "../src/lib/promotion-rules";

const now = new Date("2026-12-04T12:00:00.000Z");
function offer(overrides: Partial<PromotionOffer> = {}): PromotionOffer {
  return {
    id: "offer-a",
    name: "Oferta",
    kind: "PERCENT",
    value: "10.00",
    startsAt: "2026-12-04T12:00:00.000Z",
    endsAt: "2026-12-04T12:00:00.000Z",
    isActive: true,
    items: [{ productId: "p1", quantity: 1 }],
    ...overrides,
  };
}

test("promotion validity includes both endpoints and rejects inactive or out-of-range offers", () => {
  assert.equal(isPromotionCurrent(offer(), now), true);
  assert.equal(isPromotionCurrent(offer({ isActive: false }), now), false);
  assert.equal(isPromotionCurrent(offer({ startsAt: "2026-12-04T12:00:00.001Z" }), now), false);
  assert.equal(isPromotionCurrent(offer({ endsAt: "2026-12-04T11:59:59.999Z" }), now), false);
});

test("chooses only the highest discount and uses exact cents", () => {
  const result = bestPromotionQuote(
    [{ productId: "p1", quantity: 3, unitPrice: "19.99" }],
    [offer(), offer({ id: "offer-b", kind: "AMOUNT", value: "12.00" })],
    now,
  );
  assert.deepEqual(result, {
    baseTotal: "59.97",
    appliedTotal: "47.97",
    discountAmount: "12.00",
    itemDiscounts: [{ quantity: 3, amount: "12.00" }],
    promotionId: "offer-b",
    promotionName: "Oferta",
  });
});

test("combo applies a fixed price to its required quantities and leaves extras undiscounted", () => {
  const result = bestPromotionQuote(
    [
      { productId: "p1", quantity: 2, unitPrice: "10.00" },
      { productId: "p2", quantity: 1, unitPrice: "7.50" },
    ],
    [
      offer({
        kind: "COMBO",
        value: "12.00",
        items: [
          { productId: "p1", quantity: 1 },
          { productId: "p2", quantity: 1 },
        ],
      }),
    ],
    now,
  );
  assert.equal(result.baseTotal, "27.50");
  assert.equal(result.discountAmount, "5.50");
  assert.equal(result.appliedTotal, "22.00");
  assert.deepEqual(result.itemDiscounts, [
    { quantity: 1, amount: "3.15" },
    { quantity: 1, amount: "2.35" },
  ]);
});

test("offers require all targets and quantities and amount discounts cannot exceed the eligible subtotal", () => {
  const promotion = offer({ kind: "AMOUNT", value: "100.00" });
  assert.equal(
    bestPromotionQuote([{ productId: "other", quantity: 1, unitPrice: "25.00" }], [promotion], now).promotionId,
    undefined,
  );
  assert.equal(
    bestPromotionQuote([{ productId: "p1", quantity: 1, unitPrice: "25.00" }], [promotion], now).appliedTotal,
    "0.00",
  );
});

test("unit prices split by cents so a partial return matches the exact discounted sale total", () => {
  assert.deepEqual(discountedUnitPrices("0.10", 3, "0.01"), [
    { quantity: 1, unitPrice: "0.09" },
    { quantity: 2, unitPrice: "0.10" },
  ]);
});
