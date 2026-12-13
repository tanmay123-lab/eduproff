import { Link } from "react-router-dom";
import eduproffLogo from "@/assets/eduproff-logo.png";
import { MotionReveal } from "@/components/ui/motion";

const footerLinks = {
  product: [
    { href: "/how-it-works", label: "How It Works" },
    { href: "/demo", label: "Demo Dashboard" },
    { href: "/verify", label: "Verify Certificate" },
  ],
  company: [
    { href: "/about", label: "About Us" },
    { href: "/careers", label: "Careers" },
    { href: "/support", label: "Contact" },
  ],
  legal: [
    { href: "/privacy", label: "Privacy Policy" },
    { href: "/terms", label: "Terms of Use" },
  ],
};

export function Footer() {
  return (
    <footer className="bg-card border-t border-border">
      <div className="container mx-auto px-6 py-12">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-8">
          <MotionReveal variant="up" delay={0} className="lg:col-span-1">
            <Link to="/" className="inline-flex items-center mb-4 group">
              <img
                src={eduproffLogo}
                alt="EduProff"
                className="h-8 w-auto object-contain group-hover:scale-105 transition-transform duration-200"
              />
            </Link>
            <p className="text-muted-foreground text-sm leading-relaxed">
              Verified Credential Trust System. Building trust in credential-based hiring with secure verification.
            </p>
          </MotionReveal>

          <MotionReveal variant="up" delay={80}>
            <h4 className="font-display font-semibold text-sm text-foreground mb-4">Product</h4>
            <ul className="space-y-2.5">
              {footerLinks.product.map((link) => (
                <li key={link.href}>
                  <Link
                    to={link.href}
                    className="inline-block text-muted-foreground hover:text-foreground hover:translate-x-1 text-sm transition-all duration-200"
                  >
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </MotionReveal>

          <MotionReveal variant="up" delay={160}>
            <h4 className="font-display font-semibold text-sm text-foreground mb-4">Company</h4>
            <ul className="space-y-2.5">
              {footerLinks.company.map((link) => (
                <li key={link.href}>
                  <Link
                    to={link.href}
                    className="inline-block text-muted-foreground hover:text-foreground hover:translate-x-1 text-sm transition-all duration-200"
                  >
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </MotionReveal>

          <MotionReveal variant="up" delay={240}>
            <h4 className="font-display font-semibold text-sm text-foreground mb-4">Legal</h4>
            <ul className="space-y-2.5">
              {footerLinks.legal.map((link) => (
                <li key={link.href}>
                  <Link
                    to={link.href}
                    className="inline-block text-muted-foreground hover:text-foreground hover:translate-x-1 text-sm transition-all duration-200"
                  >
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </MotionReveal>
        </div>

        <MotionReveal variant="fade" delay={260} className="border-t border-border mt-10 pt-6 flex flex-col md:flex-row items-center justify-between gap-4">
          <p className="text-muted-foreground text-sm">
            © {new Date().getFullYear()} EduProof. All rights reserved.
          </p>
          <Link
            to="/admin"
            className="text-xs text-muted-foreground hover:text-foreground transition-colors"
          >
            Admin Portal
          </Link>
        </MotionReveal>
      </div>
    </footer>
  );
}
