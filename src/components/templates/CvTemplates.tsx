import type { ComponentType, ReactNode } from "react";
import { Award, Car, IdCard, Mail, MapPin, Phone, TrendingUp } from "lucide-react";

import type { Brand } from "@/lib/template-studio";

export const CV_WIDTH = 794;
/** A4 page height at the same scale. */
export const CV_HEIGHT = 1123;
type Props = { brand: Brand };

const SUMMARY = "Hard-working and reliable, with a good record of doing the job properly and on time. Easy to work with and quick to learn.";
const JOBS = [
  { period: "2021 – Present", place: "Current Employer, Your City", points: ["Handled daily duties with care and on schedule.", "Trusted by the manager with extra responsibility.", "Helped train two new team members."] },
  { period: "2017 – 2021", place: "Previous Employer, Your City", points: ["Completed all assigned work to a high standard.", "Kept a clean record with no complaints."] },
];
const SKILLS = ["Punctual", "Teamwork", "Communication", "Problem solving", "Urdu & English"];

function Contact({ className = "" }: { className?: string }) {
  return (
    <div className={`space-y-1.5 text-[13px] ${className}`}>
      <p className="flex items-center gap-2"><Phone className="h-3.5 w-3.5 shrink-0" /> 0300 0000000</p>
      <p className="flex items-center gap-2"><Mail className="h-3.5 w-3.5 shrink-0" /> you@example.com</p>
      <p className="flex items-center gap-2"><MapPin className="h-3.5 w-3.5 shrink-0" /> Your City, Pakistan</p>
    </div>
  );
}

function Jobs({ work }: { work: string }) {
  return (
    <div className="space-y-5">
      {JOBS.map((job) => (
        <div key={job.period}>
          <div className="flex items-baseline justify-between"><p className="font-bold">{work}</p><p className="text-[13px] text-tpl-muted">{job.period}</p></div>
          <p className="text-[13px] text-tpl-accent">{job.place}</p>
          <ul className="mt-1.5 list-disc space-y-1 pl-5 text-[13.5px] leading-snug">{job.points.map((p) => <li key={p}>{p}</li>)}</ul>
        </div>
      ))}
    </div>
  );
}

function Education() {
  return (
    <div className="text-[13.5px]">
      <div className="flex justify-between"><p className="font-bold">Intermediate (F.A.)</p><p className="text-tpl-muted">2016</p></div>
      <p className="text-tpl-muted">Government College, Your City</p>
      <div className="mt-2 flex justify-between"><p className="font-bold">Matriculation</p><p className="text-tpl-muted">2014</p></div>
      <p className="text-tpl-muted">Government High School, Your City</p>
    </div>
  );
}

function Page({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`text-[14px] leading-relaxed ${className}`} style={{ height: CV_HEIGHT }}>{children}</div>;
}

function Simple({ brand }: Props) {
  const H = ({ children }: { children: ReactNode }) => <h2 className="mb-3 mt-7 border-b-2 border-tpl-accent pb-1 text-[13px] font-bold uppercase tracking-[0.2em]">{children}</h2>;
  return (
    <Page className="px-16 py-14">
      <h1 className="text-center font-display text-5xl font-bold">{brand.name}</h1>
      <p className="mt-2 text-center text-lg font-medium text-tpl-accent">{brand.work}</p>
      <p className="mt-3 text-center text-[13px] text-tpl-muted">0300 0000000 · you@example.com · Your City, Pakistan</p>
      <H>Profile</H><p>{SUMMARY}</p>
      <H>Experience</H><Jobs work={brand.work} />
      <H>Education</H><Education />
      <H>Skills</H><p>{SKILLS.join(" · ")}</p>
    </Page>
  );
}

