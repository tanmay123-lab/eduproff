import { Component, Suspense, lazy, type ComponentType, type ErrorInfo, type ReactNode } from "react";
import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { AuthProvider } from "@/hooks/useAuth";
import { ScrollProgressBar } from "@/components/ui/motion";

import { ProtectedRoute } from "@/components/ProtectedRoute";
import { HomeRoute } from "@/components/HomeRoute";
import About from "./pages/About";
import Careers from "./pages/Careers";
import HowItWorks from "./pages/HowItWorks";
import Demo from "./pages/Demo";
import Support from "./pages/Support";
import Privacy from "./pages/Privacy";
import Terms from "./pages/Terms";
import NotFound from "./pages/NotFound";

const CHUNK_RELOAD_KEY = "eduproof_chunk_reload_attempted";

function isChunkLoadError(error: unknown): boolean {
  const msg = error instanceof Error ? error.message : String(error ?? "");
  return /dynamically imported module|importing a module script failed|loading chunk|loading css chunk/i.test(msg);
}

function lazyWithRetry<T extends ComponentType<unknown>>(
  importer: () => Promise<{ default: T }>
) {
  return lazy(async () => {
    try {
      const mod = await importer();
      try {
        sessionStorage.removeItem(CHUNK_RELOAD_KEY);
      } catch {
        // Storage unavailable
      }
      return mod;
    } catch (error) {
      if (isChunkLoadError(error)) {
        try {
          const alreadyReloaded = sessionStorage.getItem(CHUNK_RELOAD_KEY);
          if (!alreadyReloaded) {
            sessionStorage.setItem(CHUNK_RELOAD_KEY, "1");
            window.location.reload();
            return new Promise<{ default: T }>(() => {});
          }
        } catch {
          window.location.reload();
          return new Promise<{ default: T }>(() => {});
        }
      }
      throw error;
    }
  });
}

