import React, { useState } from "react";
import { api } from "../api";
import { focusRing } from "../components/ui";
import { fieldStyle } from "../components/Field";
import LoadNotice from "../components/LoadNotice";
import StorePicker from "../components/StorePicker";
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
      setErrors({ store: "Choose the store this person owns." });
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
        <label htmlFor="role" className="text-sm font-semibold text-soft">Role</label>
        <select id="role" value={role} onChange={(e) => setRole(e.target.value)} className={`${fieldStyle} border-edge`}>
          {Object.entries(ROLES).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
        </select>
        {role === "admin" && person.role !== "admin" && (
          <p className="mt-1 text-sm text-warn">Admins can review every price and change other accounts.</p>
        )}
      </div>
      {role === "owner" && (
        <StorePicker stores={stores} value={store} onChange={setStore} error={errors.store} hint="They'll only see scans from this store." />
      )}
      <label className="flex min-h-[44px] w-fit cursor-pointer items-center gap-2.5 text-ink">
        <input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} className="h-5 w-5 accent-brand" />
        This person can log in
      </label>
      {errors.form && <p role="alert" className="text-bad">{errors.form}</p>}
      <div className="grid grid-cols-2 gap-3">
        <button type="submit" disabled={busy} className={`min-h-[48px] rounded-xl bg-brand px-5 font-bold text-on-brand hover:bg-brand-hover disabled:opacity-50 ${focusRing}`}>{busy ? "Saving…" : "Save"}</button>
        <button type="button" onClick={onCancel} className={`min-h-[48px] rounded-xl border border-edge px-5 font-semibold text-ink hover:border-muted ${focusRing}`}>Cancel</button>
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
    <div className="max-w-2xl">
      <h1 className="text-3xl font-black tracking-tight text-ink sm:text-4xl">Users</h1>
      <p className="mt-3 leading-relaxed text-soft">
        Everyone signs up as a customer. To add a store owner, ask them to sign up, then change their role here.
      </p>
      <p role="status" className={message ? "mt-4 text-good" : "sr-only"}>{message}</p>
      {error || !data ? (
        <LoadNotice error={error} onRetry={reload} />
      ) : (
        <ul className="mt-4 divide-y divide-line">
          {data.people.map((person) => (
            <li key={person.id} className="py-4">
              <div className="flex items-start justify-between gap-4">
                <div className="min-w-0">
                  <p className="break-words font-semibold text-ink">{person.name}{person.id === user.id && " (you)"}</p>
                  <p className="break-words text-sm text-muted">{person.email}</p>
                  <p className="text-sm text-soft">
                    {ROLES[person.role]}{person.store && `, ${person.store}`}
                    {!person.active && <span className="font-semibold text-bad">. Turned off</span>}
                  </p>
                  <p className="text-sm text-muted">Joined {shortDate(person.created_at)}, {person.scans} {person.scans === 1 ? "scan" : "scans"}</p>
                </div>
                {person.id !== user.id && editing !== person.id && (
                  <button
                    type="button"
                    aria-label={`Change ${person.name}'s account`}
                    onClick={() => {
                      setMessage("");
                      setEditing(person.id);
                    }}
                    className={`min-h-[44px] shrink-0 rounded-lg px-3 font-semibold text-good hover:text-ink ${focusRing}`}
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
  );
}
