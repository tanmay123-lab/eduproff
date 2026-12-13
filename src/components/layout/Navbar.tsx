import { Link, useLocation, useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet";
import { Menu, LogOut, User } from "lucide-react";
import eduproffLogo from "@/assets/eduproff-logo.png";
import { useEffect, useState } from "react";
import { useAuth } from "@/hooks/useAuth";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

const publicLinks = [
  { href: "/", label: "Home" },
  { href: "/how-it-works", label: "How It Works" },
  { href: "/demo", label: "Demo" },
  { href: "/about", label: "About" },
  { href: "/careers", label: "Careers" },
  { href: "/support", label: "Contact" },
];

const candidateLinks = [
  { href: "/", label: "Home" },
  { href: "/student", label: "Dashboard" },
  { href: "/verify", label: "Verify Certificate" },
  { href: "/how-it-works", label: "How It Works" },
];

const recruiterLinks = [
  { href: "/", label: "Home" },
  { href: "/recruiter", label: "Dashboard" },
  { href: "/recruiter/students", label: "Student Ledger" },
  { href: "/recruiter/shortlist", label: "Shortlisted" },
  { href: "/how-it-works", label: "How It Works" },
];

const institutionLinks = [
  { href: "/", label: "Home" },
  { href: "/institution", label: "Dashboard" },
  { href: "/institution/issue", label: "Issue Certificate" },
  { href: "/institution/certificates", label: "Issued Certs" },
];

const adminLinks = [
  { href: "/", label: "Home" },
  { href: "/admin", label: "Overview" },
  { href: "/admin/certificates", label: "Certificates" },
  { href: "/admin/users", label: "Users & Roles" },
  { href: "/admin/logs", label: "Audit Logs" },
];

export function Navbar() {
  const location = useLocation();
  const navigate = useNavigate();
  const [isOpen, setIsOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const { user, role, signOut } = useAuth();

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const navLinks = user && role
    ? (role === "admin"
        ? adminLinks
        : role === "recruiter"
        ? recruiterLinks
        : role === "institution"
        ? institutionLinks
        : candidateLinks)
    : publicLinks;

  const isLinkActive = (href: string) =>
    location.pathname === href ||
    (href === "/recruiter" && location.pathname.startsWith("/recruiter/"));

  const handleSignOut = async () => {
    await signOut();
    navigate("/");
  };

  return (
    <nav
      className={`fixed top-0 left-0 right-0 z-50 backdrop-blur-lg border-b transition-all duration-300 ${
        scrolled
          ? "bg-background/95 border-border shadow-soft"
          : "bg-background/80 border-border/60"
      }`}
    >
      <div className="container mx-auto px-6">
        <div className="flex items-center justify-between h-16">
          {/* Logo */}
          <Link to="/" className="flex items-center group touch-manipulation active:scale-95 transition-transform duration-100">
            <img
              src={eduproffLogo}
              alt="EduProff"
              className="h-7 sm:h-8 w-auto object-contain group-hover:scale-105 transition-transform duration-150"
            />
          </Link>

          {/* Desktop Navigation */}
          <div className="hidden lg:flex items-center gap-1">
            {navLinks.map((link) => (
              <Link
                key={link.href}
                to={link.href}
                className={`relative px-4 py-2 rounded-full text-sm font-medium transition-[transform,background-color,color] duration-100 touch-manipulation active:scale-95 ${
                  isLinkActive(link.href)
                    ? "bg-primary/10 text-primary shadow-2xs"
                    : "text-muted-foreground hover:text-foreground hover:bg-secondary/80 hover:scale-[1.03]"
                }`}
              >
                {link.label}
                {isLinkActive(link.href) && (
                  <span className="absolute bottom-1 left-1/2 -translate-x-1/2 w-4 h-0.5 bg-primary rounded-full animate-scale-in" />
                )}
              </Link>
            ))}
          </div>

          {/* CTA */}
          <div className="hidden lg:flex items-center gap-2">
            {user ? (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="outline" size="sm" className="gap-2 rounded-full px-4">
                    <User className="w-4 h-4" />
                    <span className="max-w-[120px] truncate">
                      {user.email?.split("@")[0]}
                    </span>
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-48 rounded-2xl p-1.5">
                  {role && (
                    <>
                      <DropdownMenuItem asChild>
                        <Link to={role === "admin" ? "/admin" : role === "recruiter" ? "/recruiter" : role === "institution" ? "/institution" : "/student"} className="cursor-pointer">
                          <User className="w-4 h-4 mr-2" />
                          Dashboard
                        </Link>
                      </DropdownMenuItem>
                      <DropdownMenuSeparator />
                    </>
                  )}
                  <DropdownMenuItem onClick={handleSignOut} className="cursor-pointer text-destructive">
                    <LogOut className="w-4 h-4 mr-2" />
                    Sign Out
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            ) : (
              <>
                <Button variant="ghost" size="sm" asChild>
                  <Link to="/auth">Log In</Link>
                </Button>
                <Button size="sm" className="btn-shimmer" asChild>
                  <Link to="/auth">Sign Up</Link>
                </Button>
              </>
            )}
          </div>

          {/* Mobile Menu */}
          <Sheet open={isOpen} onOpenChange={setIsOpen}>
            <SheetTrigger asChild className="lg:hidden">
              <Button variant="ghost" size="icon">
                <Menu className="w-5 h-5" />
              </Button>
            </SheetTrigger>
            <SheetContent side="right" className="w-72">
              <div className="flex flex-col gap-2 mt-8">
                {navLinks.map((link) => (
                  <Link
                    key={link.href}
                    to={link.href}
                    onClick={() => setIsOpen(false)}
                    className={`px-4 py-3 rounded-xl text-sm font-medium transition-[transform,background-color,color] duration-100 touch-manipulation active:scale-[0.98] ${
                      isLinkActive(link.href)
                        ? "bg-primary/8 text-primary"
                        : "text-muted-foreground hover:text-foreground hover:bg-secondary"
                    }`}
                  >
                    {link.label}
                  </Link>
                ))}
                <div className="border-t border-border pt-4 mt-4 flex flex-col gap-2">
                  {user ? (
                    <>
                      <div className="px-4 py-2 text-sm text-muted-foreground">
                        {user.email}
                      </div>
                      <Button variant="outline" size="sm" onClick={() => { handleSignOut(); setIsOpen(false); }}>
                        <LogOut className="w-4 h-4 mr-2" />
                        Sign Out
                      </Button>
                    </>
                  ) : (
                    <>
                      <Button variant="outline" size="sm" asChild>
                        <Link to="/auth" onClick={() => setIsOpen(false)}>Log In</Link>
                      </Button>
                      <Button size="sm" asChild>
                        <Link to="/auth" onClick={() => setIsOpen(false)}>Sign Up</Link>
                      </Button>
                    </>
                  )}
                </div>
              </div>
            </SheetContent>
          </Sheet>
        </div>
      </div>
    </nav>
  );
}
