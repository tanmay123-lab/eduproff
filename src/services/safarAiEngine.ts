import { supabase } from "@/integrations/supabase/client";

export interface ChatMessage {
  id: string;
  sender: "bot" | "user";
  text: string;
  action?: {
    label: string;
    to: string;
  };
  shouldRedirect?: boolean;
  timestamp: string;
}

export type SupportedLanguage = "en" | "hi";

interface KnowledgeResponse {
  match: RegExp;
  en: string;
  hi: string;
  action: { labelEn: string; labelHi: string; to: string };
}

const FAQ_KNOWLEDGE_BASE: KnowledgeResponse[] = [
  {
    match: /(issue certificate|create certificate|generate certificate|mint certificate|सर्टिफिकेट जारी|प्रमाणपत्र जारी)/i,
    en: "Educational Institutions can issue tamper-proof certificates with cryptographically verifiable IDs. Redirecting you to the Issue Certificate portal...",
    hi: "शैक्षणिक संस्थान सुरक्षित डिजिटल प्रमाणपत्र जारी कर सकते हैं। आपको सर्टिफिकेट जारी करने वाले पोर्टल पर ले जाया जा रहा है...",
    action: { labelEn: "Issue Certificate", labelHi: "सर्टिफिकेट जारी करें", to: "/institution/issue" }
  },
  {
    match: /(issued certificates|issued certs|all issued|जारी किए गए प्रमाणपत्र)/i,
    en: "You can view and manage all certificates issued by your institution. Redirecting you to Issued Certificates...",
    hi: "आप अपने संस्थान द्वारा जारी सभी प्रमाणपत्र देख सकते हैं। आपको जारी प्रमाणपत्र पेज पर ले जाया जा रहा है...",
    action: { labelEn: "Issued Certificates", labelHi: "जारी प्रमाणपत्र", to: "/institution/certificates" }
  },
  {
    match: /(verification logs|audit logs|institution logs|सत्यापन लॉग)/i,
    en: "You can inspect all certificate verification logs and audit trails. Redirecting you to Verification Logs...",
    hi: "आप सभी सत्यापन लॉग देख सकते हैं। आपको सत्यापन लॉग पेज पर ले जाया जा रहा है...",
    action: { labelEn: "Verification Logs", labelHi: "सत्यापन लॉग", to: "/institution/logs" }
  },
  {
    match: /(analytics|institution stats|reports|आंकड़े|एनालिटिक्स)/i,
    en: "Redirecting you to Institution Analytics to view verification metrics and issuance insights...",
    hi: "आपको संस्थान एनालिटिक्स पर ले जाया जा रहा है...",
    action: { labelEn: "Institution Analytics", labelHi: "संस्थान एनालिटिक्स", to: "/institution/analytics" }
  },
  {
    match: /(upload certificate|submit certificate|upload pdf|upload doc|verify my certificate|verify my document|अपलोड)/i,
    en: "You can upload your certificate PDF/image to get it verified. Redirecting you to the Upload & Verify page...",
    hi: "आप अपना सर्टिफिकेट अपलोड करके सत्यापित कर सकते हैं। आपको अपलोड और सत्यापन पेज पर ले जाया जा रहा है...",
    action: { labelEn: "Upload & Verify Certificate", labelHi: "सर्टिफिकेट अपलोड करें", to: "/verify" }
  },
  {
    match: /(generate cv|create cv|build cv|verified resume|resume|\bcv\b|सीवी|बायोडाटा|रिज्यूमे)/i,
    en: "With EduProof CV Generator, you can turn your verified credentials into a trusted employer-ready resume. Redirecting you to Generate CV...",
    hi: "EduProof CV जनरेटर के साथ, आप अपने सत्यापित प्रमाणपत्रों से वेरिफाइड रिज्यूमे बना सकते हैं। आपको CV जनरेटर पर ले जाया जा रहा है...",
    action: { labelEn: "Generate Verified CV", labelHi: "वेरिफाइड CV बनाएं", to: "/generate-cv" }
  },
  {
    match: /(shortlist|saved candidates|shortlisted|शॉर्टलिस्ट)/i,
    en: "Redirecting you to your Shortlisted Talent candidates...",
    hi: "आपको शॉर्टलिस्ट किए गए उम्मीदवारों के पेज पर ले जाया जा रहा है...",
    action: { labelEn: "Shortlisted Talent", labelHi: "शॉर्टलिस्टेड टैलेंट", to: "/recruiter/shortlist" }
  },
  {
    match: /(verified students|browse students|find talent|search candidates|students list|सत्यापित छात्र)/i,
    en: "Redirecting you to Verified Students where you can browse candidates with authenticated credentials...",
    hi: "आपको सत्यापित छात्रों की सूची पर ले जाया जा रहा है...",
    action: { labelEn: "Verified Students", labelHi: "सत्यापित छात्र", to: "/recruiter/students" }
  },
  {
    match: /(trust score|demo|sample certificate|try demo|ट्रस्ट स्कोर|डेमो)/i,
    en: "EduProof Trust Score is calculated in real-time (100% authentic match, Pending review, or 0% failed). Redirecting you to the interactive Demo...",
    hi: "EduProof ट्रस्ट स्कोर रियल-टाइम में गणना किया जाता है। आपको इंटरैक्टिव डेमो पर ले जाया जा रहा है...",
    action: { labelEn: "View Demo", labelHi: "डेमो देखें", to: "/demo" }
  },
  {
    match: /(how it works|how does .* work|verification process|steps|workflow|कैसे काम|सत्यापन प्रक्रिया)/i,
    en: "EduProof cross-verifies academic and professional credentials against institutional records with cryptographic trust scores. Redirecting you to How It Works...",
    hi: "EduProof संस्थान के आधिकारिक डेटाबेस से प्रमाणपत्रों का सत्यापन करता है। आपको 'यह कैसे काम करता है' पेज पर ले जाया जा रहा है...",
    action: { labelEn: "How It Works", labelHi: "यह कैसे काम करता है", to: "/how-it-works" }
  },
  {
    match: /(verify|check certificate|certificate id|authentic|fake|tamper|सत्यापन|सर्टिफिकेट चेक|जांच)/i,
    en: "To verify a certificate by ID against institutional records, redirecting you to the Verification Portal...",
    hi: "सर्टिफिकेट आईडी से सत्यापन करने के लिए आपको सत्यापन पोर्टल पर ले जाया जा रहा है...",
    action: { labelEn: "Verify Certificate", labelHi: "सर्टिफिकेट सत्यापित करें", to: "/check" }
  },
  {
    match: /(candidate|student|my certificates|student dashboard|notifications|विद्यार्थी|छात्र)/i,
    en: "Students & Candidates can manage uploaded certificates, track verification status, and build verified CVs. Redirecting you to the Student Dashboard...",
    hi: "विद्यार्थी अपने सर्टिफिकेट देख सकते हैं और लाइव स्टेटस ट्रैक कर सकते हैं। आपको स्टूडेंट डैशबोर्ड पर ले जाया जा रहा है...",
    action: { labelEn: "Student Dashboard", labelHi: "स्टूडेंट डैशबोर्ड", to: "/student" }
  },
  {
    match: /(recruiter|employer|hiring|hire|talent|रिक्रूटर|कंपनी|भर्ती)/i,
    en: "Recruiters can verify applicants instantly and discover verified talent. Redirecting you to the Recruiter Portal...",
    hi: "रिक्रूटर्स आवेदकों का त्वरित सत्यापन कर सकते हैं। आपको रिक्रूटर पोर्टल पर ले जाया जा रहा है...",
    action: { labelEn: "Recruiter Portal", labelHi: "रिक्रूटर पोर्टल", to: "/recruiter" }
  },
  {
    match: /(institution|university|college|संस्थान|कॉलेज|विश्वविद्यालय)/i,
    en: "Educational Institutions can issue certificates, manage registries, and view analytics. Redirecting you to the Institution Dashboard...",
    hi: "शैक्षणिक संस्थान प्रमाणपत्र जारी कर सकते हैं और रिकॉर्ड प्रबंधित कर सकते हैं। आपको संस्थान डैशबोर्ड पर ले जाया जा रहा है...",
    action: { labelEn: "Institution Portal", labelHi: "संस्थान पोर्टल", to: "/institution" }
  },
  {
    match: /(support|contact|help|complaint|problem|email|phone|reach out|सहायता|संपर्क|मदद)/i,
    en: "Need help or want to reach our team? Redirecting you to Support & Contact...",
    hi: "सहायता चाहिए या हमारी टीम से संपर्क करना चाहते हैं? आपको सपोर्ट पेज पर ले जाया जा रहा है...",
    action: { labelEn: "Contact Support", labelHi: "संपर्क करें", to: "/support" }
  },
  {
    match: /(career|careers|job|jobs|openings|vacancy|नौकरी)/i,
    en: "Interested in joining the EduProof team? Redirecting you to Careers...",
    hi: "EduProof टीम से जुड़ना चाहते हैं? आपको करियर पेज पर ले जाया जा रहा है...",
    action: { labelEn: "View Careers", labelHi: "करियर देखें", to: "/careers" }
  },
  {
    match: /(privacy|data protection|dpdp|personal data|गोपनीयता)/i,
    en: "Redirecting you to our Privacy Policy...",
    hi: "आपको गोपनीयता नीति पेज पर ले जाया जा रहा है...",
    action: { labelEn: "Privacy Policy", labelHi: "गोपनीयता नीति", to: "/privacy" }
  },
  {
    match: /(terms|conditions|t&c|legal|नियम|शर्तें)/i,
    en: "Redirecting you to our Terms of Use...",
    hi: "आपको उपयोग की शर्तों के पेज पर ले जाया जा रहा है...",
    action: { labelEn: "Terms of Use", labelHi: "उपयोग की शर्तें", to: "/terms" }
  },
  {
    match: /(login|log in|sign in|signup|sign up|register|account|password|लॉगिन|खाता|साइन अप)/i,
    en: "You can sign up or log in as a Candidate, Recruiter, or Institution. Redirecting you to Login / Sign Up...",
    hi: "आप उम्मीदवार, रिक्रूटर या संस्थान के रूप में लॉगिन या साइन अप कर सकते हैं। आपको लॉगिन पेज पर ले जाया जा रहा है...",
    action: { labelEn: "Log In / Sign Up", labelHi: "लॉग इन / साइन अप", to: "/auth" }
  },
  {
    match: /(what is eduproof|what is eduproff|about eduproof|about eduproff|\babout\b|who are you|mission|vision|क्या है eduproof)/i,
    en: "EduProof is a credential verification trust platform eliminating certificate fraud. Redirecting you to About Us...",
    hi: "EduProof एक क्रेडेंशियल सत्यापन ट्रस्ट प्लेटफॉर्म है। आपको हमारे बारे में (About) पेज पर ले जाया जा रहा है...",
    action: { labelEn: "About EduProof", labelHi: "हमारे बारे में", to: "/about" }
  },
  {
    match: /(\bhome\b|main page|landing page|होम)/i,
    en: "Redirecting you to the Home page...",
    hi: "आपको होम पेज पर ले जाया जा रहा है...",
    action: { labelEn: "Go to Home", labelHi: "होम पेज", to: "/" }
  }
];

