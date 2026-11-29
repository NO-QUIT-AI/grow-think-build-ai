import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight } from "lucide-react";

import { LegalFooter } from "@/components/legal/LegalPage";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/about-project")({
  head: () => ({
    meta: [
      { title: "About the Project — NO QUIT AI Build Studio" },
      {
        name: "description",
        content:
          "Explore NO QUIT AI Build Studio: website building, CV creation, domains, voice typing, AI tools, memory, community and rewards.",
      },
      { property: "og:title", content: "About the Project — NO QUIT AI Build Studio" },
      {
        property: "og:description",
        content: "A complete guide to turning plain-language ideas into websites, apps, CVs and other digital projects.",
      },
      { property: "og:type", content: "article" },
      { property: "og:url", content: "https://noquitai.com/about-project" },
      { name: "twitter:card", content: "summary" },
    ],
    links: [{ rel: "canonical", href: "https://noquitai.com/about-project" }],
  }),
  component: AboutProject,
});

const sections = [
  {
    id: "website-builder",
    title: "Website Builder — from a sentence to a live site",
    paragraphs: [
      "The Website Builder is the heart of NO QUIT AI. You type something like “make a one-page website for my home bakery with a menu, prices and a WhatsApp order button”, and the assistant writes the complete page for you. The Studio shows a live preview immediately, so you can see exactly what your visitors will see on their phones and computers.",
      "Editing works the same way: you keep chatting. Ask for bigger prices, a softer background, a new section for customer reviews, or a different font — each message produces a new version. The Studio also offers a Cursor-style inline editor: select any part of the code, press Ctrl+K, describe the change, review the diff, and apply or undo it with one click. Nothing is ever overwritten without your approval.",
      "When your site is ready, you can publish it to a free subdomain, copy the live link and share it on WhatsApp, Instagram or with customers directly. Your builds are stored safely in your account, and the Memory system means the assistant remembers your preferences, your brand colours and your previous decisions across sessions.",
    ],
  },
  {
    id: "cv-maker",
    title: "CV Maker — a professional resume in minutes",
    paragraphs: [
      "The CV Maker helps job seekers create a clean, professional resume without fighting with word processors. You answer simple questions about your education, experience and skills, and the tool formats everything into a polished document. You can export your CV as a PDF, download it as a ZIP file, or copy a shareable link to send to employers.",
      "The CV Maker is designed for real hiring situations in Pakistan, India, the Gulf and beyond: clear sections, honest formatting, and layouts that print well and look good on a phone screen. Your CVs are saved to your account, so when you gain a new skill or complete a new project, updating your resume takes seconds instead of hours.",
    ],
  },
  {
    id: "domain-search",
    title: "Domain Search — find the right name for your idea",
    paragraphs: [
      "Every serious project needs a name on the internet. The Domain Search tool lets you check whether the name you want is available, explore alternatives, and connect a custom domain to the sites you build. Instead of visiting separate registrar websites and comparing confusing price tables, you search directly inside the same workspace where you build.",
      "For beginners, the tool explains the difference between free subdomains and custom domains in plain language, so you can start free today and upgrade to your own .com when your project grows. Your published builds remain live either way, and switching later does not break your existing links.",
    ],
  },
  {
    id: "phone-tools",
    title: "Phone Tools — built for how people actually communicate",
    paragraphs: [
      "NO QUIT AI includes phone-focused tools designed around real life. Voice typing lets you tap the chat microphone and speak instead of typing. Your words appear in the message box and the assistant answers in text, so you can read the reply without audio playing automatically. A separate Listen control remains available when you choose to hear a reply.",
      "Jalsa Mode provides a private, local chat experience: two phones can connect directly with a QR code and exchange messages over a local connection, with an offline queue that syncs when you are back online. Call features let you ring friends inside the app, and the messaging system keeps conversations private between accepted friends only — no strangers can message you without your approval.",
    ],
  },
  {
    id: "ai-tools",
    title: "AI Tools — an assistant that actually does the work",
    paragraphs: [
      "Beyond building websites, the AI assistant in NO QUIT AI is a general-purpose worker. It can research topics for you, summarise information, help write and improve text, generate and edit images, create story videos from a script, and answer questions in your own language. The Mind engine lets the assistant think through longer tasks step by step, while the Memory panel shows you exactly what it has remembered — and lets you delete anything you want forgotten.",
      "The assistant is honest about its limits. It marks uncertain answers, never invents contact details or facts about your business, and always lets you review generated content before it goes live. This makes it safe for real work: school assignments, business pages, portfolios, event invitations and more.",
    ],
  },
  {
    id: "community-rewards",
    title: "Community, rewards and the NO QUIT spirit",
    paragraphs: [
      "Building is more fun together. The community feed lets you share your projects, get feedback from other builders, and climb the Top Builders leaderboard by helping others. The Earn system rewards consistent activity with NQAI points, and inviting friends grows both your network and your rewards.",
      "The name NO QUIT AI is a promise: whatever you are building — a first website, a better CV, a small business page or a big idea — the platform is designed to help you keep going, version by version, until it is done. Create a free account, describe your first idea in the chat, and see it come to life in the Studio today.",
    ],
  },
];

