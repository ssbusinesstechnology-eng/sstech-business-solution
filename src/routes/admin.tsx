import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { ActivityPanel } from "@/components/admin/ActivityPanel";
import { CustomersPanel } from "@/components/admin/CustomersPanel";
import { DashboardPanel } from "@/components/admin/DashboardPanel";
import { EmployeeAccessPanel } from "@/components/admin/EmployeeAccessPanel";
import { EnquiriesPanel, QuotesPanel } from "@/components/admin/LeadsPanels";
import { PortfolioPanel } from "@/components/admin/PortfolioPanel";
import { ProjectsPanel } from "@/components/admin/ProjectsPanel";
import { ServicesPanel } from "@/components/admin/ServicesPanel";
import { SeoInsightsPanel } from "@/components/admin/SeoInsightsPanel";
import { SiteLayout } from "@/components/SiteLayout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { cn } from "@/lib/utils";
import { activateEmployeeAccess } from "@/lib/employee-access.functions";

export const Route = createFileRoute("/admin")({
  head: () => ({
    meta: [
      { title: "Business dashboard — S&S Business Solutions" },
      { name: "description", content: "Private S&S workspace for enquiries, quotes, customers, projects and portfolio." },
      { property: "og:title", content: "S&S Employee Sign In" },
      { property: "og:description", content: "Private S&S workspace for approved employees." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  component: AdminPage,
});

const TABS = [
  { id: "dashboard", label: "Dashboard" },
  { id: "enquiries", label: "Enquiries" },
  { id: "quotes", label: "Quotes" },
  { id: "customers", label: "Customers" },
  { id: "projects", label: "Projects" },
  { id: "services", label: "Services" },
  { id: "portfolio", label: "Portfolio" },
  { id: "employee-access", label: "Employee access" },
  { id: "seo", label: "SEO Insights" },
  { id: "activity", label: "Activity" },
] as const;

type TabId = (typeof TABS)[number]["id"];

function AdminPage() {
  const [session, setSession] = useState<{ user: { id: string; email?: string } } | null>(null);
  const [ready, setReady] = useState(false);
  const [accessStatus, setAccessStatus] = useState<"checking" | "active" | "signed-out">("checking");
  const [accessNotice, setAccessNotice] = useState<string | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [tab, setTab] = useState<TabId>("dashboard");
  const activateAccess = useServerFn(activateEmployeeAccess);

  useEffect(() => {
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setReady(true);
    });
    return () => sub.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!ready || !session?.user) {
      setAccessStatus("signed-out");
      setIsAdmin(false);
      return;
    }

    let cancelled = false;
    setAccessStatus("checking");
    activateAccess()
      .then(async (result) => {
        if (cancelled) return;
        if (result.status === "active") {
          setIsAdmin(result.isAdmin);
          setAccessStatus("active");
          setAccessNotice(null);
          return;
        }

        setAccessNotice(
          result.status === "pending"
            ? "Your employee access request is awaiting S&S approval."
            : result.status === "declined"
              ? "Your employee access request was not approved. Please contact S&S."
              : "This account has not been approved for the private area.",
        );
        await supabase.auth.signOut();
      })
      .catch(async () => {
        if (cancelled) return;
        setAccessNotice("We could not verify your employee access. Please try signing in again later.");
        await supabase.auth.signOut();
      });

    return () => {
      cancelled = true;
    };
  }, [ready, session?.user.id, activateAccess]);

  // Keep approved employees in the staff directory for assignment lists.
  useEffect(() => {
    if (!session?.user || accessStatus !== "active") return;
    supabase
      .from("staff_profiles")
      .upsert(
        {
          user_id: session.user.id,
          email: session.user.email ?? null,
          display_name: session.user.email?.split("@")[0] ?? null,
        },
        { onConflict: "user_id" },
      )
      .then(() => undefined);
  }, [session, accessStatus]);

  if (!ready) {
    return (
      <SiteLayout>
        <div className="mx-auto max-w-6xl px-4 py-24 text-sm text-muted-foreground">Loading…</div>
      </SiteLayout>
    );
  }

  if (!session || accessStatus !== "active") {
    return (
      <SiteLayout>
        <div className="mx-auto max-w-md px-4 py-24">
          <h1 className="mb-2 font-display text-3xl">Employee sign in</h1>
          {session && accessStatus === "checking" ? (
            <p className="mb-6 text-sm text-muted-foreground">Verifying employee access…</p>
          ) : (
            <>
              <p className="mb-6 text-sm text-muted-foreground">
                Only employees approved by S&amp;S can enter this private area.
              </p>
              {accessNotice && (
                <p role="status" className="mb-4 rounded-lg border border-border bg-muted p-3 text-sm text-foreground">
                  {accessNotice}
                </p>
              )}
              <SignIn onSignedOut={() => setAccessNotice(null)} />
              <EmployeeAccessRequestForm />
            </>
          )}
        </div>
      </SiteLayout>
    );
  }

  return (
    <SiteLayout>
      <div className="mx-auto w-full max-w-6xl px-4 py-10">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="font-display text-2xl">S&amp;S Business Operations</h1>
            <p className="text-xs text-muted-foreground">
              Signed in as {session.user.email ?? "staff member"}
            </p>
          </div>
          <Button
            variant="outline"
            className="rounded-full"
            onClick={() => {
              setAccessNotice(null);
              void supabase.auth.signOut();
            }}
          >
            Sign out
          </Button>
        </div>

        <nav className="mb-6 flex flex-wrap gap-2 border-b border-border pb-3">
          {TABS.filter((t) => t.id !== "employee-access" || isAdmin).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={cn(
                "rounded-full px-3 py-1.5 text-sm transition-colors",
                tab === t.id
                  ? "bg-accent text-accent-foreground"
                  : "text-muted-foreground hover:bg-muted",
              )}
            >
              {t.label}
            </button>
          ))}
        </nav>

        {tab === "dashboard" && <DashboardPanel />}
        {tab === "enquiries" && <EnquiriesPanel />}
        {tab === "quotes" && <QuotesPanel />}
        {tab === "customers" && <CustomersPanel />}
        {tab === "projects" && <ProjectsPanel />}
        {tab === "services" && <ServicesPanel />}
        {tab === "portfolio" && <PortfolioPanel />}
        {tab === "employee-access" && isAdmin && <EmployeeAccessPanel />}
        {tab === "seo" && <SeoInsightsPanel />}
        {tab === "activity" && <ActivityPanel />}
      </div>
    </SiteLayout>
  );
}

