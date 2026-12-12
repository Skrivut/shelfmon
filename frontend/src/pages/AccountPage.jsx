import React from "react";
import { Link } from "react-router-dom";
import { CircleCheck, CircleX, Clock } from "lucide-react";
import { api } from "../api";
import CustomerLayout, { focusRing } from "../components/CustomerLayout";
import LoadNotice from "../components/LoadNotice";
import { ROLES, useAccount } from "../lib/account";
import { useLoad } from "../lib/load";
import { peso } from "../lib/prices";
import { REASONS, packText, shortDate } from "../lib/reviews";

const REVIEWS = {
  pending: { Icon: Clock, tone: "text-slate-300", label: "Waiting for review" },
  approved: { Icon: CircleCheck, tone: "text-emerald-300", label: "Approved" },
  rejected: { Icon: CircleX, tone: "text-rose-300", label: "Not used" },
};

function ScanRow({ scan }) {
  const { Icon, tone, label } = REVIEWS[scan.review];
  const pack = packText(scan);
  return (
    <li className="flex items-start justify-between gap-4 py-4">
      <div className="min-w-0">
        <p className="font-semibold text-white">{scan.product_name}</p>
        <p className="text-sm text-slate-400">{[pack, scan.store, shortDate(scan.created_at)].filter(Boolean).join(", ")}</p>
        <p className={`mt-1 flex items-center gap-1.5 text-sm font-semibold ${tone}`}>
          <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
          {label}{scan.reason && `: ${REASONS[scan.reason].toLowerCase()}`}
        </p>
      </div>
      <p className="shrink-0 text-lg font-black tabular-nums text-white">{peso(scan.price)}</p>
    </li>
  );
}

export default function AccountPage() {
  const { user, logOut } = useAccount();
  const { data: scans, error, reload } = useLoad(api.getMyScans);
  return (
    <CustomerLayout>
      <div className="mx-auto max-w-2xl">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <h1 className="break-words text-3xl font-black tracking-tight text-white sm:text-4xl">{user.name}</h1>
            <p className="mt-1 break-words text-slate-400">{user.email}</p>
            <p className="text-slate-400">{ROLES[user.role]}{user.store && `, ${user.store}`}</p>
          </div>
          <button type="button" onClick={logOut} className={`min-h-[48px] rounded-xl border border-slate-700 px-5 font-semibold text-slate-200 hover:border-slate-500 ${focusRing}`}>
            Log out
          </button>
        </div>

        <h2 className="mt-10 text-xl font-bold text-white">Your scans</h2>
        {!scans ? (
          <LoadNotice error={error} onRetry={reload} />
        ) : scans.length ? (
          <ul className="mt-2 divide-y divide-slate-800">{scans.map((scan) => <ScanRow key={scan.id} scan={scan} />)}</ul>
        ) : (
          <div className="mt-3">
            <p className="leading-relaxed text-slate-300">Prices you scan while logged in will show up here.</p>
            <Link to="/app/scan" className={`mt-5 inline-flex min-h-[48px] items-center rounded-xl bg-emerald-500 px-6 font-bold text-slate-950 hover:bg-emerald-400 ${focusRing}`}>
              Scan a price
            </Link>
          </div>
        )}
      </div>
    </CustomerLayout>
  );
}