function Modern({ brand }: Props) {
  const H = ({ children }: { children: ReactNode }) => <h2 className="mb-3 mt-8 flex items-center gap-3 font-display text-lg font-bold text-tpl-accent first:mt-0">{children}<span className="h-px flex-1 bg-tpl-line" /></h2>;
  return (
    <Page className="grid grid-cols-[270px_1fr]">
      <div className="bg-tpl-accent px-8 py-12 text-tpl-on-accent">
        <div className="mx-auto flex h-32 w-32 items-center justify-center rounded-full border-4 border-tpl-on-accent/40 font-display text-5xl font-bold">{brand.initials}</div>
        <p className="mb-3 mt-10 text-xs font-bold uppercase tracking-[0.25em] opacity-70">Contact</p>
        <Contact />
        <p className="mb-3 mt-9 text-xs font-bold uppercase tracking-[0.25em] opacity-70">Skills</p>
        <div className="space-y-3 text-[13px]">
          {SKILLS.map((skill, i) => (
            <div key={skill}><p>{skill}</p><div className="mt-1 h-1.5 rounded-full bg-tpl-on-accent/25"><div className="h-full rounded-full bg-tpl-on-accent" style={{ width: `${95 - i * 9}%` }} /></div></div>
          ))}
        </div>
      </div>
      <div className="px-10 py-12">
        <h1 className="font-display text-5xl font-bold leading-tight">{brand.name}</h1>
        <p className="mt-2 text-xl text-tpl-muted">{brand.work}</p>
        <div className="mt-9"><H>About me</H><p>{SUMMARY}</p><H>Experience</H><Jobs work={brand.work} /><H>Education</H><Education /></div>
      </div>
    </Page>
  );
}

function Driver({ brand }: Props) {
  const H = ({ children }: { children: ReactNode }) => <h2 className="mb-3 mt-7 inline-block bg-tpl-dark px-3 py-1 text-[13px] font-bold uppercase tracking-widest text-tpl-on-dark">{children}</h2>;
  return (
    <Page>
      <div className="flex items-center justify-between bg-tpl-accent px-12 py-10 text-tpl-on-accent">
        <div><h1 className="font-display text-5xl font-bold uppercase">{brand.name}</h1><p className="mt-2 text-2xl font-semibold opacity-90">{brand.work}</p></div>
        <Car className="h-20 w-20 opacity-80" />
      </div>
      <div className="px-12 py-8">
        <div className="grid grid-cols-3 gap-4">
          {[["Licence", "LTV / HTV"], ["Experience", "8 years"], ["Record", "No accidents"]].map(([label, value]) => (
            <div key={label} className="rounded-lg border-2 border-tpl-accent p-4"><p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-tpl-accent"><IdCard className="h-4 w-4" /> {label}</p><p className="mt-1 text-xl font-bold">{value}</p></div>
          ))}
        </div>
        <div><H>About me</H></div><p>{SUMMARY} Knows city and highway routes well and looks after the vehicle.</p>
        <div><H>Work history</H></div><Jobs work={brand.work} />
        <div className="grid grid-cols-2 gap-10">
          <div><H>Vehicles driven</H><p>Car · Van · Pickup · Coaster · Truck</p></div>
          <div><H>Contact</H><Contact /></div>
        </div>
      </div>
    </Page>
  );
}

function Salesman({ brand }: Props) {
  const H = ({ children }: { children: ReactNode }) => <h2 className="mb-3 mt-7 flex items-center gap-2 font-display text-lg font-bold"><span className="h-5 w-1.5 rounded-full bg-tpl-accent" />{children}</h2>;
  return (
    <Page className="px-12 py-12">
      <div className="flex items-end justify-between border-b-4 border-tpl-accent pb-6">
        <div><p className="flex items-center gap-2 text-sm font-bold uppercase tracking-[0.25em] text-tpl-accent"><TrendingUp className="h-4 w-4" /> {brand.work}</p><h1 className="mt-2 font-display text-5xl font-bold">{brand.name}</h1></div>
        <Contact className="text-tpl-muted" />
      </div>
      <div className="mt-7 grid grid-cols-3 gap-4">
        {[["120%", "of yearly sales target"], ["85+", "regular customers"], ["3×", "Best Salesman award"]].map(([n, l]) => (
          <div key={l} className="rounded-xl bg-tpl-accent p-5 text-tpl-on-accent"><p className="font-display text-4xl font-bold">{n}</p><p className="mt-1 text-[13px] opacity-85">{l}</p></div>
        ))}
      </div>
      <H>Profile</H><p>{SUMMARY} Good at talking to customers and closing sales.</p>
      <H>Sales experience</H><Jobs work={brand.work} />
      <div className="grid grid-cols-2 gap-10">
        <div><H>Education</H><Education /></div>
        <div><H>Strengths</H><div className="flex flex-wrap gap-2">{["Negotiation", "Customer care", "Product knowledge", "Field sales", "Cash handling"].map((s) => <span key={s} className="rounded-full bg-tpl-soft px-3 py-1 text-[13px] font-medium text-tpl-accent">{s}</span>)}</div></div>
      </div>
    </Page>
  );
}

