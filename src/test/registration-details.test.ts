import { describe, expect, it } from "vitest";
import { registrationDetailsSchema, leadCredentialsSchema } from "@/lib/registration-details";
import { hashLeadToken } from "@/lib/registration-leads.server";

describe("Details-only registration validation", () => {
  const details = { full_name: "Test Registration", whatsapp: "+923001234567", email: "test@example.com", city: "Karachi" };
  it("accepts valid first-step details without payment or screenshot", () => {
    expect(registrationDetailsSchema.safeParse(details).success).toBe(true);
    expect(registrationDetailsSchema.safeParse({ ...details, email: "invalid" }).success).toBe(false);
  });
  it("requires unguessable registration credentials", async () => {
    expect(leadCredentialsSchema.safeParse({ id: "1", token: "1" }).success).toBe(false);
    expect(await hashLeadToken("token-one")).not.toEqual(await hashLeadToken("token-two"));
    expect(await hashLeadToken("token-one")).toMatch(/^[a-f0-9]{64}$/);
  });
});
