import React, { Suspense, useEffect, useRef, useState } from "react";
import { Link, Outlet, useLocation } from "react-router-dom";
import {
  House, Info, ListChecks, LogIn, LogOut, Menu, MessageCircle, Moon, Package, PanelLeftClose, PanelLeftOpen, ReceiptText, ScanLine, Search, Sun, Users, X,
} from "lucide-react";
import { api } from "../api";
import { canReview, ROLES, useAccount } from "../lib/account";
import { isDark, remember, remembered, setDark } from "../lib/look";
import Logo from "./Logo";
import { focusRing } from "./ui";

const always = () => true;
const PAGES = [
  { to: "/", label: "Home", Icon: House, shows: always },
  { to: "/app/scan", label: "Scan a price", Icon: ScanLine, shows: always },
  { to: "/app", label: "Products", Icon: Search, shows: always, also: "/app/product/" },
  { to: "/smaller", label: "Smaller packs", Icon: Package, shows: always },
  { to: "/app/ask", label: "Shopping helper", Icon: MessageCircle, shows: always },
  { to: "/account", label: "Your scans", Icon: ReceiptText, shows: (user) => user !== null },
  { to: "/review", label: "Review prices", Icon: ListChecks, shows: canReview },
  { to: "/users", label: "Users", Icon: Users, shows: (user) => user?.role === "admin" },
  { to: "/how", label: "How it works", Icon: Info, shows: always, also: "/model" },
];

/** ReviewPage sends this after a decision, so the number in the menu stays right. */
export const REVIEWED = "shelfmon-reviewed";

function useWaiting(user, pathname) {
  const [waiting, setWaiting] = useState(0);
  const reviewer = canReview(user);
  useEffect(() => {
    if (!reviewer) {
      setWaiting(0);
      return undefined;
    }
    let current = true;
    const count = () => api.getScansToReview(false).then((data) => current && setWaiting(data.waiting), () => {});
    count();
    window.addEventListener(REVIEWED, count);
    return () => {
      current = false;
      window.removeEventListener(REVIEWED, count);
    };
  }, [reviewer, pathname]);
  return waiting;
}

function MenuItem({ to, label, Icon, small, active, count, onClick }) {
  const style = `relative flex min-h-[44px] w-full items-center gap-3 rounded-lg px-3 text-left font-semibold ${
    active ? "bg-tint text-good" : "text-soft hover:bg-raised hover:text-ink"
  } ${focusRing}`;
  const name = count ? `${label}, ${count} waiting` : label;
  const inside = (
    <>
      <Icon className="h-5 w-5 shrink-0" aria-hidden="true" />
      {!small && <span className="whitespace-nowrap">{label}</span>}
      {count > 0 &&
        (small ? (
          <span aria-hidden="true" className="absolute right-2 top-2 h-2.5 w-2.5 rounded-full bg-warn" />
        ) : (
          <span aria-hidden="true" className="ml-auto rounded-full bg-warn px-2 text-sm font-bold tabular-nums text-page">{count}</span>
        ))}
    </>
  );
  const shared = { className: style, "aria-label": name, title: small ? name : undefined, onClick };
  return to ? <Link to={to} aria-current={active ? "page" : undefined} {...shared}>{inside}</Link> : <button type="button" {...shared}>{inside}</button>;
}

/** Shows which account is in use. The email tells apart accounts that have the same name. */
function WhoIsIn({ user, small }) {
  const role = ROLES[user.role];
  const about = `Logged in as ${user.name}, ${role}, ${user.email}`;
  return (
    <div title={about} className={`mb-2 flex shrink-0 items-center gap-3 border-b border-line pb-2 ${small ? "justify-center" : "px-2"}`}>
      <span className="sr-only">{about}</span>
      <span aria-hidden="true" className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-tint font-bold uppercase text-good">{[...user.name][0]}</span>
      {!small && (
        <span aria-hidden="true" className="min-w-0 leading-snug">
          <span className="block truncate font-semibold">{user.name}</span>
          <span className="block text-sm font-semibold text-good">{role}</span>
          <span className="block truncate text-sm text-muted">{user.email}</span>
        </span>
      )}
    </div>
  );
}

