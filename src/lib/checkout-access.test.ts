import { describe, expect, it, vi } from "vitest";
vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));
import { checkoutAccess, checkoutErrorMessage } from "./checkout-access";

describe("checkout access", () => {
  const today = new Date("2026-12-10T12:00:00Z");
  it("routes a 17-year-old to the responsible adult without direct checkout", () => {
    expect(checkoutAccess("2008-12-11", today)).toBe("guardian");
  });
  it("allows direct checkout on the eighteenth birthday", () => {
    expect(checkoutAccess("2008-12-10", today)).toBe("direct");
  });
  it("does not treat a missing or invalid birth date as adult", () => {
    for (const date of [null, "invalid", "2026-02-30", "2027-01-01", "2020-01-01"]) {
      expect(checkoutAccess(date, today)).toBe("invalid");
    }
  });
  it("shows the server explanation rather than the generic HTTP failure", async () => {
    const error = { context: new Response(JSON.stringify({ error: "A contratação de planos pagos deve ser realizada por um responsável adulto" }), { status: 403 }) };
    expect(await checkoutErrorMessage(error)).toBe("A contratação de planos pagos deve ser realizada por um responsável adulto");
  });
});
