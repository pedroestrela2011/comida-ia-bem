import { describe, expect, it } from "vitest";
import { PLAN_CONFIG } from "../data/plans";
import { ALLOWED_PRICES, PLAN_BY_PRODUCT } from "../../supabase/functions/_shared/billing-plans";

describe("Stripe billing plans", () => {
  it.each([
    ["essencial", "23,90", "price_1Ug7toJlzscuia2SJpKHN7Ut", "prod_VhWxQX14b6pqfu"],
    ["equilibrio", "41,90", "price_1Ug7yiJlzscuia2S69y5Xl5o", "prod_VhX2CmrhqnE24h"],
    ["performance", "83,90", "price_1Ug81VJlzscuia2ScH04udpS", "prod_VhX5oEc6WWW0ph"],
  ] as const)("uses the verified price and product for %s", (plan, amount, price, product) => {
    expect(PLAN_CONFIG[plan].price).toBe(amount);
    expect(PLAN_CONFIG[plan].price_id).toBe(price);
    expect(PLAN_CONFIG[plan].product_id).toBe(product);
    expect(ALLOWED_PRICES.has(price)).toBe(true);
    expect(PLAN_BY_PRODUCT[product]).toBe(plan);
  });
  it("rejects old or arbitrary prices for new checkout sessions", () => {
    expect(ALLOWED_PRICES.size).toBe(3);
    for (const price of ["price_1TIV2IJlzscuia2SQCTSFa5u", "price_1TIV2ZJlzscuia2SjJfXkJHU", "price_1TIV2sJlzscuia2SsODpd2HD", "price_unknown"]) {
      expect(ALLOWED_PRICES.has(price)).toBe(false);
    }
  });
  it("continues recognizing existing subscriptions without accepting unknown products", () => {
    expect(PLAN_BY_PRODUCT.prod_UH384VjqiDfjkk).toBe("essencial");
    expect(PLAN_BY_PRODUCT.prod_UH38eWsa8YkfG9).toBe("equilibrio");
    expect(PLAN_BY_PRODUCT.prod_UH39mhR0txjsdp).toBe("performance");
    expect(PLAN_BY_PRODUCT.prod_unknown).toBeUndefined();
  });
});
