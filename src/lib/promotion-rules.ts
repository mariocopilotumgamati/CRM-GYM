export type PromotionKind = "PERCENT" | "AMOUNT" | "COMBO";

export type PromotionTarget = {
  productId?: string | null;
  planId?: string | null;
  quantity: number;
};

export type PromotionOffer = {
  id: string;
  name: string;
  kind: PromotionKind;
  value: string;
  startsAt: Date | string;
  endsAt: Date | string;
  isActive: boolean;
  items: PromotionTarget[];
};

export type PromotionPurchaseItem = {
  productId?: string;
  planId?: string;
  quantity: number;
  unitPrice: string;
};

export type PromotionQuote = {
  baseTotal: string;
  appliedTotal: string;
  discountAmount: string;
  itemDiscounts: { quantity: number; amount: string }[];
  promotionId?: string;
  promotionName?: string;
};

function toCents(value: string): bigint {
  if (!/^\d{1,10}(\.\d{1,2})?$/.test(value)) throw new RangeError("Importe inválido.");
  const [whole, fraction = ""] = value.split(".");
  return BigInt(whole) * 100n + BigInt(fraction.padEnd(2, "0"));
}

function fromCents(value: bigint): string {
  return `${value / 100n}.${String(value % 100n).padStart(2, "0")}`;
}

function matchesTarget(item: PromotionPurchaseItem, target: PromotionTarget) {
  return target.productId ? item.productId === target.productId : !!target.planId && item.planId === target.planId;
}

export function isPromotionCurrent(promotion: PromotionOffer, at = new Date()) {
  const startsAt = new Date(promotion.startsAt).getTime();
  const endsAt = new Date(promotion.endsAt).getTime();
  return (
    promotion.isActive &&
    Number.isFinite(startsAt) &&
    Number.isFinite(endsAt) &&
    startsAt <= at.getTime() &&
    at.getTime() <= endsAt
  );
}

function promotionDiscount(
  promotion: PromotionOffer,
  items: PromotionPurchaseItem[],
): { amount: bigint; quantities: number[] } | undefined {
  if (
    !promotion.items.length ||
    promotion.items.some(
      (target) => items.find((item) => matchesTarget(item, target) && item.quantity >= target.quantity) === undefined,
    )
  )
    return undefined;

  const quantities = items.map(() => 0);
  let eligible = 0n;
  for (const target of promotion.items) {
    const index = items.findIndex((candidate) => matchesTarget(candidate, target));
    const item = items[index];
    const quantity = promotion.kind === "COMBO" ? target.quantity : item.quantity;
    quantities[index] = quantity;
    eligible += toCents(item.unitPrice) * BigInt(quantity);
  }
  const value = toCents(promotion.value);
  if (promotion.kind === "PERCENT") {
    const hundredthsOfPercent = value;
    return { amount: (eligible * hundredthsOfPercent + 5000n) / 10000n, quantities };
  }
  if (promotion.kind === "AMOUNT") return { amount: value < eligible ? value : eligible, quantities };
  const fixedPriceDiscount = eligible - value;
  return { amount: fixedPriceDiscount > 0n ? fixedPriceDiscount : 0n, quantities };
}

export function bestPromotionQuote(
  items: PromotionPurchaseItem[],
  promotions: PromotionOffer[],
  at = new Date(),
): PromotionQuote {
  const baseCents = items.reduce((sum, item) => {
    if (!Number.isInteger(item.quantity) || item.quantity < 1) throw new RangeError("Cantidad inválida.");
    return sum + toCents(item.unitPrice) * BigInt(item.quantity);
  }, 0n);
  let best: { promotion: PromotionOffer; discount: bigint; quantities: number[] } | undefined;
  for (const promotion of promotions) {
    if (!isPromotionCurrent(promotion, at)) continue;
    const result = promotionDiscount(promotion, items);
    if (
      result &&
      result.amount > 0n &&
      (!best ||
        result.amount > best.discount ||
        (result.amount === best.discount && promotion.id.localeCompare(best.promotion.id) < 0))
    ) {
      best = { promotion, discount: result.amount, quantities: result.quantities };
    }
  }
  const discount = best?.discount ?? 0n;
  const itemDiscounts = items.map(() => 0n);
  if (best) {
    const eligibleTotal = best.quantities.reduce(
      (sum, quantity, index) => sum + toCents(items[index].unitPrice) * BigInt(quantity),
      0n,
    );
    let allocated = 0n;
    const eligibleLines = best.quantities
      .map((quantity, index) => ({
        index,
        key: items[index].productId ?? items[index].planId ?? String(index),
        base: toCents(items[index].unitPrice) * BigInt(quantity),
      }))
      .filter((line) => line.base > 0n)
      .sort((left, right) => left.key.localeCompare(right.key));
    for (const line of eligibleLines) {
      itemDiscounts[line.index] = (discount * line.base) / eligibleTotal;
      allocated += itemDiscounts[line.index];
    }
    for (let index = 0; allocated < discount; index++, allocated++) {
      itemDiscounts[eligibleLines[index].index] += 1n;
    }
  }
  return {
    baseTotal: fromCents(baseCents),
    appliedTotal: fromCents(baseCents - discount),
    discountAmount: fromCents(discount),
    itemDiscounts: items.map((_item, index) => ({
      quantity: best?.quantities[index] ?? 0,
      amount: fromCents(itemDiscounts[index]),
    })),
    ...(best ? { promotionId: best.promotion.id, promotionName: best.promotion.name } : {}),
  };
}

export function discountedUnitPrices(unitPrice: string, quantity: number, discountAmount: string) {
  if (!Number.isInteger(quantity) || quantity < 1) throw new RangeError("Cantidad inválida.");
  const baseCents = toCents(unitPrice);
  const discountCents = toCents(discountAmount);
  if (discountCents > baseCents * BigInt(quantity)) throw new RangeError("El descuento supera el precio.");
  const perUnit = discountCents / BigInt(quantity);
  const extraCentUnits = Number(discountCents % BigInt(quantity));
  const lowerPrice = fromCents(baseCents - perUnit - (extraCentUnits ? 1n : 0n));
  const regularPrice = fromCents(baseCents - perUnit);
  return [
    ...(extraCentUnits ? [{ quantity: extraCentUnits, unitPrice: lowerPrice }] : []),
    ...(quantity > extraCentUnits ? [{ quantity: quantity - extraCentUnits, unitPrice: regularPrice }] : []),
  ];
}
