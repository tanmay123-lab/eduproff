import { ReactNode, useEffect } from "react";
import { useLocation } from "react-router-dom";
import { Navbar } from "./Navbar";
import { Footer } from "./Footer";
import { FloatingChat } from "@/components/chat/FloatingChat";
import { PageTransition } from "@/components/ui/motion";

interface LayoutProps {
  children: ReactNode;
  disablePageTransition?: boolean;
}

export function Layout({ children, disablePageTransition = false }: LayoutProps) {
  const { pathname } = useLocation();

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
  }, [pathname]);

  return (
    <div className="min-h-screen flex flex-col">
      <Navbar />
      <main className="flex-1 pt-16">
        {disablePageTransition ? children : <PageTransition>{children}</PageTransition>}
      </main>
      <Footer />
      <FloatingChat />
    </div>
  );
}
