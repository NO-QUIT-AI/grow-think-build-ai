import type { ComponentType } from "react";
import {
  ArrowRight, Briefcase, CalendarCheck, Clock, HeartPulse, Mail, MapPin, Phone, Scissors, ShieldCheck,
  ShoppingBag, Sparkles, Star, Stethoscope, Truck, Users, UtensilsCrossed,
} from "lucide-react";

import type { Brand } from "@/lib/template-studio";

export const WEBSITE_WIDTH = 1000;
type Props = { brand: Brand };

function Nav({ items }: { items: string[] }) {
  return (
    <div className="flex gap-7 text-sm font-medium text-tpl-muted">
      {items.map((item) => <span key={item}>{item}</span>)}
    </div>
  );
}

function Footer({ brand, dark = false }: Props & { dark?: boolean }) {
  return (
    <div className={`flex items-center justify-between px-12 py-7 text-sm ${dark ? "bg-tpl-dark text-tpl-on-dark/70" : "border-t border-tpl-line text-tpl-muted"}`}>
      <span>© {brand.name}</span>
      <span className="flex items-center gap-5">
        <span className="flex items-center gap-1.5"><Phone className="h-4 w-4" /> 0300 0000000</span>
        <span className="flex items-center gap-1.5"><MapPin className="h-4 w-4" /> Main Road, Your City</span>
      </span>
    </div>
  );
}

function Shop({ brand }: Props) {
  const products = [["Daily Essentials Pack", "Rs 1,250"], ["Premium Selection", "Rs 2,400"], ["Family Bundle", "Rs 3,100"], ["New Arrival", "Rs 890"]];
  return (
    <div>
      <div className="bg-tpl-accent py-2 text-center text-xs font-semibold tracking-wide text-tpl-on-accent">FREE HOME DELIVERY ON ORDERS ABOVE RS 2,000</div>
      <div className="flex items-center justify-between px-12 py-5">
        <span className="font-display text-2xl font-bold">{brand.name}</span>
        <Nav items={["Home", "Products", "Offers", "Contact"]} />
        <span className="flex h-10 w-10 items-center justify-center rounded-full bg-tpl-soft text-tpl-accent"><ShoppingBag className="h-5 w-5" /></span>
      </div>
      <div className="mx-12 grid grid-cols-[1.1fr_1fr] items-center gap-10 rounded-3xl bg-tpl-soft p-12">
        <div>
          <span className="rounded-full bg-tpl-paper px-3 py-1 text-xs font-semibold uppercase tracking-wider text-tpl-accent">{brand.work}</span>
          <h1 className="mt-5 font-display text-5xl font-bold leading-tight">Everything you need, at {brand.name}</h1>
          <p className="mt-4 text-lg text-tpl-muted">Quality products, honest prices and fast delivery to your door.</p>
          <span className="mt-7 inline-flex items-center gap-2 rounded-full bg-tpl-accent px-7 py-3.5 font-semibold text-tpl-on-accent">Shop now <ArrowRight className="h-4 w-4" /></span>
        </div>
        <div className="grid grid-cols-2 gap-4">
          <div className="h-44 rounded-2xl bg-tpl-accent" />
          <div className="h-44 rounded-2xl bg-tpl-accent/35" />
          <div className="h-28 rounded-2xl bg-tpl-accent/20" />
          <div className="h-28 rounded-2xl bg-tpl-dark" />
        </div>
      </div>
      <div className="grid grid-cols-3 gap-5 px-12 py-8 text-sm font-medium">
        {[[Truck, "Fast delivery"], [ShieldCheck, "Original products"], [Star, "Trusted by families"]].map(([Icon, label]) => {
          const I = Icon as ComponentType<{ className?: string }>;
          return <div key={label as string} className="flex items-center gap-3 rounded-2xl border border-tpl-line p-4"><I className="h-5 w-5 text-tpl-accent" /> {label as string}</div>;
        })}
      </div>
      <div className="px-12 pb-12">
        <h2 className="font-display text-2xl font-bold">Best sellers</h2>
        <div className="mt-5 grid grid-cols-4 gap-5">
          {products.map(([name, price], i) => (
            <div key={name} className="overflow-hidden rounded-2xl border border-tpl-line">
              <div className={`h-36 ${i % 2 ? "bg-tpl-accent/25" : "bg-tpl-soft"}`} />
              <div className="p-4">
                <p className="text-sm font-semibold">{name}</p>
                <p className="mt-1 font-bold text-tpl-accent">{price}</p>
              </div>
            </div>
          ))}
        </div>
      </div>
      <Footer brand={brand} />
    </div>
  );
}

