// Current checkout prices; legacy products remain recognized for existing subscriptions.
export const STRIPE_PLANS = {
  essencial: { product_id: "prod_VhWxQX14b6pqfu", price_id: "price_1Ug7toJlzscuia2SJpKHN7Ut" },
  equilibrio: { product_id: "prod_VhX2CmrhqnE24h", price_id: "price_1Ug7yiJlzscuia2S69y5Xl5o" },
  performance: { product_id: "prod_VhX5oEc6WWW0ph", price_id: "price_1Ug81VJlzscuia2ScH04udpS" },
} as const;

export const ALLOWED_PRICES = new Set<string>(Object.values(STRIPE_PLANS).map((plan) => plan.price_id));

export const PLAN_BY_PRODUCT: Record<string, string> = {
  [STRIPE_PLANS.essencial.product_id]: "essencial",
  [STRIPE_PLANS.equilibrio.product_id]: "equilibrio",
  [STRIPE_PLANS.performance.product_id]: "performance",
  prod_UH384VjqiDfjkk: "essencial",
  prod_UH38eWsa8YkfG9: "equilibrio",
  prod_UH39mhR0txjsdp: "performance",
};
