import { siteUrl } from "@/lib/site-host";

/** The front page's questions and its one real social profile: the page and its structured data both read these, so they never drift. */
export const INSTAGRAM = "https://www.instagram.com/lifeflowweb";

export const FAQS: { q: string; a: string }[] = [
  {
    q: "Do I have to connect my bank or school?",
    a: "No. Add everything yourself, or send your skyling a photo of a syllabus, a work schedule or a bank statement and it adds it for you. Connecting is optional.",
  },
  {
    q: "My school doesn't use Canvas. Can I still use it?",
    a: "Yes. Send screenshots of your assignments, upload your syllabus, or tell your skyling your classes.",
  },
  {
    q: "Is my data private?",
    a: "Your data is locked to your account, so no other user can see it. It's never sold, and it's never used to train AI without your clear permission. You can delete your account from Settings. We remove everything in it, except a one-way fingerprint of your email address, kept so the same address can't earn a second invite credit.",
  },
  {
    q: "Can Skylings move my money?",
    a: "No. Bank connections are read-only. Skylings shows what you spent and what's coming in, and it can't make payments or transfers.",
  },
  {
    q: "Will the skyling do my homework?",
    a: "No. It helps you plan, study and understand, but it never writes or solves graded work for you.",
  },
  {
    q: "What is a skyling, exactly?",
    a: "A little character that lives on top of your day. It reads what your connections show, notices what's about to clash and helps you fix it. It runs on AI. It shows you what it changed, with Undo, and it always asks before it deletes or sends anything.",
  },
  {
    q: "Is there an iPhone app?",
    a: "The App Store app is on the way. Today you can open Skylings in Safari and add it to your Home Screen, and it works like an app.",
  },
];

/** Structured data for the front page. No price or offer (none is published). Every address follows the domain move through siteUrl(). */
export function landingJsonLd(env: Record<string, string | undefined> = process.env) {
  const site = siteUrl(env);
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Organization",
        "@id": `${site}/#organization`,
        name: "Skylings by LifeFlow",
        url: `${site}/`,
        logo: `${site}/icons/icon-512.png`,
        sameAs: [INSTAGRAM],
      },
      {
        "@type": "MobileApplication",
        "@id": `${site}/#app`,
        name: "Skylings",
        url: `${site}/`,
        description: "Your whole week on one calm sky, with a little skyling who keeps an eye on it.",
        applicationCategory: "LifestyleApplication",
        operatingSystem: "Web, iOS",
        publisher: { "@id": `${site}/#organization` },
      },
      {
        "@type": "FAQPage",
        "@id": `${site}/#faq`,
        mainEntity: FAQS.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })),
      },
    ],
  };
}

/** JSON for a script tag: "<" (so "</script>" and "<!--" cannot end it) and the two line separators are escaped. */
export function jsonLdScript(data: unknown): string {
  return JSON.stringify(data)
    .replace(/</g, "\\u003c")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");
}