/** The sun or moon in the upper right. The icon shows the look you would switch to. */
function LookButton({ dark, onClick, className }) {
  const label = dark ? "Use the light look" : "Use the dark look";
  const Icon = dark ? Sun : Moon;
  return (
    <button type="button" aria-label={label} title={label} onClick={onClick} className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-soft hover:bg-raised hover:text-ink ${focusRing} ${className}`}>
      <Icon className="h-5 w-5" aria-hidden="true" />
    </button>
  );
}

function MenuItems({ small, waiting }) {
  const { user, logOut } = useAccount();
  const { pathname } = useLocation();
  return (
    <>
      {user && <WhoIsIn user={user} small={small} />}
      <nav aria-label="Main menu">
        <ul className="space-y-1">
          {PAGES.filter((page) => page.shows(user)).map(({ to, label, Icon, also }) => (
            <li key={to}>
              <MenuItem to={to} label={label} Icon={Icon} small={small} active={pathname === to || Boolean(also && pathname.startsWith(also))} count={to === "/review" ? waiting : 0} />
            </li>
          ))}
        </ul>
      </nav>
      <div className="mt-auto space-y-1 border-t border-line pt-2">
        {user === null && <MenuItem to="/login" label="Log in" Icon={LogIn} small={small} active={pathname === "/login" || pathname === "/signup"} />}
        {user && <MenuItem label="Log out" Icon={LogOut} small={small} onClick={logOut} />}
      </div>
    </>
  );
}

/** The frame around every page: a collapsible menu on the left, which slides in on phones. */
export default function AppShell() {
  const { user } = useAccount();
  const { pathname } = useLocation();
  const waiting = useWaiting(user, pathname);
  const [small, setSmall] = useState(() => (remembered("shelfmon-menu") || (window.innerWidth < 1024 ? "small" : "full")) === "small");
  const [dark, setDarkLook] = useState(isDark);
  const drawerRef = useRef(null);

  const collapse = () => {
    remember("shelfmon-menu", small ? "full" : "small");
    setSmall(!small);
  };
  const changeLook = () => {
    setDark(!dark);
    setDarkLook(!dark);
  };

  useEffect(() => {
    drawerRef.current?.close();
  }, [pathname, user]);

  useEffect(() => {
    const wide = window.matchMedia("(min-width: 768px)");
    const close = () => wide.matches && drawerRef.current?.close();
    wide.addEventListener("change", close);
    return () => wide.removeEventListener("change", close);
  }, []);

  return (
    <div className="min-h-dvh md:flex">
      <a href="#page" className={`sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-lg focus:bg-card focus:px-4 focus:py-3 focus:font-semibold ${focusRing}`}>
        Skip to the page
      </a>

      <div className={`sticky top-0 hidden h-dvh shrink-0 flex-col overflow-y-auto overflow-x-hidden border-r border-line bg-card p-3 transition-[width] duration-200 motion-reduce:transition-none md:flex ${small ? "w-[70px]" : "w-60"}`}>
        <Link to="/" aria-label="ShelfMon home" className={`mb-2 flex min-h-[44px] shrink-0 items-center gap-3 rounded-lg px-2 ${focusRing}`}>
          <Logo size={28} />
          {!small && <span className="text-lg font-black tracking-tight">ShelfMon</span>}
        </Link>
        <MenuItems waiting={waiting} small={small} />
        <div className="mt-1">
          <MenuItem label={small ? "Open menu" : "Collapse menu"} Icon={small ? PanelLeftOpen : PanelLeftClose} small={small} onClick={collapse} />
        </div>
      </div>

      <header className="sticky top-0 z-20 flex items-center gap-1 border-b border-line bg-card px-2 py-1.5 md:hidden">
        <button type="button" aria-label="Open the menu" aria-haspopup="dialog" onClick={() => drawerRef.current.showModal()} className={`relative flex h-11 w-11 items-center justify-center rounded-lg hover:bg-raised ${focusRing}`}>
          <Menu className="h-6 w-6" aria-hidden="true" />
          {waiting > 0 && <span className="absolute right-1.5 top-1.5 h-2.5 w-2.5 rounded-full bg-warn"><span className="sr-only">Prices are waiting for review</span></span>}
        </button>
        <Link to="/" className={`flex min-h-[44px] items-center gap-2.5 rounded-lg px-1 ${focusRing}`}>
          <Logo size={26} />
          <span className="font-black tracking-tight">ShelfMon</span>
        </Link>
        {user && (
          <span className="ml-auto min-w-0 px-2 text-right text-sm leading-tight">
            <span className="block truncate font-semibold"><span className="sr-only">Logged in as </span>{user.name}</span>
            <span className="block text-muted">{ROLES[user.role]}</span>
          </span>
        )}
        <LookButton dark={dark} onClick={changeLook} className={user ? "" : "ml-auto"} />
      </header>

      {/* A click on the dialog itself, not on something inside it, is a click on the dark area beside the menu. */}
      <dialog ref={drawerRef} aria-label="Menu" onClick={(e) => e.target === e.currentTarget && e.currentTarget.close()} className="drawer m-0 h-dvh max-h-none w-72 max-w-[85vw] border-r border-line bg-card p-0 text-ink backdrop:bg-slate-950/60">
        <div className="flex min-h-full flex-col p-3">
          <div className="mb-3 flex items-center justify-between">
            <span className="flex items-center gap-2.5 px-2 text-lg font-black tracking-tight"><Logo size={28} /> ShelfMon</span>
            <button type="button" aria-label="Close the menu" onClick={() => drawerRef.current.close()} className={`flex h-11 w-11 items-center justify-center rounded-lg hover:bg-raised ${focusRing}`}>
              <X className="h-6 w-6" aria-hidden="true" />
            </button>
          </div>
          <MenuItems waiting={waiting} small={false} />
        </div>
      </dialog>

      <main id="page" tabIndex={-1} className="relative min-w-0 flex-1 outline-none">
        <LookButton dark={dark} onClick={changeLook} className="absolute right-4 top-4 z-10 hidden md:flex" />
        {/* The wider space on the right keeps the page clear of the look button. */}
        <div className="mx-auto max-w-[1064px] px-5 pb-16 pt-6 md:pl-8 md:pr-[72px] md:pt-9">
          <Suspense fallback={<p role="status" className="py-12 text-soft">Loading…</p>}>
            <Outlet />
          </Suspense>
        </div>
      </main>
    </div>
  );
}