export const QUICK_PROMPTS = [
  {
    query: "How does EduProof verify certificates?",
    labelEn: "🛡️ Verification Process",
    labelHi: "🛡️ सत्यापन प्रक्रिया",
  },
  {
    query: "What is Trust Score?",
    labelEn: "⭐ Trust Score Explained",
    labelHi: "⭐ ट्रस्ट स्कोर क्या है?",
  },
  {
    query: "How can candidates generate a verified CV?",
    labelEn: "🎓 Student & CV Guide",
    labelHi: "🎓 विद्यार्थी और CV गाइड",
  },
  {
    query: "How do recruiters find talent?",
    labelEn: "🏢 Recruiter Search",
    labelHi: "🏢 रिक्रूटर सर्च",
  },
];

export async function processSafarMessage(
  userText: string,
  lang: SupportedLanguage = "en"
): Promise<{ text: string; action?: { label: string; to: string }; shouldRedirect?: boolean }> {
  const clean = userText.trim();
  if (!clean) {
    return {
      text: lang === "hi" ? "कृपया अपना प्रश्न लिखें।" : "Please enter a question or certificate ID."
    };
  }

  // Check if input looks like a Certificate ID lookup (e.g. CERT-xxx or UUID or alphanumeric code)
  const isCertIdQuery = /^(cert-[a-z0-9-]+|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}|aws-[a-z0-9]+)$/i.test(clean) ||
    /^(verify|check)\s+([a-z0-9-]+)$/i.test(clean);

  if (isCertIdQuery) {
    const certCode = clean.replace(/^(verify|check)\s+/i, "").trim();
    try {
      const { data } = await supabase
        .from("issued_certificates")
        .select("student_name, course_name, issue_date, certificate_id")
        .eq("certificate_id", certCode)
        .maybeSingle();

      if (data) {
        return {
          text: lang === "hi"
            ? `✅ प्रमाणपत्र मिल गया!\n\n• छात्र: ${data.student_name}\n• कोर्स: ${data.course_name}\n• जारी करने की तारीख: ${data.issue_date}\n• ट्रस्ट स्कोर: 100% (सत्यापित)\n\nआपको सत्यापन विवरण पर ले जाया जा रहा है...`
            : `✅ Certificate Found & Verified!\n\n• Student: ${data.student_name}\n• Course: ${data.course_name}\n• Issue Date: ${data.issue_date}\n• Trust Score: 100% (Authentic Institutional Record)\n\nRedirecting you to view the full certificate...`,
          action: {
            label: lang === "hi" ? "सत्यापन विवरण देखें" : "View Full Certificate",
            to: `/check?id=${encodeURIComponent(certCode)}`
          },
          shouldRedirect: true
        };
      }
    } catch {
      // Fall through to public verify prompt
    }

    return {
      text: lang === "hi"
        ? `सर्टिफिकेट आईडी "${certCode}" की जांच के लिए आपको सत्यापन पोर्टल पर ले जाया जा रहा है...`
        : `Redirecting you to our Verification Portal to check Certificate ID "${certCode}"...`,
      action: {
        label: lang === "hi" ? "सत्यापित करें" : "Open Verification Portal",
        to: `/check?id=${encodeURIComponent(certCode)}`
      },
      shouldRedirect: true
    };
  }

  // Match Knowledge Base & redirect to required area
  for (const item of FAQ_KNOWLEDGE_BASE) {
    if (item.match.test(clean)) {
      return {
        text: lang === "hi" ? item.hi : item.en,
        action: {
          label: lang === "hi" ? item.action.labelHi : item.action.labelEn,
          to: item.action.to
        },
        shouldRedirect: true
      };
    }
  }

  // Greetings
  if (/^(hi|hello|hey|namaste|नमस्ते|हैलो)/i.test(clean)) {
    return {
      text: lang === "hi"
        ? "नमस्ते! मैं 'सफर' हूँ — आपका अपना पर्सनलाइज़्ड EduProof चैटबॉट। बताइए आपको कहाँ जाना है या क्या पूछना है? (जैसे सर्टिफिकेट सत्यापन, स्टूडेंट डैशबोर्ड, CV जनरेटर, रिक्रूटर या संस्थान पोर्टल)"
        : "Hi! This is Safar — aapka apna personalised EduProof chatbot 🌟\n\nTell me what you're looking for (e.g., verify a certificate, upload docs, generate CV, recruiter portal, institution portal, demo, or support) and I'll redirect you right there!",
      action: {
        label: lang === "hi" ? "सर्टिफिकेट जांचें" : "Verify a Certificate",
        to: "/check"
      },
      shouldRedirect: false
    };
  }

  // Default trained fallback
  return {
    text: lang === "hi"
      ? "मैं EduProof क्रेडेंशियल ट्रस्ट सिस्टम में आपकी सहायता कर सकता हूँ। आप प्रमाणपत्र सत्यापन, अपलोड, ट्रस्ट स्कोर, CV जनरेटर, छात्र डैशबोर्ड, रिक्रूटर पोर्टल, संस्थान पोर्टल या सपोर्ट के बारे में पूछ सकते हैं।"
      : "I can redirect you anywhere on EduProof! Try asking about:\n• Verify or upload a certificate\n• Student dashboard or Generate CV\n• Recruiter or Institution portal\n• Trust Score demo, How It Works, or Support",
    action: {
      label: lang === "hi" ? "सत्यापन पोर्टल" : "Public Verification",
      to: "/check"
    },
    shouldRedirect: false
  };
}

