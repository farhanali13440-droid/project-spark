import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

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
    const path = `${crypto.randomUUID()}.${ext}`;
    const bytes = new Uint8Array(await screenshot.arrayBuffer());

    const upload = await supabaseAdmin.storage
      .from("payment-screenshots")
      .upload(path, bytes, { contentType: screenshot.type, upsert: false });
    if (upload.error) {
      return { ok: false, error: "Upload failed. Please try again." };
    }

    const { error } = await supabaseAdmin.from("payments").insert({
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