import React, { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { QueryClient, QueryClientProvider, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { BrowserRouter, Link, Navigate, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import type { Dispatch, SetStateAction } from "react";
import type { LucideIcon } from "lucide-react";
import { apiRequest, ApiError } from "./api";
import type { AuthUser, Player, SeniorTeam, Team } from "./api";
import { AccountSettingsPage } from "./account-settings";
import { AdminAcademyApplicationsPage, PublicAcademyApplicationPage } from "./academy-applications";
import { AdminCoachApplicationsPage, PublicCoachApplicationPage } from "./coach-applications";
import {
  Menu, X, Search, ChevronDown, ChevronRight, ArrowRight, ArrowUpRight,
  CalendarDays, MapPin, Clock3, Users, Shield, Trophy, GraduationCap,
  Newspaper, Image, BarChart3, Settings, Bell, UserCircle, Home,
  ClipboardList, Plus, CheckCircle2, CircleAlert, FileText, LogOut,
  Activity, Filter, MoreHorizontal, Eye, EyeOff, Pencil, Download, Mail,
  Instagram, Youtube, Facebook, Twitter, Play, ArrowLeft, UserRound,
  CalendarCheck, Dumbbell, Handshake, UserCog
} from "lucide-react";
import "./styles.css";

const publicAppUrl = (import.meta.env.VITE_PUBLIC_URL ?? "http://localhost:4173").replace(/\/$/, "");
const managementAppUrl = (import.meta.env.VITE_MANAGEMENT_URL ?? "http://localhost:4174").replace(/\/$/, "");

const ASSETS = {
  hero: "https://images.unsplash.com/photo-1522778119026-d647f0596c20?auto=format&fit=crop&w=1800&q=85",
  training: "https://images.unsplash.com/photo-1517466787929-bc90951d0974?auto=format&fit=crop&w=900&q=80",
  fans: "https://images.unsplash.com/photo-1522778119026-d647f0596c20?auto=format&fit=crop&w=900&q=80",
  academy: "https://images.unsplash.com/photo-1574629810360-7efbbe195018?auto=format&fit=crop&w=900&q=80",
  player: "https://images.unsplash.com/photo-1517466787929-bc90951d0974?auto=format&fit=crop&w=1000&q=80"
};

const navItems = ["Home", "The Club", "Teams", "Match Centre", "News", "Academy", "Community", "Partners"];
const publicRoutes = ["/", "/club", "/teams", "/matches", "/news", "/academy", "/community", "/partners", "/academy/apply", "/academy/coach-apply"];
const authQueryKey = ["auth", "me"];

function safePublicReturnTo(value: string | null): string {
  return value && value.startsWith("/") &&
    !value.startsWith("//") &&
    !value.startsWith("/admin")
    ? value
    : "/";
}
const playersQueryKey = ["players"];
const teamsQueryKey = ["teams"];

async function getCurrentUser(): Promise<AuthUser | null> {
  try {
    return await apiRequest<AuthUser>("/auth/me");
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) return null;
    throw error;
  }
}

function Crest({ small = false }) {
  return <img className={`crest ${small ? "crest-small" : ""}`} src="/fc-kolhan-crest.png" alt="" aria-hidden="true" />;
}

function Brand({ light = false, homeLink = false }) {
  const content = (
    <>
      <Crest small />
      <div>
        <div className="brand-name">FC KOLHAN</div>
        <div className="brand-sub">FOOTBALL CLUB · EST. 2024</div>
      </div>
    </>
  );

  const className = `brand ${light ? "brand-light" : ""}`;

  return homeLink ? (
    <Link to="/" className={className} aria-label="FC Kolhan Home">
      {content}
    </Link>
  ) : (
    <div className={className}>
      {content}
    </div>
  );
}

function PublicHeader() {
  const [open, setOpen] = useState(false);
  const [academyOpen, setAcademyOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const authQuery = useQuery<AuthUser | null>({
    queryKey: authQueryKey,
    queryFn: getCurrentUser,
    retry: false,
    staleTime: 60_000
  });

  const logoutMutation = useMutation({
    mutationFn: () => apiRequest<{ ok: boolean }>("/auth/logout", { method: "POST" }),
    onSuccess: () => queryClient.clear(),
    onError: () => {
      setProfileOpen(true);
      setOpen(true);
    }
  });

  const user = authQuery.data;

  const profileInitials = user
    ? (user.displayName?.trim()
        ? user.displayName.trim().split(/\s+/).slice(0, 2).map(part => part[0]).join("")
        : user.email[0]
      ).toUpperCase()
    : "";

  const closeMobileMenu = () => {
    setOpen(false);
    setAcademyOpen(false);
  };

  const accountDetails = user && (
    <div className="public-menu-account">
      <strong>{user.displayName || user.email}</strong>
      <span>{user.email}</span>
      {user.designation && <span>{user.designation}</span>}
      <small>{user.role === "PUBLIC" ? "Public account" : `${user.role.toLowerCase()} account`} · Signed in</small>
      {logoutMutation.isError && (
        <span className="public-menu-error" role="alert">{logoutMutation.error.message}</span>
      )}
    </div>
  );

  const academyLinks = (
    <>
      <Link to="/academy/apply" onClick={closeMobileMenu}>Be a player</Link>
      <Link to="/academy/coach-apply" onClick={closeMobileMenu}>Be a coach</Link>
    </>
  );

  return (
    <header className="public-header">
      <Brand homeLink />

      <nav className={`public-nav ${open ? "nav-open" : ""}`}>
               {/* Mobile account details */}
<div className="public-mobile-account">
  {user ? (
    accountDetails
  ) : (
    <div className="public-mobile-auth-links">
      <Link to="/login" onClick={closeMobileMenu}>Login</Link>
      <Link to="/register" onClick={closeMobileMenu}>Sign up</Link>
    </div>
  )}
</div>
        {navItems.map((item, i) => item === "Academy" ? (
          <div className={`nav-dropdown ${academyOpen ? "academy-open" : ""}`} key={item}>
            <div className="nav-dropdown-trigger">
              <Link to="/academy" onClick={closeMobileMenu}>Academy</Link>
              <button
                type="button"
                className="nav-dropdown-toggle"
                aria-label="Toggle Academy submenu"
                aria-expanded={academyOpen}
                onClick={() => setAcademyOpen(current => !current)}
              >
                <ChevronDown size={13} />
              </button>
            </div>
            <div className="nav-dropdown-menu" aria-label="Academy options">
              {academyLinks}
            </div>
          </div>
        ) : (
          <Link key={item} to={publicRoutes[i]} onClick={closeMobileMenu}>
            {item}
            {["The Club", "Teams", "Match Centre", "Community"].includes(item) && <ChevronDown size={12} />}
          </Link>
        ))}

        <a className="nav-contact" href="/#contact" onClick={closeMobileMenu}>Contact</a>
        {/* Mobile account actions */}
{user && (
  <div className="public-mobile-actions">
    <button
      type="button"
      className="public-mobile-settings"
      onClick={() => {
       closeMobileMenu();
       navigate("/account/settings");
}}
    >
      <Settings size={16} />
      Settings
    </button>

    <button
      type="button"
      className="public-mobile-logout"
      disabled={logoutMutation.isPending}
      onClick={() => logoutMutation.mutate()}
    >
      <LogOut size={16} />
      {logoutMutation.isPending ? "Logging out..." : "Logout"}
    </button>
  </div>
)}
      </nav>

      {/* Desktop-only profile dropdown */}
      <div className="public-account-actions">
        {authQuery.isError && (
          <span className="public-account-error" role="alert" title={authQuery.error.message}>
            Profile unavailable
          </span>
        )}

        {user ? (
          <div className="profile-popover-wrap">
            <button
              className="public-account-button public-profile-avatar"
              type="button"
              aria-label="Profile"
              aria-expanded={profileOpen}
              title="Profile"
              onClick={() => setProfileOpen(current => !current)}
            >
              {user.profileImageUrl ? (
                 <img src={user.profileImageUrl} alt="" />
                 ) : (
                 profileInitials
                 )}
            </button>

            {profileOpen && (
              <div className="profile-popover" role="dialog" aria-label="Profile">
                {accountDetails}
                <div className="public-profile-divider" />
                <button
                  type="button"
                  className="public-profile-settings"
                  onClick={() => {
                     setProfileOpen(false);
                     navigate("/account/settings");
}}
                >
                  <Settings size={16} />
                  Settings
                </button>
                <button
                  type="button"
                  className="public-profile-logout"
                  disabled={logoutMutation.isPending}
                  onClick={() => logoutMutation.mutate()}
                >
                  <LogOut size={16} />
                  {logoutMutation.isPending ? "Logging out..." : "Logout"}
                </button>
              </div>
            )}
          </div>
        ) : (
          <div className="public-desktop-auth-links">
            <Link to="/login">Login</Link>
            <Link to="/register">Sign up</Link>
          </div>
        )}
      </div>

      <button
        className="icon-button mobile-menu"
        type="button"
        onClick={() => setOpen(current => !current)}
        aria-label={open ? "Close navigation" : "Open navigation"}
        aria-expanded={open}
      >
        {open ? <X /> : <Menu />}
      </button>
    </header>
  );
}


function MatchPanel() {
  return (
    <section className="match-panel">
      <div className="section-kicker"><CalendarDays size={17} /> NEXT MATCH</div>
      <div className="match-content">
        <div className="match-team"><Crest small /><strong>FC KOLHAN</strong></div>
        <div className="match-vs">VS</div>
        <div className="match-team opponent"><div className="opponent-crest"><Shield size={27} /></div><strong>RANCHI FC</strong></div>
        <div className="match-meta">
          <span><CalendarDays size={13} /> Sat, 24 May 2025</span>
          <span><Clock3 size={13} /> 4:00 PM</span>
          <span><MapPin size={13} /> JRD Tata Sports Complex</span>
        </div>
        <a className="button button-red button-small" href="#match-centre">VIEW DETAILS <ArrowRight size={14} /></a>
      </div>
    </section>
  );
}

const articles = [
  { category: "TRAINING", title: "Team trains ahead of upcoming fixture", date: "May 19, 2025", image: ASSETS.training },
  { category: "COMMUNITY", title: "FC Kolhan connects with local fans", date: "May 17, 2025", image: ASSETS.fans },
  { category: "ACADEMY", title: "Youth trials open for U16 & U18", date: "May 15, 2025", image: ASSETS.academy }
];

function NewsCard({ article }: { article: (typeof articles)[number] }) {
  return (
    <article className="news-card">
      <img src={article.image} alt="" />
      <div className="news-copy">
        <span className="category-pill">{article.category}</span>
        <h3>{article.title}</h3>
        <time>{article.date}</time>
      </div>
    </article>
  );
}

function PublicTeamsPage() {
  const { data: team, isPending, isError, error } = useQuery<SeniorTeam>({
    queryKey: ["public", "senior-team"],
    queryFn: () => apiRequest<SeniorTeam>("/public/teams/senior"),
    retry: false
  });

  return (
    <div className="public-teams">
      <section className="public-teams-hero">
        <span className="eyebrow">FC KOLHAN · FIRST TEAM</span>
        <h1>THE SENIOR TEAM</h1>
        <p>Meet the players representing FC Kolhan. Our senior squad, united by the badge and ready for the season.</p>
        <div className="senior-team-summary"><Crest small /><span>{team?.name ?? "Senior Team"} · {team?.ageGroup ?? "Senior"}</span></div>
      </section>
      <section className="public-roster" aria-labelledby="senior-roster-heading">
        <div className="section-heading">
          <div>
            <span className="roster-kicker">THE SQUAD</span>
            <h2 id="senior-roster-heading">MEET THE PLAYERS</h2>
          </div>
          {team && <span className="roster-count">{team.players.length} PLAYERS</span>}
        </div>
        {isPending && <p className="roster-message" role="status">Loading the senior squad...</p>}
        {isError && <p className="roster-message roster-error" role="alert">{error.message || "The senior team roster could not be loaded."}</p>}
        {team && team.players.length === 0 && (
          <p className="roster-message">The senior squad roster will be announced soon.</p>
        )}
        {team && team.players.length > 0 && (
          <div className="senior-roster-grid">
            {team.players.map((player) => (
              <article className="senior-player-card" key={player.id}>
                <div className="senior-player-top"><span>FC KOLHAN</span><Shield size={17} aria-hidden="true" /></div>
                <div className="senior-player-number" aria-label={`Shirt number ${player.number}`}>{String(player.number).padStart(2, "0")}</div>
                <h3>{player.name}</h3>
                <span className="senior-player-position">{player.position}</span>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

const academyDevelopmentAreas = [
  { title: "Technical Development", detail: "Ball control, passing, receiving, dribbling, shooting, and first touch." },
  { title: "Tactical Development", detail: "Game awareness, positioning, decision-making, movement, and understanding different tactical systems." },
  { title: "Physical Development", detail: "Speed, agility, coordination, balance, strength, and endurance appropriate to the player's age." },
  { title: "Mental Development", detail: "Confidence, concentration, resilience, discipline, and competitive mentality." },
  { title: "Social Development", detail: "Teamwork, communication, leadership, respect, and sportsmanship." }
];

const academyTrainingSteps = [
  { title: "Foundation", detail: "Develop fundamental movement skills, coordination, and basic football techniques." },
  { title: "Development", detail: "Improve technical ability, tactical understanding, and individual decision-making." },
  { title: "Application", detail: "Apply learned skills through small-sided games, match simulations, and competitive situations." },
  { title: "Performance", detail: "Develop consistency, game intelligence, positional understanding, and competitive performance." }
];

const academyPathway = [
  { title: "Grassroots Football", detail: "Introduction to the game, movement, coordination, and enjoyment." },
  { title: "Foundation Development", detail: "Technical fundamentals and basic understanding of football." },
  { title: "Youth Development", detail: "Advanced technical skills, tactical awareness, and physical preparation." },
  { title: "Competitive Football", detail: "Match experience, performance development, and opportunities to compete at higher levels." }
];

const academyValues = [
  { title: "Discipline", detail: "Building consistency and responsibility." },
  { title: "Respect", detail: "Respecting teammates, opponents, coaches, and the game." },
  { title: "Commitment", detail: "Giving maximum effort in every training session." },
  { title: "Teamwork", detail: "Understanding that success is achieved together." },
  { title: "Integrity", detail: "Playing with honesty, fairness, and sportsmanship." },
  { title: "Ambition", detail: "Always striving to improve and reach new heights." }
];

function PublicAcademyPage() {
  const [joinDialogOpen, setJoinDialogOpen] = useState(false);
  const joinButtonRef = useRef<HTMLButtonElement>(null);
  const restoreJoinButtonFocus = useRef(false);

  useEffect(() => {
    if (!joinDialogOpen) {
      if (restoreJoinButtonFocus.current) {
        joinButtonRef.current?.focus();
        restoreJoinButtonFocus.current = false;
      }
      return;
    }

    restoreJoinButtonFocus.current = true;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setJoinDialogOpen(false);
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [joinDialogOpen]);

  return (
    <div className="public-academy">
      <section className="academy-hero" aria-labelledby="academy-title">
        <span className="eyebrow">FC KOLHAN · YOUTH DEVELOPMENT</span>
        <h1 id="academy-title">FC KOLHAN<br />ACADEMY</h1>
        <p className="academy-tagline">Developing Players. Building Character. Creating the Future.</p>
        <p>Welcome to FC Kolhan Academy</p>
      </section>

      <div className="academy-content">
        <section className="academy-intro">
          <div className="academy-section-number">OUR PURPOSE</div>
          <div>
            <p>FC Kolhan Academy is built on the belief that football development goes beyond learning how to play the game. It is about developing technically skilled players, tactically intelligent footballers, physically capable athletes, and individuals with discipline, confidence, and character.</p>
            <p>Our vision is to create a structured football development environment where young talents can discover their potential, develop their abilities, and take meaningful steps towards competitive football.</p>
          </div>
        </section>

        <section className="academy-section" aria-labelledby="academy-philosophy">
          <div className="academy-section-heading">
            <span className="academy-section-number">01 · OUR PHILOSOPHY</span>
            <h2 id="academy-philosophy">More Than Football.<br />A Foundation for Life.</h2>
          </div>
          <div className="academy-copy">
            <p>We believe every player deserves the opportunity to learn, improve, and compete in an environment that encourages continuous development.</p>
            <p>Our approach combines modern coaching methodologies, structured training sessions, individual player development, and competitive exposure.</p>
            <p>We focus on developing players who understand the game, make intelligent decisions, demonstrate creativity, and contribute positively to their teams.</p>
          </div>
        </section>

        <section className="academy-section academy-section-column academy-section-tinted" aria-labelledby="academy-development">
          <div className="academy-section-heading">
            <span className="academy-section-number">02 · PLAYER DEVELOPMENT</span>
            <h2 id="academy-development">Building Complete Footballers</h2>
            <p>Our development approach focuses on five essential areas.</p>
          </div>
          <div className="academy-card-grid academy-five-grid">
            {academyDevelopmentAreas.map((area, index) => (
              <article className="academy-info-card" key={area.title}>
                <span className="academy-card-index">{String(index + 1).padStart(2, "0")}</span>
                <h3>{area.title}</h3>
                <p>{area.detail}</p>
              </article>
            ))}
          </div>
        </section>

        <section className="academy-section academy-section-column" aria-labelledby="academy-methodology">
          <div className="academy-section-heading">
            <span className="academy-section-number">03 · TRAINING METHODOLOGY</span>
            <h2 id="academy-methodology">Learn. Train. Compete. Improve.</h2>
            <p>Our training philosophy follows a progressive development model.</p>
          </div>
          <ol className="academy-step-list">
            {academyTrainingSteps.map((step, index) => (
              <li key={step.title}>
                <span className="academy-step-number">{String(index + 1).padStart(2, "0")}</span>
                <div><h3>{step.title}</h3><p>{step.detail}</p></div>
              </li>
            ))}
          </ol>
          <p className="academy-closing-copy">Training sessions are designed to encourage active participation, creativity, and learning through the game.</p>
        </section>

        <section className="academy-section academy-section-column academy-section-tinted" aria-labelledby="academy-pathway">
          <div className="academy-section-heading">
            <span className="academy-section-number">04 · OUR DEVELOPMENT PATHWAY</span>
            <h2 id="academy-pathway">A Journey From Grassroots to Competitive Football</h2>
            <p>We aim to establish a clear development pathway that allows players to progress through different stages of football.</p>
          </div>
          <div className="academy-pathway">
            {academyPathway.map((stage, index) => (
              <article className="academy-pathway-step" key={stage.title}>
                <span>{String(index + 1).padStart(2, "0")}</span>
                <div><h3>{stage.title}</h3><p>{stage.detail}</p></div>
              </article>
            ))}
          </div>
        </section>

        <section className="academy-section academy-section-column" aria-labelledby="academy-values">
          <div className="academy-section-heading">
            <span className="academy-section-number">05 · OUR VALUES</span>
            <h2 id="academy-values">The Principles Behind Every Player</h2>
          </div>
          <div className="academy-value-grid">
            {academyValues.map((value) => (
              <article className="academy-value" key={value.title}>
                <CheckCircle2 size={18} aria-hidden="true" />
                <div><h3>{value.title}</h3><p>{value.detail}</p></div>
              </article>
            ))}
          </div>
        </section>

        <section className="academy-section academy-vision" aria-labelledby="academy-vision-heading">
          <div className="academy-section-heading">
            <span className="academy-section-number">06 · OUR VISION</span>
            <h2 id="academy-vision-heading">Creating Opportunities for the Next Generation</h2>
          </div>
          <div className="academy-copy">
            <p>FC Kolhan aims to contribute to the growth of football in Jharkhand by developing local talent and creating opportunities for young players to pursue the sport seriously.</p>
            <p>We envision an academy that connects grassroots participation with structured youth development and competitive football, helping talented players access a pathway towards higher levels of the game.</p>
            <p>Our ambition is not simply to develop footballers, but to build an environment where the next generation can dream bigger, work harder, and achieve more.</p>
          </div>
        </section>
      </div>

      <section className="academy-join" aria-labelledby="academy-join-heading">
        <span className="academy-section-number">07 · JOIN THE ACADEMY</span>
        <h2 id="academy-join-heading">Your Football Journey Starts Here.</h2>
        <p>Every great football journey begins with an opportunity.</p>
        <p>Whether you are taking your first steps into football or looking to develop your competitive abilities, FC Kolhan aims to provide an environment where passion meets structured development.</p>
        <strong>Train with Purpose. Play with Passion. Grow with FC Kolhan.</strong>
        <div className="academy-join-actions">
          <button ref={joinButtonRef} className="button button-red" type="button" onClick={() => setJoinDialogOpen(true)}>JOIN THE ACADEMY <ArrowRight size={15} /></button>
          <Link className="button button-outline-light" to="/#contact">CONTACT THE ACADEMY <ArrowRight size={15} /></Link>
        </div>
      </section>
      {joinDialogOpen && (
        <div
          className="academy-modal-backdrop"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setJoinDialogOpen(false);
          }}
        >
          <section className="academy-application-dialog academy-join-dialog" role="dialog" aria-modal="true" aria-labelledby="academy-join-dialog-title">
            <header className="academy-application-dialog-heading">
              <div>
                <span className="academy-section-number">JOIN THE ACADEMY</span>
                <h2 id="academy-join-dialog-title">Would you like to be a player or a coach?</h2>
                <p>Choose the application that best describes you.</p>
              </div>
              <button type="button" className="more-button" onClick={() => setJoinDialogOpen(false)} aria-label="Close dialog" autoFocus><X size={20} /></button>
            </header>
            <div className="academy-join-options">
              <Link className="academy-join-option" to="/academy/apply" onClick={() => setJoinDialogOpen(false)}>
                <span className="academy-join-option-icon"><UserRound size={20} aria-hidden="true" /></span>
                <span><strong>Be a player</strong><small>Apply to join the academy as a player.</small></span>
                <ArrowRight size={17} aria-hidden="true" />
              </Link>
              <Link className="academy-join-option" to="/academy/coach-apply" onClick={() => setJoinDialogOpen(false)}>
                <span className="academy-join-option-icon"><GraduationCap size={20} aria-hidden="true" /></span>
                <span><strong>Be a coach</strong><small>Apply to coach and support our players.</small></span>
                <ArrowRight size={17} aria-hidden="true" />
              </Link>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}

function PublicHome() {
  return (
    <div className="public-site">
      <PublicHeader />
      <main>
        <section className="hero">
          <img className="hero-image" src={ASSETS.hero} alt="Football team standing together on a pitch" />
          <div className="hero-shade" />
          <div className="heritage-strip" aria-hidden="true">◆ ◇ ◆ ◇ ◆ ◇ ◆ ◇ ◆</div>
          <div className="hero-copy">
            <span className="eyebrow">FOOTBALL CLUB · EST. 2024</span>
            <h1>ROOTED IN<br />KOLHAN.<br />BUILT FOR<br />FOOTBALL.</h1>
            <p>A football club shaped by heritage,<br className="desktop-only" /> driven by ambition and connected to our community.</p>
            <div className="hero-actions">
              <a className="button button-red" href="#the-club">DISCOVER THE CLUB <ArrowRight size={15} /></a>
              <a className="button button-outline-light" href="#news">LATEST NEWS <ArrowRight size={15} /></a>
            </div>
          </div>
          <div className="hero-caption">ONE CLUB. ONE COMMUNITY. ONE JOURNEY.</div>
        </section>

        <div className="public-content">
          <MatchPanel />
          <section className="news-section" id="news">
            <div className="section-heading">
              <h2>LATEST NEWS</h2>
              <a href="#all-news">VIEW ALL <ArrowRight size={14} /></a>
            </div>
            <div className="news-grid">{articles.map((a) => <NewsCard key={a.title} article={a} />)}</div>
          </section>
          <section className="feature-strip">
            <a href="#teams"><Users /><strong>TEAMS</strong><span>Our Squads</span></a>
            <a href="#academy"><Shield /><strong>ACADEMY</strong><span>Develop Talent</span></a>
            <a href="#community"><Users /><strong>COMMUNITY</strong><span>Grow Together</span></a>
            <a href="#partners"><Handshake /><strong>PARTNERS</strong><span>Join Our Journey</span></a>
          </section>
        </div>
      </main>
      <footer className="public-footer" id="contact">
        <Brand light homeLink />
        <div className="footer-links"><a href="#privacy">Privacy</a><a href="#terms">Terms</a><a href="#safeguarding">Safeguarding</a><a href="#accessibility">Accessibility</a></div>
        <div className="socials"><Youtube /><Instagram /><Twitter /><Facebook /></div>
      </footer>
    </div>
  );
}

const sideItems = [
  { label: "Dashboard", icon: Home, permission: "dashboard:read" },
  { label: "Players", icon: Users, permission: "players:read" },
  { label: "Teams", icon: Shield, permission: "teams:read" },
  { label: "Fixtures", icon: CalendarDays, permission: "fixtures:read" },
  { label: "Matches", icon: Trophy, permission: "matches:read" },
  { label: "Academy", icon: GraduationCap, permission: "academy-applications:read" },
  { label: "Coach Applications", icon: UserRound, permission: "coach-applications:read" },
  { label: "News", icon: Newspaper, permission: "news:read" },
  { label: "Media", icon: Image, permission: "media:read" },
  { label: "Reports", icon: BarChart3, permission: "reports:read" },
  { label: "Settings", icon: Settings, permission: "settings:read" },
  { label: "Staff", icon: UserCog, permission: "staff:manage" },
  { label: "Activity Logs", icon: Activity, permission: "activity-logs:read" }
];

function canAccess(user: AuthUser, permission: string): boolean {
  return user.role === "ADMIN" || user.permissions.includes(permission);
}

function canSeeNavigationItem(user: AuthUser, label: string, permission: string): boolean {
  if (label === "Staff" || label === "Activity Logs") return user.role === "ADMIN";
  return canAccess(user, permission);
}

function Sidebar({ active, setActive, open, setOpen, user }: {
  active: string;
  setActive: (label: string) => void;
  open: boolean;
  setOpen: Dispatch<SetStateAction<boolean>>;
  user: AuthUser;
}) {
  return (
    <>
      {open && <button className="sidebar-scrim" onClick={() => setOpen(false)} aria-label="Close menu" />}
      <aside className={`sidebar ${open ? "sidebar-open" : ""}`}>
        <div className="sidebar-brand"><Brand light /><button className="sidebar-close" onClick={() => setOpen(false)}><X /></button></div>
        <div className="sidebar-label">MAIN MENU</div>
        <nav>
          {sideItems.filter(({ label, permission }) => canSeeNavigationItem(user, label, permission)).map(({ label, icon: Icon }) => (
            <button key={label} onClick={() => { setActive(label); setOpen(false); }} className={active === label ? "selected" : ""}>
              <Icon size={17} /><span>{label}</span>
            </button>
          ))}
        </nav>
        <div className="sidebar-pattern" />
      </aside>
    </>
  );
}

function Topbar({ setOpen, onLogout, logoutPending, user }: {
  setOpen: Dispatch<SetStateAction<boolean>>;
  onLogout: () => void;
  logoutPending: boolean;
  user: AuthUser;
}) {
  const [profileOpen, setProfileOpen] = useState(false);
  const navigate = useNavigate();
  const initials = (user.displayName || user.email)
    .split(/[\s@.]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join("");

  return (
    <header className="admin-topbar">
      <button
        className="icon-button sidebar-toggle"
        onClick={() => setOpen(true)}
        aria-label="Open navigation"
      >
        <Menu />
      </button>

      <div className="topbar-spacer" />

      <button
        className="icon-button notification"
        type="button"
        aria-label="Notifications"
      >
        <Bell size={19} />
        <i />
      </button>

      <div className="admin-account-actions">
        <div className="admin-profile-wrap">
          <button
            className="admin-profile-trigger"
            type="button"
            aria-label="Open account menu"
            aria-expanded={profileOpen}
            onClick={() => setProfileOpen((current) => !current)}
          >
            <span className="avatar">
                 {user.profileImageUrl ? (
                  <img src={user.profileImageUrl} alt="" />
                   ) : (
                   initials || "U"
                   )}
            </span>
            <span className="admin-profile-name">
              <strong>{user.displayName || user.email}</strong>
              <small>{user.designation || user.role}</small>
            </span>
            <ChevronDown size={15} />
          </button>

          {profileOpen && (
            <div className="admin-profile-menu" role="menu">
              <div className="admin-profile-details">
                <strong>{user.displayName || user.email}</strong>
                <span>{user.email}</span>
                {user.designation && <span>{user.designation}</span>}
                <small>{user.role.replaceAll("_", " ")}</small>
              </div>

              <div className="admin-profile-divider" />

              <button
  type="button"
  role="menuitem"
  className="admin-profile-settings"
  onClick={() => {
    setProfileOpen(false);
    navigate("/admin/account-settings");
  }}
>
  <Settings size={16} />
  Settings
</button>

<div className="admin-profile-divider" />

              <button
                type="button"
                role="menuitem"
                className="admin-profile-logout"
                disabled={logoutPending}
                onClick={onLogout}
              >
                <LogOut size={16} />
                {logoutPending ? "Logging out..." : "Log out"}
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}

function StatCard({ icon: Icon, label, value, trend }: { icon: LucideIcon; label: string; value: string; trend?: string }) {
  return (
    <div className="stat-card">
      <div className="stat-icon"><Icon size={22} /></div>
      <strong className="stat-value">{value}</strong>
      <span className="stat-label">{label}</span>
      {trend && <span className="stat-trend">{trend}</span>}
    </div>
  );
}

type DashboardSummary = {
  players: { total: number; active: number; pending: number };
  teams: number;
  academyApplications: { total: number; pending: number };
  coachApplications: { total: number; pending: number };
  recentActivity: Array<{ id: string; action: string; entity: string; createdAt: string }>;
};

function PendingReviewsWidget({ summary, user, navigate }: {
  summary: DashboardSummary;
  user: AuthUser;
  navigate: ReturnType<typeof useNavigate>;
}) {
  const academyReviewAccess = canAccess(user, "academy-applications:read") && canAccess(user, "academy-applications:review");
  const coachReviewAccess = canAccess(user, "coach-applications:read") && canAccess(user, "coach-applications:review");
  return (
    <section className="widget pending-reviews-widget">
      <div className="widget-heading"><h3>Pending Reviews</h3></div>
      <div className="pending-review-row">
        <div><strong>Academy applications</strong><small>{summary.academyApplications.total} submitted</small></div>
        <span className="count-pill">{summary.academyApplications.pending} pending</span>
        {academyReviewAccess && <button className="text-action" onClick={() => navigate("/admin/academy")}>Review <ArrowRight size={12} /></button>}
      </div>
      <div className="pending-review-row">
        <div><strong>Coach applications</strong><small>{summary.coachApplications.total} submitted</small></div>
        <span className="count-pill">{summary.coachApplications.pending} pending</span>
        {coachReviewAccess && <button className="text-action" onClick={() => navigate("/admin/coach-applications")}>Review <ArrowRight size={12} /></button>}
      </div>
    </section>
  );
}

function ActivityWidget({ activities, user }: {
  activities: DashboardSummary["recentActivity"];
  user: AuthUser;
}) {
  return (
    <section className="widget activity-widget">
      <div className="widget-heading">
        <h3>Recent Activity</h3>
        {user.role === "ADMIN" && <Link to="/admin/activity-logs">View all <ArrowRight size={12} /></Link>}
      </div>
      {activities.length === 0 ? <p className="empty-activity">No recent activity has been recorded.</p> : activities.map((item) => (
        <div className="activity-row" key={item.id}>
          <i className="green" />
          <div>
            <strong>{item.action.replaceAll(".", " ").replaceAll("_", " ")}</strong>
            <small>{item.entity.replaceAll("_", " ")} · {new Date(item.createdAt).toLocaleString()}</small>
          </div>
        </div>
      ))}
    </section>
  );
}

function QuickActions({ navigate, user }: { navigate: ReturnType<typeof useNavigate>; user: AuthUser }) {
  const actions = [
    { label: "Add player", permission: "players:write", path: "/admin/players?create=1", icon: Plus },
    { label: "Review academy applications", permission: "academy-applications:review", path: "/admin/academy", icon: GraduationCap },
    { label: "Review coach applications", permission: "coach-applications:review", path: "/admin/coach-applications", icon: UserRound }
  ].filter(({ permission, path }) => canAccess(user, permission) && (
    path === "/admin/players?create=1" ||
    (path === "/admin/academy" && canAccess(user, "academy-applications:read")) ||
    (path === "/admin/coach-applications" && canAccess(user, "coach-applications:read"))
  ));
  return (
    <section className="widget quick-widget">
      <div className="widget-heading"><h3>Quick Actions</h3></div>
      {actions.map(({ label, path, icon: Icon }) => <button key={label} onClick={() => navigate(path)}><Icon size={15} /> {label}</button>)}
      {actions.length === 0 && <p className="demo-note">No quick actions are assigned to your account.</p>}
    </section>
  );
}

function Dashboard({ user }: { user: AuthUser }) {
  const navigate = useNavigate();
  const { data: summary, isPending, isError, error } = useQuery<DashboardSummary>({
    queryKey: ["dashboard"],
    queryFn: () => apiRequest<DashboardSummary>("/dashboard")
  });

  if (isPending) return <div className="content-page"><h1>Dashboard</h1><p>Loading club data...</p></div>;
  if (isError || !summary) {
    return <div className="content-page"><h1>Dashboard</h1><p className="field-error" role="alert">Could not load dashboard data: {error?.message || "The API returned no dashboard data."}</p></div>;
  }

  return (
    <>
      <div className="page-title-row">
        <div><h1>Dashboard</h1><p>FC Kolhan club operations overview.</p></div>
        <span className="date-label"><CalendarDays size={14} /> {new Date().toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "short", year: "numeric" })}</span>
      </div>
      <div className="stats-grid">
        <StatCard icon={Users} label="Total Players" value={String(summary.players.total)} trend={`${summary.players.active} active · ${summary.players.pending} pending`} />
        <StatCard icon={Shield} label="Teams" value={String(summary.teams)} trend="Registered squads" />
        <StatCard icon={GraduationCap} label="Academy Applications" value={String(summary.academyApplications.total)} trend={`${summary.academyApplications.pending} awaiting review`} />
        <StatCard icon={UserRound} label="Coach Applications" value={String(summary.coachApplications.total)} trend={`${summary.coachApplications.pending} awaiting review`} />
      </div>
      <div className="dashboard-grid">
        <PendingReviewsWidget summary={summary} user={user} navigate={navigate} />
        <ActivityWidget activities={summary.recentActivity} user={user} />
        <QuickActions navigate={navigate} user={user} />
      </div>
    </>
  );
}

const playerFormSchema = z.object({
  name: z.string().trim().min(2, "Enter the player's full name."),
  number: z.string().regex(/^(0?[1-9]|[1-9]\d)$/, "Enter a shirt number from 1 to 99.").transform(Number),
  position: z.enum(["Goalkeeper", "Defender", "Midfielder", "Forward"]),
  teamId: z.string().uuid("Choose a team."),
  status: z.enum(["Active", "Pending"])
});

type PlayerFormInput = z.input<typeof playerFormSchema>;

function AddPlayerDialog({ onClose }: { onClose: () => void }) {
  const queryClient = useQueryClient();
  const { data: teams = [], isLoading: teamsLoading, isError: teamsFailed } = useQuery<Team[]>({
    queryKey: teamsQueryKey,
    queryFn: () => apiRequest<Team[]>("/teams")
  });
  const { register, handleSubmit, formState: { errors } } = useForm<PlayerFormInput, unknown, z.output<typeof playerFormSchema>>({
    resolver: zodResolver(playerFormSchema),
    defaultValues: { name: "", number: "10", position: "Forward", teamId: "", status: "Active" }
  });
  const mutation = useMutation({
    mutationFn: (values: z.output<typeof playerFormSchema>) => apiRequest<Player>("/players", {
      method: "POST",
      body: JSON.stringify(values)
    }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: playersQueryKey });
      onClose();
    }
  });

  return (
    <div className="dialog-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section className="player-dialog" role="dialog" aria-modal="true" aria-labelledby="add-player-title">
        <div className="dialog-heading">
          <div><h2 id="add-player-title">Add player</h2><p>Create a club player record.</p></div>
          <button type="button" className="more-button" onClick={onClose} aria-label="Close dialog"><X /></button>
        </div>
        <form onSubmit={handleSubmit((values) => mutation.mutate(values))} noValidate>
          <label>Full name<input {...register("name")} autoFocus aria-invalid={Boolean(errors.name)} /></label>
          {errors.name && <span className="field-error">{errors.name.message}</span>}
          <label>Shirt number<input {...register("number")} type="number" min="1" max="99" aria-invalid={Boolean(errors.number)} /></label>
          {errors.number && <span className="field-error">{errors.number.message}</span>}
          <label>Position<select {...register("position")}><option>Goalkeeper</option><option>Defender</option><option>Midfielder</option><option>Forward</option></select></label>
          <label>Team<select {...register("teamId")} disabled={teamsLoading || teamsFailed}>
            <option value="">{teamsLoading ? "Loading teams..." : "Select a team"}</option>
            {teams.map((team) => <option key={team.id} value={team.id}>{team.name}</option>)}
          </select></label>
          {errors.teamId && <span className="field-error">{errors.teamId.message}</span>}
          <label>Status<select {...register("status")}><option>Active</option><option>Pending</option></select></label>
          {teamsFailed && <p className="field-error" role="alert">Could not load teams from the API.</p>}
          {mutation.isError && <p className="field-error" role="alert">{mutation.error.message}</p>}
          <div className="dialog-actions"><button type="button" className="button button-outline-dark" onClick={onClose}>Cancel</button><button className="button button-green" disabled={mutation.isPending || teamsLoading || teamsFailed || teams.length === 0}>{mutation.isPending ? "Saving..." : "Save player"}</button></div>
        </form>
      </section>
    </div>
  );
}

function PlayersPage({ user }: { user: AuthUser }) {
  const [search, setSearch] = useState("");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [searchParams, setSearchParams] = useSearchParams();
  useEffect(() => {
    if (searchParams.get("create") === "1") {
      setDialogOpen(true);
      setSearchParams({}, { replace: true });
    }
  }, [searchParams, setSearchParams]);
  const { data: players = [], isLoading, isError } = useQuery<Player[]>({
    queryKey: playersQueryKey,
    queryFn: () => apiRequest<Player[]>("/players")
  });
  const filteredPlayers = players.filter((player) =>
    `${player.name} ${player.position} ${player.team}`.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="content-page">
      <div className="page-title-row"><div><h1>Players</h1><p>Manage player profiles and registrations.</p></div>{user && canAccess(user, "players:write") && <button className="button button-green" onClick={() => setDialogOpen(true)}><Plus size={16} /> Add Player</button>}</div>
      <div className="toolbar"><div className="search-field"><Search size={16} /><input placeholder="Search players..." value={search} onChange={(event) => setSearch(event.target.value)} aria-label="Search players" /></div></div>
      <div className="table-card">
        <div className="table-top"><strong>All Players <span className="count-pill">{players.length}</span></strong><span className="sample-note">Stored in the club database</span></div>
        <div className="responsive-table"><table><thead><tr><th>PLAYER</th><th>PLAYER ID</th><th>SHIRT NO.</th><th>POSITION</th><th>TEAM</th><th>STATUS</th><th /></tr></thead><tbody>
          {isLoading ? <tr><td colSpan={7}>Loading players...</td></tr> : isError ? <tr><td colSpan={7} role="alert">Could not load players from the API.</td></tr> : filteredPlayers.length === 0 ? <tr><td colSpan={7}>No players match your search.</td></tr> : filteredPlayers.map((p) => <tr key={p.id}><td><div className="player-cell"><div className="player-avatar">{p.name.split(" ").map(x => x[0]).join("")}</div><strong>{p.name}</strong></div></td><td>{p.id}</td><td>{p.number}</td><td>{p.position}</td><td>{p.team}</td><td><span className={`status ${p.status.toLowerCase()}`}>{p.status}</span></td><td><button className="more-button" aria-label={`More actions for ${p.name}`}><MoreHorizontal size={18} /></button></td></tr>)}
        </tbody></table></div>
        <div className="table-footer"><span>Showing {filteredPlayers.length} of {players.length} players</span></div>
      </div>
      {dialogOpen && canAccess(user, "players:write") && <AddPlayerDialog onClose={() => setDialogOpen(false)} />}
    </div>
  );
}

type StaffAccount = {
  id: string;
  email: string;
  displayName: string | null;
  designation: string | null;
  role: "ADMIN" | "MANAGER" | "VIEWER";
  permissions: string[];
  isActive: boolean;
  mustChangePassword: boolean;
  createdAt: string;
};

const staffPermissionOptions = [
  ["dashboard:read", "View dashboard"],
  ["players:read", "View players"],
  ["players:write", "Manage players"],
  ["teams:read", "View teams"],
  ["teams:write", "Manage teams"],
  ["fixtures:read", "View fixtures"],
  ["fixtures:write", "Manage fixtures"],
  ["matches:read", "View matches"],
  ["matches:write", "Manage matches"],
  ["batches:read", "View training batches"],
  ["batches:write", "Manage training batches"],
  ["attendance:read", "View attendance"],
  ["attendance:write", "Manage attendance"],
  ["finance:read", "View finance"],
  ["finance:write", "Manage finance"],
  ["documents:read", "View documents"],
  ["documents:write", "Manage documents"],
  ["academy-applications:read", "View academy applications"],
  ["academy-applications:review", "Review academy applications"],
  ["academy-applications:documents:download", "Download academy documents"],
  ["coach-applications:read", "View coach applications"],
  ["coach-applications:review", "Review coach applications"],
  ["coach-applications:documents:download", "Download coach documents"],
  ["news:read", "View news"],
  ["news:write", "Manage news"],
  ["media:read", "View media"],
  ["media:write", "Manage media"],
  ["reports:read", "View reports"],
  ["settings:read", "View settings"],
  ["settings:write", "Manage settings"],
  ["staff:manage", "Manage staff accounts"],
  ["activity-logs:read", "View activity logs"]
] as const;

const managerPermissions = staffPermissionOptions
  .filter(([permission]) => [
    "dashboard:read", "players:read", "players:write", "teams:read",
    "academy-applications:read", "academy-applications:review", "academy-applications:documents:download",
    "coach-applications:read", "coach-applications:review", "coach-applications:documents:download", "reports:read"
  ].includes(permission))
  .map(([permission]) => permission);
const viewerPermissions = ["dashboard:read", "players:read", "teams:read"];

function StaffManagementPage() {
  const queryClient = useQueryClient();
  const [newStaff, setNewStaff] = useState({ displayName: "", designation: "", email: "", role: "MANAGER" });
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState<{ displayName: string; designation: string; role: "MANAGER" | "VIEWER"; permissions: string[]; isActive: boolean } | null>(null);
  const [temporaryPassword, setTemporaryPassword] = useState("");
  const [temporaryPasswordFor, setTemporaryPasswordFor] = useState("");
  const staffQuery = useQuery<StaffAccount[]>({
    queryKey: ["staff"],
    queryFn: () => apiRequest<StaffAccount[]>("/staff")
  });
  const createMutation = useMutation({
    mutationFn: () => apiRequest<StaffAccount & { temporaryPassword: string }>("/staff", {
      method: "POST",
      body: JSON.stringify(newStaff)
    }),
    onSuccess: async (created) => {
      setTemporaryPassword(created.temporaryPassword);
      setTemporaryPasswordFor(created.email);
      setNewStaff({ displayName: "", designation: "", email: "", role: "MANAGER" });
      await queryClient.invalidateQueries({ queryKey: ["staff"] });
    }
  });
  const updateMutation = useMutation({
    mutationFn: ({ id, values }: { id: string; values: NonNullable<typeof draft> }) =>
      apiRequest<StaffAccount>(`/staff/${id}`, { method: "PATCH", body: JSON.stringify(values) }),
    onSuccess: async () => {
      setEditingId(null);
      setDraft(null);
      await queryClient.invalidateQueries({ queryKey: ["staff"] });
    }
  });
  const resetMutation = useMutation({
    mutationFn: (id: string) => apiRequest<{ temporaryPassword: string }>(`/staff/${id}/reset-password`, { method: "POST" }),
    onSuccess: async ({ temporaryPassword: password }, id) => {
      setTemporaryPassword(password);
      setTemporaryPasswordFor(queryClient.getQueryData<StaffAccount[]>(["staff"])?.find((staff) => staff.id === id)?.email ?? "staff account");
      await queryClient.invalidateQueries({ queryKey: ["staff"] });
    }
  });

  const startEditing = (staff: StaffAccount) => {
    if (staff.role === "ADMIN") return;
    setEditingId(staff.id);
    setDraft({
      displayName: staff.displayName ?? "",
      designation: staff.designation ?? "",
      role: staff.role,
      permissions: staff.permissions,
      isActive: staff.isActive
    });
  };
  const updateDraft = (patch: Partial<NonNullable<typeof draft>>) => setDraft((current) => current ? { ...current, ...patch } : current);

  return (
    <div className="content-page">
      <div className="page-title-row"><div><h1>Staff accounts</h1><p>Create staff access, assign permissions, and reset temporary passwords.</p></div></div>
      <section className="staff-card">
        <h2>Create a staff account</h2>
        <form className="staff-create-form" onSubmit={(event) => { event.preventDefault(); createMutation.mutate(); }}>
          <label>Full name<input required minLength={2} maxLength={120} value={newStaff.displayName} onChange={(event) => setNewStaff({ ...newStaff, displayName: event.target.value })} /></label>
          <label>Designation<input required minLength={2} maxLength={80} value={newStaff.designation} onChange={(event) => setNewStaff({ ...newStaff, designation: event.target.value })} /></label>
          <label>Email<input required type="email" value={newStaff.email} onChange={(event) => setNewStaff({ ...newStaff, email: event.target.value })} /></label>
          <label>Role<select value={newStaff.role} onChange={(event) => setNewStaff({ ...newStaff, role: event.target.value })}><option value="MANAGER">Manager</option><option value="VIEWER">Viewer</option></select></label>
          <button className="button button-green" disabled={createMutation.isPending}>{createMutation.isPending ? "Creating..." : "Create staff account"}</button>
        </form>
        {createMutation.isError && <p className="field-error" role="alert">{createMutation.error.message}</p>}
        {temporaryPassword && <p className="temporary-password" role="status">Temporary password for {temporaryPasswordFor} (copy and share securely; it is shown once): <code>{temporaryPassword}</code><button type="button" onClick={() => setTemporaryPassword("")} aria-label="Dismiss temporary password"><X size={15} /></button></p>}
      </section>
      <section className="staff-card">
        <h2>Staff access</h2>
        {staffQuery.isLoading ? <p>Loading staff accounts...</p> : staffQuery.isError ? <p className="field-error" role="alert">{staffQuery.error.message}</p> : (
          <div className="staff-list">
            {staffQuery.data?.map((staff) => (
              <article className="staff-row" key={staff.id}>
                <div className="staff-summary">
                  <div><strong>{staff.displayName || staff.email}</strong><span>{staff.designation || staff.role} · {staff.email}</span></div>
                  <span className={`status ${staff.isActive ? "active" : "pending"}`}>{staff.isActive ? "Active" : "Inactive"}</span>
                  {staff.mustChangePassword && <span className="staff-note">Password change required</span>}
                  {staff.role !== "ADMIN" && <div className="staff-actions">
                    <button className="button button-outline-dark button-small" onClick={() => editingId === staff.id ? (setEditingId(null), setDraft(null)) : startEditing(staff)}>{editingId === staff.id ? "Cancel" : "Edit access"}</button>
                    <button className="button button-outline-dark button-small" disabled={resetMutation.isPending} onClick={() => resetMutation.mutate(staff.id)}>Reset password</button>
                  </div>}
                </div>
                {editingId === staff.id && draft && (
                  <div className="staff-editor">
                    <label>Full name<input value={draft.displayName} onChange={(event) => updateDraft({ displayName: event.target.value })} /></label>
                    <label>Designation<input value={draft.designation} onChange={(event) => updateDraft({ designation: event.target.value })} /></label>
                    <label>Role<select value={draft.role} onChange={(event) => {
                      const role = event.target.value === "VIEWER" ? "VIEWER" : "MANAGER";
                      updateDraft({ role, permissions: role === "MANAGER" ? managerPermissions : viewerPermissions });
                    }}><option value="MANAGER">Manager</option><option value="VIEWER">Viewer</option></select></label>
                    <label className="staff-active-toggle"><input type="checkbox" checked={draft.isActive} onChange={(event) => updateDraft({ isActive: event.target.checked })} /> Account active</label>
                    <fieldset><legend>Permissions</legend><div className="permission-grid">
                      {staffPermissionOptions.map(([permission, label]) => <label key={permission}><input type="checkbox" checked={draft.permissions.includes(permission)} onChange={(event) => updateDraft({ permissions: event.target.checked ? [...draft.permissions, permission] : draft.permissions.filter((value) => value !== permission) })} />{label}</label>)}
                    </div></fieldset>
                    <button className="button button-green" disabled={updateMutation.isPending} onClick={() => updateMutation.mutate({ id: staff.id, values: draft })}>{updateMutation.isPending ? "Saving..." : "Save access"}</button>
                  </div>
                )}
              </article>
            ))}
          </div>
        )}
        {updateMutation.isError && <p className="field-error" role="alert">{updateMutation.error.message}</p>}
        {resetMutation.isError && <p className="field-error" role="alert">{resetMutation.error.message}</p>}
      </section>
    </div>
  );
}

type ActivityLog = {
  id: string;
  action: string;
  entity: string;
  entityId: string | null;
  details: unknown;
  createdAt: string;
  actor: { email: string; displayName: string | null; role: string } | null;
};

function ActivityLogsPage() {
  const activityQuery = useQuery<ActivityLog[]>({
    queryKey: ["staff-activity"],
    queryFn: () => apiRequest<ActivityLog[]>("/staff/activity?limit=100")
  });
  return (
    <div className="content-page">
      <div className="page-title-row"><div><h1>Activity logs</h1><p>Recent sign-ins, staff changes, and management actions.</p></div></div>
      <div className="table-card">
        <div className="table-top"><strong>Recent activity</strong><span className="sample-note">Latest 100 events</span></div>
        <div className="responsive-table"><table><thead><tr><th>ACTOR</th><th>ACTION</th><th>ENTITY</th><th>DETAILS</th><th>DATE</th></tr></thead><tbody>
          {activityQuery.isLoading ? <tr><td colSpan={5}>Loading activity...</td></tr> : activityQuery.isError ? <tr><td colSpan={5} role="alert">{activityQuery.error.message}</td></tr> : activityQuery.data?.length === 0 ? <tr><td colSpan={5}>No activity has been recorded.</td></tr> : activityQuery.data?.map((entry) => <tr key={entry.id}><td>{entry.actor?.displayName || entry.actor?.email || "System"}</td><td>{entry.action}</td><td>{entry.entity}{entry.entityId ? ` · ${entry.entityId}` : ""}</td><td>{entry.details ? JSON.stringify(entry.details) : "—"}</td><td>{new Date(entry.createdAt).toLocaleString()}</td></tr>)}
        </tbody></table></div>
      </div>
    </div>
  );
}

function GenericPage({ title, user }: { title: string; user: AuthUser }) {
  const descriptions: Record<string, string> = {
    Teams: "Manage club teams, age groups, staff assignments and squads.",
    Fixtures: "Create and maintain the club's competitive calendar.",
    Matches: "Record match results, lineups, events and reports.",
    Academy: "Review applications, organise trials and manage youth registrations.",
    News: "Create, review and publish official club communications.",
    Media: "Organise club photographs, videos and documents.",
    Reports: "Review squad, match, attendance and operational reports.",
    Settings: "Manage club configuration, users, roles and permissions."
  };
  const writePermissions: Record<string, string> = {
    Teams: "teams:write",
    Fixtures: "fixtures:write",
    Matches: "matches:write",
    News: "news:write",
    Media: "media:write",
    Settings: "settings:write"
  };
  return (
    <div className="content-page">
      <div className="page-title-row"><div><h1>{title}</h1><p>{descriptions[title] || "Manage FC Kolhan information."}</p></div>{writePermissions[title] && canAccess(user, writePermissions[title]) && <button className="button button-green"><Plus size={16} /> Create New</button>}</div>
      <div className="placeholder-panel"><div className="placeholder-icon"><ClipboardList size={27} /></div><h2>{title} workspace</h2><p>This module is represented as a navigation-ready prototype. Connect it to the club API and database to manage live records.</p><button className="button button-outline-dark"><Eye size={15} /> View requirements</button></div>
    </div>
  );
}

function AdminApp({ user, onLogout, logoutError, logoutPending }: {
  user: AuthUser;
  onLogout: () => void;
  logoutError?: string;
  logoutPending: boolean;
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();
  const adminPath = (label: string) => label === "Dashboard" ? "/admin" : `/admin/${label.toLowerCase().replaceAll(" ", "-")}`;
  const allowedItems = sideItems.filter(({ label, permission }) => canSeeNavigationItem(user, label, permission));
  const fallbackPath = allowedItems[0] ? adminPath(allowedItems[0].label) : null;
  const activeItem = sideItems.find(({ label, permission }) =>
    location.pathname === adminPath(label) && canSeeNavigationItem(user, label, permission)
  );
  const isAccountSettings = location.pathname === "/admin/account-settings";
  const active = isAccountSettings ? "Account Settings" : activeItem?.label || "Dashboard";
  useEffect(() => {
    if (!isAccountSettings && !activeItem && fallbackPath) {
      navigate(fallbackPath, { replace: true });
    }
  }, [activeItem, fallbackPath, isAccountSettings, location.pathname, navigate]);

  return (
    <div className="admin-app">
      <Sidebar active={active} setActive={(label) => navigate(adminPath(label))} open={menuOpen} setOpen={setMenuOpen} user={user} />
      <div className="admin-main">
        <Topbar
          setOpen={setMenuOpen}
          onLogout={onLogout}
          logoutPending={logoutPending}
          user={user}
        />
        <main className="admin-content">
          {logoutError && <p className="field-error" role="alert">{logoutError}</p>}
          {isAccountSettings ? <AccountSettingsPage user={user} management /> : active === "Dashboard" ? <Dashboard user={user} /> : active === "Players" ? <PlayersPage user={user} /> : active === "Academy" ? <AdminAcademyApplicationsPage canReview={canAccess(user, "academy-applications:review")} canDownload={canAccess(user, "academy-applications:documents:download")} /> : active === "Coach Applications" ? <AdminCoachApplicationsPage canReview={canAccess(user, "coach-applications:review")} canDownload={canAccess(user, "coach-applications:documents:download")} /> : active === "Staff" ? <StaffManagementPage /> : active === "Activity Logs" ? <ActivityLogsPage /> : <GenericPage title={active} user={user} />}
        </main>
        <footer className="admin-footer"><span>© 2025 FC Kolhan · Management Portal</span><span>Secure club workspace</span></footer>
      </div>
    </div>
  );
}

const loginSchema = z.object({
  email: z.string().trim().email("Enter a valid email address."),
  password: z.string().min(1, "Enter your password.")
});

const registrationSchema = z.object({
  displayName: z.string().trim().min(2, "Enter your name.").max(120),
  email: z.string().trim().email("Enter a valid email address."),
  password: z.string().min(12, "Use at least 12 characters.").max(128),
  confirmPassword: z.string()
}).refine((value) => value.password === value.confirmPassword, {
  path: ["confirmPassword"],
  message: "Passwords do not match."
});

function LoginPage({ management = false }: { management?: boolean }) {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const returnTo = safePublicReturnTo(searchParams.get("returnTo"));
  const [accessError, setAccessError] = useState<string | null>(null);
  const [showManagementPassword, setShowManagementPassword] = useState(false);
  const [showPublicPassword, setShowPublicPassword] = useState(false);
  const { register, handleSubmit, formState: { errors } } = useForm<z.input<typeof loginSchema>>({
    resolver: zodResolver(loginSchema)
  });
  const mutation = useMutation({
    mutationFn: (credentials: z.output<typeof loginSchema>) => apiRequest<AuthUser>("/auth/login", {
      method: "POST",
      body: JSON.stringify({
        ...credentials,
        portal: management ? "management" : "public"
      })
    }),
    onSuccess: async (user) => {
      if ((management && user.role === "PUBLIC") ||
          (!management && user.role !== "PUBLIC")) {
        try {
          await apiRequest<{ ok: boolean }>("/auth/logout", { method: "POST" });
        } finally {
          queryClient.clear();
          setAccessError(
            management
              ? "Public accounts cannot access the management portal. Please use your staff account."
              : "Staff accounts must sign in through the management portal."
          );
        }
        return;
      }

      queryClient.setQueryData(authQueryKey, user);

      if (management) {
        window.location.assign("/admin");
      } else {
        navigate(returnTo, { replace: true });
      }
    }
  });

  return (
    <main className="auth-page">
      <section className="auth-card">
        <Brand />
        <h1>{management ? "Management sign in" : "Sign in to your account"}</h1>
        <p>{management ? "Use your FC Kolhan staff account to access club records." : "Sign in to continue to FC Kolhan."}</p>
        <form onSubmit={handleSubmit((credentials) => mutation.mutate(credentials))} noValidate>
          <label>Email<input {...register("email")} type="email" autoComplete="username" aria-invalid={Boolean(errors.email)} /></label>
          {errors.email && <span className="field-error">{errors.email.message}</span>}
          {management ? (
            <label className="management-password-label">
              Password
              <span className="management-password-control">
                <input
                  {...register("password")}
                  type={showManagementPassword ? "text" : "password"}
                  autoComplete="current-password"
                  aria-invalid={Boolean(errors.password)}
                />
                <button
                  type="button"
                  className="management-password-toggle"
                  onClick={() => setShowManagementPassword((visible) => !visible)}
                  aria-label={showManagementPassword ? "Hide password" : "Show password"}
                  aria-pressed={showManagementPassword}
                >
                  {showManagementPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </span>
            </label>
          ) : (
            <label className="management-password-label">
              Password
              <span className="management-password-control">
                <input
                  {...register("password")}
                  type={showPublicPassword ? "text" : "password"}
                  autoComplete="current-password"
                  aria-invalid={Boolean(errors.password)}
                />
                <button
                  type="button"
                  className="management-password-toggle"
                  onClick={() => setShowPublicPassword(visible => !visible)}
                  aria-label={showPublicPassword ? "Hide password" : "Show password"}
                  aria-pressed={showPublicPassword}
                >
                  {showPublicPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </span>
            </label>
          )}
          {errors.password && <span className="field-error">{errors.password.message}</span>}
          {accessError && <p className="field-error" role="alert">{accessError}</p>}
          {mutation.isError && <p className="field-error" role="alert">{mutation.error.message}</p>}
          <button className="button button-green" disabled={mutation.isPending}>{mutation.isPending ? "Signing in..." : "Sign in"}</button>
        </form>
        {management ? (
          <small>Staff accounts are provisioned by a club administrator.</small>
        ) : (
          <div className="auth-links">
            <span>New to FC Kolhan? <Link to={returnTo === "/" ? "/register" : `/register?returnTo=${encodeURIComponent(returnTo)}`}>Create an account</Link></span>
          </div>
        )}
      </section>
    </main>
  );
}

function RegisterPage() {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const returnTo = safePublicReturnTo(searchParams.get("returnTo"));
  const [showRegisterPassword, setShowRegisterPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const { register, handleSubmit, watch, formState: { errors } } = useForm<z.input<typeof registrationSchema>>({
    resolver: zodResolver(registrationSchema)
  });

  const passwordValue = watch("password", "");
  const passwordChecks = [
    passwordValue.length >= 12,
    /[a-z]/.test(passwordValue) && /[A-Z]/.test(passwordValue),
    /[0-9]/.test(passwordValue),
    /[^A-Za-z0-9]/.test(passwordValue)
  ];
  const passwordStrength = passwordChecks.filter(Boolean).length;
  const passwordStrengthLabel = passwordValue.length === 0
    ? "Not entered"
    : passwordStrength <= 1 ? "Weak"
    : passwordStrength <= 2 ? "Fair"
    : passwordStrength === 3 ? "Good" : "Strong";
  const mutation = useMutation({
    mutationFn: (values: z.output<typeof registrationSchema>) => apiRequest<AuthUser>("/auth/register", {
      method: "POST",
      body: JSON.stringify({ displayName: values.displayName, email: values.email, password: values.password })
    }),
    onSuccess: (user) => {
      queryClient.setQueryData(authQueryKey, user);
      navigate(returnTo, { replace: true });
    }
  });
  return (
    <main className="auth-page">
      <section className="auth-card">
        <Brand />
        <h1>Create your account</h1>
        <p>Create a player or parent account to get started with FC Kolhan.</p>
        <form onSubmit={handleSubmit((values) => mutation.mutate(values))} noValidate>
          <label>Full name<input {...register("displayName")} autoComplete="name" aria-invalid={Boolean(errors.displayName)} /></label>
          {errors.displayName && <span className="field-error">{errors.displayName.message}</span>}
          <label>Email<input {...register("email")} type="email" autoComplete="email" aria-invalid={Boolean(errors.email)} /></label>
          {errors.email && <span className="field-error">{errors.email.message}</span>}
          <label className="management-password-label">
            Password
            <span className="management-password-control">
              <input
                {...register("password")}
                type={showRegisterPassword ? "text" : "password"}
                autoComplete="new-password"
                aria-invalid={Boolean(errors.password)}
              />
              <button
                type="button"
                className="management-password-toggle"
                onClick={() => setShowRegisterPassword(visible => !visible)}
                aria-label={showRegisterPassword ? "Hide password" : "Show password"}
                aria-pressed={showRegisterPassword}
              >
                {showRegisterPassword ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </span>
          </label>
          <div className="password-strength" aria-live="polite">
            <div className="password-strength-heading">
              <span>Password strength</span>
              <strong>{passwordStrengthLabel}</strong>
            </div>
            <div
              className="password-strength-track"
              role="progressbar"
              aria-label="Password strength"
              aria-valuemin={0}
              aria-valuemax={4}
              aria-valuenow={passwordStrength}
            >
              <span style={{ width: `${passwordStrength * 25}%` }} />
            </div>
            <ul className="password-strength-rules">
              <li className={passwordChecks[0] ? "met" : ""}>At least 12 characters</li>
              <li className={passwordChecks[1] ? "met" : ""}>Uppercase and lowercase letters</li>
              <li className={passwordChecks[2] ? "met" : ""}>At least one number</li>
              <li className={passwordChecks[3] ? "met" : ""}>At least one special character</li>
            </ul>
          </div>
          {errors.password && <span className="field-error">{errors.password.message}</span>}
          <label className="management-password-label">
            Confirm password
            <span className="management-password-control">
              <input
                {...register("confirmPassword")}
                type={showConfirmPassword ? "text" : "password"}
                autoComplete="new-password"
                aria-invalid={Boolean(errors.confirmPassword)}
              />
              <button
                type="button"
                className="management-password-toggle"
                onClick={() => setShowConfirmPassword(visible => !visible)}
                aria-label={showConfirmPassword ? "Hide confirm password" : "Show confirm password"}
                aria-pressed={showConfirmPassword}
              >
                {showConfirmPassword ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </span>
          </label>
          {errors.confirmPassword && <span className="field-error">{errors.confirmPassword.message}</span>}
          {mutation.isError && <p className="field-error" role="alert">{mutation.error.message}</p>}
          <button className="button button-green" disabled={mutation.isPending}>{mutation.isPending ? "Creating account..." : "Create account"}</button>
        </form>
        <div className="auth-links">
          <span>Already registered? <Link to={returnTo === "/" ? "/login" : `/login?returnTo=${encodeURIComponent(returnTo)}`}>Sign in</Link></span>
        </div>
      </section>
    </main>
  );
}

const passwordChangeSchema = z.object({
  currentPassword: z.string().min(1, "Enter your temporary password."),
  newPassword: z.string().min(12, "Use at least 12 characters.").max(128),
  confirmPassword: z.string()
}).refine((values) => values.newPassword === values.confirmPassword, {
  path: ["confirmPassword"],
  message: "Passwords do not match."
});

function ChangePasswordPage({ user }: { user: AuthUser }) {
  const queryClient = useQueryClient();
  const { register, handleSubmit, formState: { errors } } = useForm<z.input<typeof passwordChangeSchema>>({
    resolver: zodResolver(passwordChangeSchema)
  });
  const mutation = useMutation({
    mutationFn: (values: z.output<typeof passwordChangeSchema>) => apiRequest<AuthUser>("/auth/password", {
      method: "POST",
      body: JSON.stringify({ currentPassword: values.currentPassword, newPassword: values.newPassword })
    }),
    onSuccess: (updatedUser) => queryClient.setQueryData(authQueryKey, updatedUser)
  });
  return (
    <main className="auth-page">
      <section className="auth-card">
        <Brand />
        <h1>Change your password</h1>
        <p>Your administrator issued a temporary password for {user.email}. Choose a new password to continue.</p>
        <form onSubmit={handleSubmit((values) => mutation.mutate(values))} noValidate>
          <label>Temporary password<input {...register("currentPassword")} type="password" autoComplete="current-password" /></label>
          {errors.currentPassword && <span className="field-error">{errors.currentPassword.message}</span>}
          <label>New password<input {...register("newPassword")} type="password" autoComplete="new-password" /></label>
          {errors.newPassword && <span className="field-error">{errors.newPassword.message}</span>}
          <label>Confirm new password<input {...register("confirmPassword")} type="password" autoComplete="new-password" /></label>
          {errors.confirmPassword && <span className="field-error">{errors.confirmPassword.message}</span>}
          {mutation.isError && <p className="field-error" role="alert">{mutation.error.message}</p>}
          <button className="button button-green" disabled={mutation.isPending}>{mutation.isPending ? "Updating..." : "Update password"}</button>
        </form>
      </section>
    </main>
  );
}

function AuthGate() {
  const queryClient = useQueryClient();
  const authQuery = useQuery<AuthUser | null>({
    queryKey: authQueryKey,
    queryFn: getCurrentUser,
    retry: false,
    staleTime: 60_000
  });
  const logoutMutation = useMutation({
    mutationFn: () => apiRequest<{ ok: boolean }>("/auth/logout", { method: "POST" }),
    onSuccess: () => {
      queryClient.removeQueries({ queryKey: authQueryKey });
      queryClient.clear();
    }
  });

  if (authQuery.isPending) {
    return <main className="auth-page"><p>Checking your club session...</p></main>;
  }
  if (authQuery.isError) {
    return (
      <main className="auth-page">
        <section className="auth-card">
          <h1>Management API unavailable</h1>
          <p role="alert">{authQuery.error.message}</p>
          <p>Start the NestJS API and PostgreSQL database, then reload this page.</p>
        </section>
      </main>
    );
  }
  if (!authQuery.data) return <LoginPage management />;
  if (authQuery.data.role === "PUBLIC") {
    return (
      <main className="auth-page">
        <section className="auth-card">
          <h1>Management access restricted</h1>
          <p>Your account is a public account. Only authorized FC Kolhan staff can access this portal.</p>
          <a className="button button-green" href={publicAppUrl}>Go to public website</a>
        </section>
      </main>
    );
  }
  if (authQuery.data.mustChangePassword) return <ChangePasswordPage user={authQuery.data} />;

  return (
    <AdminApp
      user={authQuery.data}
      onLogout={() => logoutMutation.mutate()}
      logoutError={logoutMutation.error?.message}
      logoutPending={logoutMutation.isPending}
    />
  );
}

function PublicAccountSettingsRoute() {
  const authQuery = useQuery<AuthUser | null>({
    queryKey: authQueryKey,
    queryFn: getCurrentUser,
    retry: false
  });

  if (authQuery.isPending) {
    return <main className="auth-page"><p>Checking your account...</p></main>;
  }

  if (authQuery.isError) {
    return (
      <main className="auth-page">
        <section className="auth-card">
          <h1>Account settings unavailable</h1>
          <p className="field-error" role="alert">{authQuery.error.message}</p>
        </section>
      </main>
    );
  }

  if (!authQuery.data) {
    return <Navigate to="/login?returnTo=%2Faccount%2Fsettings" replace />;
  }

  if (authQuery.data.role !== "PUBLIC") {
    return <Navigate to={`${managementAppUrl}/admin/account-settings`} replace />;
  }

  return (
    <div className="public-site">
      <PublicHeader />
      <main className="public-page">
        <AccountSettingsPage user={authQuery.data} />
      </main>
      <footer className="public-footer">
        <Brand light />
        <span>© 2025 FC Kolhan · One club. One community.</span>
      </footer>
    </div>
  );
}

export function PublicApp() {
  const location = useLocation();
  const publicPage = location.pathname.slice(1).replaceAll("-", " ");
  const pageTitle = publicPage ? publicPage.replace(/\b\w/g, (letter) => letter.toUpperCase()) : "";
  const pageDescriptions: Record<string, string> = {
    club: "Rooted in Kolhan. Built for football. Discover the people, purpose and heritage behind the club.",
    teams: "Meet the squads representing FC Kolhan across senior and youth football.",
    matches: "Follow upcoming fixtures and the latest results from FC Kolhan.",
    news: "The latest stories, updates and announcements from around the club.",
    academy: "Developing local talent through inclusive, structured youth football.",
    community: "One club, one community. Find ways to get involved and grow together.",
    partners: "Work with FC Kolhan to support football and our local community."
  };
  const isKnownPage = publicRoutes.includes(location.pathname);

  return (
    <div className="app-shell">
      {location.pathname === "/login" ? <LoginPage /> : location.pathname === "/register" ? <RegisterPage /> : location.pathname === "/account/settings" ? <PublicAccountSettingsRoute /> : isKnownPage && location.pathname !== "/" ? (
        <div className="public-site">
          <PublicHeader />
          {location.pathname === "/teams" ? (
            <main><PublicTeamsPage /></main>
          ) : location.pathname === "/academy" ? (
            <main><PublicAcademyPage /></main>
          ) : location.pathname === "/academy/apply" ? (
            <main><PublicAcademyApplicationPage /></main>
          ) : location.pathname === "/academy/coach-apply" ? (
            <main><PublicCoachApplicationPage /></main>
          ) : (
            <main className="public-page">
              <span className="eyebrow">FC KOLHAN · THE CLUB</span>
              <h1>{pageTitle}</h1>
              <p>{pageDescriptions[location.pathname.slice(1)] || "Discover more from FC Kolhan."}</p>
              <Link className="button button-red" to="/">BACK TO HOME <ArrowRight size={15} /></Link>
            </main>
          )}
          <footer className="public-footer" id="contact"><Brand light /><span>© 2025 FC Kolhan · One club. One community.</span></footer>
        </div>
      ) : <PublicHome />}
    </div>
  );
}

export function ManagementApp() {
  return (
    <div className="app-shell">
      <AuthGate />
    </div>
  );
}

export const queryClient = new QueryClient();
