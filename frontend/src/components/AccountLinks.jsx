import React from "react";
import { Link, useLocation } from "react-router-dom";
import { canReview, useAccount } from "../lib/account";

const style =
  "flex min-h-[44px] items-center rounded-lg px-3 font-semibold text-slate-200 hover:text-white aria-[current=page]:text-emerald-300 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-400";

/** The right side of every header. */
export default function AccountLinks() {
  const { user } = useAccount();
  const { pathname } = useLocation();
  const link = (to, label) => (
    <Link to={to} aria-current={pathname === to ? "page" : undefined} className={style}>{label}</Link>
  );
  if (user === undefined) return <div className="min-h-[44px]" />;
  return (
    <nav aria-label="Account" className="flex items-center">
      {canReview(user) && link("/review", "Review")}
      {user?.role === "admin" && link("/users", "Users")}
      {user ? link("/account", "Account") : link("/login", "Log in")}
    </nav>
  );
}
