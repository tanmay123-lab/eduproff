import { Outlet } from "react-router-dom";
import { SidebarProvider } from "@/components/ui/sidebar";
import { RecruiterSidebar } from "@/components/recruiter/RecruiterSidebar";
import { Layout } from "@/components/layout/Layout";
import { PageTransition } from "@/components/ui/motion";

const RecruiterDashboard = () => {
  return (
    <Layout disablePageTransition>
      <SidebarProvider>
        <div className="flex min-h-[calc(100vh-4rem)] w-full">
          <RecruiterSidebar />
          <main className="flex-1 p-6 md:p-10 overflow-auto">
            <PageTransition>
              <Outlet />
            </PageTransition>
          </main>
        </div>
      </SidebarProvider>
    </Layout>
  );
};

export default RecruiterDashboard;
