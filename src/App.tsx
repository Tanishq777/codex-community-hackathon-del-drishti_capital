import {
  FormEvent,
  ReactNode,
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import {
  Link,
  NavLink,
  Navigate,
  Route,
  Routes,
  useLocation,
  useNavigate,
  useParams,
} from "react-router-dom";
import { api } from "./api";
import {
  adminOrganizations as seedAdminOrganizations,
  campaigns,
  causeOptions,
  defaultCampaignId,
  getCampaign,
  getCampaignById,
} from "./data";
import type {
  AdminOrganization,
  AiStatus,
  Campaign,
  CampaignAssistantResult,
  Cause,
  Contribution,
  MatchResult,
  NavigationChatResult,
  OnboardingDraft,
  Pledge,
  PublicVerification,
  SatisfactionRating,
  SurveyAnalysis,
  VerificationResult,
} from "./types";
import { cleanText, createId, fileToBase64, inr, labelStatus, nowInIndia, parseAmount, percent, progress } from "./utils";

const STORAGE_KEYS = {
  contributions: "sahaaya_contributions",
  pledges: "sahaaya_pledges",
  satisfaction: "sahaaya_satisfaction",
  onboarding: "sahaaya_onboarding",
  adminOrganizations: "sahaaya_admin_orgs",
};

const BADGE_LABELS: Record<string, string> = {
  legal_verified: "Legal Verified",
  bank_verified: "Bank Verified",
  signatory_checked: "Signatory Checked",
  past_work_reviewed: "Past Work Reviewed",
  references_checked: "References Checked",
  evidence_reviewed: "Evidence Reviewed",
};

const ADMIN_REQUIRED_CHECKS: Array<keyof OnboardingDraft> = [
  "panCheck",
  "signatoryCheck",
  "teamCheck",
  "referenceCheck",
  "pastWorkCheck",
  "videoCheck",
];

const badgeTypes = Object.keys(BADGE_LABELS);

type Setter<T> = (value: T | ((previous: T) => T)) => void;

interface AppContextValue {
  aiStatus: AiStatus | null;
  aiStatusError: string;
  verifications: Record<string, PublicVerification>;
  refreshVerification: (campaignId: string) => Promise<void>;
  contributions: Contribution[];
  setContributions: Setter<Contribution[]>;
  pledges: Pledge[];
  setPledges: Setter<Pledge[]>;
  satisfaction: SatisfactionRating[];
  setSatisfaction: Setter<SatisfactionRating[]>;
  onboarding: OnboardingDraft;
  setOnboarding: Setter<OnboardingDraft>;
  adminOrganizations: AdminOrganization[];
  setAdminOrganizations: Setter<AdminOrganization[]>;
  notify: (message: string) => void;
}

const AppContext = createContext<AppContextValue | null>(null);

export default function App() {
  return (
    <DrishtiProvider>
      <Layout>
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/explore" element={<ExplorePage />} />
          <Route path="/campaigns/:campaignId" element={<CampaignPage />} />
          <Route path="/fund" element={<FundPage />} />
          <Route path="/ngo" element={<NgoPage />} />
          <Route path="/admin" element={<AdminPage />} />
          <Route path="/market" element={<MarketPage />} />
          <Route path="/trust" element={<TrustPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Layout>
    </DrishtiProvider>
  );
}

function DrishtiProvider({ children }: { children: ReactNode }) {
  const [aiStatus, setAiStatus] = useState<AiStatus | null>(null);
  const [aiStatusError, setAiStatusError] = useState("");
  const [verifications, setVerifications] = useState<Record<string, PublicVerification>>({});
  const [toasts, setToasts] = useState<Array<{ id: string; message: string }>>([]);
  const [contributions, setContributions] = useLocalStorage<Contribution[]>(STORAGE_KEYS.contributions, []);
  const [pledges, setPledges] = useLocalStorage<Pledge[]>(STORAGE_KEYS.pledges, []);
  const [satisfaction, setSatisfaction] = useLocalStorage<SatisfactionRating[]>(STORAGE_KEYS.satisfaction, []);
  const [onboarding, setOnboarding] = useLocalStorage<OnboardingDraft>(STORAGE_KEYS.onboarding, {});
  const [adminOrganizations, setAdminOrganizations] = useLocalStorage<AdminOrganization[]>(
    STORAGE_KEYS.adminOrganizations,
    seedAdminOrganizations,
  );

  useEffect(() => {
    let live = true;
    api
      .aiStatus()
      .then((status) => {
        if (!live) return;
        setAiStatus(status);
        setAiStatusError("");
      })
      .catch((error: Error) => {
        if (!live) return;
        setAiStatus(null);
        setAiStatusError(error.message || "Start the Node server to use AI features.");
      });

    Promise.all(
      campaigns.map((campaign) =>
        api.publicVerification(campaign.id).catch(() => ({
          campaignId: campaign.id,
          badgeConfidenceThreshold: 0.9,
          badges: [],
          publicSummary: "",
        })),
      ),
    ).then((items) => {
      if (!live) return;
      setVerifications(
        items.reduce<Record<string, PublicVerification>>((lookup, item) => {
          lookup[item.campaignId] = item;
          return lookup;
        }, {}),
      );
    });

    return () => {
      live = false;
    };
  }, []);

  const refreshVerification = async (campaignId: string) => {
    const verification = await api.publicVerification(campaignId);
    setVerifications((current) => ({ ...current, [campaignId]: verification }));
  };

  const notify = (message: string) => {
    const id = createId("toast");
    setToasts((items) => [...items, { id, message }]);
    window.setTimeout(() => {
      setToasts((items) => items.filter((item) => item.id !== id));
    }, 3600);
  };

  const value = useMemo<AppContextValue>(
    () => ({
      aiStatus,
      aiStatusError,
      verifications,
      refreshVerification,
      contributions,
      setContributions,
      pledges,
      setPledges,
      satisfaction,
      setSatisfaction,
      onboarding,
      setOnboarding,
      adminOrganizations,
      setAdminOrganizations,
      notify,
    }),
    [aiStatus, aiStatusError, verifications, contributions, pledges, satisfaction, onboarding, adminOrganizations],
  );

  return (
    <AppContext.Provider value={value}>
      {children}
      <div className="fixed right-4 top-24 z-50 grid max-w-sm gap-3">
        {toasts.map((toast) => (
          <div className="toast" key={toast.id}>
            {toast.message}
          </div>
        ))}
      </div>
    </AppContext.Provider>
  );
}

function useApp() {
  const value = useContext(AppContext);
  if (!value) throw new Error("useApp must be used inside DrishtiProvider.");
  return value;
}

function useLocalStorage<T>(key: string, fallback: T): [T, Setter<T>] {
  const [value, setValue] = useState<T>(() => {
    try {
      const raw = localStorage.getItem(key);
      return raw ? (JSON.parse(raw) as T) : fallback;
    } catch {
      return fallback;
    }
  });

  const save: Setter<T> = (next) => {
    setValue((previous) => {
      const resolved = typeof next === "function" ? (next as (current: T) => T)(previous) : next;
      localStorage.setItem(key, JSON.stringify(resolved));
      return resolved;
    });
  };

  return [value, save];
}

function Layout({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const nav = [
    ["Explore", "/explore"],
    ["Fund", "/fund"],
    ["NGO", "/ngo"],
    ["Admin", "/admin"],
    ["Market", "/market"],
    ["Trust", "/trust"],
  ];

  return (
    <>
      <a className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-full focus:bg-ink focus:px-4 focus:py-3 focus:text-paper" href="#main">
        Skip to content
      </a>
      <header className="sticky top-0 z-40 border-b border-ink/10 bg-paper/85 backdrop-blur-xl">
        <nav className="mx-auto flex w-[min(1180px,calc(100%-24px))] items-center justify-between gap-3 py-3">
          <Link to="/" className="flex items-center gap-3">
            <span className="grid h-11 w-11 place-items-center rounded-2xl bg-ink font-display text-xl font-black text-paper">S</span>
            <span>
              <strong className="block font-display text-xl leading-none">Drishti</strong>
              <small className="text-xs font-black uppercase tracking-[0.12em] text-muted">capital with proof</small>
            </span>
          </Link>
          <button className="button button-soft lg:hidden" type="button" onClick={() => setOpen((value) => !value)}>
            Menu
          </button>
          <div className={cx("absolute left-3 right-3 top-[72px] grid gap-2 rounded-2xl border border-ink/10 bg-paper p-3 shadow-lift lg:static lg:flex lg:border-0 lg:bg-transparent lg:p-0 lg:shadow-none", !open && "hidden lg:flex")}>
            {nav.map(([label, href]) => (
              <NavLink
                className={({ isActive }) => cx("chip", isActive && "chip-active")}
                key={href}
                to={href}
                onClick={() => setOpen(false)}
              >
                {label}
              </NavLink>
            ))}
          </div>
        </nav>
      </header>
      <AiStatusBanner />
      <main id="main" className="route-fade pb-24 lg:pb-0">
        {children}
      </main>
      <NavigationChatbot />
      <MobileActions />
    </>
  );
}

function AiStatusBanner() {
  const { aiStatus, aiStatusError } = useApp();
  const message = aiStatusError
    ? `${aiStatusError} AI tools need the local Node server.`
    : !aiStatus
      ? "Checking AI setup..."
      : aiStatus.aiConfigured
        ? `AI is connected through the backend with ${aiStatus.model}.`
        : "AI is not configured. Set a fresh server-side AI key to run real analysis.";

  return (
    <div className="border-b border-ink/10 bg-white/60">
      <div className="mx-auto flex w-[min(1180px,calc(100%-24px))] flex-wrap items-center justify-between gap-2 py-2 text-xs font-bold text-muted">
        <span>{message}</span>
        <span>Frontend never stores or sends API keys.</span>
      </div>
    </div>
  );
}

function MobileActions() {
  return (
    <nav className="fixed bottom-0 left-0 right-0 z-40 grid grid-cols-3 border-t border-ink/10 bg-paper/95 p-2 shadow-lift backdrop-blur lg:hidden">
      <NavLink className={({ isActive }) => cx("chip", isActive && "chip-active")} to="/explore">
        Explore
      </NavLink>
      <NavLink className={({ isActive }) => cx("chip", isActive && "chip-active")} to="/fund">
        Fund
      </NavLink>
      <NavLink className={({ isActive }) => cx("chip", isActive && "chip-active")} to="/admin">
        AI Trust
      </NavLink>
    </nav>
  );
}

type GuideMessage = {
  role: "user" | "assistant";
  text: string;
  routes?: NavigationChatResult["suggestedRoutes"];
  quickReplies?: string[];
  note?: string;
};

function NavigationChatbot() {
  const { aiStatus, aiStatusError } = useApp();
  const location = useLocation();
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [messages, setMessages] = useState<GuideMessage[]>([
    {
      role: "assistant",
      text: "Hi, I can help you find the right Drishti Capital page. Ask about funding, trust checks, admin review, NGO onboarding, or AI tools.",
      quickReplies: ["Where should I start?", "How do I fund?", "Show admin AI tools"],
    },
  ]);

  async function sendMessage(text = input) {
    const trimmed = text.trim();
    if (!trimmed || loading) return;

    const userMessage: GuideMessage = { role: "user", text: trimmed };
    setMessages((items) => [...items, userMessage]);
    setInput("");

    if (!aiStatus?.aiConfigured) {
      setMessages((items) => [
        ...items,
        {
          role: "assistant",
          text: aiStatusError || "The AI guide needs the backend server and a server-side AI key before it can answer.",
          quickReplies: ["Show Explore", "Show Fund", "Show Trust Center"],
          routes: [
            { label: "Explore", path: "/explore", reason: "Browse campaigns without AI." },
            { label: "Fund", path: "/fund", reason: "Try the demo donation or pledge flow." },
            { label: "Trust Center", path: "/trust", reason: "Read short help answers." },
          ],
        },
      ]);
      return;
    }

    setLoading(true);
    try {
      const result = await api.navigationChat({
        message: trimmed,
        currentPath: location.pathname,
        history: messages.slice(-6).map((message) => ({ role: message.role, text: message.text })),
      });
      setMessages((items) => [
        ...items,
        {
          role: "assistant",
          text: result.answer,
          routes: result.suggestedRoutes,
          quickReplies: result.quickReplies,
          note: result.confidenceNote,
        },
      ]);
    } catch (error) {
      setMessages((items) => [
        ...items,
        {
          role: "assistant",
          text: error instanceof Error ? error.message : "I could not answer right now.",
          quickReplies: ["Where should I start?", "How do I fund?", "What does AI do?"],
        },
      ]);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="fixed bottom-20 right-4 z-50 lg:bottom-5">
      {open && (
        <section className="mb-3 flex h-[min(620px,calc(100vh-130px))] w-[min(390px,calc(100vw-32px))] flex-col overflow-hidden rounded-2xl border border-ink/10 bg-paper shadow-lift">
          <div className="flex items-start justify-between gap-3 border-b border-ink/10 p-4">
            <div>
              <span className="eyebrow">AI guide</span>
              <h2 className="font-display text-2xl font-black">Where should I go?</h2>
              <p className="mt-1 text-xs font-bold text-muted">Ask for help navigating the demo. AI suggests pages, not guarantees.</p>
            </div>
            <button className="chip" type="button" onClick={() => setOpen(false)}>
              Close
            </button>
          </div>
          <div className="flex-1 space-y-3 overflow-y-auto p-4">
            {messages.map((message, index) => (
              <article
                className={cx(
                  "rounded-2xl p-3 text-sm font-semibold leading-6",
                  message.role === "user" ? "ml-8 bg-ink text-paper" : "mr-5 bg-white/75 text-ink",
                )}
                key={`${message.role}-${index}`}
              >
                <p>{message.text}</p>
                {!!message.routes?.length && (
                  <div className="mt-3 grid gap-2">
                    {message.routes.map((route) => (
                      <Link className="rounded-xl border border-ink/10 bg-paper/80 p-3 text-ink transition hover:bg-ink hover:text-paper" key={`${route.path}-${route.label}`} to={route.path} onClick={() => setOpen(false)}>
                        <strong className="block">{route.label}</strong>
                        <span className="mt-1 block text-xs font-bold opacity-75">{route.reason}</span>
                      </Link>
                    ))}
                  </div>
                )}
                {!!message.quickReplies?.length && (
                  <div className="mt-3 flex flex-wrap gap-2">
                    {message.quickReplies.slice(0, 3).map((reply) => (
                      <button className="chip" key={reply} type="button" onClick={() => sendMessage(reply)}>
                        {reply}
                      </button>
                    ))}
                  </div>
                )}
                {message.note && <p className="mt-3 text-xs font-bold text-muted">{message.note}</p>}
              </article>
            ))}
            {loading && <div className="skeleton h-16 rounded-2xl" />}
          </div>
          <form
            className="border-t border-ink/10 p-3"
            onSubmit={(event) => {
              event.preventDefault();
              sendMessage();
            }}
          >
            <label className="sr-only" htmlFor="navigationGuideInput">Ask the AI guide</label>
            <div className="flex gap-2">
              <input
                className="input"
                id="navigationGuideInput"
                onChange={(event) => setInput(event.target.value)}
                placeholder="Ask where to go..."
                value={input}
              />
              <button className="button button-primary shrink-0" disabled={loading} type="submit">
                Send
              </button>
            </div>
          </form>
        </section>
      )}
      <button className="button button-dark shadow-lift" type="button" onClick={() => setOpen((value) => !value)}>
        AI guide
      </button>
    </div>
  );
}

function HomePage() {
  const featured = getCampaign(defaultCampaignId) || campaigns[0];
  return (
    <section className="page-shell">
      <div className="grid min-h-[calc(100vh-145px)] items-center gap-8 lg:grid-cols-[minmax(0,1fr)_420px]">
        <div>
          <span className="eyebrow">Verified social funding</span>
          <h1 className="h1 mt-4">Fund change you can trace from pledge to proof.</h1>
          <p className="copy mt-5 max-w-2xl text-lg">
            Drishti Capital helps supporters discover verified campaigns, fund them clearly, and use AI-assisted trust tools without hiding the human review.
          </p>
          <div className="mt-7 flex flex-wrap gap-3">
            <Link className="button button-primary" to="/explore">Explore campaigns</Link>
            <Link className="button button-soft" to="/admin">View AI trust desk</Link>
          </div>
          <div className="mt-8 grid gap-3 sm:grid-cols-3">
            <Metric value="4" label="verified campaigns" />
            <Metric value="90%+" label="badge threshold" />
            <Metric value="3 min" label="demo donation flow" />
          </div>
        </div>
        <FeaturedCampaign campaign={featured} />
      </div>
      <div className="mt-8 grid gap-4 md:grid-cols-3">
        <HowCard title="Pick a cause" text="Use filters or AI matching to find a campaign that fits your values." />
        <HowCard title="Check the proof" text="Open the trust profile to see money use, checks, risk, and updates." />
        <HowCard title="Fund and follow" text="Create a demo receipt, rate updates, and generate an impact digest." />
      </div>
    </section>
  );
}

function FeaturedCampaign({ campaign }: { campaign: Campaign }) {
  const value = progress(campaign.raised, campaign.target);
  return (
    <article className="card">
      <CampaignVisual campaign={campaign} />
      <div className="mt-5 flex flex-wrap gap-2">
        <span className="chip chip-active">{campaign.cause}</span>
        {campaign.type.map((type) => (
          <span className="chip" key={type}>{type}</span>
        ))}
      </div>
      <h2 className="h3 mt-4">{campaign.title}</h2>
      <p className="copy mt-2">{campaign.summary}</p>
      <ProgressBar value={value} label={`${inr(campaign.raised)} raised`} />
      <div className="mt-5 grid gap-3 sm:grid-cols-3">
        <Metric value={`${value}%`} label="funded" />
        <Metric value={String(campaign.donors)} label="donors" />
        <Metric value={campaign.urgency} label="urgency" />
      </div>
      <Link className="button button-dark mt-5 w-full" to={`/campaigns/${campaign.id}`}>
        Open trust profile
      </Link>
    </article>
  );
}

function ExplorePage() {
  const navigate = useNavigate();
  const { aiStatus, aiStatusError, verifications, contributions, pledges, satisfaction } = useApp();
  const [cause, setCause] = useState<(typeof causeOptions)[number]>("all");
  const [matchLoading, setMatchLoading] = useState(false);
  const [matchMessage, setMatchMessage] = useState("");
  const [matchResult, setMatchResult] = useState<MatchResult | null>(null);
  const visibleCampaigns = campaigns.filter((campaign) => cause === "all" || campaign.cause === cause);

  async function runMatch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!aiStatus?.aiConfigured) {
      setMatchMessage(aiStatusError || "Set the server-side AI key to run real AI matching.");
      return;
    }

    const form = new FormData(event.currentTarget);
    const causes = form.getAll("causes").map(String);
    setMatchLoading(true);
    setMatchMessage("Comparing your preferences with campaign facts and proof signals.");
    try {
      const result = await api.matchCampaigns({
        preferences: {
          causes,
          givingStyle: form.get("givingStyle"),
          locationPreference: cleanText(form.get("locationPreference"), "No location preference", 120),
          fundingComfort: form.get("fundingComfort"),
          proofSensitivity: form.get("proofSensitivity"),
        },
        activity: { contributions, pledges, satisfaction },
        verification: verifications,
      });
      setMatchResult(result);
      setMatchMessage(result.summary || "AI match complete.");
    } catch (error) {
      setMatchResult(null);
      setMatchMessage(error instanceof Error ? error.message : "AI match failed.");
    } finally {
      setMatchLoading(false);
    }
  }

  return (
    <section className="page-shell">
      <div className="section-title">
        <div>
          <span className="eyebrow">Explore</span>
          <h1 className="h2 mt-3">Verified campaigns with donation and social-loan paths.</h1>
        </div>
        <p className="copy">Filter by cause, open proof before funding, or let AI explain which campaign best fits your values.</p>
      </div>
      <div className="mb-5 flex flex-wrap gap-2">
        {causeOptions.map((option) => (
          <button className={cx("chip", cause === option && "chip-active")} key={option} type="button" onClick={() => setCause(option)}>
            {option === "all" ? "All causes" : option}
          </button>
        ))}
      </div>
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_360px]">
        <div className="grid gap-5 md:grid-cols-2">
          {visibleCampaigns.map((campaign) => (
            <CampaignCard campaign={campaign} key={campaign.id} />
          ))}
        </div>
        <aside className="card self-start xl:sticky xl:top-28">
          <span className="eyebrow">AI match</span>
          <h2 className="h3 mt-3">Find my strongest fit</h2>
          <p className="copy mt-2">AI ranks campaigns using your preferences, saved activity, and public trust signals.</p>
          <form className="mt-5 grid gap-4" onSubmit={runMatch}>
            <fieldset className="grid gap-2 rounded-xl border border-ink/10 p-3">
              <legend className="px-1 text-sm font-black">Causes</legend>
              {(["Education", "Livelihood", "Climate", "Health"] as Cause[]).map((item, index) => (
                <label className="flex gap-2 text-sm font-bold text-muted" key={item}>
                  <input defaultChecked={index === 0} name="causes" type="checkbox" value={item} />
                  {item}
                </label>
              ))}
            </fieldset>
            <SelectField label="Giving style" name="givingStyle" options={["Evidence-first impact", "Urgent relief", "Long-term livelihood building", "Climate resilience"]} />
            <TextField label="Location preference" name="locationPreference" placeholder="Rajasthan, Karnataka, pan-India..." />
            <SelectField label="Funding comfort" name="fundingComfort" options={["Donations only", "Donations and social loans", "Social loans only"]} defaultValue="Donations and social loans" />
            <SelectField label="Proof sensitivity" name="proofSensitivity" options={["High: I need strong evidence", "Balanced: story plus proof", "Flexible: mission fit matters most"]} />
            <button className="button button-primary w-full" disabled={matchLoading} type="submit">
              {matchLoading ? "Matching..." : "Run AI match"}
            </button>
          </form>
          <StatusText message={matchMessage} />
          <div className="mt-4 grid gap-3">
            {matchLoading && <SkeletonBlock />}
            {matchResult?.matches.map((match, index) => {
              const campaign = getCampaignById(match.campaignId);
              return (
                <button className="muted-panel text-left transition hover:bg-ink hover:text-paper" key={`${match.campaignId}-${index}`} type="button" onClick={() => campaign && navigate(`/campaigns/${campaign.id}`)}>
                  <span className="text-xs font-black uppercase tracking-[0.12em]">#{index + 1} match - {percent(match.score)}</span>
                  <strong className="mt-1 block">{campaign?.title || match.campaignId}</strong>
                  <span className="mt-2 block text-sm">{match.reason}</span>
                </button>
              );
            })}
          </div>
        </aside>
      </div>
    </section>
  );
}

function CampaignCard({ campaign }: { campaign: Campaign }) {
  const { verifications } = useApp();
  const value = progress(campaign.raised, campaign.target);
  return (
    <article className="card group transition duration-200 hover:-translate-y-1 hover:shadow-lift">
      <CampaignVisual campaign={campaign} />
      <div className="mt-4 flex flex-wrap gap-2">
        <span className="chip chip-active">{campaign.cause}</span>
        {campaign.type.map((type) => (
          <span className="chip" key={type}>{type}</span>
        ))}
      </div>
      <h2 className="h3 mt-4">{campaign.title}</h2>
      <p className="copy mt-2">{campaign.summary}</p>
      <p className="mt-3 text-sm font-bold text-muted">{campaign.org} - {campaign.location}</p>
      <VerificationBadges verification={verifications[campaign.id]} compact />
      <ProgressBar value={value} label={`${inr(campaign.raised)} raised`} />
      <div className="mt-5 flex flex-wrap gap-2">
        <Link className="button button-dark flex-1" to={`/campaigns/${campaign.id}`}>View proof</Link>
        <Link className="button button-soft flex-1" to={`/fund?campaign=${campaign.id}`}>Fund now</Link>
      </div>
    </article>
  );
}

function CampaignPage() {
  const { campaignId } = useParams();
  const campaign = getCampaignById(campaignId || "");
  const { verifications, aiStatus, aiStatusError, satisfaction, setSatisfaction, notify } = useApp();
  const [tab, setTab] = useState("Story");
  const [assistantResult, setAssistantResult] = useState<CampaignAssistantResult | null>(null);
  const [assistantMessage, setAssistantMessage] = useState("");
  const [assistantLoading, setAssistantLoading] = useState(false);

  if (!campaign) return <Navigate to="/explore" replace />;

  const activeCampaign = campaign;
  const verification = verifications[activeCampaign.id];
  const tabs = ["Story", "Money Trail", "Proof", "Risk", "Updates", "Ask AI"];

  async function askCampaignAssistant(question: string, focus: string) {
    if (!aiStatus?.aiConfigured) {
      setAssistantMessage(aiStatusError || "Set the server-side AI key to ask real AI questions.");
      return;
    }
    setAssistantLoading(true);
    setAssistantMessage("Asking the backend AI to answer from campaign facts only.");
    try {
      const result = await api.campaignAssistant({ campaignId: activeCampaign.id, question, focus, verification });
      setAssistantResult(result);
      setAssistantMessage("Answer generated from campaign facts and public verification context.");
    } catch (error) {
      setAssistantResult(null);
      setAssistantMessage(error instanceof Error ? error.message : "AI assistant failed.");
    } finally {
      setAssistantLoading(false);
    }
  }

  function saveRating(updateTitle: string, rating: string) {
    setSatisfaction([
      {
        campaignId: activeCampaign.id,
        campaignTitle: activeCampaign.title,
        updateTitle,
        rating,
        createdAt: nowInIndia(),
      },
      ...satisfaction,
    ]);
    notify("Update rating saved locally.");
  }

  return (
    <section className="page-shell">
      <div className="page-grid">
        <div>
          <CampaignVisual campaign={campaign} tall />
          <div className="mt-6 flex flex-wrap gap-2">
            <span className="chip chip-active">Verified organization</span>
            <span className="chip">{campaign.cause}</span>
            {campaign.type.map((type) => (
              <span className="chip" key={type}>{type}</span>
            ))}
          </div>
          <h1 className="h2 mt-4">{campaign.title}</h1>
          <p className="copy mt-3 max-w-3xl">{campaign.summary}</p>
          <VerificationBadges verification={verification} />
          <div className="mt-6 flex gap-2 overflow-x-auto pb-2">
            {tabs.map((item) => (
              <button className={cx("chip shrink-0", tab === item && "chip-active")} key={item} type="button" onClick={() => setTab(item)}>
                {item}
              </button>
            ))}
          </div>
          <div className="mt-5">
            {tab === "Story" && (
              <InfoGrid
                items={[
                  ["Problem", campaign.problem],
                  ["Solution", campaign.solution],
                  ["Expected impact", campaign.impact],
                ]}
              />
            )}
            {tab === "Money Trail" && (
              <div className="card">
                <span className="eyebrow">Where money goes</span>
                <p className="copy mt-2">This ledger shows the current planned use of funds before payment integration.</p>
                <div className="mt-5 grid gap-3">
                  {campaign.usage.map(([label, amount]) => (
                    <div className="muted-panel flex items-center justify-between gap-3" key={label}>
                      <span className="font-bold">{label}</span>
                      <strong>{inr(amount)}</strong>
                    </div>
                  ))}
                </div>
              </div>
            )}
            {tab === "Proof" && (
              <div className="grid gap-5 md:grid-cols-2">
                <ListCard title="Background checks" helper="These are the human-reviewed checks already shown publicly." items={campaign.checks} />
                <ListCard title="Milestone proof plan" helper="Funders can follow these proof points after funding." items={campaign.timeline} />
              </div>
            )}
            {tab === "Risk" && (
              <div className="card">
                <span className="eyebrow">Risk view</span>
                <h2 className="h3 mt-3">{campaign.loan ? `${campaign.loan.interest} social loan` : "Donation-only campaign"}</h2>
                <p className="copy mt-3">
                  {campaign.loan
                    ? campaign.loan.risk
                    : "This campaign does not currently accept public loan pledges. Donations still depend on milestone proof and admin review."}
                </p>
                {campaign.loan && <p className="mt-4 text-sm font-black text-muted">Tenure: {campaign.loan.tenure}</p>}
              </div>
            )}
            {tab === "Updates" && (
              <div className="grid gap-4">
                {campaign.updates.map((update) => (
                  <article className="card" key={update.title}>
                    <span className="eyebrow">{update.date}</span>
                    <h2 className="h3 mt-3">{update.title}</h2>
                    <p className="copy mt-2">{update.body}</p>
                    <p className="mt-3 text-sm font-black text-moss">Evidence: {update.evidence}</p>
                    <div className="mt-4 flex flex-wrap gap-2">
                      {["Clear", "Helpful", "Very reassuring"].map((rating) => (
                        <button className="button button-ghost" key={rating} type="button" onClick={() => saveRating(update.title, rating)}>
                          {rating}
                        </button>
                      ))}
                    </div>
                  </article>
                ))}
              </div>
            )}
            {tab === "Ask AI" && (
              <div className="card">
                <span className="eyebrow">Campaign AI</span>
                <h2 className="h3 mt-3">Ask short trust questions</h2>
                <p className="copy mt-2">AI answers using only this campaign, its updates, and public verification context. It does not guarantee outcomes.</p>
                <div className="mt-5 grid gap-3 sm:grid-cols-3">
                  {[
                    ["Where does money go?", "money"],
                    ["Explain the risk", "risk"],
                    ["Summarize the proof", "proof"],
                  ].map(([label, focus]) => (
                    <button className="button button-soft" disabled={assistantLoading} key={focus} type="button" onClick={() => askCampaignAssistant(label, focus)}>
                      {label}
                    </button>
                  ))}
                </div>
                <StatusText message={assistantMessage} />
                {assistantLoading && <SkeletonBlock />}
                {assistantResult && (
                  <div className="mt-5 grid gap-3">
                    <p className="copy rounded-xl bg-white/70 p-4 font-bold text-ink">{assistantResult.answer}</p>
                    <ListCard title="Key points" helper={assistantResult.confidenceNote} items={assistantResult.keyPoints} />
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
        <aside className="card self-start lg:sticky lg:top-28">
          <span className="eyebrow">Fund this campaign</span>
          <ProgressBar value={progress(campaign.raised, campaign.target)} label={`${inr(campaign.raised)} of ${inr(campaign.target)}`} />
          <div className="mt-5 grid grid-cols-2 gap-3">
            <Metric value={String(campaign.donors)} label="donors" />
            <Metric value={String(campaign.lenders)} label="loan pledges" />
          </div>
          <p className="copy mt-5">Use the demo flow to create a local receipt or loan pledge while backend payments are being built.</p>
          <Link className="button button-primary mt-5 w-full" to={`/fund?campaign=${campaign.id}`}>Fund now</Link>
          <Link className="button button-soft mt-3 w-full" to="/explore">Compare campaigns</Link>
        </aside>
      </div>
    </section>
  );
}

function FundPage() {
  const params = new URLSearchParams(window.location.search);
  const initialCampaignId = params.get("campaign") || defaultCampaignId;
  const { setContributions, setPledges, notify } = useApp();
  const [mode, setMode] = useState<"donate" | "lend">("donate");
  const [campaignId, setCampaignId] = useState(initialCampaignId);
  const [name, setName] = useState("");
  const [amount, setAmount] = useState("1100");
  const [payment, setPayment] = useState("UPI");
  const [tenure, setTenure] = useState("12 months");
  const [acceptedRisk, setAcceptedRisk] = useState(false);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const campaign = getCampaign(campaignId) || campaigns[0];
  const parsedAmount = parseAmount(amount);

  function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    if (!campaign) return;
    if (mode === "donate" && parsedAmount < 100) {
      setMessage("Enter at least INR 100 for a demo donation receipt.");
      return;
    }
    if (mode === "lend" && parsedAmount < 1000) {
      setMessage("Enter at least INR 1,000 for a social loan pledge.");
      return;
    }
    if (mode === "lend" && !campaign.type.includes("Lend")) {
      setMessage("Choose a campaign that accepts loan pledges.");
      return;
    }
    if (mode === "lend" && !acceptedRisk) {
      setMessage("Accept the repayment-risk disclosure before pledging.");
      return;
    }

    setBusy(true);
    setMessage(mode === "donate" ? "Creating your demo impact receipt..." : "Submitting your pledge for partner/manual review...");
    window.setTimeout(() => {
      if (mode === "donate") {
        setContributions((items) => [
          {
            type: "Donation",
            campaignId: campaign.id,
            campaignTitle: campaign.title,
            amount: parsedAmount,
            name: cleanText(name, "Anonymous supporter", 80),
            method: payment,
            receiptId: createId("DON").toUpperCase(),
            createdAt: nowInIndia(),
          },
          ...items,
        ]);
      } else {
        setPledges((items) => [
          {
            type: "Loan pledge",
            campaignId: campaign.id,
            campaignTitle: campaign.title,
            amount: parsedAmount,
            name: cleanText(name, "Anonymous lender", 80),
            tenure,
            status: "Partner/manual review",
            pledgeId: createId("LOAN").toUpperCase(),
            createdAt: nowInIndia(),
          },
          ...items,
        ]);
      }
      setBusy(false);
      setMessage(mode === "donate" ? "Receipt created and saved locally." : "Loan pledge saved for compliant review.");
      notify(mode === "donate" ? "Donation receipt saved." : "Loan pledge saved.");
    }, 650);
  }

  return (
    <section className="page-shell">
      <div className="section-title">
        <div>
          <span className="eyebrow">Fund</span>
          <h1 className="h2 mt-3">Fast giving, careful lending, clear receipts.</h1>
        </div>
        <p className="copy">This demo creates local records now. Real payments and loan compliance can plug into the same steps later.</p>
      </div>
      <div className="page-grid">
        <form className="card grid gap-5" onSubmit={submit}>
          <div className="flex flex-wrap gap-2">
            <button className={cx("chip", mode === "donate" && "chip-active")} type="button" onClick={() => setMode("donate")}>Donate</button>
            <button className={cx("chip", mode === "lend" && "chip-active")} type="button" onClick={() => setMode("lend")}>Pledge loan</button>
          </div>
          <FeatureNote title={mode === "donate" ? "Donation flow" : "Loan pledge flow"} text={mode === "donate" ? "Choose a campaign, amount, and payment method to create a demo receipt." : "Loan pledges are collected first, then reviewed manually with a compliant partner."} />
          <label className="field">
            Campaign
            <select className="input" value={campaignId} onChange={(event) => setCampaignId(event.target.value)}>
              {campaigns
                .filter((item) => mode === "donate" || item.type.includes("Lend"))
                .map((item) => (
                  <option key={item.id} value={item.id}>{item.title}</option>
                ))}
            </select>
          </label>
          <label className="field">
            Your name
            <input className="input" value={name} onChange={(event) => setName(event.target.value)} placeholder="Your name" />
          </label>
          <div className="grid gap-2 sm:grid-cols-4">
            {[501, 1100, 2500, 5000].map((value) => (
              <button className={cx("chip", Number(amount) === value && "chip-active")} key={value} type="button" onClick={() => setAmount(String(value))}>
                {inr(value)}
              </button>
            ))}
          </div>
          <label className="field">
            Amount
            <input className="input" inputMode="numeric" value={amount} onChange={(event) => setAmount(event.target.value)} placeholder="Enter INR amount" />
          </label>
          {mode === "donate" ? (
            <SelectField controlled label="Payment method" name="payment" options={["UPI", "Card", "Net banking"]} value={payment} onChange={setPayment} />
          ) : (
            <>
              <SelectField controlled label="Preferred tenure" name="tenure" options={["6 months", "12 months", "18 months"]} value={tenure} onChange={setTenure} />
              <label className="flex gap-3 rounded-xl border border-ink/10 bg-white/60 p-4 text-sm font-bold text-muted">
                <input checked={acceptedRisk} onChange={(event) => setAcceptedRisk(event.target.checked)} type="checkbox" />
                I understand this is a social loan pledge with repayment risk and manual partner review.
              </label>
            </>
          )}
          <button className={cx("button w-full", mode === "donate" ? "button-primary" : "button-dark")} disabled={busy} type="submit">
            {busy ? "Saving..." : mode === "donate" ? "Create impact receipt" : "Submit loan pledge"}
          </button>
          <StatusText message={message} />
        </form>
        <aside className="card self-start lg:sticky lg:top-28">
          <span className="eyebrow">Live preview</span>
          <h2 className="h3 mt-3">{mode === "donate" ? "Impact receipt" : "Loan pledge note"}</h2>
          <p className="copy mt-2">Review what will be saved before you submit the demo flow.</p>
          <div className="mt-5 grid gap-3">
            <ReceiptRow label="Campaign" value={campaign.title} />
            <ReceiptRow label="Supporter" value={name || "Anonymous supporter"} />
            <ReceiptRow label="Amount" value={inr(parsedAmount)} />
            <ReceiptRow label={mode === "donate" ? "Payment" : "Tenure"} value={mode === "donate" ? payment : tenure} />
            <ReceiptRow label="Status" value={mode === "donate" ? "Demo receipt ready" : "Partner/manual review"} />
          </div>
        </aside>
      </div>
    </section>
  );
}

function NgoPage() {
  const { onboarding, setOnboarding, adminOrganizations, setAdminOrganizations, notify } = useApp();
  const [step, setStep] = useState(0);
  const [message, setMessage] = useState("");
  const updateDraft = (patch: Partial<OnboardingDraft>) => {
    setOnboarding((current) => ({ ...current, ...patch }));
    setMessage("Draft saved locally.");
  };
  const canApprove = ADMIN_REQUIRED_CHECKS.every((name) => Boolean(onboarding[name]));

  function submit() {
    const orgName = cleanText(onboarding.orgName, "New invited organization", 100);
    setAdminOrganizations([
      {
        id: createId("draft"),
        name: orgName,
        status: canApprove ? "Ready for admin review" : "Missing required checks",
        notes: canApprove
          ? "All onboarding checklist items are marked ready. Admin must still review evidence."
          : "Invite accepted, but the organization must finish required checks before approval.",
        canApprove,
      },
      ...adminOrganizations,
    ]);
    setMessage(`${orgName} submitted for admin review.`);
    notify("NGO onboarding submitted to admin queue.");
  }

  return (
    <section className="page-shell">
      <div className="section-title">
        <div>
          <span className="eyebrow">NGO onboarding</span>
          <h1 className="h2 mt-3">Smooth for good actors, strict enough for trust.</h1>
        </div>
        <p className="copy">Each step explains what is needed so organizations know how to get campaign-ready.</p>
      </div>
      <div className="page-grid">
        <div className="card">
          <div className="grid grid-cols-4 gap-2">
            {["Invite", "Basics", "Checks", "Campaign"].map((label, index) => (
              <button className={cx("chip", step === index && "chip-active")} key={label} type="button" onClick={() => setStep(index)}>
                {index + 1}
              </button>
            ))}
          </div>
          <div className="mt-6 grid gap-4">
            {step === 0 && (
              <>
                <FeatureNote title="Accept invite" text="Only invited organizations can submit profiles in this MVP." />
                <TextField controlled label="Invite code" name="inviteCode" placeholder="SAHAAYA-INVITE-2026" value={onboarding.inviteCode || ""} onChange={(value) => updateDraft({ inviteCode: value })} />
                <TextField controlled label="Primary contact email" name="contactEmail" placeholder="founder@example.org" value={onboarding.contactEmail || ""} onChange={(value) => updateDraft({ contactEmail: value })} />
              </>
            )}
            {step === 1 && (
              <>
                <FeatureNote title="Organization basics" text="These details help admins match legal documents to the public campaign owner." />
                <TextField controlled label="Organization name" name="orgName" placeholder="Udaan Learning Trust" value={onboarding.orgName || ""} onChange={(value) => updateDraft({ orgName: value })} />
                <SelectField controlled label="Legal type" name="legalType" options={["Registered Trust", "Section 8 Company", "Society", "Social enterprise"]} value={onboarding.legalType || "Registered Trust"} onChange={(value) => updateDraft({ legalType: value })} />
                <TextField controlled label="City and state" name="location" placeholder="Jaipur, Rajasthan" value={onboarding.location || ""} onChange={(value) => updateDraft({ location: value })} />
              </>
            )}
            {step === 2 && (
              <>
                <FeatureNote title="Background check pack" text="Mark what is ready before admin or AI-assisted verification reviews the evidence." />
                <Checklist
                  values={onboarding}
                  onChange={updateDraft}
                  items={[
                    ["panCheck", "PAN and bank validation documents ready"],
                    ["signatoryCheck", "Authorized signatory ID ready"],
                    ["teamCheck", "Trustee or team list ready"],
                    ["referenceCheck", "Two references ready"],
                    ["pastWorkCheck", "Past-work proof and impact photos ready"],
                    ["videoCheck", "First-campaign video or site evidence ready"],
                  ]}
                />
              </>
            )}
            {step === 3 && (
              <>
                <FeatureNote title="First campaign draft" text="A clear first draft helps admins understand the need, proof plan, and funding amount." />
                <TextField controlled label="Campaign title" name="campaignTitle" placeholder="Solar study rooms for girls' hostels" value={onboarding.campaignTitle || ""} onChange={(value) => updateDraft({ campaignTitle: value })} />
                <TextField controlled label="Funding need" name="fundingNeed" placeholder="1800000" value={onboarding.fundingNeed || ""} onChange={(value) => updateDraft({ fundingNeed: value })} />
                <label className="field">
                  Expected impact
                  <textarea className="input min-h-32" value={onboarding.expectedImpact || ""} onChange={(event) => updateDraft({ expectedImpact: event.target.value })} placeholder="Describe who benefits and what proof you can share." />
                </label>
              </>
            )}
          </div>
          <div className="mt-6 flex flex-wrap gap-2">
            <button className="button button-soft" type="button" onClick={() => setStep(Math.max(0, step - 1))}>Back</button>
            <button className="button button-dark" type="button" onClick={() => setStep(Math.min(3, step + 1))}>Next</button>
            <button className="button button-primary" type="button" onClick={submit}>Submit for admin review</button>
          </div>
          <StatusText message={message} />
        </div>
        <aside className="card self-start lg:sticky lg:top-28">
          <span className="eyebrow">Readiness</span>
          <h2 className="h3 mt-3">{canApprove ? "Ready for admin review" : "Checks still missing"}</h2>
          <p className="copy mt-2">AI can assist the admin later, but documents and evidence still need human review.</p>
          <div className="mt-5 grid gap-3">
            {ADMIN_REQUIRED_CHECKS.map((key) => (
              <div className="muted-panel flex items-center justify-between gap-3" key={key}>
                <span className="text-sm font-bold">{labelStatus(key)}</span>
                <strong>{onboarding[key] ? "Ready" : "Missing"}</strong>
              </div>
            ))}
          </div>
        </aside>
      </div>
    </section>
  );
}

function AdminPage() {
  const { adminOrganizations, setAdminOrganizations, aiStatus, aiStatusError, refreshVerification, notify } = useApp();
  const [organizationId, setOrganizationId] = useState(adminOrganizations[0]?.id || "");
  const [campaignId, setCampaignId] = useState(defaultCampaignId);
  const [requestedBadges, setRequestedBadges] = useState(badgeTypes);
  const [notes, setNotes] = useState("");
  const [files, setFiles] = useState<FileList | null>(null);
  const [result, setResult] = useState<VerificationResult | null>(null);
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);
  const orgOptions = getOrganizationOptions(adminOrganizations);

  function updateOrg(id: string, action: "approve" | "changes" | "flag") {
    setAdminOrganizations((items) =>
      items.map((org) => {
        if (org.id !== id) return org;
        if (action === "approve" && org.canApprove) {
          return { ...org, status: "Approved", notes: "Organization can now submit campaigns for manual approval." };
        }
        if (action === "changes") {
          return { ...org, status: "Needs changes", notes: "Admin requested clearer documents or evidence before approval.", canApprove: false };
        }
        return { ...org, status: "Risk flagged", notes: "Hidden from public surfaces until trust safety review is complete.", canApprove: false };
      }),
    );
    notify("Admin queue updated.");
  }

  async function runVerification(event: FormEvent) {
    event.preventDefault();
    if (!aiStatus?.aiConfigured) {
      setMessage(aiStatusError || "Set the server-side AI key to run real AI verification.");
      return;
    }
    setLoading(true);
    setMessage("Preparing evidence for server-side AI verification.");
    try {
      const evidenceFiles = await Promise.all(
        Array.from(files || []).map(async (file) => ({
          filename: file.name,
          mimeType: file.type,
          sizeBytes: file.size,
          label: file.name,
          data: await fileToBase64(file),
        })),
      );
      const response = await api.verifyNgo({ organizationId, campaignId, requestedBadges, notes, evidenceFiles });
      setResult(response);
      setMessage(`${response.publishedBadges?.length || 0} public badge(s) passed the evidence threshold.`);
      await refreshVerification(campaignId);
      notify("AI verification completed.");
    } catch (error) {
      setResult(null);
      setMessage(error instanceof Error ? error.message : "Verification failed.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="page-shell">
      <div className="section-title">
        <div>
          <span className="eyebrow">Admin trust desk</span>
          <h1 className="h2 mt-3">Verification, approvals, disbursement, and risk in one console.</h1>
        </div>
        <p className="copy">AI assists review and badge suggestions. Admins still decide what is safe to publish.</p>
      </div>
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1.1fr)_minmax(360px,0.9fr)]">
        <form className="card grid gap-4" onSubmit={runVerification}>
          <div>
            <span className="eyebrow">AI verification copilot</span>
            <h2 className="h3 mt-3">Review NGO evidence</h2>
            <p className="copy mt-2">Upload small evidence files and notes. Public badges require 90%+ confidence and citations.</p>
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            <SelectField controlled label="Organization" name="organizationId" options={orgOptions.map((org) => org.name)} value={orgOptions.find((org) => org.id === organizationId)?.name || orgOptions[0]?.name || ""} onChange={(name) => setOrganizationId(orgOptions.find((org) => org.name === name)?.id || "")} />
            <SelectField controlled label="Campaign" name="campaignId" options={campaigns.map((campaign) => campaign.title)} value={getCampaignById(campaignId)?.title || campaigns[0]?.title || ""} onChange={(title) => setCampaignId(campaigns.find((campaign) => campaign.title === title)?.id || defaultCampaignId)} />
          </div>
          <fieldset className="grid gap-2 rounded-xl border border-ink/10 p-3 sm:grid-cols-2">
            <legend className="px-1 text-sm font-black">Requested public badges</legend>
            {badgeTypes.map((type) => (
              <label className="flex gap-2 text-sm font-bold text-muted" key={type}>
                <input
                  checked={requestedBadges.includes(type)}
                  onChange={(event) =>
                    setRequestedBadges((items) =>
                      event.target.checked ? [...items, type] : items.filter((item) => item !== type),
                    )
                  }
                  type="checkbox"
                />
                {BADGE_LABELS[type]}
              </label>
            ))}
          </fieldset>
          <label className="field">
            Reviewer notes
            <textarea className="input min-h-32" value={notes} onChange={(event) => setNotes(event.target.value)} placeholder="Summarize document facts, references called, bank/PAN consistency, and evidence context." />
          </label>
          <label className="field">
            Evidence files
            <input className="input" multiple accept=".txt,.pdf,.png,.jpg,.jpeg,.webp" type="file" onChange={(event) => setFiles(event.target.files)} />
          </label>
          <button className="button button-dark w-full" disabled={loading} type="submit">{loading ? "Reviewing..." : "Run AI verification"}</button>
          <StatusText message={message} />
          {loading && <SkeletonBlock />}
          {result && <VerificationOutput result={result} />}
        </form>
        <div className="grid gap-5">
          <div className="card">
            <div className="flex items-center justify-between gap-3">
              <h2 className="h3">Organization queue</h2>
              <span className="chip">{adminOrganizations.length} pending</span>
            </div>
            <p className="copy mt-2">Approve only when required checks are complete.</p>
            <div className="mt-5 grid gap-3">
              {adminOrganizations.map((org) => (
                <article className="muted-panel" key={org.id}>
                  <strong>{org.name}</strong>
                  <p className="mt-1 text-sm font-bold text-muted">{org.status}</p>
                  <p className="mt-2 text-sm text-muted">{org.notes}</p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button className="button button-ghost" disabled={!org.canApprove} type="button" onClick={() => updateOrg(org.id, "approve")}>Approve</button>
                    <button className="button button-soft" type="button" onClick={() => updateOrg(org.id, "changes")}>Need changes</button>
                    <button className="button button-soft" type="button" onClick={() => updateOrg(org.id, "flag")}>Flag risk</button>
                  </div>
                </article>
              ))}
            </div>
          </div>
          <OpsPanels />
        </div>
      </div>
    </section>
  );
}

function MarketPage() {
  const { aiStatus, aiStatusError } = useApp();
  const [result, setResult] = useState<SurveyAnalysis | null>(null);
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!aiStatus?.aiConfigured) {
      setMessage(aiStatusError || "Set the server-side AI key to run real survey intelligence.");
      return;
    }
    const form = new FormData(event.currentTarget);
    const responses = String(form.get("responses") || "")
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean);
    if (!responses.length) {
      setMessage("Paste at least one response, one per line.");
      return;
    }
    setLoading(true);
    setMessage("Reading responses for demand signals, objections, and proof gaps.");
    try {
      const analysis = await api.surveyAnalysis({
        title: cleanText(form.get("title"), "Untitled survey", 120),
        campaignId: form.get("campaignId"),
        questions: form.get("questions"),
        responses,
      });
      setResult(analysis);
      setMessage("Survey intelligence generated.");
    } catch (error) {
      setResult(null);
      setMessage(error instanceof Error ? error.message : "Survey analysis failed.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="page-shell">
      <div className="section-title">
        <div>
          <span className="eyebrow">Market survey intelligence</span>
          <h1 className="h2 mt-3">Help social enterprises prove demand before they raise.</h1>
        </div>
        <p className="copy">Paste responses from buyers or beneficiaries. AI extracts signal, not certainty.</p>
      </div>
      <div className="page-grid">
        <form className="card grid gap-4" onSubmit={submit}>
          <FeatureNote title="Analyze market signal" text="Use this before approving loan-ready campaigns or enterprise fundraisers." />
          <TextField label="Survey title" name="title" placeholder="Millet buyer validation survey" />
          <label className="field">
            Related campaign
            <select className="input" name="campaignId" defaultValue={defaultCampaignId}>
              {campaigns.map((campaign) => (
                <option key={campaign.id} value={campaign.id}>{campaign.title}</option>
              ))}
            </select>
          </label>
          <label className="field">
            Survey questions
            <textarea className="input min-h-24" name="questions" placeholder="What problem are you solving? What price feels acceptable? What would stop you from buying?" />
          </label>
          <label className="field">
            Responses
            <textarea className="input min-h-44" name="responses" placeholder="Paste one response per line." />
          </label>
          <button className="button button-primary w-full" disabled={loading} type="submit">{loading ? "Analyzing..." : "Run survey intelligence"}</button>
          <StatusText message={message} />
        </form>
        <aside className="card self-start">
          <span className="eyebrow">Output</span>
          <h2 className="h3 mt-3">Campaign readiness</h2>
          <p className="copy mt-2">Results are grouped so the team can decide what proof to collect next.</p>
          {loading && <SkeletonBlock />}
          {!result && !loading && <EmptyState title="No analysis yet" text="Run survey intelligence to see demand signals, objections, and proof recommendations." />}
          {result && (
            <div className="mt-5 grid gap-4">
              <div className="muted-panel">
                <strong>{labelStatus(result.campaignReadiness)}</strong>
                <p className="copy mt-2">{result.summary}</p>
              </div>
              <ListBlock title="Demand signals" items={result.demandSignals} />
              <ListBlock title="Repeated objections" items={result.repeatedObjections} />
              <ListBlock title="Willingness-to-pay clues" items={result.willingnessToPayClues} />
              <ListBlock title="Segments" items={result.segments} />
              <ListBlock title="Proof to strengthen fundraising" items={result.recommendedProof} />
            </div>
          )}
        </aside>
      </div>
    </section>
  );
}

function TrustPage() {
  return (
    <section className="page-shell">
      <div className="section-title">
        <div>
          <span className="eyebrow">Trust center</span>
          <h1 className="h2 mt-3">Simple answers before and after funding.</h1>
        </div>
        <p className="copy">These short notes reduce anxiety and explain how the product should be used.</p>
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        <HowCard title="How do I know the NGO is real?" text="Public organizations must pass invite review, legal checks, bank/PAN review, references, and first-campaign evidence review." />
        <HowCard title="Where does my money go?" text="Each campaign shows a usage ledger, milestone plan, and verified updates with evidence labels." />
        <HowCard title="Are loans guaranteed?" text="No. Social loans carry repayment risk and must go through partner/manual review before real disbursement." />
        <HowCard title="What does AI do?" text="AI explains, summarizes, and assists review. It does not process payments or replace human approval." />
      </div>
    </section>
  );
}

function CampaignVisual({ campaign, tall = false }: { campaign: Campaign; tall?: boolean }) {
  const palette: Record<Cause, string> = {
    Education: "from-river to-marigold",
    Climate: "from-river to-moss",
    Livelihood: "from-clay to-marigold",
    Health: "from-moss to-coral",
  };
  return (
    <div className={cx("relative overflow-hidden rounded-2xl bg-gradient-to-br p-5 text-white", palette[campaign.cause], tall ? "min-h-72" : "min-h-48")}>
      <div className="relative z-10 flex h-full flex-col justify-between gap-10">
        <div>
          <span className="rounded-full bg-white/20 px-3 py-1 text-xs font-black uppercase tracking-[0.12em]">{campaign.cause}</span>
          <p className="mt-3 max-w-sm text-sm font-bold text-white/85">{campaign.location}</p>
        </div>
        <CampaignScene cause={campaign.cause} />
      </div>
    </div>
  );
}

function CampaignScene({ cause }: { cause: Cause }) {
  return (
    <svg className="ml-auto h-32 w-48 max-w-full" viewBox="0 0 240 150" role="img" aria-label={`${cause} campaign visual`}>
      <rect x="10" y="105" width="220" height="18" rx="9" fill="rgba(255,255,255,.28)" />
      {cause === "Education" && (
        <>
          <rect x="34" y="48" width="80" height="58" rx="8" fill="rgba(255,255,255,.32)" />
          <rect x="49" y="63" width="18" height="16" rx="3" fill="rgba(255,255,255,.72)" />
          <rect x="80" y="63" width="18" height="16" rx="3" fill="rgba(255,255,255,.72)" />
          <path d="M138 102 172 36l34 66Z" fill="rgba(255,255,255,.42)" />
          <path d="M146 85h52" stroke="rgba(255,255,255,.78)" strokeWidth="6" />
        </>
      )}
      {cause === "Climate" && (
        <>
          <rect x="36" y="70" width="70" height="36" rx="6" fill="rgba(255,255,255,.34)" />
          <path d="M124 105c12-38 44-58 78-64-2 39-25 66-78 64Z" fill="rgba(255,255,255,.55)" />
          <path d="M143 91c13-18 30-31 50-41" stroke="rgba(67,108,75,.8)" strokeWidth="5" strokeLinecap="round" />
        </>
      )}
      {cause === "Livelihood" && (
        <>
          <circle cx="64" cy="76" r="30" fill="rgba(255,255,255,.34)" />
          <path d="M126 104V58h64v46" fill="rgba(255,255,255,.42)" />
          <path d="M135 68h46M135 82h46M135 96h46" stroke="rgba(255,255,255,.78)" strokeWidth="5" />
        </>
      )}
      {cause === "Health" && (
        <>
          <rect x="42" y="62" width="104" height="43" rx="10" fill="rgba(255,255,255,.42)" />
          <circle cx="65" cy="109" r="10" fill="rgba(255,255,255,.75)" />
          <circle cx="127" cy="109" r="10" fill="rgba(255,255,255,.75)" />
          <path d="M180 42v52M154 68h52" stroke="rgba(255,255,255,.72)" strokeWidth="14" strokeLinecap="round" />
        </>
      )}
    </svg>
  );
}

function VerificationBadges({ verification, compact = false }: { verification?: PublicVerification; compact?: boolean }) {
  const badges = verification?.badges || [];
  return (
    <div className={cx("mt-4 flex flex-wrap gap-2", compact && "min-h-8")}>
      {!badges.length && <span className="chip">No public AI badge yet</span>}
      {badges.map((badge) => (
        <span className="chip bg-moss/10 text-moss" key={badge.type}>
          {BADGE_LABELS[badge.type] || badge.label} {percent(badge.confidence)}
        </span>
      ))}
    </div>
  );
}

function VerificationOutput({ result }: { result: VerificationResult }) {
  return (
    <div className="grid gap-4">
      <div className="muted-panel">
        <strong>{labelStatus(result.recommendedStatus)}</strong>
        <ProgressBar value={Math.round(result.overallConfidence * 100)} label={`${percent(result.overallConfidence)} overall confidence`} />
        <p className="copy mt-2">{result.adminSummary}</p>
        <p className="mt-3 text-xs font-bold text-muted">{result.publicSummary}</p>
      </div>
      <ListBlock title="Missing items" items={result.missingItems} />
      <ListBlock title="Risk flags" items={result.riskFlags} />
      <ListBlock title="Published badges" items={(result.publishedBadges || []).map((badge) => `${badge.label} (${percent(badge.confidence)})`)} />
    </div>
  );
}

function OpsPanels() {
  return (
    <div className="grid gap-5">
      <div className="card">
        <h2 className="h3">Campaign approvals</h2>
        <p className="copy mt-2">Unapproved campaigns stay hidden from public discovery.</p>
        <ListBlock title="Manual gate" items={["Water ATMs waiting for first-site video", "Millet collective partner approval pending"]} />
      </div>
      <div className="card">
        <h2 className="h3">Disbursement tracker</h2>
        <p className="copy mt-2">Milestones help admins release money only when proof is ready.</p>
        <ProgressBar value={72} label="Solar kits batch 1" />
        <ProgressBar value={45} label="Sewing center equipment" />
        <ProgressBar value={89} label="Mobile health camp" />
      </div>
    </div>
  );
}

function InfoGrid({ items }: { items: [string, string][] }) {
  return (
    <div className="grid gap-5 md:grid-cols-3">
      {items.map(([title, text]) => (
        <article className="card" key={title}>
          <span className="eyebrow">{title}</span>
          <p className="copy mt-3">{text}</p>
        </article>
      ))}
    </div>
  );
}

function ListCard({ title, helper, items }: { title: string; helper: string; items: string[] }) {
  return (
    <article className="card">
      <span className="eyebrow">{title}</span>
      <p className="copy mt-2">{helper}</p>
      <ListBlock title="" items={items} />
    </article>
  );
}

function ListBlock({ title, items }: { title: string; items: string[] }) {
  return (
    <div className="mt-4 grid gap-2">
      {title && <strong>{title}</strong>}
      {!items.length && <span className="muted-panel text-sm font-bold text-muted">No items returned yet.</span>}
      {items.map((item) => (
        <span className="muted-panel text-sm font-bold text-muted" key={item}>{item}</span>
      ))}
    </div>
  );
}

function Metric({ value, label }: { value: string; label: string }) {
  return (
    <div className="rounded-xl bg-white/70 p-4">
      <strong className="block font-display text-2xl leading-none">{value}</strong>
      <span className="mt-1 block text-xs font-black uppercase tracking-[0.1em] text-muted">{label}</span>
    </div>
  );
}

function HowCard({ title, text }: { title: string; text: string }) {
  return (
    <article className="card">
      <h2 className="h3">{title}</h2>
      <p className="copy mt-2">{text}</p>
    </article>
  );
}

function FeatureNote({ title, text }: { title: string; text: string }) {
  return (
    <div className="rounded-xl border border-river/15 bg-river/10 p-4">
      <strong className="text-river">{title}</strong>
      <p className="mt-1 text-sm font-semibold leading-6 text-muted">{text}</p>
    </div>
  );
}

function ProgressBar({ value, label }: { value: number; label: string }) {
  return (
    <div className="mt-5">
      <div className="mb-2 flex items-center justify-between gap-3 text-sm font-black text-muted">
        <span>{label}</span>
        <span>{value}%</span>
      </div>
      <div className="h-3 overflow-hidden rounded-full bg-ink/10">
        <span className="progress-fill block h-full rounded-full bg-gradient-to-r from-clay via-marigold to-moss" style={{ width: `${value}%` }} />
      </div>
    </div>
  );
}

function EmptyState({ title, text }: { title: string; text: string }) {
  return (
    <div className="rounded-2xl border border-dashed border-ink/20 bg-white/55 p-5">
      <strong>{title}</strong>
      <p className="copy mt-1">{text}</p>
    </div>
  );
}

function SkeletonBlock() {
  return (
    <div className="mt-4 grid gap-3">
      <div className="skeleton h-16 rounded-xl" />
      <div className="skeleton h-24 rounded-xl" />
    </div>
  );
}

function StatusText({ message }: { message: string }) {
  if (!message) return null;
  return <p className="mt-3 min-h-6 text-sm font-black text-clay">{message}</p>;
}

function TextField({
  label,
  name,
  placeholder,
  value,
  onChange,
  controlled = false,
}: {
  label: string;
  name: string;
  placeholder?: string;
  value?: string;
  onChange?: (value: string) => void;
  controlled?: boolean;
}) {
  return (
    <label className="field">
      {label}
      <input
        className="input"
        name={name}
        onChange={(event) => onChange?.(event.target.value)}
        placeholder={placeholder}
        value={controlled ? value || "" : undefined}
      />
    </label>
  );
}

function SelectField({
  label,
  name,
  options,
  defaultValue,
  value,
  onChange,
  controlled = false,
}: {
  label: string;
  name: string;
  options: string[];
  defaultValue?: string;
  value?: string;
  onChange?: (value: string) => void;
  controlled?: boolean;
}) {
  return (
    <label className="field">
      {label}
      <select
        className="input"
        defaultValue={controlled ? undefined : defaultValue}
        name={name}
        onChange={(event) => onChange?.(event.target.value)}
        value={controlled ? value : undefined}
      >
        {options.map((option) => (
          <option key={option}>{option}</option>
        ))}
      </select>
    </label>
  );
}

function Checklist({
  values,
  onChange,
  items,
}: {
  values: OnboardingDraft;
  onChange: (patch: Partial<OnboardingDraft>) => void;
  items: [keyof OnboardingDraft, string][];
}) {
  return (
    <div className="grid gap-2">
      {items.map(([key, label]) => (
        <label className="flex gap-3 rounded-xl bg-ink/[0.055] p-3 text-sm font-bold text-muted" key={key}>
          <input checked={Boolean(values[key])} onChange={(event) => onChange({ [key]: event.target.checked })} type="checkbox" />
          {label}
        </label>
      ))}
    </div>
  );
}

function ReceiptRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="muted-panel flex items-center justify-between gap-4">
      <span className="text-sm font-bold text-muted">{label}</span>
      <strong className="text-right">{value}</strong>
    </div>
  );
}

function getOrganizationOptions(admins: AdminOrganization[]) {
  const seen = new Set<string>();
  const items: Array<{ id: string; name: string }> = [];
  const add = (id: string, name: string) => {
    const key = name.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    items.push({ id, name });
  };
  admins.forEach((org) => add(org.id, org.name));
  campaigns.forEach((campaign) => add(campaign.org.toLowerCase().replace(/[^a-z0-9]+/g, "-"), campaign.org));
  return items;
}

function cx(...items: Array<string | false | null | undefined>) {
  return items.filter(Boolean).join(" ");
}