function Office({ brand }: Props) {
  const H = ({ children }: { children: ReactNode }) => <h2 className="mb-3 mt-7 font-serif text-xl font-bold text-tpl-accent first:mt-0">{children}</h2>;
  return (
    <Page>
      <div className="bg-tpl-soft px-14 py-11">
        <h1 className="font-serif text-5xl font-bold">{brand.name}</h1>
        <p className="mt-2 text-lg uppercase tracking-[0.2em] text-tpl-muted">{brand.work}</p>
      </div>
      <div className="grid grid-cols-[1fr_230px] gap-10 px-14 py-10">
        <div><H>Professional summary</H><p>{SUMMARY}</p><H>Work experience</H><Jobs work={brand.work} /><H>Education</H><Education /></div>
        <div className="border-l border-tpl-line pl-8">
          <H>Contact</H><Contact />
          <H>Computer skills</H><ul className="space-y-1.5 text-[13.5px]">{["MS Word", "MS Excel", "Email & internet", "Typing 45 wpm", "Record keeping"].map((s) => <li key={s}>{s}</li>)}</ul>
          <H>Languages</H><p className="text-[13.5px]">Urdu, English, Punjabi</p>
          <H>Reference</H><p className="text-[13.5px] text-tpl-muted">Available on request</p>
        </div>
      </div>
    </Page>
  );
}

function Creative({ brand }: Props) {
  const H = ({ children }: { children: ReactNode }) => <h2 className="mb-3 mt-7 font-display text-2xl font-bold first:mt-0">{children}<span className="text-tpl-accent">.</span></h2>;
  return (
    <Page className="relative overflow-hidden">
      <div className="absolute -right-24 -top-24 h-72 w-72 rounded-full bg-tpl-accent" />
      <div className="absolute -right-10 top-40 h-28 w-28 rounded-full bg-tpl-accent/30" />
      <div className="absolute bottom-0 left-0 h-3 w-full bg-tpl-accent" />
      <div className="relative px-14 py-14">
        <p className="inline-flex items-center gap-2 rounded-full bg-tpl-dark px-4 py-1.5 text-sm font-semibold text-tpl-on-dark"><Award className="h-4 w-4" /> {brand.work}</p>
        <h1 className="mt-5 max-w-[520px] font-display text-7xl font-bold leading-[0.95] tracking-tight">{brand.name}</h1>
        <div className="mt-10 grid grid-cols-[1fr_220px] gap-10">
          <div><H>Hello</H><p>{SUMMARY} Loves fresh ideas and clean, eye-catching work.</p><H>Experience</H><Jobs work={brand.work} /></div>
          <div>
            <H>Tools</H><div className="flex flex-wrap gap-2">{["Photoshop", "Illustrator", "Canva", "Figma", "Video editing"].map((s) => <span key={s} className="rounded-md border-2 border-tpl-ink px-2.5 py-1 text-[13px] font-semibold">{s}</span>)}</div>
            <H>Education</H><Education />
            <H>Say hi</H><Contact />
          </div>
        </div>
      </div>
    </Page>
  );
}

export const CV_DESIGNS: Record<string, ComponentType<Props>> = {
  simple: Simple, modern: Modern, driver: Driver, salesman: Salesman, office: Office, creative: Creative,
};
