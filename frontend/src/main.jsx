import React, { lazy, Suspense } from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import LandingPage from "./pages/LandingPage";
import LoginPage from "./pages/LoginPage";
import { AccountProvider, Private } from "./lib/account";
import "./index.css";

// Loaded only when opened, so the landing page stays quick on mobile data.
const BrowsePage = lazy(() => import("./pages/BrowsePage"));
const ScanPage = lazy(() => import("./pages/ScanPage"));
const ProductPage = lazy(() => import("./pages/ProductPage"));
const AccountPage = lazy(() => import("./pages/AccountPage"));
const ReviewPage = lazy(() => import("./pages/ReviewPage"));
const UsersPage = lazy(() => import("./pages/UsersPage"));
// The version from before the rebuild. Remove it once its useful parts have moved over.
const OldApp = lazy(() => import("./App"));
const ModelPage = lazy(() => import("./pages/ModelPage"));
const loading = <p className="p-8 text-center text-slate-300">Loading…</p>;

ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <BrowserRouter>
      <AccountProvider>
        <Suspense fallback={loading}>
          <Routes>
            <Route path="/" element={<LandingPage />} />
            <Route path="/login" element={<LoginPage />} />
            <Route path="/signup" element={<LoginPage signingUp />} />
            <Route path="/account" element={<Private><AccountPage /></Private>} />
            <Route path="/review" element={<Private roles={["owner", "admin"]}><ReviewPage /></Private>} />
            <Route path="/users" element={<Private roles={["admin"]}><UsersPage /></Private>} />
            <Route path="/app" element={<BrowsePage />} />
            <Route path="/app/scan" element={<ScanPage />} />
            <Route path="/app/product/:id" element={<ProductPage />} />
            <Route path="/old" element={<OldApp />} />
            <Route path="/model" element={<ModelPage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
      </AccountProvider>
    </BrowserRouter>
  </React.StrictMode>
);
