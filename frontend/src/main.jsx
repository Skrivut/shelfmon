import React, { lazy } from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import AppShell from "./components/AppShell";
import HomePage from "./pages/HomePage";
import LoginPage from "./pages/LoginPage";
import { AccountProvider, Private } from "./lib/account";
import "./index.css";

// Loaded only when opened, so the home page stays quick on mobile data.
const BrowsePage = lazy(() => import("./pages/BrowsePage"));
const ScanPage = lazy(() => import("./pages/ScanPage"));
const HelperPage = lazy(() => import("./pages/HelperPage"));
const ProductPage = lazy(() => import("./pages/ProductPage"));
const AccountPage = lazy(() => import("./pages/AccountPage"));
const ReviewPage = lazy(() => import("./pages/ReviewPage"));
const UsersPage = lazy(() => import("./pages/UsersPage"));
const SmallerPage = lazy(() => import("./pages/SmallerPage"));
const HowPage = lazy(() => import("./pages/HowPage"));
const ModelPage = lazy(() => import("./pages/ModelPage"));

ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <BrowserRouter>
      <AccountProvider>
        <Routes>
          <Route element={<AppShell />}>
            <Route path="/" element={<HomePage />} />
            <Route path="/login" element={<LoginPage />} />
            <Route path="/signup" element={<LoginPage signingUp />} />
            <Route path="/account" element={<Private><AccountPage /></Private>} />
            <Route path="/review" element={<Private roles={["owner", "admin"]}><ReviewPage /></Private>} />
            <Route path="/users" element={<Private roles={["admin"]}><UsersPage /></Private>} />
            <Route path="/app" element={<BrowsePage />} />
            <Route path="/app/scan" element={<ScanPage />} />
            <Route path="/app/ask" element={<HelperPage />} />
            <Route path="/app/product/:id" element={<ProductPage />} />
            <Route path="/smaller" element={<SmallerPage />} />
            <Route path="/how" element={<HowPage />} />
            <Route path="/model" element={<ModelPage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Route>
        </Routes>
      </AccountProvider>
    </BrowserRouter>
  </React.StrictMode>
);
