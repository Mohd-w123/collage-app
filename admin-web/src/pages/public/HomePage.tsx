import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Building2,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  Download,
  FileCheck2,
  GraduationCap,
  MapPin,
  ShieldCheck,
  Smartphone,
} from 'lucide-react';
import { getCourseAnnualTotal, useInstitutionsData } from '../../data/institutions';
import { InlineLoader } from '../../components/Loader';

interface HeroSlide {
  badge: string;
  title: string;
  description: string;
  primaryCta: { label: string; to: string };
  secondaryCta: { label: string; to: string };
  highlightTag: string;
  accentGradient: string;
}

const HERO_SLIDES: HeroSlide[] = [
  {
    badge: '6 Constituent Institutions · Shekhawati Region, Rajasthan',
    title: 'Empowering Technical, Pharmacy, Healthcare & Inclusive Education',
    description:
      'New Indian Group of Institutions brings together Polytechnic Engineering, ITI Trades, Pharmacy (D.Pharm), Allied Healthcare (DMLT/DRT), and Special Education (D.Ed SE & B.Ed SE) on one transparent campus network.',
    primaryCta: { label: 'Explore 6 Institutions', to: '/institutions/nipc' },
    secondaryCta: { label: 'Admission Enquiry', to: '/contact' },
    highlightTag: 'Admissions Open 2025-26 & 2026-27',
    accentGradient: 'from-blue-950 via-indigo-900 to-indigo-700',
  },
  {
    badge: 'NIPC Dundlod & NITI Nawalgarh · Engineering & Skill Trades',
    title: 'Industry-Ready Polytechnic Diploma & Vocational ITI Training',
    description:
      'Hands-on Electrical, Mechanical, Civil Engineering diplomas (Regular 1st Year, Lateral 2nd Year & WP) alongside Electrician, Fitter, Mechanic Diesel, and Electronics ITI trades.',
    primaryCta: { label: 'View Polytechnic Courses', to: '/institutions/nipc' },
    secondaryCta: { label: 'View ITI Trades', to: '/institutions/niti' },
    highlightTag: 'Practical Labs & Workshop Focus',
    accentGradient: 'from-slate-900 via-blue-900 to-indigo-800',
  },
  {
    badge: 'NIIP Dundlod & NIAH Jhunjhunu · Pharmacy & Healthcare',
    title: 'Career Programs in Pharmacy & Allied Medical Diagnostics',
    description:
      'Structured 2-Year Diploma in Pharmacy (D.Pharm) and clinical diagnostic programs in Medical Lab Technology (DMLT) & Radiation Technology (DRT) with transparent annual fee structures.',
    primaryCta: { label: 'Explore Pharmacy (D.Pharm)', to: '/institutions/niip' },
    secondaryCta: { label: 'Explore Healthcare (DMLT/DRT)', to: '/institutions/niah' },
    highlightTag: 'Clinical & Pharmaceutics Training',
    accentGradient: 'from-indigo-950 via-indigo-800 to-blue-800',
  },
  {
    badge: 'LSRK & NIST Jhunjhunu · Special Teacher Training',
    title: 'Inclusive Educator Programs in D.Ed SE & B.Ed SE (HI & IDD)',
    description:
      'Dedicated 2-year D.Ed Special Education and 4-year B.Ed Special Education programs preparing compassionate teachers with digital fee tracking and verified student portal access.',
    primaryCta: { label: 'View D.Ed SE (LSRK)', to: '/institutions/lsrk' },
    secondaryCta: { label: 'View B.Ed SE (NIST)', to: '/institutions/nist' },
    highlightTag: 'Digital Receipts & Fee Transparency',
    accentGradient: 'from-indigo-900 via-blue-950 to-slate-900',
  },
];

