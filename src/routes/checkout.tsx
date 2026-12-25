import logoAsset from "@/assets/academy-logo.jpg.asset.json";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState, type FormEvent } from "react";
import { z } from "zod";
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  Copy,
  Landmark,
  Lock,
  ShieldCheck,
  Upload,
  Video,
  Wallet,
} from "lucide-react";
import { useMutation } from "@tanstack/react-query";
import { saveRegistrationDetails, submitPaymentRegistration } from "@/lib/checkout.functions";
import { PAYMENT_AMOUNT, PAYMENT_METHODS } from "@/lib/payment-config";
import { WebinarSchedule } from "@/components/WebinarSchedule";
import { track, markRegistrationComplete, WEBINAR_VALUE, WEBINAR_NAME } from "@/lib/meta-pixel";

export const Route = createFileRoute("/checkout")({
  head: () => ({
    meta: [
      { title: "Checkout — Root-Cause Health Webinar" },
      { name: "description", content: "Secure registration for the Root-Cause Health webinar. Pay PKR 499 by bank transfer." },
      { property: "og:title", content: "Checkout — Root-Cause Health Webinar (PKR 499)" },
      { property: "og:description", content: "Enter your details and pay PKR 499 to reserve your webinar seat." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: CheckoutPage,
});

const WEBINAR = "Root-Cause Health Webinar";

const detailsSchema = z.object({
  full_name: z.string().trim().min(2, "Please enter your full name (at least 2 characters).").max(100, "Your name must be 100 characters or less."),
  whatsapp: z.string().trim().regex(/^\+?[0-9\s-]{10,16}$/, "Enter a valid WhatsApp number, including your country code (for example, +92)."),
  email: z.string().trim().email("Enter a valid email address.").max(255, "Your email address is too long."),
  city: z.string().trim().min(2, "Please enter your city (at least 2 characters).").max(100, "Your city name is too long."),
  learn_goal: z.string().trim().max(1000, "Please keep your answer under 1,000 characters.").optional(),
});
type Details = z.infer<typeof detailsSchema>;

const paySchema = z.object({
  method: z.enum(["bank"]),
  transaction_id: z.string().trim().min(3, "Enter the transaction ID or reference number (at least 3 characters).").max(100, "The transaction ID must be 100 characters or less."),
});

type Errors = Partial<Record<"full_name" | "whatsapp" | "email" | "city" | "method" | "transaction_id" | "screenshot" | "form", string>>;

const input =
  "w-full rounded-full border border-input bg-background px-5 py-3 text-base outline-none transition focus:border-ring focus:ring-2 focus:ring-ring/20";
const card = "rounded-3xl border border-border bg-card shadow-lg shadow-primary/5";

function Label({ children, optional }: { children: string; optional?: boolean | undefined }) {
  return (
    <span className="mb-1.5 block text-sm font-semibold text-foreground">
      {children}{" "}
      {optional ? <span className="text-xs font-normal text-muted-foreground">(optional)</span> : <span className="text-destructive">*</span>}
    </span>
  );
}

function Err({ msg }: { msg?: string | undefined }) {
  return msg ? <span role="alert" className="mt-1 block pl-2 text-sm font-medium text-destructive">{msg}</span> : null;
}

function CheckoutPage() {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [details, setDetails] = useState<Details | null>(null);
  const [prefill, setPrefill] = useState({ name: "", whatsapp: "", email: "" });
  const [errors, setErrors] = useState<Errors>({});
  const [loading, setLoading] = useState(false);
  const [fileName, setFileName] = useState("");
  const submitRegistration = useServerFn(submitPaymentRegistration);
  const saveDetails = useServerFn(saveRegistrationDetails);
  const detailsMutation = useMutation({ mutationFn: saveDetails });
  const [leadCredentials, setLeadCredentials] = useState<{ id: string; token: string } | null>(null);

  useEffect(() => {
    void track("InitiateCheckout", { ...WEBINAR_VALUE, content_name: WEBINAR_NAME, content_type: "product" });
  }, []);

  useEffect(() => {
    try {
      const r = JSON.parse(localStorage.getItem("currentRegistration") ?? "null");
      if (r) setPrefill({ name: r.name ?? "", whatsapp: r.whatsapp ?? "", email: r.email ?? "" });
    } catch {
      /* ignore */
    }
  }, []);

  async function onDetails(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const res = detailsSchema.safeParse(Object.fromEntries(new FormData(e.currentTarget)));
    if (!res.success) {
      const errs: Errors = {};
      for (const i of res.error.issues) errs[i.path[0] as keyof Errors] ??= i.message;
      setErrors(errs);
      return;
    }
    setErrors({});
    setDetails(res.data);
    const credentials = leadCredentials ?? { id: crypto.randomUUID(), token: crypto.randomUUID() };
    setLeadCredentials(credentials);
    try {
      const result = await detailsMutation.mutateAsync({ data: { ...res.data, ...credentials } });
      if (!result.ok) { setErrors({ form: result.error ?? "Could not save your details. Please try again." }); return; }
    } catch { setErrors({ form: "Could not save your details. Please try again." }); return; }
    setStep(2);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function onPay(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!details) return;
    const fd = new FormData(e.currentTarget);
    const file = fd.get("screenshot") as File | null;
    const res = paySchema.safeParse(Object.fromEntries(fd));
    const errs: Errors = {};
    if (!res.success) for (const i of res.error.issues) errs[i.path[0] as keyof Errors] ??= i.message;
    if (!file || file.size === 0) errs.screenshot = "Please upload a screenshot of your bank transfer.";
    else if (!["image/jpeg", "image/png", "image/webp", "image/gif", "image/heic", "image/heif"].includes(file.type.toLowerCase())) errs.screenshot = "Please upload a JPG, PNG, WebP, GIF, or HEIC image.";
    else if (file.size > 5 * 1024 * 1024) errs.screenshot = "This image is larger than 5 MB. Please choose a smaller file.";
    setErrors(errs);
    if (!res.success || Object.keys(errs).length || !file) return;

    setLoading(true);
    const payload = new FormData();
    payload.set("full_name", details.full_name);
    payload.set("whatsapp", details.whatsapp);
    payload.set("email", details.email);
    payload.set("city", details.city);
    if (details.learn_goal) payload.set("learn_goal", details.learn_goal);
    payload.set("method", res.data.method);
    payload.set("transaction_id", res.data.transaction_id);
    payload.set("screenshot", file);
    if (leadCredentials) {
      payload.set("lead_id", leadCredentials.id);
      payload.set("lead_token", leadCredentials.token);
    }

    let result: { ok: true } | { ok: false; error: string };
    try {
      result = await submitRegistration({ data: payload });
    } catch {
      result = { ok: false, error: "Could not submit. Please try again." };
    }
    setLoading(false);
    if (!result.ok) {
      setErrors({ form: result.error });
      return;
    }
    void track("CompleteRegistration", { ...WEBINAR_VALUE, content_name: WEBINAR_NAME });
    markRegistrationComplete();
    setStep(3);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  const method = PAYMENT_METHODS[0];

  return (
    <div className="flex min-h-screen flex-col bg-secondary/40 text-foreground">
      <header className="border-b border-border bg-card">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-5 py-4">
          <Link to="/" className="flex items-center gap-2 font-display text-lg font-bold">
            <img src={logoAsset.url} alt="The Academy of Champions" className="h-10 w-auto mix-blend-multiply sm:h-12" />
          </Link>
          <span className="flex items-center gap-1.5 text-sm text-muted-foreground">
            <Lock className="h-4 w-4" /> Secure registration
          </span>
        </div>
      </header>

      <main className="mx-auto w-full max-w-5xl flex-1 px-5 py-10">
        <section className={`${card} flex flex-wrap items-center justify-between gap-6 p-6 sm:p-8`}>
          <div>
            <h1 className="font-display text-3xl font-bold sm:text-4xl">{WEBINAR}</h1>
            <div className="mt-3 flex flex-wrap gap-x-5 gap-y-2 text-sm font-semibold">
              <span className="flex items-center gap-1.5"><Video className="h-4 w-4 text-primary" /> Live online + Q&amp;A</span>
              <span className="flex items-center gap-1.5"><Wallet className="h-4 w-4 text-primary" /> {PAYMENT_AMOUNT}</span>
            </div>
            <WebinarSchedule />
          </div>
          <div className="flex items-center gap-2 font-display font-bold">
            <img src={logoAsset.url} alt="The Academy of Champions" className="h-16 w-auto mix-blend-multiply" />
          </div>
        </section>

        {step < 3 && (
          <ol aria-label="Registration steps" className="my-6 grid grid-cols-2 gap-2 sm:my-8 sm:grid-cols-4 sm:gap-3">
            {["Your Details", "Payment", "Payment Screenshot", "Submit Registration"].map((label, index) => {
              const complete = step === 2 && index === 0;
              const active = step === 1 ? index === 0 : index === 1 || index === 2;
              return (
                <li key={label} aria-current={active ? "step" : undefined} className={`flex min-h-16 items-center gap-2 rounded-2xl border px-3 py-3 text-xs font-semibold sm:text-sm ${active ? "border-primary bg-primary text-primary-foreground" : complete ? "border-primary/30 bg-primary/5 text-primary" : "border-border bg-card text-muted-foreground"}`}>
                  <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs ${active ? "bg-primary-foreground/15" : complete ? "bg-primary/10" : "bg-secondary"}`}>{complete ? "✓" : index + 1}</span>
                  <span className="leading-tight">{label}</span>
                </li>
              );
            })}
          </ol>
        )}

        {step === 3 ? (
          <section className={`${card} mx-auto mt-8 max-w-xl p-8 text-center`}>
            <div className="mx-auto mb-5 inline-flex h-16 w-16 items-center justify-center rounded-full bg-whatsapp/15 text-whatsapp">
              <CheckCircle2 className="h-8 w-8" />
            </div>
            <h2 className="font-display text-3xl font-bold">Thank you, {details?.full_name}!</h2>
            <p className="mt-3 text-muted-foreground">
              Your details have been received. Join our WhatsApp community for webinar updates and joining instructions.
            </p>
            <Link
              to="/community"
              className="mt-8 inline-flex w-full items-center justify-center gap-2 rounded-full bg-whatsapp px-8 py-4 text-lg font-bold text-whatsapp-foreground shadow-lg shadow-whatsapp/30 transition hover:-translate-y-0.5 sm:w-auto"
            >
              Join Our WhatsApp Community <ArrowRight className="h-5 w-5" />
            </Link>
          </section>
        ) : (
          <div className="grid gap-6 lg:grid-cols-[1.6fr_1fr]">
            {step === 1 ? (
              <form onSubmit={onDetails} noValidate className={`${card} space-y-5 p-6 sm:p-8`}>
                <div>
                  <h2 className="font-display text-xl font-bold">Your Details</h2>
                  <p className="mt-2 text-sm text-muted-foreground">Enter your contact details to start your registration.</p>
                  <p className="mt-1 text-sm font-medium text-primary">Apni sahi details likhein taake registration confirm ho sakay.</p>
                </div>
                <label className="block">
                  <Label>Full Name</Label>
                  <input name="full_name" defaultValue={details?.full_name ?? prefill.name} key={`n${prefill.name}`} className={input} />
                  <Err msg={errors.full_name} />
                </label>
                <label className="block">
                  <Label>WhatsApp Number</Label>
                  <input name="whatsapp" type="tel" placeholder="+92 300 1234567" defaultValue={details?.whatsapp ?? prefill.whatsapp} key={`w${prefill.whatsapp}`} className={input} />
                  <Err msg={errors.whatsapp} />
                </label>
                <label className="block">
                  <Label>Email Address</Label>
                  <input name="email" type="email" defaultValue={details?.email ?? prefill.email} key={`e${prefill.email}`} className={input} />
                  <Err msg={errors.email} />
                </label>
                <label className="block">
                  <Label>City</Label>
                  <input name="city" defaultValue={details?.city} className={input} />
                  <Err msg={errors.city} />
                </label>
                <label className="block">
                  <Label optional>What would you most like to learn?</Label>
                  <textarea name="learn_goal" rows={3} defaultValue={details?.learn_goal} className={`${input} rounded-2xl`} />
                </label>
                <Err msg={errors.form} />
                <button type="submit" disabled={detailsMutation.isPending} className="flex w-full items-center justify-center gap-2 rounded-full bg-gradient-to-r from-primary to-primary/70 px-6 py-4 font-bold uppercase tracking-wide text-primary-foreground shadow-lg shadow-primary/20 transition hover:opacity-95">
                  {detailsMutation.isPending ? "Saving details…" : "Continue to Payment"} <ArrowRight className="h-4 w-4" />
                </button>
              </form>
            ) : (
              <form onSubmit={onPay} noValidate className={`${card} space-y-5 p-6 sm:p-8`}>
                <div className="flex items-center justify-between">
                  <h2 className="font-display text-xl font-bold">2. Payment</h2>
                  <button type="button" onClick={() => setStep(1)} className="text-sm text-primary underline">Edit details</button>
                </div>
                <div>
                  <p className="text-sm leading-relaxed text-muted-foreground">
                    Send exactly <strong className="text-foreground">{PAYMENT_AMOUNT}</strong> to the Meezan Bank account below. Then enter your transaction ID and upload your payment screenshot.
                  </p>
                  <p className="mt-2 text-sm font-medium text-primary">Pehle payment karein, phir transaction ID aur screenshot submit karein.</p>
                </div>
                <div className="flex items-center gap-3 rounded-2xl border border-primary/30 bg-primary/5 px-4 py-3">
                  <Landmark className="h-5 w-5 shrink-0 text-primary" />
                  <div>
                    <p className="text-sm font-semibold text-foreground">{method.name}</p>
                    <p className="text-xs text-muted-foreground">Account details are listed below</p>
                  </div>
                </div>
                <input type="hidden" name="method" value={method.id} />
                <dl className="space-y-2">
                  {method.fields.map((f) => (
                    <div key={f.label} className="flex flex-col gap-2 rounded-2xl bg-secondary/60 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-3">
                      <div className="min-w-0">
                        <dt className="text-xs text-muted-foreground">{f.label}</dt>
                        <dd className="truncate font-semibold">{f.value}</dd>
                      </div>
                      <button type="button" aria-label={`Copy ${f.label}`} onClick={() => navigator.clipboard?.writeText(f.value)} className="rounded-lg p-2 text-muted-foreground hover:bg-background">
                        <Copy className="h-4 w-4" />
                      </button>
                    </div>
                  ))}
                </dl>
                <label className="block">
                  <Label>Transaction ID / Reference Number</Label>
                  <p className="mb-2 text-xs text-muted-foreground">Enter the reference shown in your bank transfer receipt.</p>
                  <input name="transaction_id" className={input} />
                  <Err msg={errors.transaction_id} />
                </label>
                <label className="block cursor-pointer">
                  <Label>3. Payment Screenshot</Label>
                  <p className="mb-2 text-xs text-muted-foreground">Upload a clear image of your payment receipt (maximum 5 MB).</p>
                  <span className="flex items-center gap-3 rounded-2xl border border-dashed border-input bg-background px-5 py-4 text-sm text-muted-foreground">
                    {fileName ? <CheckCircle2 className="h-5 w-5 text-primary" /> : <Upload className="h-5 w-5" />}
                    <span className="truncate">{fileName || "Tap to upload (image, max 5 MB)"}</span>
                  </span>
                  <input name="screenshot" type="file" accept="image/jpeg,image/png,image/webp,image/gif,image/heic,image/heif" className="sr-only" onChange={(e) => {
                    setFileName(e.target.files?.[0]?.name ?? "");
                    setErrors((current) => {
                      const next = { ...current };
                      delete next.screenshot;
                      return next;
                    });
                  }} />
                  <Err msg={errors.screenshot} />
                </label>
                {errors.form && <p role="alert" aria-live="polite" className="rounded-xl border border-destructive/30 bg-destructive/5 p-3 text-sm font-medium text-destructive">{errors.form} If the problem continues, please check your connection and try again.</p>}
                <div>
                  <p className="mb-3 text-sm font-semibold">4. Submit Registration</p>
                  <button type="submit" disabled={loading} className="flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-gradient-to-r from-primary to-primary/70 px-6 py-4 font-bold text-primary-foreground shadow-lg shadow-primary/20 transition hover:opacity-95 disabled:cursor-not-allowed disabled:opacity-70">
                    {loading ? "Submitting Registration…" : "Submit Registration"}
                    {!loading && <ArrowRight className="h-4 w-4" />}
                  </button>
                  <p className="mt-2 text-xs text-muted-foreground">Your details and payment screenshot will be sent for registration review.</p>
                </div>
              </form>
            )}

            <aside className="space-y-4">
              <div className={`${card} p-6`}>
                <p className="text-xs font-semibold uppercase tracking-wider text-primary">Your registration</p>
                <p className="mt-2 font-display text-xl font-bold">{WEBINAR}</p>
                <p className="mt-1 text-sm text-muted-foreground">Live online session · Q&amp;A · Community access</p>
                <div className="mt-5 flex justify-between border-t border-border pt-4 text-sm font-medium">
                  <span>Registration fee</span>
                  <span>{PAYMENT_AMOUNT}</span>
                </div>
                <div className="mt-3 flex items-center justify-between border-t border-border pt-3">
                  <span className="text-sm font-semibold">Total payable</span>
                  <span className="font-display text-3xl font-bold text-primary">{PAYMENT_AMOUNT}</span>
                </div>
              </div>
              <div className={`${card} flex gap-2 p-6 text-sm text-muted-foreground`}>
                <ShieldCheck className="h-4 w-4 shrink-0 text-primary" />
                This webinar is educational and does not replace individual medical advice.
              </div>
            </aside>
          </div>
        )}
      </main>

      <footer className="border-t border-border bg-card py-8">
        <div className="mx-auto max-w-5xl px-5 text-sm text-muted-foreground">
          <p>This webinar is for educational purposes and does not replace professional medical diagnosis, treatment or advice.</p>
          <p className="mt-3">© {new Date().getFullYear()} Root-Cause Health. All rights reserved.</p>
        </div>
      </footer>
    </div>
  );
}