function Restaurant({ brand }: Props) {
  const menu = [["Chicken Karahi", "1,450"], ["Seekh Kebab Platter", "980"], ["Mutton Biryani", "750"], ["Daal Makhni", "520"], ["Fresh Tandoori Naan", "60"], ["Kheer", "280"]];
  return (
    <div className="font-serif">
      <div className="bg-tpl-dark px-12 pb-20 pt-6 text-center text-tpl-on-dark">
        <div className="flex items-center justify-between font-sans text-sm text-tpl-on-dark/70">
          <span>Menu</span><span>Our Story</span>
          <UtensilsCrossed className="h-6 w-6 text-tpl-accent" />
          <span>Catering</span><span>Reservations</span>
        </div>
        <p className="mt-16 font-sans text-xs uppercase tracking-[0.4em] text-tpl-on-dark/60">{brand.work}</p>
        <h1 className="mt-4 text-7xl font-bold">{brand.name}</h1>
        <div className="mx-auto mt-6 h-px w-24 bg-tpl-accent" />
        <p className="mx-auto mt-6 max-w-xl text-xl italic text-tpl-on-dark/80">Fresh food cooked with care, served the way your family likes it.</p>
        <span className="mt-9 inline-block rounded-sm bg-tpl-accent px-9 py-3.5 font-sans font-semibold text-tpl-on-accent">Book a table</span>
      </div>
      <div className="px-16 py-14">
        <h2 className="text-center text-4xl font-bold">Our Menu</h2>
        <p className="mt-2 text-center font-sans text-sm uppercase tracking-widest text-tpl-accent">House favourites</p>
        <div className="mt-10 grid grid-cols-2 gap-x-16 gap-y-6">
          {menu.map(([dish, price]) => (
            <div key={dish} className="flex items-baseline gap-3 text-lg">
              <span className="font-semibold">{dish}</span>
              <span className="flex-1 border-b border-dotted border-tpl-muted/50" />
              <span className="font-sans font-bold text-tpl-accent">Rs {price}</span>
            </div>
          ))}
        </div>
      </div>
      <div className="grid grid-cols-3 bg-tpl-accent px-12 py-9 font-sans text-tpl-on-accent">
        <div className="flex items-center gap-3"><Clock className="h-6 w-6" /><div><p className="font-bold">Open daily</p><p className="text-sm opacity-80">12 pm – 12 am</p></div></div>
        <div className="flex items-center gap-3"><MapPin className="h-6 w-6" /><div><p className="font-bold">Find us</p><p className="text-sm opacity-80">Main Road, Your City</p></div></div>
        <div className="flex items-center gap-3"><Phone className="h-6 w-6" /><div><p className="font-bold">Order by phone</p><p className="text-sm opacity-80">0300 0000000</p></div></div>
      </div>
      <div className="font-sans"><Footer brand={brand} dark /></div>
    </div>
  );
}

function Salon({ brand }: Props) {
  const services = [["Haircut & Styling", "45 min", "Rs 1,200"], ["Facial & Skin Care", "60 min", "Rs 2,500"], ["Bridal Makeup", "3 hrs", "Rs 25,000"], ["Manicure & Pedicure", "50 min", "Rs 1,800"]];
  return (
    <div className="bg-tpl-soft">
      <div className="flex items-center justify-between px-14 py-7">
        <span className="font-serif text-3xl italic">{brand.name}</span>
        <Nav items={["Services", "Gallery", "Prices", "Contact"]} />
      </div>
      <div className="grid grid-cols-[1fr_380px] items-center gap-12 px-14 pb-16 pt-6">
        <div>
          <p className="flex items-center gap-2 text-sm font-semibold uppercase tracking-[0.3em] text-tpl-accent"><Sparkles className="h-4 w-4" /> {brand.work}</p>
          <h1 className="mt-6 font-serif text-6xl leading-[1.1]">Look your best, <span className="italic text-tpl-accent">feel</span> your best.</h1>
          <p className="mt-6 max-w-md text-lg text-tpl-muted">Relax with our trained stylists. Walk in or book your time at {brand.name}.</p>
          <span className="mt-8 inline-flex items-center gap-2 rounded-full bg-tpl-accent px-8 py-4 font-semibold text-tpl-on-accent"><CalendarCheck className="h-5 w-5" /> Book appointment</span>
        </div>
        <div className="relative h-[440px]">
          <div className="absolute inset-0 rounded-t-full bg-tpl-accent" />
          <div className="absolute inset-x-8 bottom-0 top-10 rounded-t-full bg-tpl-paper/25" />
          <div className="absolute -left-6 bottom-10 flex h-24 w-24 items-center justify-center rounded-full bg-tpl-paper text-tpl-accent shadow-lg"><Scissors className="h-9 w-9" /></div>
        </div>
      </div>
      <div className="bg-tpl-paper px-14 py-14">
        <h2 className="font-serif text-4xl">Services & prices</h2>
        <div className="mt-8 grid grid-cols-2 gap-5">
          {services.map(([name, time, price]) => (
            <div key={name} className="flex items-center justify-between rounded-2xl border border-tpl-line p-6">
              <div><p className="text-lg font-semibold">{name}</p><p className="text-sm text-tpl-muted">{time}</p></div>
              <span className="rounded-full bg-tpl-soft px-4 py-2 font-bold text-tpl-accent">{price}</span>
            </div>
          ))}
        </div>
      </div>
      <div className="bg-tpl-paper"><Footer brand={brand} /></div>
    </div>
  );
}

