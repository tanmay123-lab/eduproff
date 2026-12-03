import { useEffect, useRef, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { AlertTriangle, CheckCircle2, ChevronDown, Gavel, Scale, ShieldCheck } from "lucide-react";

interface TermsAcceptanceDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  accepted: boolean;
  onAccept: () => void;
}

export function TermsAcceptanceDialog({
  open,
  onOpenChange,
  accepted,
  onAccept,
}: TermsAcceptanceDialogProps) {
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const [hasScrolledToBottom, setHasScrolledToBottom] = useState(accepted);

  const checkScrollPosition = () => {
    const el = scrollContainerRef.current;
    if (!el) return;
    const isAtBottom = el.scrollTop + el.clientHeight >= el.scrollHeight - 16;
    if (isAtBottom) {
      setHasScrolledToBottom(true);
    }
  };

  useEffect(() => {
    if (!open) return;
    setHasScrolledToBottom(accepted);
    const frame = requestAnimationFrame(() => {
      if (scrollContainerRef.current) {
        scrollContainerRef.current.scrollTop = 0;
        checkScrollPosition();
      }
    });
    return () => cancelAnimationFrame(frame);
  }, [open, accepted]);

  const handleScrollToBottomClick = () => {
    const el = scrollContainerRef.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl p-0 overflow-hidden rounded-3xl">
        <DialogHeader className="px-6 pt-6 pb-4 border-b border-border/60 bg-secondary/30">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-primary/10 text-primary text-xs font-medium w-fit mb-2">
            <Scale className="w-3.5 h-3.5" />
            IT Act, 2000 • IT Rules 2021 • DPDP Act, 2023
          </div>
          <DialogTitle className="font-display text-xl sm:text-2xl font-bold text-foreground">
            Terms &amp; Conditions (Government Policy)
          </DialogTitle>
          <DialogDescription className="text-xs sm:text-sm text-muted-foreground">
            Please scroll down to read all statutory rules governing EduProff registration in India before accepting.
          </DialogDescription>
        </DialogHeader>

        <div
          ref={scrollContainerRef}
          onScroll={checkScrollPosition}
          data-testid="terms-scroll-container"
          className="h-[340px] sm:h-[380px] overflow-y-auto px-6 py-5 space-y-5 text-sm text-muted-foreground leading-relaxed"
        >
          <div className="rounded-2xl bg-primary/5 border border-primary/20 p-4 flex items-start gap-3">
            <Gavel className="w-5 h-5 text-primary flex-shrink-0 mt-0.5" />
            <div>
              <h4 className="font-semibold text-foreground text-sm mb-1">
                Statutory Intermediary Notice (Rule 3(1)(a), IT Rules 2021)
              </h4>
              <p className="text-xs">
                This electronic record is published in accordance with Rule 3(1)(a) of the{" "}
                <strong>Information Technology (Intermediary Guidelines and Digital Media Ethics Code) Rules, 2021</strong>{" "}
                and the <strong>Information Technology Act, 2000</strong>. By registering, you enter into a binding agreement under the{" "}
                <strong>Indian Contract Act, 1872</strong>.
              </p>
            </div>
          </div>

          <section className="space-y-1.5">
            <h4 className="font-semibold text-foreground">1. Eligibility &amp; Capacity to Contract</h4>
            <p className="text-xs">
              Under <strong>Section 11 of the Indian Contract Act, 1872</strong>, you confirm that you are at least 18 years old and legally competent to contract. Users under 18 may register only with verified parent or legal guardian consent in accordance with the <strong>Digital Personal Data Protection Act, 2023 (DPDP Act)</strong>.
            </p>
          </section>

          <section className="space-y-1.5">
            <h4 className="font-semibold text-foreground">2. Mandatory Code of Conduct (Rule 3(1)(b), IT Rules 2021)</h4>
            <p className="text-xs">You undertake NOT to upload, store, publish, or share any certificate or record that:</p>
            <ul className="space-y-1.5 text-xs pl-1">
              <li className="flex items-start gap-2">
                <AlertTriangle className="w-3.5 h-3.5 text-amber-500 flex-shrink-0 mt-0.5" />
                <span>Belongs to another person without lawful authorization or infringes intellectual property rights;</span>
              </li>
              <li className="flex items-start gap-2">
                <AlertTriangle className="w-3.5 h-3.5 text-amber-500 flex-shrink-0 mt-0.5" />
                <span>Is false, fabricated, misleading, defamatory, or impersonates any academic institution or official;</span>
              </li>
              <li className="flex items-start gap-2">
                <AlertTriangle className="w-3.5 h-3.5 text-amber-500 flex-shrink-0 mt-0.5" />
                <span>Threatens public order, sovereignty, or security of India, or introduces malware/malicious code.</span>
              </li>
            </ul>
          </section>

          <section className="rounded-2xl bg-destructive/5 border border-destructive/20 p-4 space-y-1.5">
            <h4 className="font-semibold text-destructive">3. Certificate Forgery &amp; Criminal Liability</h4>
            <p className="text-xs">
              Uploading, altering, or presenting forged academic certificates or falsified institutional seals is a cognizable offence under the{" "}
              <strong>Bharatiya Nyaya Sanhita, 2023 (BNS)</strong> and <strong>Section 66D of the Information Technology Act, 2000</strong>. Confirmed forgery may be reported to law enforcement agencies and accredited university bodies.
            </p>
          </section>

          <section className="space-y-1.5">
            <h4 className="font-semibold text-foreground">4. Data Protection &amp; Consent (DPDP Act, 2023)</h4>
            <p className="text-xs">
              Personal and credential data submitted during verification (including OCR-extracted document text) is processed strictly for identity validation, tamper detection, and consented recruiter sharing under the <strong>Digital Personal Data Protection Act, 2023</strong>. You may request correction or erasure via our Grievance Officer.
            </p>
          </section>

          <section className="space-y-1.5">
            <h4 className="font-semibold text-foreground">5. Intermediary Safe Harbour &amp; Role Approval</h4>
            <p className="text-xs">
              EduProff operates as an intermediary under <strong>Section 2(1)(w)</strong> and <strong>Section 79 of the IT Act, 2000</strong>. New public registrations start with Candidate access; Recruiter and Institution privileges require administrative verification and approval.
            </p>
          </section>

          <section className="space-y-1.5">
            <h4 className="font-semibold text-foreground">6. Governing Law, Suspension &amp; Grievance Redressal</h4>
            <p className="text-xs">
              Under <strong>Rule 3(1)(c)</strong> and <strong>Rule 3(2) of the IT Rules 2021</strong>, non-compliant accounts may be suspended immediately. Disputes are governed by the laws of India with exclusive jurisdiction in <strong>Bengaluru, Karnataka</strong>. Grievances may be sent to{" "}
              <span className="text-foreground font-medium">grievance@eduproof.com</span> (acknowledged within 24 hours, resolved within 15 days; appealable to the Grievance Appellate Committee under Rule 3A within 30 days).
            </p>
          </section>

          <div className="rounded-xl bg-muted/50 border border-border px-4 py-3 text-xs text-foreground flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-primary flex-shrink-0" />
            <span>End of Terms &amp; Conditions. Click &ldquo;I Accept All Rules&rdquo; below to continue registration.</span>
          </div>
        </div>

        <DialogFooter className="px-6 py-4 border-t border-border/60 bg-secondary/20 flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-center gap-2 text-xs">
            {hasScrolledToBottom ? (
              <span className="inline-flex items-center gap-1.5 text-success font-medium">
                <CheckCircle2 className="w-4 h-4" />
                All rules reviewed — you may now accept
              </span>
            ) : (
              <button
                type="button"
                onClick={handleScrollToBottomClick}
                className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-400 font-medium hover:underline"
              >
                <ChevronDown className="w-3.5 h-3.5 animate-bounce" />
                Scroll down to the bottom to accept all rules
              </button>
            )}
          </div>
          <div className="flex items-center gap-2 justify-end">
            <Button type="button" variant="outline" size="sm" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button
              type="button"
              variant="hero"
              size="sm"
              disabled={!hasScrolledToBottom}
              onClick={() => {
                onAccept();
                onOpenChange(false);
              }}
            >
              I Accept All Rules
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