function SignIn({ onSignedOut }: { onSignedOut: () => void }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);

  async function run() {
    setBusy(true);
    onSignedOut();
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    setBusy(false);
    if (error) {
      toast.error(error.message);
    }
  }

  return (
    <div className="space-y-4 rounded-2xl surface-card p-6">
      <div className="space-y-2">
        <Label htmlFor="employee-email">Email</Label>
        <Input id="employee-email" type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} />
      </div>
      <div className="space-y-2">
        <Label htmlFor="employee-password">Password</Label>
        <Input
          id="employee-password"
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
      </div>
      <Button disabled={busy} onClick={run} className="w-full rounded-full">
        {busy ? "Signing in…" : "Sign in"}
      </Button>
    </div>
  );
}

function EmployeeAccessRequestForm() {
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [jobTitle, setJobTitle] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    const { error } = await supabase.from("employee_access_requests").insert({
      full_name: fullName.trim(),
      email: email.trim().toLowerCase(),
      job_title: jobTitle.trim(),
    });
    setBusy(false);

    if (error) {
      toast.error(
        error.code === "23505"
          ? "A pending or approved request already exists for this email."
          : "We could not submit your request. Please check the details and try again.",
      );
      return;
    }

    toast.success("Request sent. S&S will review it before inviting an employee account.");
    setFullName("");
    setEmail("");
    setJobTitle("");
  }

  return (
    <form onSubmit={submit} className="mt-8 space-y-4 rounded-2xl surface-card p-6">
      <div>
        <h2 className="font-display text-xl">Request employee access</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          An S&amp;S administrator reviews every request and sends an invitation only after approval.
        </p>
      </div>
      <div className="space-y-2">
        <Label htmlFor="request-name">Full name</Label>
        <Input id="request-name" autoComplete="name" minLength={2} maxLength={120} required value={fullName} onChange={(event) => setFullName(event.target.value)} />
      </div>
      <div className="space-y-2">
        <Label htmlFor="request-email">Work email</Label>
        <Input id="request-email" type="email" autoComplete="email" maxLength={254} required value={email} onChange={(event) => setEmail(event.target.value)} />
      </div>
      <div className="space-y-2">
        <Label htmlFor="request-job-title">Job title</Label>
        <Input id="request-job-title" minLength={2} maxLength={120} required value={jobTitle} onChange={(event) => setJobTitle(event.target.value)} />
      </div>
      <Button disabled={busy} type="submit" variant="outline" className="w-full rounded-full">
        {busy ? "Sending request…" : "Request access"}
      </Button>
    </form>
  );
}
