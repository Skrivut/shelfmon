import React from "react";
import { Link } from "react-router-dom";
import { CircleCheck, CircleX, Clock } from "lucide-react";
import { api } from "../api";
import { focusRing } from "../components/ui";
import LoadNotice from "../components/LoadNotice";
import { ROLES, useAccount } from "../lib/account";
import { useLoad } from "../lib/load";
import { peso } from "../lib/prices";
import { REASONS, packText, shortDate } from "../lib/reviews";

const REVIEWS = {
  pending: { Icon: Clock, tone: "text-soft", label: "Waiting for review" },
  approved: { Icon: CircleCheck, tone: "text-good", label: "Approved" },
  rejected: { Icon: CircleX, tone: "text-bad", label: "Not used" },
};

function ScanRow({ scan }) {
  const { Icon, tone, label } = REVIEWS[scan.review];
  const pack = packText(scan);
  return (
    <li className="flex items-start justify-between gap-4 py-4">
      <div className="min-w-0">
        <p className="font-semibold text-ink">{scan.product_name}</p>
        <p className="text-sm text-muted">{[pack, scan.store, shortDate(scan.created_at)].filter(Boolean).join(", ")}</p>
        <p className={`mt-1 flex items-center gap-1.5 text-sm font-semibold ${tone}`}>
          <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
          {label}{scan.reason && `: ${REASONS[scan.reason].toLowerCase()}`}
        </p>
      </div>
      <p className="shrink-0 text-lg font-black tabular-nums text-ink">{peso(scan.price)}</p>
    </li>
  );
}

export default function AccountPage() {
  const { user } = useAccount();
  const { data: scans, error, reload } = useLoad(api.getMyScans);
  return (
    <div className="max-w-2xl">
      <h1 className="text-3xl font-black tracking-tight text-ink sm:text-4xl">Your scans</h1>
      <p className="mt-3 break-words text-soft">{user.name}, {user.email}</p>
      <p className="mb-6 text-muted">{ROLES[user.role]}{user.store && `, ${user.store}`}</p>
      {!scans ? (
        <LoadNotice error={error} onRetry={reload} />
      ) : scans.length ? (
        <ul className="mt-2 divide-y divide-line">{scans.map((scan) => <ScanRow key={scan.id} scan={scan} />)}</ul>
      ) : (
        <div className="mt-3">
          <p className="leading-relaxed text-soft">Prices you scan while logged in will show up here.</p>
          <Link to="/app/scan" className={`mt-5 inline-flex min-h-[48px] items-center rounded-xl bg-brand px-6 font-bold text-on-brand hover:bg-brand-hover ${focusRing}`}>
            Scan a price
          </Link>
        </div>
      )}
    </div>
  );
}
