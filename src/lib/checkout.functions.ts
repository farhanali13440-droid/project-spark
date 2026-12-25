import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { registrationDetailsSchema, leadCredentialsSchema } from "@/lib/registration-details";

const ALLOWED_IMAGE_TYPES: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
  "image/heic": "heic",
  "image/heif": "heic",
};

const MAX_SCREENSHOT_BYTES = 5 * 1024 * 1024;

const checkoutPayloadSchema = z.object({
  full_name: z.string().trim().min(2).max(100),
  whatsapp: z.string().trim().regex(/^\+?[0-9\s-]{10,16}$/),
  email: z.string().trim().email().max(255),
  city: z.string().trim().min(2).max(100),
  learn_goal: z.string().trim().max(1000).optional(),
  method: z.enum(["bank"]),
  transaction_id: z.string().trim().min(3).max(100),
});

export const saveRegistrationDetails = createServerFn({ method: "POST" })
  .inputValidator((data: unknown) => registrationDetailsSchema.extend(leadCredentialsSchema.shape).parse(data))
  .handler(async ({ data }): Promise<{ ok: boolean; error?: string }> => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { hashLeadToken } = await import("@/lib/registration-leads.server");
    const { id, token, learn_goal, ...contact } = data;
    const details = { ...contact, learn_goal: learn_goal || null };
    const token_hash = await hashLeadToken(token);
    const updated = await supabaseAdmin.from("registration_leads").update(details).eq("id", id).eq("token_hash", token_hash).select("id");
    if (updated.error) return { ok: false, error: "Could not save your details. Please try again." };
    if (updated.data.length) return { ok: true };
    const { error } = await supabaseAdmin.from("registration_leads").insert({ id, ...details, token_hash });
    return error ? { ok: false, error: "Could not save your details. Please try again." } : { ok: true };
  });

export const submitPaymentRegistration = createServerFn({ method: "POST" })
  .inputValidator((data: unknown) => {
    if (!(data instanceof FormData)) {
      throw new Error("Invalid registration payload");
    }
    return data;
  })
  .handler(async ({ data }): Promise<{ ok: true } | { ok: false; error: string }> => {
    const parsed = checkoutPayloadSchema.safeParse({
      full_name: data.get("full_name"),
      whatsapp: data.get("whatsapp"),
      email: data.get("email"),
      city: data.get("city"),
      learn_goal: data.get("learn_goal") || undefined,
      method: data.get("method"),
      transaction_id: data.get("transaction_id"),
    });
    if (!parsed.success) {
      return { ok: false, error: "Please check your registration details and try again." };
    }

    const screenshot = data.get("screenshot");
    if (!(screenshot instanceof File) || screenshot.size === 0) {
      return { ok: false, error: "Please upload your payment screenshot." };
    }
    if (screenshot.size > MAX_SCREENSHOT_BYTES) {
      return { ok: false, error: "Image must be under 5 MB." };
    }
    const ext = ALLOWED_IMAGE_TYPES[screenshot.type.toLowerCase()];
    if (!ext) {
      return { ok: false, error: "Screenshot must be a JPG, PNG, WebP, GIF, or HEIC image." };
    }

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const credentials = leadCredentialsSchema.safeParse({ id: data.get("lead_id"), token: data.get("lead_token") });
    let leadId: string | null = null;
    if (data.has("lead_id") || data.has("lead_token")) {
      if (!credentials.success) return { ok: false, error: "Please return to your details and try again." };
      const { hashLeadToken } = await import("@/lib/registration-leads.server");
      const { data: lead, error: leadError } = await supabaseAdmin.from("registration_leads").select("id").eq("id", credentials.data.id).eq("token_hash", await hashLeadToken(credentials.data.token)).maybeSingle();
      if (leadError || !lead) return { ok: false, error: "Please return to your details and try again." };
      leadId = lead.id;
      const existing = await supabaseAdmin.from("payments").select("id").eq("registration_lead_id", leadId).maybeSingle();
      if (existing.error) return { ok: false, error: "Could not submit. Please try again." };
      if (existing.data) return { ok: true };
    }
    const path = `${crypto.randomUUID()}.${ext}`;
    const bytes = new Uint8Array(await screenshot.arrayBuffer());

    const upload = await supabaseAdmin.storage
      .from("payment-screenshots")
      .upload(path, bytes, { contentType: screenshot.type, upsert: false });
    if (upload.error) {
      return { ok: false, error: "Upload failed. Please try again." };
    }

    const { error } = await supabaseAdmin.from("payments").insert({
      registration_lead_id: leadId,
      full_name: parsed.data.full_name,
      whatsapp: parsed.data.whatsapp,
      email: parsed.data.email,
      city: parsed.data.city,
      learn_goal: parsed.data.learn_goal || null,
      method: parsed.data.method,
      transaction_id: parsed.data.transaction_id,
      screenshot_path: path,
      amount: 499,
      status: "pending",
      admin_note: null,
      reviewed_at: null,
    });

    if (error) {
      await supabaseAdmin.storage.from("payment-screenshots").remove([path]);
      return { ok: false, error: "Could not submit. Please try again." };
    }

    return { ok: true };
  });