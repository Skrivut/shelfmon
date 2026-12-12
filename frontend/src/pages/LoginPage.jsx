import React, { useEffect, useState } from "react";
import { Link, Navigate, useLocation } from "react-router-dom";
import CustomerLayout, { focusRing } from "../components/CustomerLayout";
import Field from "../components/Field";
import { canReview, useAccount } from "../lib/account";

/** Log in, or sign up as a customer. Admins turn accounts into store owners later. */
export default function LoginPage({ signingUp = false }) {
  const { user, logIn, signUp } = useAccount();
  const { state } = useLocation();
  const [form, setForm] = useState({ name: "", email: "", password: "" });
  const [errors, setErrors] = useState({});
  const [showing, setShowing] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => setErrors({}), [signingUp]);

  if (user) {
    const from = state?.from !== "/account" && state?.from;
    return <Navigate to={from || (canReview(user) ? "/review" : "/account")} replace />;
  }

  const field = (name) => ({
    id: name,
    name,
    value: form[name],
    error: errors[name],
    onChange: (e) => setForm({ ...form, [name]: e.target.value }),
  });

  const submit = async (event) => {
    event.preventDefault();
    const name = form.name.trim();
    const email = form.email.trim();
    const found = {};
    if (signingUp && name.length < 2) found.name = "Enter your name.";
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) found.email = "Enter your email, like ana@example.com.";
    if (signingUp && form.password.length < 8) found.password = "Use at least 8 characters.";
    if (!form.password) found.password = "Enter your password.";
    setErrors(found);
    if (Object.keys(found).length) return;

    setBusy(true);
    try {
      await (signingUp ? signUp({ name, email, password: form.password }) : logIn({ email, password: form.password }));
    } catch (error) {
      // Our own messages come with a status. Anything else means the server wasn't reached.
      const ours = error.status >= 400 && error.status < 500 && error.status !== 422;
      setErrors({ form: ours ? error.message : "We couldn't do that. Check your connection, then try again." });
      setBusy(false);
    }
  };

  return (
    <CustomerLayout>
      <div className="mx-auto max-w-md">
        <h1 className="text-3xl font-black tracking-tight text-white sm:text-4xl">{signingUp ? "Create an account" : "Log in"}</h1>
        <p className="mt-3 leading-relaxed text-slate-300">
          {signingUp
            ? "See all the prices you've scanned, and whether they were approved."
            : "Customers, store owners and admins all log in here."}
        </p>
        <form onSubmit={submit} noValidate className="mt-6 space-y-5">
          {signingUp && <Field {...field("name")} label="Name" autoComplete="name" maxLength={60} />}
          <Field {...field("email")} label="Email" type="email" autoComplete="email" maxLength={254} />
          <div>
            <Field
              {...field("password")}
              label="Password"
              type={showing ? "text" : "password"}
              autoComplete={signingUp ? "new-password" : "current-password"}
              maxLength={128}
              hint={signingUp ? "At least 8 characters. Don't reuse one from another site." : undefined}
            />
            <label className="mt-1 flex min-h-[44px] w-fit cursor-pointer items-center gap-2.5 text-slate-300">
              <input type="checkbox" checked={showing} onChange={(e) => setShowing(e.target.checked)} className="h-5 w-5 accent-emerald-500" />
              Show password
            </label>
          </div>
          {errors.form && <p role="alert" className="rounded-xl bg-slate-900 p-4 text-rose-300">{errors.form}</p>}
          <button
            type="submit"
            disabled={busy}
            className={`min-h-[52px] w-full rounded-xl bg-emerald-500 px-5 font-bold text-slate-950 hover:bg-emerald-400 disabled:opacity-50 ${focusRing}`}
          >
            {busy ? "One moment…" : signingUp ? "Create account" : "Log in"}
          </button>
        </form>
        {signingUp && (
          <p className="mt-4 text-sm leading-relaxed text-slate-400">
            We keep your name and email for your account. Admins can see them next to your scans. Other shoppers and stores can't.
          </p>
        )}
        <p className="mt-6 text-slate-300">
          {signingUp ? "Already have an account? " : "New here? "}
          <Link
            to={signingUp ? "/login" : "/signup"}
            state={state}
            className={`inline-flex min-h-[44px] items-center rounded-lg font-semibold text-emerald-300 underline underline-offset-4 ${focusRing}`}
          >
            {signingUp ? "Log in" : "Create an account"}
          </Link>
        </p>
        <p className="text-slate-400">You can also <Link to="/app/scan" className={`rounded text-slate-200 underline underline-offset-4 hover:text-white ${focusRing}`}>scan without an account</Link>.</p>
      </div>
    </CustomerLayout>
  );
}
