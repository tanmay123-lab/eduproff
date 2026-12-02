import { useEffect } from "react";
import { Outlet, useLocation } from "react-router-dom";
import { InstitutionSidebar } from "@/components/institution/InstitutionSidebar";
import { SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";
import { Navbar } from "@/components/layout/Navbar";
import { Footer } from "@/components/layout/Footer";
import { PageTransition } from "@/components/ui/motion";

const InstitutionDashboard = () => {
  const { pathname } = useLocation();

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
  }, [pathname]);

  return (
    <div className="min-h-screen flex flex-col bg-background">
      <Navbar />
      <div className="flex-1 pt-16">
        <SidebarProvider>
          <div className="flex min-h-[calc(100vh-4rem)] w-full">
            <InstitutionSidebar />
            <main className="flex-1 p-8 lg:p-10">
              <div className="lg:hidden mb-6">
                <SidebarTrigger />
              </div>
              <PageTransition>
                <Outlet />
              </PageTransition>
            </main>
          </div>
        </SidebarProvider>
      </div>
      <Footer />
    </div>
  );
};

export default InstitutionDashboard;
