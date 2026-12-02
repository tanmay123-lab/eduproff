import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Layout } from "@/components/layout/Layout";
import { Send, MessageCircle, Mail, Phone, MapPin, CheckCircle, Loader2 } from "lucide-react";
import { MotionReveal, AmbientBackground } from "@/components/ui/motion";
import { toast } from "sonner";

const SUPPORT_EMAIL = "support.eduproff@gmail.com";
const FORMSUBMIT_ENDPOINT = `https://formsubmit.co/ajax/${SUPPORT_EMAIL}`;

const contactInfo = [
  {
    icon: Mail,
    title: "Email Us",
    value: SUPPORT_EMAIL,
    href: `mailto:${SUPPORT_EMAIL}`,
    description: "We'll get back to you within 24 hours",
  },
  {
    icon: Phone,
    title: "Call Us",
    value: "We will be coming soon",
    description: "Helpline opening soon",
  },
  {
    icon: MapPin,
    title: "Visit Us",
    value: "We will be coming soon",
    description: "Physical presence coming soon",
  },
];

const Support = () => {
  const [isSubmitted, setIsSubmitted] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [formData, setFormData] = useState({
    name: "",
    email: "",
    message: "",
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;

    const name = formData.name.trim();
    const email = formData.email.trim();
    const message = formData.message.trim();

    if (!name || !email || !message) {
      setErrorMessage("Please fill out your name, email address, and message.");
      return;
    }

    setIsSubmitting(true);
    setErrorMessage(null);

    try {
      const response = await fetch(FORMSUBMIT_ENDPOINT, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify({
          name,
          email,
          message,
          _subject: `EduProof Support Query from ${name}`,
          _replyto: email,
          _template: "table",
          _captcha: "false",
        }),
      });

      const data = await response.json().catch(() => null);
      const isSuccess =
        response.ok && (data?.success === true || data?.success === "true");

      if (!isSuccess) {
        throw new Error(
          data?.message ||
            `Unable to send message right now. Please email ${SUPPORT_EMAIL} directly.`
        );
      }

      setIsSubmitted(true);
      setFormData({ name: "", email: "", message: "" });
      toast.success(`Message sent to ${SUPPORT_EMAIL}!`);
    } catch (error) {
      const msg =
        error instanceof Error
          ? error.message
          : `Failed to send message. Please email ${SUPPORT_EMAIL} directly.`;
      setErrorMessage(msg);
      toast.error(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Layout>
      {/* Hero Section */}
      <section className="relative py-16 bg-gradient-to-b from-secondary/50 to-background overflow-hidden">
        <AmbientBackground />
        <div className="container relative z-10 mx-auto px-4">
          <MotionReveal variant="up" className="max-w-2xl mx-auto text-center">
            <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-primary/10 text-primary text-sm font-medium mb-4">
              <MessageCircle className="w-4 h-4" />
              Support Center
            </div>
            
            <h1 className="font-display text-3xl md:text-4xl font-bold text-foreground mb-4">
              We Love Helping Our Users! 😊
            </h1>
            <p className="text-lg text-muted-foreground">
              Have a question, feedback, or need assistance? We're here for you. 
              Reach out anytime and we'll get back to you as soon as possible.
            </p>
          </MotionReveal>
        </div>
      </section>

      {/* Contact Section */}
      <section className="py-12 pb-24">
        <div className="container mx-auto px-4">
          <div className="grid lg:grid-cols-2 gap-12">
            {/* Contact Form */}
            <MotionReveal variant="right" delay={80} className="bg-card rounded-3xl p-8 shadow-soft border border-border/50">
              <h2 className="font-display text-2xl font-bold text-foreground mb-6">
                Send Us a Message
              </h2>

              {isSubmitted ? (
                <div className="text-center py-12 animate-scale-in">
                  <div className="w-16 h-16 rounded-full bg-success/15 flex items-center justify-center mx-auto mb-4">
                    <CheckCircle className="w-8 h-8 text-success" />
                  </div>
                  <h3 className="font-display text-xl font-semibold text-foreground mb-2">
                    Message Sent! 🎉
                  </h3>
                  <p className="text-muted-foreground mb-6">
                    Thanks for reaching out. We'll get back to you within 24 hours.
                  </p>
                  <Button variant="outline" onClick={() => setIsSubmitted(false)}>
                    Send Another Message
                  </Button>
                </div>
              ) : (
                <form onSubmit={handleSubmit} className="space-y-6">
                  <div>
                    <label className="block text-sm font-medium text-foreground mb-2">
                      Your Name
                    </label>
                    <Input
                      name="name"
                      type="text"
                      placeholder="John Doe"
                      required
                      disabled={isSubmitting}
                      value={formData.name}
                      onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-foreground mb-2">
                      Email Address
                    </label>
                    <Input
                      name="email"
                      type="email"
                      placeholder="john@example.com"
                      required
                      disabled={isSubmitting}
                      value={formData.email}
                      onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-foreground mb-2">
                      Your Message
                    </label>
                    <Textarea
                      name="message"
                      placeholder="Tell us how we can help..."
                      rows={5}
                      required
                      disabled={isSubmitting}
                      value={formData.message}
                      onChange={(e) => setFormData({ ...formData, message: e.target.value })}
                    />
                  </div>
                  {errorMessage && (
                    <p className="text-sm text-destructive" role="alert">
                      {errorMessage}
                    </p>
                  )}
                  <Button
                    variant="hero"
                    size="lg"
                    className="w-full btn-shimmer"
                    type="submit"
                    disabled={isSubmitting}
                  >
                    {isSubmitting ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        Sending...
                      </>
                    ) : (
                      <>
                        <Send className="w-4 h-4" />
                        Send Message
                      </>
                    )}
                  </Button>
                </form>
              )}
            </MotionReveal>

            {/* Contact Info */}
            <div className="space-y-6">
              <MotionReveal variant="left" delay={100}>
                <h2 className="font-display text-2xl font-bold text-foreground mb-6">
                  Get in Touch
                </h2>
              </MotionReveal>

              {contactInfo.map((info, index) => (
                <MotionReveal key={info.title} variant="left" delay={140 + index * 90}>
                  <div
                    className="bg-card rounded-3xl p-6 shadow-soft border border-border/50 flex items-start gap-4 transition-all duration-300 hover:shadow-xl hover:-translate-y-1"
                  >
                    <div className="w-12 h-12 rounded-2xl bg-primary/10 flex items-center justify-center flex-shrink-0">
                      <info.icon className="w-6 h-6 text-primary" />
                    </div>
                    <div>
                      <h3 className="font-display font-semibold text-foreground mb-1">
                        {info.title}
                      </h3>
                      {info.href ? (
                        <a
                          href={info.href}
                          className="text-foreground font-medium hover:text-primary transition-colors"
                        >
                          {info.value}
                        </a>
                      ) : (
                        <p className="text-foreground font-medium">{info.value}</p>
                      )}
                      <p className="text-sm text-muted-foreground">{info.description}</p>
                    </div>
                  </div>
                </MotionReveal>
              ))}

              {/* FAQ Link */}
              <MotionReveal variant="left" delay={420}>
                <div className="bg-secondary/50 rounded-3xl p-6 border border-border transition-all duration-300 hover:shadow-lg">
                  <h3 className="font-display font-semibold text-foreground mb-2">
                    Looking for quick answers?
                  </h3>
                  <p className="text-muted-foreground text-sm mb-4">
                    Check out our frequently asked questions for instant help with common issues.
                  </p>
                  <Button variant="outline" size="sm" className="rounded-full">
                    View FAQ
                  </Button>
                </div>
              </MotionReveal>
            </div>
          </div>
        </div>
      </section>
    </Layout>
  );
};

export default Support;
