import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Layout } from "@/components/layout/Layout";
import { Heart, Lightbulb, Users, Clock, ArrowRight, Briefcase } from "lucide-react";
import { MotionReveal, AmbientBackground } from "@/components/ui/motion";

const values = [
  {
    icon: Heart,
    title: "User-Focused",
    description: "We put our users first in everything we do. Their success is our success.",
  },
  {
    icon: Lightbulb,
    title: "Innovation",
    description: "We're constantly pushing boundaries and exploring new ways to verify credentials.",
  },
  {
    icon: Users,
    title: "Team Spirit",
    description: "We believe great things happen when passionate people work together.",
  },
];

const Careers = () => {
  return (
    <Layout>
      {/* Hero Section */}
      <section className="relative py-20 bg-gradient-to-b from-secondary/50 to-background overflow-hidden">
        <AmbientBackground />
        <div className="container relative z-10 mx-auto px-4">
          <div className="max-w-3xl mx-auto text-center">
            <MotionReveal variant="down" delay={0}>
              <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-amber-500/10 text-amber-700 dark:text-amber-400 border border-amber-500/20 text-sm font-medium mb-4">
                <Clock className="w-4 h-4" />
                Closed Hiring for Now
              </div>
            </MotionReveal>

            <MotionReveal variant="up" delay={80}>
              <h1 className="font-display text-3xl md:text-5xl font-bold text-foreground mb-6">
                We Will Be Hiring Soon
              </h1>
            </MotionReveal>
            <MotionReveal variant="up" delay={160}>
              <p className="text-lg text-muted-foreground mb-8">
                Hiring is closed for now while we prepare for our next phase of growth.
                We will be hiring soon — check back for future opportunities at EduProff.
              </p>
            </MotionReveal>
            <MotionReveal variant="up" delay={240}>
              <div className="flex flex-wrap items-center justify-center gap-4">
                <Button variant="hero" size="xl" className="rounded-full btn-shimmer group" asChild>
                  <Link to="/support">
                    Contact Us
                    <ArrowRight className="w-5 h-5 transition-transform duration-200 group-hover:translate-x-1" />
                  </Link>
                </Button>
                <Button variant="outline" size="xl" className="rounded-full" asChild>
                  <Link to="/">Back to Home</Link>
                </Button>
              </div>
            </MotionReveal>
          </div>
        </div>
      </section>

      {/* Current Hiring Status */}
      <section className="py-16">
        <div className="container mx-auto px-4">
          <MotionReveal variant="scale" className="max-w-2xl mx-auto">
            <div className="bg-card rounded-3xl p-8 md:p-10 shadow-soft border border-border/60 text-center">
              <div className="w-14 h-14 rounded-2xl bg-primary/10 flex items-center justify-center mx-auto mb-5">
                <Briefcase className="w-7 h-7 text-primary" />
              </div>
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider bg-amber-500/10 text-amber-700 dark:text-amber-400 px-3 py-1 rounded-full mb-4">
                Closed Hiring for Now
              </span>
              <h2 className="font-display text-2xl md:text-3xl font-bold text-foreground mb-3">
                We Will Be Hiring Soon
              </h2>
              <p className="text-muted-foreground leading-relaxed mb-6">
                We don&apos;t have any open roles right now — hiring is closed for now.
                As our team expands, we&apos;ll post new openings right here.
              </p>
              <Button variant="outline" className="rounded-full" asChild>
                <Link to="/support">
                  Get in Touch
                  <ArrowRight className="w-4 h-4" />
                </Link>
              </Button>
            </div>
          </MotionReveal>
        </div>
      </section>

      {/* Values Section */}
      <section className="py-16 pb-24 bg-secondary/30">
        <div className="container mx-auto px-4">
          <MotionReveal variant="up" className="text-center max-w-2xl mx-auto mb-12">
            <h2 className="font-display text-3xl font-bold text-foreground mb-4">
              Our Values
            </h2>
            <p className="text-muted-foreground">
              What drives us every day at EduProff
            </p>
          </MotionReveal>

          <div className="grid md:grid-cols-3 gap-8">
            {values.map((value, index) => (
              <MotionReveal key={value.title} variant="up" delay={index * 110}>
                <div
                  className="h-full bg-card rounded-3xl p-8 shadow-soft border border-border/50 text-center hover:shadow-xl hover:-translate-y-1.5 transition-all duration-300 group"
                >
                  <div className="w-14 h-14 rounded-2xl gradient-hero flex items-center justify-center mx-auto mb-6 shadow-md group-hover:scale-110 group-hover:rotate-3 transition-all duration-300">
                    <value.icon className="w-7 h-7 text-primary-foreground" />
                  </div>
                  <h3 className="font-display text-xl font-semibold text-foreground mb-3">
                    {value.title}
                  </h3>
                  <p className="text-muted-foreground leading-relaxed">
                    {value.description}
                  </p>
                </div>
              </MotionReveal>
            ))}
          </div>
        </div>
      </section>
    </Layout>
  );
};

export default Careers;