function Clinic({ brand }: Props) {
  return (
    <div>
      <div className="flex items-center justify-between border-b border-tpl-line px-12 py-5">
        <span className="flex items-center gap-3 font-display text-2xl font-bold">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-tpl-accent text-tpl-on-accent"><HeartPulse className="h-5 w-5" /></span>
          {brand.name}
        </span>
        <Nav items={["Services", "Doctors", "Timings"]} />
        <span className="flex items-center gap-2 rounded-full border-2 border-tpl-accent px-5 py-2 text-sm font-bold text-tpl-accent"><Phone className="h-4 w-4" /> 0300 0000000</span>
      </div>
      <div className="grid grid-cols-[1.2fr_1fr] gap-10 bg-tpl-soft px-12 py-16">
        <div>
          <span className="text-sm font-semibold uppercase tracking-widest text-tpl-accent">{brand.work}</span>
          <h1 className="mt-4 font-display text-5xl font-bold leading-tight">Caring for you and your family</h1>
          <p className="mt-5 text-lg text-tpl-muted">Experienced doctors, clean rooms and short waiting times at {brand.name}.</p>
          <div className="mt-8 flex gap-8 text-sm">
            <div><p className="font-display text-3xl font-bold text-tpl-accent">15+</p><p className="text-tpl-muted">Years of care</p></div>
            <div><p className="font-display text-3xl font-bold text-tpl-accent">20k</p><p className="text-tpl-muted">Patients treated</p></div>
            <div><p className="font-display text-3xl font-bold text-tpl-accent">7 days</p><p className="text-tpl-muted">Open every week</p></div>
          </div>
        </div>
        <div className="rounded-3xl bg-tpl-paper p-7 shadow-xl">
          <p className="font-display text-xl font-bold">Book an appointment</p>
          {["Patient name", "Phone number", "Preferred day"].map((field) => (
            <div key={field} className="mt-4 rounded-xl border border-tpl-line px-4 py-3 text-sm text-tpl-muted">{field}</div>
          ))}
          <div className="mt-5 rounded-xl bg-tpl-accent py-3.5 text-center font-semibold text-tpl-on-accent">Request appointment</div>
        </div>
      </div>
      <div className="grid grid-cols-3 gap-6 px-12 py-14">
        {[[Stethoscope, "General check-up", "Fever, flu, blood pressure and regular health checks."], [Users, "Child & family care", "Vaccination and care for children and elders."], [ShieldCheck, "Lab tests", "Reliable reports, usually ready the same day."]].map(([Icon, title, text]) => {
          const I = Icon as ComponentType<{ className?: string }>;
          return (
            <div key={title as string} className="rounded-2xl border border-tpl-line p-6">
              <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-tpl-soft text-tpl-accent"><I className="h-6 w-6" /></span>
              <p className="mt-4 text-lg font-bold">{title as string}</p>
              <p className="mt-2 text-sm text-tpl-muted">{text as string}</p>
            </div>
          );
        })}
      </div>
      <Footer brand={brand} />
    </div>
  );
}

