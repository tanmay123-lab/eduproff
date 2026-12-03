import { useState, useEffect, useRef } from "react";
import {
  MessageSquare,
  X,
  Send,
  Sparkles,
  ShieldCheck,
  ArrowRight,
  FileCheck2,
  Bot,
  User as UserIcon,
  RotateCcw
} from "lucide-react";
import { useNavigate, useLocation } from "react-router-dom";
import { processSafarMessage, ChatMessage, SupportedLanguage } from "@/services/safarAiEngine";

export function FloatingChat() {
  const navigate = useNavigate();
  const location = useLocation();
  const [isOpen, setIsOpen] = useState(false);
  const [lang] = useState<SupportedLanguage>("en");
  const [inputValue, setInputValue] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const redirectTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (redirectTimerRef.current !== null) {
        window.clearTimeout(redirectTimerRef.current);
      }
    };
  }, []);

  // Initialize greeting on first open
  useEffect(() => {
    if (isOpen && messages.length === 0) {
      setMessages([
        {
          id: "welcome-1",
          sender: "bot",
          text: lang === "hi"
            ? "नमस्ते! मैं 'सफर' हूँ — आपका अपना पर्सनलाइज़्ड EduProof चैटबॉट 🌟\n\nआप मुझसे कोई भी सवाल पूछ सकते हैं और मैं आपको सीधे ज़रूरी सेक्शन पर रीडायरेक्ट कर दूंगा!\n\nआप यहाँ कोई भी सर्टिफिकेट आईडी भी पेस्ट कर सकते हैं।"
            : "Hi! This is Safar — aapka apna personalised EduProof chatbot 🌟\n\nAsk me any question or tell me what you're looking for, and I'll redirect you straight to the required area!\n\nYou can also paste any Certificate ID directly here to verify it.",
          action: {
            label: lang === "hi" ? "सत्यापन पोर्टल पर जाएं" : "Go to Verification Portal",
            to: "/check"
          },
          timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
        }
      ]);
    }
  }, [isOpen, lang, messages.length]);

  // Auto-scroll to latest message
  useEffect(() => {
    if (isOpen) {
      messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [messages, isOpen, isLoading]);

  // Focus input when opened
  useEffect(() => {
    if (isOpen) {
      const frame = requestAnimationFrame(() => inputRef.current?.focus());
      return () => cancelAnimationFrame(frame);
    }
  }, [isOpen]);

  const handleSend = async (textToSend?: string) => {
    const text = (textToSend || inputValue).trim();
    if (!text || isLoading) return;

    const userMessage: ChatMessage = {
      id: "user-" + Date.now(),
      sender: "user",
      text,
      timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
    };

    setMessages((prev) => [...prev, userMessage]);
    setInputValue("");
    setIsLoading(true);

    try {
      const response = await processSafarMessage(text, lang);
      const botMessage: ChatMessage = {
        id: "bot-" + (Date.now() + 1),
        sender: "bot",
        text: response.text,
        action: response.action,
        shouldRedirect: response.shouldRedirect,
        timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
      };
      setMessages((prev) => [...prev, botMessage]);

      if (response.shouldRedirect && response.action?.to) {
        const targetPath = response.action.to;
        const currentFullPath = location.pathname + location.search;
        if (currentFullPath !== targetPath) {
          if (redirectTimerRef.current !== null) {
            window.clearTimeout(redirectTimerRef.current);
          }
          redirectTimerRef.current = window.setTimeout(() => {
            navigate(targetPath);
          }, 1100);
        }
      }
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          id: "bot-err-" + Date.now(),
          sender: "bot",
          text: lang === "hi"
            ? "क्षमा करें, संदेश प्रोसेस करने में त्रुटि हुई। कृपया पुनः प्रयास करें।"
            : "I'm having a brief connection issue. Please try again or visit our verification portal.",
          timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
        }
      ]);
    } finally {
      setIsLoading(false);
    }
  };

  const handleResetChat = () => {
    if (redirectTimerRef.current !== null) {
      window.clearTimeout(redirectTimerRef.current);
      redirectTimerRef.current = null;
    }
    setMessages([]);
  };

  const handleActionClick = (path: string) => {
    navigate(path);
  };

  return (
    <>
      {/* Floating Trigger Button */}
      {!isOpen && (
        <div className="fixed bottom-6 right-6 z-50 flex items-center gap-3">
          <button
            type="button"
            onClick={() => setIsOpen(true)}
            className="hidden sm:flex items-center gap-2 bg-card text-card-foreground text-sm font-semibold px-5 py-2.5 rounded-full shadow-lg border border-primary/30 animate-in fade-in slide-in-from-right-4 duration-150 hover:scale-105 active:scale-95 transition-transform duration-100 touch-manipulation cursor-pointer"
          >
            <span className="relative flex h-2.5 w-2.5">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
              <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-500"></span>
            </span>
            <span className="bg-gradient-to-r from-emerald-600 to-teal-600 bg-clip-text text-transparent font-bold">Ask Safar AI ✨</span>
          </button>

          <button
            type="button"
            onClick={() => setIsOpen(true)}
            aria-label="Open Safar AI Assistant"
            className="group relative w-16 h-16 rounded-full bg-gradient-to-tr from-emerald-600 via-teal-600 to-emerald-500 text-white shadow-[0_10px_30px_-5px_rgba(16,185,129,0.5)] hover:shadow-[0_15px_35px_-5px_rgba(16,185,129,0.7)] hover:scale-110 active:scale-95 transition-transform duration-100 touch-manipulation focus:outline-none focus:ring-4 focus:ring-primary/40 flex items-center justify-center"
          >
            <div className="relative">
              <MessageSquare className="w-7 h-7 transition-transform group-hover:rotate-12 duration-150" />
              <Sparkles className="w-4 h-4 text-yellow-300 absolute -top-2 -right-2" />
            </div>
          </button>
        </div>
      )}

      {/* Floating Chat Modal */}
      {isOpen && (
        <div className="fixed bottom-5 right-3 sm:right-6 w-[460px] sm:w-[500px] max-w-[calc(100vw-1.5rem)] h-[660px] sm:h-[700px] max-h-[88vh] bg-card text-card-foreground rounded-3xl shadow-[0_25px_60px_-15px_rgba(0,0,0,0.3)] flex flex-col z-50 border border-primary/25 overflow-hidden animate-in fade-in-0 zoom-in-95 slide-in-from-bottom-4 duration-150 ease-out">

          {/* Header */}
          <div className="bg-gradient-to-r from-emerald-600 via-teal-700 to-emerald-700 text-white px-6 py-4 flex items-center justify-between shadow-sm rounded-t-3xl">
            <div className="flex items-center gap-3.5">
              <div className="relative w-11 h-11 rounded-full bg-white/20 flex items-center justify-center border border-white/30 shadow-inner group-hover:scale-105 transition-transform">
                <Bot className="w-6 h-6 text-white animate-pulse [animation-duration:3s]" />
                <span className="absolute bottom-0 right-0 flex h-3 w-3">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-300 opacity-75" />
                  <span className="relative inline-flex rounded-full h-3 w-3 bg-emerald-400 border-2 border-emerald-900" />
                </span>
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="font-display font-bold text-base tracking-tight">Safar</h3>
                  <span className="text-[11px] bg-white/20 px-2.5 py-0.5 rounded-full font-medium shadow-xs">AI Guide</span>
                </div>
                <p className="text-xs text-white/85">EduProof Credential Assistant</p>
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              {/* Reset History */}
              <button
                type="button"
                onClick={handleResetChat}
                title="Restart Chat"
                className="p-2 text-white/80 hover:text-white hover:bg-white/10 rounded-full transition-all hover:rotate-180 duration-300"
              >
                <RotateCcw className="w-4 h-4" />
              </button>

              {/* Close */}
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                title="Close Chat"
                className="p-2 text-white/80 hover:text-white hover:bg-white/10 rounded-full transition-all hover:scale-110 duration-200"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* Message Stream */}
          <div className="flex-1 overflow-y-auto p-5 space-y-4 bg-background/50">
            {messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex gap-3 animate-in fade-in-0 slide-in-from-bottom-3 duration-300 ease-out ${msg.sender === "user" ? "justify-end" : "justify-start"}`}
              >
                {msg.sender === "bot" && (
                  <div className="w-9 h-9 rounded-full bg-primary/10 border border-primary/25 flex items-center justify-center flex-shrink-0 mt-0.5 shadow-xs animate-in zoom-in-50 duration-200">
                    <ShieldCheck className="w-5 h-5 text-primary" />
                  </div>
                )}

                <div className={`max-w-[85%] space-y-2 ${msg.sender === "user" ? "items-end" : "items-start"}`}>
                  <div
                    className={`p-4 rounded-3xl text-sm leading-relaxed shadow-sm whitespace-pre-line transition-all duration-200 ${msg.sender === "user"
                      ? "bg-gradient-to-r from-emerald-600 to-teal-600 text-white rounded-br-sm font-medium shadow-md"
                      : "bg-card border border-border/80 text-foreground rounded-bl-sm hover:border-primary/20"
                      }`}
                  >
                    {msg.text}
                  </div>

                  {msg.action && (
                    <button
                      type="button"
                      onClick={() => handleActionClick(msg.action!.to)}
                      className="group inline-flex items-center gap-2 px-4 py-2 rounded-full bg-primary/10 hover:bg-primary/20 text-primary border border-primary/30 text-xs font-semibold hover:scale-105 active:scale-95 hover:shadow-sm transition-all duration-200"
                    >
                      <FileCheck2 className="w-4 h-4" />
                      <span>{msg.action.label}</span>
                      <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-1 transition-transform duration-200" />
                    </button>
                  )}

                  <span className="block text-[10px] text-muted-foreground px-2">
                    {msg.timestamp}
                  </span>
                </div>

                {msg.sender === "user" && (
                  <div className="w-9 h-9 rounded-full bg-secondary border border-border flex items-center justify-center flex-shrink-0 mt-0.5 shadow-xs animate-in zoom-in-50 duration-200">
                    <UserIcon className="w-4 h-4 text-muted-foreground" />
                  </div>
                )}
              </div>
            ))}

            {isLoading && (
              <div className="flex items-center gap-2 text-sm text-muted-foreground bg-card border border-primary/20 p-4 rounded-3xl w-fit shadow-xs animate-in fade-in-0 duration-200">
                <span className="w-2 h-2 rounded-full bg-primary animate-bounce [animation-delay:-0.3s]"></span>
                <span className="w-2 h-2 rounded-full bg-primary animate-bounce [animation-delay:-0.15s]"></span>
                <span className="w-2 h-2 rounded-full bg-primary animate-bounce"></span>
                <span className="text-xs ml-1 font-semibold text-foreground">Safar is thinking...</span>
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>

          {/* Input Footer */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSend();
            }}
            className="p-4 bg-card/95 backdrop-blur-md border-t border-border flex items-center gap-2.5 rounded-b-3xl"
          >
            <input
              ref={inputRef}
              type="text"
              value={inputValue}
              onChange={(e) => setInputValue(e.target.value)}
              placeholder={
                lang === "hi"
                  ? "सफर से पूछें या सर्टिफिकेट आईडी लिखें..."
                  : "Ask Safar or paste Certificate ID..."
              }
              disabled={isLoading}
              className="flex-1 bg-secondary/60 border border-border rounded-full px-4 py-3 text-base sm:text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-4 focus:ring-primary/25 focus:border-primary transition-[border-color,box-shadow] duration-100 touch-manipulation"
            />
            <button
              type="submit"
              disabled={!inputValue.trim() || isLoading}
              aria-label="Send Message"
              className="group p-3 rounded-full bg-gradient-to-r from-emerald-600 to-teal-600 text-white hover:from-emerald-500 hover:to-teal-500 hover:scale-110 active:scale-90 disabled:opacity-40 disabled:hover:scale-100 transition-transform duration-100 touch-manipulation flex-shrink-0 shadow-md"
            >
              <Send className="w-5 h-5 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform duration-200" />
            </button>
          </form>

        </div>
      )}
    </>
  );
}

