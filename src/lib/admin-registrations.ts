import type { Tables } from "@/integrations/supabase/types";

export type Registration = Omit<Tables<"payments">, "registration_lead_id"> & { registration_lead_id?: string | null };
export type RegistrationLead = Pick<Tables<"registration_leads">, "id" | "full_name" | "whatsapp" | "email" | "city" | "learn_goal" | "created_at">;
export type RegistrationFilter = "all" | "incomplete" | "pending" | "approved" | "rejected";

export function filterRegistrations(rows: Registration[], status: RegistrationFilter, search: string) {
  const query = search.trim().toLowerCase();
  return rows.filter((row) => (status === "all" || row.status === status) &&
    [row.full_name, row.whatsapp, row.email, row.city, row.transaction_id, row.learn_goal, row.id]
      .some((value) => value?.toLowerCase().includes(query)));
}

export function registrationSummary(rows: Registration[]) {
  return {
    total: rows.length,
    pending: rows.filter((row) => row.status === "pending").length,
    approved: rows.filter((row) => row.status === "approved").length,
    rejected: rows.filter((row) => row.status === "rejected").length,
    approvedAmount: rows.filter((row) => row.status === "approved").reduce((total, row) => total + row.amount, 0),
  };
}
export function mergeRegistrations(payments: Registration[], leads: RegistrationLead[]): Registration[] {
  const completedIds = new Set(payments.map((payment) => payment.registration_lead_id));
  return [...payments, ...leads.filter((lead) => !completedIds.has(lead.id)).map((lead) => ({
    ...lead, method: "", transaction_id: "", screenshot_path: "", amount: 499,
    status: "incomplete", admin_note: null, reviewed_at: null,
  }))].sort((a, b) => b.created_at.localeCompare(a.created_at) || a.id.localeCompare(b.id));
}