function Company({ brand }: Props) {
  return (
    <div>
      <div className="bg-tpl-accent px-12 pb-20 pt-6 text-tpl-on-accent">
        <div className="flex items-center justify-between">
          <span className="flex items-center gap-3 font-display text-xl font-bold">
            <span className="flex h-10 w-10 items-center justify-center rounded-md bg-tpl-on-accent text-sm text-tpl-accent">{brand.initials}</span>
            {brand.name}
          </span>
          <div className="flex gap-7 text-sm font-medium opacity-85"><span>About</span><span>Services</span><span>Clients</span><span>Contact</span></div>
        </div>
        <p className="mt-20 text-sm font-semibold uppercase tracking-[0.3em] opacity-75">{brand.work}</p>
        <h1 className="mt-4 max-w-3xl font-display text-6xl font-bold leading-[1.05]">{brand.name} helps your business grow with confidence.</h1>
        <div className="mt-9 flex gap-4">
          <span className="rounded-md bg-tpl-on-accent px-7 py-3.5 font-semibold text-tpl-accent">Get a free quote</span>
          <span className="rounded-md border border-tpl-on-accent/50 px-7 py-3.5 font-semibold">Our services</span>
        </div>
      </div>
      <div className="mx-12 -mt-10 grid grid-cols-4 rounded-2xl bg-tpl-paper p-7 shadow-xl">
        {[["12", "Years in business"], ["350+", "Projects delivered"], ["40", "Team members"], ["98%", "Happy clients"]].map(([n, l]) => (
          <div key={l} className="border-r border-tpl-line px-5 last:border-0"><p className="font-display text-4xl font-bold text-tpl-accent">{n}</p><p className="mt-1 text-sm text-tpl-muted">{l}</p></div>
        ))}
      </div>
      <div className="px-12 py-14">
        <h2 className="font-display text-3xl font-bold">What we do</h2>
        <div className="mt-7 grid grid-cols-3 gap-6">
          {["Consulting", "Project Delivery", "Support & Maintenance"].map((title, i) => (
            <div key={title} className="rounded-2xl bg-tpl-soft p-7">
              <p className="font-display text-sm font-bold text-tpl-accent">0{i + 1}</p>
              <p className="mt-3 text-xl font-bold">{title}</p>
              <p className="mt-2 text-sm text-tpl-muted">Clear plans, on-time work and a team you can call any time.</p>
            </div>
          ))}
        </div>
      </div>
      <div className="mx-12 mb-12 flex items-center justify-between rounded-2xl bg-tpl-dark p-9 text-tpl-on-dark">
        <div><p className="font-display text-2xl font-bold">Ready to start?</p><p className="mt-1 text-tpl-on-dark/70">Talk to {brand.name} today.</p></div>
        <span className="flex items-center gap-2 rounded-md bg-tpl-accent px-6 py-3 font-semibold text-tpl-on-accent"><Mail className="h-4 w-4" /> Contact us</span>
      </div>
      <Footer brand={brand} />
    </div>
  );
}

function Portfolio({ brand }: Props) {
  return (
    <div className="bg-tpl-dark text-tpl-on-dark">
      <div className="flex items-center justify-between px-12 py-7 text-sm">
        <span className="flex h-11 w-11 items-center justify-center rounded-full border border-tpl-on-dark/30 font-display font-bold">{brand.initials}</span>
        <div className="flex gap-8 text-tpl-on-dark/70"><span>Work</span><span>About</span><span>Contact</span></div>
        <span className="rounded-full bg-tpl-accent px-5 py-2 font-semibold text-tpl-on-accent">Hire me</span>
      </div>
      <div className="px-12 pb-14 pt-14">
        <p className="flex items-center gap-2 text-sm uppercase tracking-[0.35em] text-tpl-on-dark/60"><Briefcase className="h-4 w-4" /> {brand.work}</p>
        <h1 className="mt-5 font-display text-8xl font-bold leading-none tracking-tight">{brand.name}</h1>
        <p className="mt-7 max-w-xl text-xl text-tpl-on-dark/70">I make clean, useful work for people and businesses. Here are a few recent projects.</p>
      </div>
      <div className="grid grid-cols-3 gap-5 px-12">
        <div className="col-span-2 flex h-72 items-end rounded-3xl bg-tpl-accent p-7 text-tpl-on-accent"><div><p className="text-sm opacity-75">Project 01</p><p className="font-display text-3xl font-bold">Brand identity</p></div></div>
        <div className="flex h-72 items-end rounded-3xl bg-tpl-on-dark/10 p-7"><div><p className="text-sm text-tpl-on-dark/60">Project 02</p><p className="font-display text-2xl font-bold">Mobile app</p></div></div>
        <div className="flex h-56 items-end rounded-3xl bg-tpl-on-dark/10 p-7"><div><p className="text-sm text-tpl-on-dark/60">Project 03</p><p className="font-display text-2xl font-bold">Website</p></div></div>
        <div className="col-span-2 flex h-56 items-end rounded-3xl border border-tpl-accent p-7"><div><p className="text-sm text-tpl-on-dark/60">Project 04</p><p className="font-display text-3xl font-bold">Campaign design</p></div></div>
      </div>
      <div className="grid grid-cols-[1fr_auto] items-center gap-10 px-12 py-14">
        <p className="font-display text-4xl font-bold leading-tight">Have a project in mind? <span className="text-tpl-accent">Let’s talk.</span></p>
        <span className="flex items-center gap-2 rounded-full border border-tpl-on-dark/30 px-7 py-4 font-semibold"><Mail className="h-5 w-5" /> hello@example.com</span>
      </div>
      <Footer brand={brand} dark />
    </div>
  );
}

export const WEBSITE_DESIGNS: Record<string, ComponentType<Props>> = {
  shop: Shop, restaurant: Restaurant, salon: Salon, clinic: Clinic, company: Company, portfolio: Portfolio,
};