function AboutProject() {
  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-10">
      <Link to="/" className="text-xs text-muted-foreground hover:text-primary">← NO QUIT AI</Link>
      <p className="mt-6 text-xs font-semibold uppercase tracking-[0.2em] text-primary">About the project</p>
      <h1 className="mt-2 text-3xl font-semibold">Build your idea, one step at a time</h1>
      <p className="mt-4 text-sm leading-7 text-muted-foreground">
        NO QUIT AI Build Studio is a free online workspace where you turn plain-language ideas into real digital products. Instead of learning to code, installing complicated software or hiring an expensive developer, describe what you want in a chat and let the assistant help you build it.
      </p>
      <p className="mt-3 text-sm leading-7 text-muted-foreground">
        A student, shopkeeper, freelancer or teacher should all be able to put their ideas online without months of training. NO QUIT AI combines a friendly chat assistant, a code studio, a CV maker, domain tools and practical AI utilities in one place.
      </p>

      <nav aria-label="Project topics" className="mt-7 flex flex-wrap gap-2 rounded-2xl border border-border bg-card/60 p-3">
        {sections.map((section) => (
          <a key={section.id} href={`#${section.id}`} className="rounded-full border border-border bg-background px-3 py-1.5 text-xs text-muted-foreground transition-colors hover:border-primary hover:text-primary">
            {section.title.split(" — ")[0]}
          </a>
        ))}
      </nav>

      <div className="mt-10 space-y-10">
        {sections.map((section) => (
          <section key={section.id} id={section.id} className="scroll-mt-8 border-b border-border pb-8 last:border-0">
            <h2 className="text-xl font-semibold text-foreground">{section.title}</h2>
            {section.paragraphs.map((paragraph) => (
              <p key={paragraph} className="mt-3 text-sm leading-7 text-muted-foreground">{paragraph}</p>
            ))}
          </section>
        ))}
      </div>

      <div className="mt-8 flex flex-wrap gap-3 rounded-2xl border border-primary/30 bg-primary/5 p-5">
        <div className="min-w-0 flex-1">
          <h2 className="text-lg font-semibold">Ready to explore?</h2>
          <p className="mt-1 text-sm text-muted-foreground">Open the step-by-step guide or return to the workspace and start building.</p>
        </div>
        <Button asChild variant="outline" size="sm"><Link to="/how-to-use">How to Use</Link></Button>
        <Button asChild size="sm" className="btn-green"><Link to="/">Start building <ArrowRight className="h-4 w-4" /></Link></Button>
      </div>
      <LegalFooter />
    </main>
  );
}
