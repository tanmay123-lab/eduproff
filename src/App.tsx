import { Suspense, lazy } from "react";
import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { AuthProvider } from "@/hooks/useAuth";
import { ScrollProgressBar } from "@/components/ui/motion";

import { ProtectedRoute } from "@/components/ProtectedRoute";
import Index from "./pages/Index";

const Auth = lazy(() => import("./pages/Auth"));
const Student = lazy(() => import("./pages/Student"));
const Verify = lazy(() => import("./pages/Verify"));
const GenerateCV = lazy(() => import("./pages/GenerateCV"));
const UploadSuccess = lazy(() => import("./pages/UploadSuccess"));
const UploadFailed = lazy(() => import("./pages/UploadFailed"));
const Support = lazy(() => import("./pages/Support"));
const Careers = lazy(() => import("./pages/Careers"));
const PublicVerify = lazy(() => import("./pages/PublicVerify"));
const HowItWorks = lazy(() => import("./pages/HowItWorks"));
const Demo = lazy(() => import("./pages/Demo"));
const About = lazy(() => import("./pages/About"));
const Privacy = lazy(() => import("./pages/Privacy"));
const Terms = lazy(() => import("./pages/Terms"));
const NotFound = lazy(() => import("./pages/NotFound"));
const InstitutionDashboard = lazy(() => import("./pages/institution/InstitutionDashboard"));
const InstitutionOverview = lazy(() => import("./pages/institution/InstitutionOverview"));
const IssueCertificate = lazy(() => import("./pages/institution/IssueCertificate"));
const IssuedCertificates = lazy(() => import("./pages/institution/IssuedCertificates"));
const VerificationLogs = lazy(() => import("./pages/institution/VerificationLogs"));
const InstitutionAnalytics = lazy(() => import("./pages/institution/InstitutionAnalytics"));
const RecruiterDashboard = lazy(() => import("./pages/recruiter/RecruiterDashboard"));
const RecruiterOverview = lazy(() => import("./pages/recruiter/RecruiterOverview"));
const RecruiterStudents = lazy(() => import("./pages/recruiter/RecruiterStudents"));
const RecruiterShortlist = lazy(() => import("./pages/recruiter/RecruiterShortlist"));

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
          <Suspense fallback={<RouteFallback />}>
            <Routes>
              <Route path="/" element={<Index />} />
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
              <Route path="/support" element={<Support />} />
              <Route path="/careers" element={<Careers />} />
              <Route path="/check" element={<PublicVerify />} />
              {/* ADD ALL CUSTOM ROUTES ABOVE THE CATCH-ALL "*" ROUTE */}
              <Route path="*" element={<NotFound />} />
            </Routes>
          </Suspense>
        </AuthProvider>
      </BrowserRouter>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