export function HomePage() {
  const { institutions, loading, isLiveSynced } = useInstitutionsData();
  const [activeSlide, setActiveSlide] = useState(0);
  const [paused, setPaused] = useState(false);

  const totalCourses = institutions.reduce((sum, item) => sum + item.courses.length, 0);

  useEffect(() => {
    if (paused) return;
    const timer = setInterval(() => {
      setActiveSlide((prev) => (prev + 1) % HERO_SLIDES.length);
    }, 5000);
    return () => clearInterval(timer);
  }, [paused]);

  const slide = HERO_SLIDES[activeSlide];

  return (
    <div>
      {/* Hero Slider Banner */}
      <section
        onMouseEnter={() => setPaused(true)}
        onMouseLeave={() => setPaused(false)}
        className={`relative bg-gradient-to-br ${slide.accentGradient} text-white transition-all duration-500`}
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-12 pb-16 md:py-18 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-7 space-y-5">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/15 border border-white/20 text-xs font-semibold text-amber-200">
              <span>{slide.badge}</span>
            </div>

            <h1 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold leading-tight tracking-tight min-h-[2.4em]">
              {slide.title}
            </h1>

            <p className="text-sm sm:text-base text-indigo-100 leading-relaxed max-w-2xl">
              {slide.description}
            </p>

            <div className="flex flex-wrap gap-3 pt-1">
              <Link
                to={slide.primaryCta.to}
                className="px-5 py-3 rounded-xl gold-grad text-white text-sm font-bold shadow-md hover:opacity-95 transition inline-flex items-center gap-2"
              >
                {slide.primaryCta.label}
                <ArrowRight className="w-4 h-4" />
              </Link>
              <Link
                to={slide.secondaryCta.to}
                className="px-5 py-3 rounded-xl bg-white text-indigo-900 text-sm font-bold shadow-sm hover:bg-indigo-50 transition"
              >
                {slide.secondaryCta.label}
              </Link>
              <Link
                to="/pay"
                className="px-5 py-3 rounded-xl border border-white/30 text-white text-sm font-semibold hover:bg-white/10 transition inline-flex items-center gap-1.5"
              >
                <CreditCard className="w-4 h-4 text-amber-300" />
                Fee Payment Form
              </Link>
              <a
                href="/downloads/new-indian-campus-student.apk?v=1.0.1"
                download="new-indian-campus-student.apk"
                className="px-5 py-3 rounded-xl emerald-grad text-white text-sm font-bold shadow-md hover:opacity-95 transition inline-flex items-center gap-1.5"
              >
                <Download className="w-4 h-4" />
                Download Student APK
              </a>
            </div>

            {/* Slider Controls */}
            <div className="flex items-center gap-4 pt-3">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  aria-label="Previous slide"
                  onClick={() => setActiveSlide((prev) => (prev - 1 + HERO_SLIDES.length) % HERO_SLIDES.length)}
                  className="p-2 rounded-xl bg-white/15 hover:bg-white/25 border border-white/20 transition"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  aria-label="Next slide"
                  onClick={() => setActiveSlide((prev) => (prev + 1) % HERO_SLIDES.length)}
                  className="p-2 rounded-xl bg-white/15 hover:bg-white/25 border border-white/20 transition"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
              <div className="flex items-center gap-2">
                {HERO_SLIDES.map((s, idx) => (
                  <button
                    key={s.badge}
                    type="button"
                    aria-label={`Go to slide ${idx + 1}`}
                    onClick={() => setActiveSlide(idx)}
                    className={`h-2 rounded-full transition-all ${
                      idx === activeSlide ? 'w-7 bg-amber-300' : 'w-2 bg-white/40 hover:bg-white/70'
                    }`}
                  />
                ))}
              </div>
              <span className="hidden sm:inline text-[11px] text-indigo-200 font-medium">
                {activeSlide + 1} / {HERO_SLIDES.length} · {slide.highlightTag}
              </span>
            </div>
          </div>

          <div className="lg:col-span-5">
            <div className="rounded-3xl bg-white/10 border border-white/20 backdrop-blur p-6 space-y-5 shadow-xl">
              <div className="flex items-center gap-4">
                <img
                  src="/logo.png"
                  alt="New Indian Group Emblem"
                  className="w-16 h-16 rounded-2xl bg-white p-1.5 object-contain shrink-0"
                />
                <div>
                  <div className="font-bold text-base">New Indian Group</div>
                  <div className="text-xs text-indigo-100">Official Information &amp; Policy Portal</div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="p-3.5 rounded-2xl bg-white/10 border border-white/15">
                  <div className="text-2xl font-extrabold text-amber-300">{institutions.length}</div>
                  <div className="text-indigo-100 mt-0.5">Specialized Institutions</div>
                </div>
                <div className="p-3.5 rounded-2xl bg-white/10 border border-white/15">
                  <div className="text-2xl font-extrabold text-amber-300">{totalCourses}+</div>
                  <div className="text-indigo-100 mt-0.5">Degree, Diploma &amp; ITI Programs</div>
                </div>
                <div className="p-3.5 rounded-2xl bg-white/10 border border-white/15">
                  <div className="text-lg font-bold text-white">100%</div>
                  <div className="text-indigo-100 mt-0.5">Official PDF Fee Receipts</div>
                </div>
                <div className="p-3.5 rounded-2xl bg-white/10 border border-white/15">
                  <div className="text-lg font-bold text-white">3 Cities</div>
                  <div className="text-indigo-100 mt-0.5">Dundlod · Nawalgarh · Jhunjhunu</div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Core Institutional Strengths */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 -mt-8 relative z-10">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-2">
            <div className="w-9 h-9 rounded-xl bg-indigo-50 text-indigo-700 flex items-center justify-center">
              <GraduationCap className="w-5 h-5" />
            </div>
            <h2 className="font-bold text-sm text-slate-900">Career-Focused Programs</h2>
            <p className="text-xs text-slate-600 leading-relaxed">
              Engineering Diploma, ITI Trades, Pharmacy, Allied Health, and Special Education courses under expert faculty.
            </p>
          </div>
          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-2">
            <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center">
              <CreditCard className="w-5 h-5" />
            </div>
            <h2 className="font-bold text-sm text-slate-900">Transparent Fee Structure</h2>
            <p className="text-xs text-slate-600 leading-relaxed">
              Separate institutional settlement accounts with clear payment &amp; refund policies and instant PDF receipts.
            </p>
          </div>
          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-2">
            <div className="w-9 h-9 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center">
              <FileCheck2 className="w-5 h-5" />
            </div>
            <h2 className="font-bold text-sm text-slate-900">Verified Document Process</h2>
            <p className="text-xs text-slate-600 leading-relaxed">
              Clear admission checklist per program with digital document verification &amp; status updates.
            </p>
          </div>
          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-2">
            <div className="w-9 h-9 rounded-xl bg-indigo-50 text-indigo-700 flex items-center justify-center">
              <Smartphone className="w-5 h-5" />
            </div>
            <h2 className="font-bold text-sm text-slate-900">Student Mobile Portal</h2>
            <p className="text-xs text-slate-600 leading-relaxed">
              Admitted students view live fee ledgers, upload documents, pay via UPI/gateway, and download receipts.
            </p>
          </div>
        </div>
      </section>

      {/* All 6 Institutions Directory */}
      <section id="institutions-grid" className="max-w-7xl mx-auto px-4 sm:px-6 pt-14 space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <div className="text-xs font-bold uppercase tracking-wider text-indigo-700">Constituent Campuses</div>
            <h2 className="text-2xl font-extrabold text-slate-900 mt-1">Our 6 Institutions</h2>
            <p className="text-sm text-slate-600 mt-1">
              Select any institution to inspect detailed Course Details and Fee Structure, or visit the Payment Policies
              menu for Payment, Refund, and Cancellation rules.
            </p>
          </div>
          <div className="text-xs">
            {loading && <InlineLoader label="Syncing live fees..." />}
            {!loading && isLiveSynced && (
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 font-semibold">
                <ShieldCheck className="w-3.5 h-3.5" />
                Live Fee Catalog Active
              </span>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {institutions.map((inst) => {
            const totals = inst.courses.map((c) => getCourseAnnualTotal(c)).filter((amt) => amt > 0);
            const minFee = totals.length ? Math.min(...totals) : null;

            return (
              <Link
                key={inst.code}
                to={`/institutions/${inst.slug}`}
                className="group bg-white rounded-2xl border border-slate-200 p-5 shadow-sm hover:shadow-md hover:border-indigo-300 transition flex flex-col justify-between gap-4"
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="px-2.5 py-1 rounded-lg brand-grad text-white text-xs font-bold">{inst.code}</span>
                    <span className="text-[11px] font-medium text-slate-500 inline-flex items-center gap-1">
                      <MapPin className="w-3.5 h-3.5 text-amber-600" />
                      {inst.city}
                    </span>
                  </div>

                  <div>
                    <div className="text-[11px] font-semibold uppercase tracking-wide text-indigo-700">
                      {inst.category}
                    </div>
                    <h3 className="text-base font-bold text-slate-900 group-hover:text-indigo-700 transition mt-0.5 leading-snug">
                      {inst.name}
                    </h3>
                  </div>

                  <p className="text-xs text-slate-600 leading-relaxed">{inst.tagline}</p>
                </div>

                <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
                  <div className="space-y-0.5">
                    <div className="text-slate-500">
                      <strong className="text-slate-800">{inst.courses.length}</strong>{' '}
                      {inst.courses.length === 1 ? 'Program' : 'Programs'}
                    </div>
                    {minFee !== null && (
                      <div className="text-emerald-700 font-semibold">
                        From ₹{minFee.toLocaleString('en-IN')}/yr
                      </div>
                    )}
                  </div>
                  <span className="inline-flex items-center gap-1 font-bold text-indigo-700 group-hover:translate-x-0.5 transition">
                    Courses &amp; Fees <ArrowRight className="w-3.5 h-3.5" />
                  </span>
                </div>
              </Link>
            );
          })}
        </div>
      </section>

      {/* Student Android App Download Section */}
      <section id="download-app" className="max-w-7xl mx-auto px-4 sm:px-6 pt-14">
        <div className="rounded-3xl brand-grad text-white p-6 sm:p-8 shadow-md grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
          <div className="lg:col-span-8 space-y-3">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/15 border border-white/20 text-xs font-semibold text-amber-200">
              <Smartphone className="w-3.5 h-3.5" />
              Official Android Student Portal
            </div>
            <h2 className="text-xl sm:text-2xl font-extrabold">
              Download the New Indian Campus Student App (.apk)
            </h2>
            <p className="text-xs sm:text-sm text-indigo-100 leading-relaxed max-w-2xl">
              Admitted students can install the official Android app directly to check live fee ledgers, upload
              verification documents, download PDF fee receipts, and track referral waivers.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1 text-[11px] text-indigo-100">
              <div className="p-2.5 rounded-xl bg-white/10 border border-white/15">
                <strong className="text-white block">1. Download APK</strong>
                Tap the download button to save the installer on Android.
              </div>
              <div className="p-2.5 rounded-xl bg-white/10 border border-white/15">
                <strong className="text-white block">2. Install App</strong>
                Open the APK file and allow install from browser when prompted.
              </div>
              <div className="p-2.5 rounded-xl bg-white/10 border border-white/15">
                <strong className="text-white block">3. Sign In</strong>
                Use your college Registration No / Email &amp; student password.
              </div>
            </div>
          </div>

          <div className="lg:col-span-4 flex flex-col items-start lg:items-end justify-center gap-2.5">
            <a
              href="/downloads/new-indian-campus-student.apk?v=1.0.1"
              download="new-indian-campus-student.apk"
              className="w-full sm:w-auto px-6 py-3.5 rounded-xl gold-grad text-white text-sm font-bold shadow-lg hover:opacity-95 transition inline-flex items-center justify-center gap-2"
            >
              <Download className="w-4 h-4" />
              Download Android APK
            </a>
            <span className="text-[11px] text-indigo-200">v1.0.1 · Android 7.0+ · Signed Release Build</span>
          </div>
        </div>
      </section>

      {/* CTA Banner */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 pt-14">
        <div className="rounded-3xl bg-white border border-slate-200 p-6 sm:p-8 shadow-sm flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
          <div className="space-y-2 max-w-2xl">
            <div className="inline-flex items-center gap-1.5 text-xs font-bold text-indigo-700">
              <Building2 className="w-4 h-4" />
              Admissions Open · Academic Session 2025-26 &amp; Upcoming Batches
            </div>
            <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900">
              Need counselling on courses, eligibility, or fee structure?
            </h2>
            <p className="text-xs sm:text-sm text-slate-600">
              Submit an online admission enquiry directly to the campus office or explore individual institutional pages for
              complete payment &amp; refund guidelines.
            </p>
          </div>
          <div className="flex flex-wrap gap-3 shrink-0">
            <Link
              to="/contact"
              className="px-5 py-3 rounded-xl brand-grad text-white text-xs sm:text-sm font-bold shadow-sm hover:opacity-95 transition"
            >
              Contact Admissions Office
            </Link>
            <Link
              to="/about"
              className="px-5 py-3 rounded-xl border border-slate-300 bg-slate-50 text-slate-800 text-xs sm:text-sm font-semibold hover:bg-slate-100 transition"
            >
              Learn More About Us
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
