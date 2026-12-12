import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { Navigate, useLocation } from "react-router-dom";
import { api, token } from "../api";
import CustomerLayout, { focusRing } from "../components/CustomerLayout";

const AccountContext = createContext(null);
export const useAccount = () => useContext(AccountContext);

export const ROLES = { customer: "Customer", owner: "Store owner", admin: "Admin" };
export const canReview = (user) => user?.role === "owner" || user?.role === "admin";

/** Keeps track of who is logged in. `user` is undefined while checking, and null for a guest. */
export function AccountProvider({ children }) {
  const [user, setUser] = useState(token.get() ? undefined : null);
  const [offline, setOffline] = useState(false);

  const check = useCallback(() => {
    if (!token.get()) return;
    setOffline(false);
    api.me().then(setUser, (error) => {
      if (error.status === 401) {
        token.set("");
        setUser(null);
      } else {
        setOffline(true); // keep the login; the server may just be waking up
      }
    });
  }, []);
  useEffect(check, [check]);

  const value = useMemo(() => {
    const enter = (data) => {
      token.set(data.token);
      setOffline(false);
      setUser(data.user);
      return data.user;
    };
    return {
      user,
      offline,
      check,
      logIn: (form) => api.logIn(form).then(enter),
      signUp: (form) => api.signUp(form).then(enter),
      logOut: () => {
        api.logOut().catch(() => {}); // log out on this device even when offline
        token.set("");
        setUser(null);
      },
      /** The login ended, for example because an admin turned the account off. */
      forget: () => {
        token.set("");
        setUser(null);
      },
    };
  }, [user, offline, check]);

  return <AccountContext.Provider value={value}>{children}</AccountContext.Provider>;
}

/** Shows a page only to the right accounts. The backend checks this too. */
export function Private({ roles, children }) {
  const { user, offline, check } = useAccount();
  const location = useLocation();
  if (user === null) return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  if (!user) {
    return (
      <CustomerLayout>
        <div role={offline ? "alert" : "status"} className="py-16 text-center text-slate-300">
          <p>{offline ? "We couldn't reach ShelfMon. Check your connection, then try again." : "Loading your account…"}</p>
          {offline && (
            <button type="button" onClick={check} className={`mt-5 min-h-[48px] rounded-xl bg-emerald-500 px-6 font-bold text-slate-950 hover:bg-emerald-400 ${focusRing}`}>
              Try again
            </button>
          )}
        </div>
      </CustomerLayout>
    );
  }
  if (roles && !roles.includes(user.role)) return <Navigate to="/account" replace />;
  return children;
}
