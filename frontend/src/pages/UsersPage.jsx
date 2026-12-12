import React, { useState } from "react";
import { api } from "../api";
import CustomerLayout, { focusRing } from "../components/CustomerLayout";
import Field, { fieldStyle } from "../components/Field";
import LoadNotice from "../components/LoadNotice";
import { ROLES, useAccount } from "../lib/account";
import { useLoad } from "../lib/load";
import { shortDate } from "../lib/reviews";

function EditUser({ person, stores, onSaved, onCancel }) {
  const [role, setRole] = useState(person.role);
  const [store, setStore] = useState(person.store || "");
  const [active, setActive] = useState(person.active);
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);

  const save = async (event) => {
    event.preventDefault();
    if (role === "owner" && store.trim().length < 2) {
      setErrors({ store: "Enter the store this person owns." });
      return;
    }
    setBusy(true);
    try {
      await api.changeUser(person.id, { role, store: store.trim(), active });
      onSaved(`${person.name}'s account is updated.`);
    } catch (error) {
      setErrors({ form: error.status && error.status < 500 ? error.message : "We couldn't save that. Check your connection, then try again." });
      setBusy(false);
    }
  };

  return (
    <form onSubmit={save} noValidate className="mt-4 space-y-4">
      <div>
        <label htmlFor="role" className="text-sm font-semibold text-slate-300">Role</label>
        <select id="role" value={role} onChange={(e) => setRole(e.target.value)} className={`${fieldStyle} border-slate-700`}>
          {Object.entries(ROLES).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
        </select>
        {role === "admin" && person.role !== "admin" && (
          <p className="mt-1 text-sm text-amber-200">Admins can review every price and change other accounts.</p>
        )}
      </div>
      {role === "owner" && (
        <>
          <Field id="store" label="Store" list="store-names" placeholder="SM City Cebu" maxLength={80} value={store} onChange={(e) => setStore(e.target.value)} error={errors.store} hint="They'll only see scans from this store." />
          <datalist id="store-names">{stores.map((name) => <option key={name} value={name} />)}</datalist>
        </>
      )}
      <label className="flex min-h-[44px] w-fit cursor-pointer items-center gap-2.5 text-slate-200">
        <input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} className="h-5 w-5 accent-emerald-500" />
        This person can log in
      </label>
      {errors.form && <p role="alert" className="text-rose-300">{errors.form}</p>}
      <div className="grid grid-cols-2 gap-3">
        <button type="submit" disabled={busy} className={`min-h-[48px] rounded-xl bg-emerald-500 px-5 font-bold text-slate-950 hover:bg-emerald-400 disabled:opacity-50 ${focusRing}`}>{busy ? "Saving…" : "Save"}</button>
        <button type="button" onClick={onCancel} className={`min-h-[48px] rounded-xl border border-slate-700 px-5 font-semibold text-slate-200 hover:border-slate-500 ${focusRing}`}>Cancel</button>
      </div>
    </form>
  );
}

const loadAll = () => Promise.all([api.getUsers(), api.getStores()]).then(([people, stores]) => ({ people, stores }));

export default function UsersPage() {
  const { user } = useAccount();
  const { data, error, reload } = useLoad(loadAll);
  const [editing, setEditing] = useState(null);
  const [message, setMessage] = useState("");
  return (
    <CustomerLayout>
      <div className="mx-auto max-w-2xl">
        <h1 className="text-3xl font-black tracking-tight text-white sm:text-4xl">Users</h1>
        <p className="mt-3 leading-relaxed text-slate-300">
          Everyone signs up as a customer. To add a store owner, ask them to sign up, then change their role here.
        </p>
        <p role="status" className={message ? "mt-4 text-emerald-300" : "sr-only"}>{message}</p>
        {error || !data ? (
          <LoadNotice error={error} onRetry={reload} />
        ) : (
          <ul className="mt-4 divide-y divide-slate-800">
            {data.people.map((person) => (
              <li key={person.id} className="py-4">
                <div className="flex items-start justify-between gap-4">
                  <div className="min-w-0">
                    <p className="break-words font-semibold text-white">{person.name}{person.id === user.id && " (you)"}</p>
                    <p className="break-words text-sm text-slate-400">{person.email}</p>
                    <p className="text-sm text-slate-300">
                      {ROLES[person.role]}{person.store && `, ${person.store}`}
                      {!person.active && <span className="font-semibold text-rose-300">. Turned off</span>}
                    </p>
                    <p className="text-sm text-slate-400">Joined {shortDate(person.created_at)}, {person.scans} {person.scans === 1 ? "scan" : "scans"}</p>
                  </div>
                  {person.id !== user.id && editing !== person.id && (
                    <button
                      type="button"
                      aria-label={`Change ${person.name}'s account`}
                      onClick={() => {
                        setMessage("");
                        setEditing(person.id);
                      }}
                      className={`min-h-[44px] shrink-0 rounded-lg px-3 font-semibold text-emerald-300 hover:text-emerald-200 ${focusRing}`}
                    >
                      Change
                    </button>
                  )}
                </div>
                {editing === person.id && (
                  <EditUser
                    person={person}
                    stores={data.stores}
                    onCancel={() => setEditing(null)}
                    onSaved={(text) => {
                      setEditing(null);
                      setMessage(text);
                      reload();
                    }}
                  />
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </CustomerLayout>
  );
}
