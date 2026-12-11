import { Link } from 'react-router-dom';
import { Award, BookOpen, Building2, CheckCircle2, Compass, ShieldCheck, ArrowRight } from 'lucide-react';
import { useInstitutionsData } from '../../data/institutions';

export function AboutPage() {
  const { institutions } = useInstitutionsData();

  return (
    <div className="space-y-12">
      {/* Header Banner */}
      <section className="brand-grad text-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-12 sm:py-16 space-y-4">
          <div className="text-xs font-bold uppercase tracking-wider text-amber-300">About Our Group</div>
          <h1 className="text-3xl sm:text-4xl font-extrabold max-w-3xl leading-tight">
            New Indian Group of Institutions
          </h1>
          <p className="text-sm sm:text-base text-indigo-100 max-w-3xl leading-relaxed">
            A multi-disciplinary educational group in Jhunjhunu district (Dundlod, Nawalgarh, and Jhunjhunu) dedicated to
            skill-oriented higher education across Engineering Polytechnic, ITI Vocational Trades, Pharmacy, Allied &amp;
            Healthcare Sciences, and Special Teacher Training.
          </p>
        </div>
      </section>

      {/* Vision & Mission */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-3">
          <div className="inline-flex items-center gap-2 text-indigo-700 font-bold text-sm">
            <Compass className="w-5 h-5" />
            Our Vision
          </div>
          <p className="text-sm text-slate-600 leading-relaxed">
            To make practical, affordable, and ethically governed technical, medical-allied, pharmaceutical, and inclusive
            special education accessible to aspiring learners from Shekhawati and across India — empowering graduates for
            meaningful employment and entrepreneurship.
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-3">
          <div className="inline-flex items-center gap-2 text-amber-600 font-bold text-sm">
            <Award className="w-5 h-5" />
            Our Mission
          </div>
          <ul className="space-y-2 text-sm text-slate-600">
            <li className="flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              <span>Deliver hands-on laboratory, clinical, workshop, and classroom training across all 6 colleges.</span>
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              <span>Maintain transparent fee structures, clear payment &amp; refund policies, and verifiable digital receipts.</span>
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              <span>Support every student with structured academic guidance and digital self-service tracking.</span>
            </li>
          </ul>
        </div>
      </section>

      {/* Core Pillars */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 space-y-5">
        <div>
          <h2 className="text-2xl font-extrabold text-slate-900">Why Students &amp; Parents Trust Us</h2>
          <p className="text-sm text-slate-600 mt-1">Four educational pillars across our campus network</p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-2">
            <BookOpen className="w-6 h-6 text-indigo-700" />
            <h3 className="font-bold text-base text-slate-900">4 Specialized Academic Streams</h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              From Polytechnic &amp; ITI trades to D.Pharm, DMLT/DRT healthcare diplomas, and RCI-stream D.Ed SE / B.Ed SE
              educator preparation — students can pursue career-aligned credentials close to home.
            </p>
          </div>
          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-2">
            <ShieldCheck className="w-6 h-6 text-emerald-700" />
            <h3 className="font-bold text-base text-slate-900">Transparent Fee Accounting</h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              Each constituent college operates dedicated institutional settlement and receipt numbering (`NIPC`, `NITI`,
              `NIIP`, `LSRK`, `NIAH`, `NIST`) with full clarity on tuition, practical, and exam fee components.
            </p>
          </div>
          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-2">
            <Building2 className="w-6 h-6 text-amber-600" />
            <h3 className="font-bold text-base text-slate-900">Accessible Campuses</h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              Campuses located in Dundlod, Nawalgarh, and Jhunjhunu provide practical labs, workshops, libraries, and
              dedicated admissions &amp; student helpdesk counters.
            </p>
          </div>
        </div>
      </section>

      {/* All 6 Constituent Institutions */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-2xl font-extrabold text-slate-900">Our 6 Constituent Institutions</h2>
            <p className="text-sm text-slate-600">Click any institution to inspect courses, fee structures, and policies</p>
          </div>
          <Link to="/contact" className="text-xs font-bold text-indigo-700 hover:underline">
            Contact Central Admissions →
          </Link>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {institutions.map((inst) => (
            <Link
              key={inst.code}
              to={`/institutions/${inst.slug}`}
              className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm hover:border-indigo-300 transition flex items-start justify-between gap-4"
            >
              <div className="space-y-1.5">
                <div className="flex items-center gap-2">
                  <span className="px-2 py-0.5 rounded-md brand-grad text-white text-[11px] font-bold">{inst.code}</span>
                  <span className="text-xs text-slate-500">{inst.city}</span>
                </div>
                <h3 className="font-bold text-sm sm:text-base text-slate-900">{inst.name}</h3>
                <p className="text-xs text-slate-600">{inst.overview}</p>
              </div>
              <ArrowRight className="w-4 h-4 text-indigo-600 shrink-0 mt-1" />
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}