class RouteErrorBoundary extends Component<{ children: ReactNode }, { hasError: boolean }> {
  state = { hasError: false };

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("Route render error:", error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-background px-6">
          <div className="max-w-md w-full rounded-3xl border border-border bg-card p-8 text-center shadow-soft space-y-4">
            <h1 className="font-display text-2xl font-bold text-foreground">Page failed to load</h1>
            <p className="text-sm text-muted-foreground">
              A new version of EduProff may have been deployed. Reload the page to load the latest assets.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex items-center justify-center rounded-full bg-primary px-6 py-2.5 text-sm font-medium text-primary-foreground hover:opacity-90 transition-opacity"
            >
              Reload Page
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

const Auth = lazyWithRetry(() => import("./pages/Auth"));
const Student = lazyWithRetry(() => import("./pages/Student"));
const Verify = lazyWithRetry(() => import("./pages/Verify"));
const GenerateCV = lazyWithRetry(() => import("./pages/GenerateCV"));
const UploadSuccess = lazyWithRetry(() => import("./pages/UploadSuccess"));
const UploadFailed = lazyWithRetry(() => import("./pages/UploadFailed"));
const PublicVerify = lazyWithRetry(() => import("./pages/PublicVerify"));
const InstitutionDashboard = lazyWithRetry(() => import("./pages/institution/InstitutionDashboard"));
const InstitutionOverview = lazyWithRetry(() => import("./pages/institution/InstitutionOverview"));
const IssueCertificate = lazyWithRetry(() => import("./pages/institution/IssueCertificate"));
const IssuedCertificates = lazyWithRetry(() => import("./pages/institution/IssuedCertificates"));
const VerificationLogs = lazyWithRetry(() => import("./pages/institution/VerificationLogs"));
const InstitutionAnalytics = lazyWithRetry(() => import("./pages/institution/InstitutionAnalytics"));
const RecruiterDashboard = lazyWithRetry(() => import("./pages/recruiter/RecruiterDashboard"));
const RecruiterOverview = lazyWithRetry(() => import("./pages/recruiter/RecruiterOverview"));
const RecruiterStudents = lazyWithRetry(() => import("./pages/recruiter/RecruiterStudents"));
const RecruiterShortlist = lazyWithRetry(() => import("./pages/recruiter/RecruiterShortlist"));
const AdminDashboard = lazyWithRetry(() => import("./pages/admin/AdminDashboard"));
const AdminOverview = lazyWithRetry(() => import("./pages/admin/AdminOverview"));
const AdminCertificates = lazyWithRetry(() => import("./pages/admin/AdminCertificates"));
const AdminUsers = lazyWithRetry(() => import("./pages/admin/AdminUsers"));
const AdminAuditLogs = lazyWithRetry(() => import("./pages/admin/AdminAuditLogs"));

const queryClient = new QueryClient();

const RouteFallback = () => (
  <div className="min-h-screen flex items-center justify-center bg-background">
    <div className="w-6 h-6 rounded-full border-2 border-primary border-t-transparent animate-spin" />
  </div>
);

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider delayDuration={150} skipDelayDuration={100}>
      <Toaster />
      <Sonner />
      <ScrollProgressBar />
      <BrowserRouter>
        <AuthProvider>
          <RouteErrorBoundary>
            <Suspense fallback={<RouteFallback />}>
              <Routes>
              <Route path="/" element={<HomeRoute />} />
              <Route path="/auth" element={<Auth />} />
              <Route path="/login" element={<Auth />} />
              <Route path="/signup" element={<Auth />} />
              <Route path="/how-it-works" element={<HowItWorks />} />
              <Route path="/demo" element={<Demo />} />
              <Route path="/about" element={<About />} />
              <Route path="/privacy" element={<Privacy />} />
              <Route path="/terms" element={<Terms />} />
              <Route 
                path="/student" 
                element={
                  <ProtectedRoute allowedRoles={["candidate"]}>
                    <Student />
                  </ProtectedRoute>
                } 
              />
              <Route
                path="/recruiter"
                element={
                  <ProtectedRoute allowedRoles={["recruiter"]}>
                    <RecruiterDashboard />
                  </ProtectedRoute>
                }
              >
                <Route index element={<RecruiterOverview />} />
                <Route path="students" element={<RecruiterStudents />} />
                <Route path="shortlist" element={<RecruiterShortlist />} />
                <Route path="verify" element={<Navigate to="/recruiter/students" replace />} />
                <Route path="history" element={<Navigate to="/recruiter/shortlist" replace />} />
              </Route>
              <Route 
                path="/verify" 
                element={
                  <ProtectedRoute allowedRoles={["candidate"]}>
                    <Verify />
                  </ProtectedRoute>
                } 
              />
              <Route 
                path="/upload-success" 
                element={
                  <ProtectedRoute allowedRoles={["candidate"]}>
                    <UploadSuccess />
                  </ProtectedRoute>
                } 
              />
              <Route 
                path="/upload-failed" 
                element={
                  <ProtectedRoute allowedRoles={["candidate"]}>
                    <UploadFailed />
                  </ProtectedRoute>
                } 
              />
              <Route 
                path="/generate-cv" 
                element={
                  <ProtectedRoute allowedRoles={["candidate"]}>
                    <GenerateCV />
                  </ProtectedRoute>
                } 
              />
              <Route
                path="/institution"
                element={
                  <ProtectedRoute allowedRoles={["institution"]}>
                    <InstitutionDashboard />
                  </ProtectedRoute>
                }
              >
                <Route index element={<InstitutionOverview />} />
                <Route path="issue" element={<IssueCertificate />} />
                <Route path="certificates" element={<IssuedCertificates />} />
                <Route path="logs" element={<VerificationLogs />} />
                <Route path="analytics" element={<InstitutionAnalytics />} />
              </Route>
              <Route path="/admin" element={<AdminDashboard />}>
                <Route index element={<AdminOverview />} />
                <Route path="certificates" element={<AdminCertificates />} />
                <Route path="users" element={<AdminUsers />} />
                <Route path="logs" element={<AdminAuditLogs />} />
              </Route>
              <Route path="/support" element={<Support />} />
              <Route path="/careers" element={<Careers />} />
              <Route path="/check" element={<PublicVerify />} />
              {/* ADD ALL CUSTOM ROUTES ABOVE THE CATCH-ALL "*" ROUTE */}
              <Route path="*" element={<NotFound />} />
            </Routes>
          </Suspense>
          </RouteErrorBoundary>
        </AuthProvider>
      </BrowserRouter>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
