import { useLocation, Link } from "react-router-dom";
import { useEffect } from "react";
import { Layout } from "@/components/layout/Layout";
import { Button } from "@/components/ui/button";
import { MotionReveal, AmbientBackground } from "@/components/ui/motion";
import { ArrowLeft, Compass } from "lucide-react";

const NotFound = () => {
  const location = useLocation();

  useEffect(() => {
    console.error("404 Error: User attempted to access non-existent route:", location.pathname);
  }, [location.pathname]);

  return (
    <Layout>
      <div className="relative flex min-h-[75vh] items-center justify-center overflow-hidden py-16">
        <AmbientBackground showGrid />
        <MotionReveal variant="scale" className="relative z-10 text-center px-6 max-w-md mx-auto">
          <div className="w-16 h-16 rounded-2xl gradient-hero flex items-center justify-center mx-auto mb-6 shadow-glow-primary animate-float-slow">
            <Compass className="w-8 h-8 text-primary-foreground" />
          </div>
          <h1 className="font-display mb-3 text-5xl font-bold animate-gradient-text">404</h1>
          <p className="mb-6 text-lg text-muted-foreground">Oops! The page you're looking for doesn't exist.</p>
          <Button variant="hero" size="lg" className="btn-shimmer" asChild>
            <Link to="/">
              <ArrowLeft className="w-4 h-4" />
              Return to Home
            </Link>
          </Button>
        </MotionReveal>
      </div>
    </Layout>
  );
};

export default NotFound;
