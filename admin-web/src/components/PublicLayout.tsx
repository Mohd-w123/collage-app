import React, { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { ChevronDown, Menu, X, MapPin, ShieldCheck, PhoneCall, Mail, Phone } from 'lucide-react';
import { TopProgressBar } from './Loader';
import { useInstitutionsData } from '../data/institutions';

export function PublicLayout({ children }: { children: React.ReactNode }) {
  const { institutions } = useInstitutionsData();
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [policiesDropdownOpen, setPoliciesDropdownOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [mobileInstitutionsOpen, setMobileInstitutionsOpen] = useState(true);
  const dropdownRef = useRef<HTMLDivElement | null>(null);
  const policiesDropdownRef = useRef<HTMLDivElement | null>(null);
  const location = useLocation();
  const navigate = useNavigate();

  // Close menus whenever route changes
  useEffect(() => {
    setDropdownOpen(false);
    setPoliciesDropdownOpen(false);
    setMobileMenuOpen(false);
  }, [location.pathname, location.search]);

  // Close dropdown on outside click or Escape key
  useEffect(() => {
    function handleMouseDown(e: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setDropdownOpen(false);
      }
      if (policiesDropdownRef.current && !policiesDropdownRef.current.contains(e.target as Node)) {
        setPoliciesDropdownOpen(false);
      }
    }
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        setDropdownOpen(false);
        setPoliciesDropdownOpen(false);
      }
    }
    document.addEventListener('mousedown', handleMouseDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleMouseDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  const navLinkClass = ({ isActive }: { isActive: boolean }) =>
    `px-2.5 xl:px-3 py-2 rounded-xl text-xs xl:text-sm font-medium whitespace-nowrap shrink-0 transition ${
      isActive ? 'bg-indigo-50 text-indigo-800 font-semibold' : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
    }`;

  const isInstitutionRoute = location.pathname.startsWith('/institutions/');
  const isPolicyRoute = ['/payment-policy', '/refund-policy', '/cancellation-policy'].includes(location.pathname);

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      <TopProgressBar />

      {/* Top Info Strip */}
      <div className="brand-grad text-white text-xs py-2 px-4">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-4">
            <span className="inline-flex items-center gap-1.5 text-indigo-100">
              <MapPin className="w-3.5 h-3.5 text-amber-300 shrink-0" />
              Dundlod · Nawalgarh · Jhunjhunu (Rajasthan)
            </span>
            <span className="hidden sm:inline-flex items-center gap-1.5 text-indigo-100">
              <Mail className="w-3.5 h-3.5 text-amber-300 shrink-0" />
              nipsnawalgarh@gmail.com
            </span>
            <span className="hidden md:inline-flex items-center gap-1.5 text-indigo-100">
              <Phone className="w-3.5 h-3.5 text-amber-300 shrink-0" />
              9982632828
            </span>
          </div>
          <Link
            to="/admin/login"
            className="inline-flex items-center gap-1.5 text-amber-200 hover:text-white font-semibold"
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            Admin Portal Login →
          </Link>
        </div>
      </div>

      {/* Main Sticky Header */}
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur border-b border-slate-200 shadow-xs">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          {/* Logo & Brand */}
          <Link to="/" className="flex items-center gap-2.5 min-w-0 shrink-0">
            <img
              src="/logo.png"
              alt="New Indian Group of Institutions"
              className="w-10 h-10 rounded-full border border-indigo-100 bg-white p-0.5 object-contain shrink-0"
            />
            <div className="min-w-0">
              <div className="font-bold text-sm text-slate-900 leading-tight whitespace-nowrap">
                New Indian Group of Institutions
              </div>
              <div className="text-[11px] text-slate-500 whitespace-nowrap">
                6 Constituent Campuses · Rajasthan
              </div>
            </div>
          </Link>

          {/* Desktop Navigation */}
          <nav className="hidden lg:flex items-center gap-0.5 xl:gap-1 shrink-0">
            <NavLink to="/" end className={navLinkClass}>
              Home
            </NavLink>
            <NavLink to="/about" className={navLinkClass}>
              About Us
            </NavLink>

            {/* Clickable 6 Institutions Dropdown */}
            <div className="relative" ref={dropdownRef}>
              <button
                type="button"
                aria-expanded={dropdownOpen}
                aria-haspopup="menu"
                onClick={() => {
                  setDropdownOpen((prev) => !prev);
                  setPoliciesDropdownOpen(false);
                }}
                className={`inline-flex items-center gap-1 px-2.5 xl:px-3 py-2 rounded-xl text-xs xl:text-sm font-medium whitespace-nowrap shrink-0 transition ${
                  isInstitutionRoute || dropdownOpen
                    ? 'bg-indigo-50 text-indigo-800 font-semibold'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                }`}
              >
                <span>Institutions</span>
                <ChevronDown
                  className={`w-3.5 h-3.5 shrink-0 transition-transform duration-150 ${dropdownOpen ? 'rotate-180' : ''}`}
                />
              </button>

              {dropdownOpen && (
                <div
                  role="menu"
                  className="absolute right-0 mt-2 w-96 rounded-2xl bg-white border border-slate-200 shadow-xl p-2 z-50 space-y-1"
                >
                  <div className="px-3 py-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    Select an Institution (All {institutions.length})
                  </div>
                  {institutions.map((inst) => (
                    <button
                      key={inst.code}
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setDropdownOpen(false);
                        navigate(`/institutions/${inst.slug}`);
                      }}
                      className={`w-full text-left px-3 py-2.5 rounded-xl transition flex items-start gap-3 ${
                        location.pathname.toLowerCase() === `/institutions/${inst.slug}`
                          ? 'bg-indigo-50 border border-indigo-100'
                          : 'hover:bg-slate-50'
                      }`}
                    >
                      <span className="px-2 py-0.5 rounded-lg brand-grad text-white text-[11px] font-bold shrink-0 mt-0.5">
                        {inst.code}
                      </span>
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-slate-900 leading-snug">{inst.name}</div>
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          {inst.city} · {inst.courses.length} {inst.courses.length === 1 ? 'Course' : 'Courses'}
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>

            <NavLink to="/contact" className={navLinkClass}>
              Contact Us
            </NavLink>

            {/* Policies Dropdown (Payment, Refund, Cancellation) */}
            <div className="relative" ref={policiesDropdownRef}>
              <button
                type="button"
                aria-expanded={policiesDropdownOpen}
                aria-haspopup="menu"
                onClick={() => {
                  setPoliciesDropdownOpen((prev) => !prev);
                  setDropdownOpen(false);
                }}
                className={`inline-flex items-center gap-1 px-2.5 xl:px-3 py-2 rounded-xl text-xs xl:text-sm font-medium whitespace-nowrap shrink-0 transition ${
                  isPolicyRoute || policiesDropdownOpen
                    ? 'bg-indigo-50 text-indigo-800 font-semibold'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                }`}
              >
                <span>Payment Policies</span>
                <ChevronDown
                  className={`w-3.5 h-3.5 shrink-0 transition-transform duration-150 ${policiesDropdownOpen ? 'rotate-180' : ''}`}
                />
              </button>

              {policiesDropdownOpen && (
                <div
                  role="menu"
                  className="absolute right-0 mt-2 w-72 rounded-2xl bg-white border border-slate-200 shadow-xl p-2 z-50 space-y-1 text-xs"
                >
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setPoliciesDropdownOpen(false);
                      navigate('/payment-policy');
                    }}
                    className="w-full text-left px-3 py-2.5 rounded-xl hover:bg-slate-50 transition"
                  >
                    <div className="font-bold text-slate-900">1. Payment Terms &amp; Conditions</div>
                    <div className="text-[11px] text-slate-500">Online payment terms &amp; conditions</div>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setPoliciesDropdownOpen(false);
                      navigate('/refund-policy');
                    }}
                    className="w-full text-left px-3 py-2.5 rounded-xl hover:bg-slate-50 transition"
                  >
                    <div className="font-bold text-slate-900">2. Refund Policy</div>
                    <div className="text-[11px] text-slate-500">Fee refund eligibility &amp; procedure</div>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setPoliciesDropdownOpen(false);
                      navigate('/cancellation-policy');
                    }}
                    className="w-full text-left px-3 py-2.5 rounded-xl hover:bg-slate-50 transition"
                  >
                    <div className="font-bold text-slate-900">3. Cancellation Policy</div>
                    <div className="text-[11px] text-slate-500">Admission / course cancellation rules</div>
                  </button>
                </div>
              )}
            </div>
          </nav>

          {/* Desktop Action CTA */}
          <div className="hidden lg:flex items-center gap-2 shrink-0">
            <Link
              to="/contact"
              className="px-3 py-2 rounded-xl border border-indigo-200 bg-indigo-50 text-indigo-800 text-xs font-semibold hover:bg-indigo-100 transition inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <PhoneCall className="w-3.5 h-3.5 shrink-0" />
              Admission Enquiry
            </Link>
            <Link
              to="/admin/login"
              className="px-3.5 py-2 rounded-xl brand-grad text-white text-xs font-semibold shadow-sm hover:opacity-95 transition whitespace-nowrap shrink-0"
            >
              Admin Panel
            </Link>
          </div>

          {/* Mobile Menu Toggle */}
          <button
            type="button"
            onClick={() => setMobileMenuOpen((p) => !p)}
            aria-label="Toggle navigation menu"
            className="lg:hidden p-2 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-100"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>

        {/* Mobile Drawer */}
        {mobileMenuOpen && (
          <div className="lg:hidden border-t border-slate-200 bg-white px-4 py-3 space-y-2">
            <NavLink to="/" end className={({ isActive }) => `block ${navLinkClass({ isActive })}`}>
              Home
            </NavLink>
            <NavLink to="/about" className={({ isActive }) => `block ${navLinkClass({ isActive })}`}>
              About Us
            </NavLink>

            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-2">
              <button
                type="button"
                onClick={() => setMobileInstitutionsOpen((p) => !p)}
                className="w-full flex items-center justify-between px-2 py-1.5 text-sm font-semibold text-slate-800"
              >
                <span>Institutions ({institutions.length})</span>
                <ChevronDown className={`w-4 h-4 transition-transform ${mobileInstitutionsOpen ? 'rotate-180' : ''}`} />
              </button>
              {mobileInstitutionsOpen && (
                <div className="mt-1.5 space-y-1">
                  {institutions.map((inst) => (
                    <Link
                      key={inst.code}
                      to={`/institutions/${inst.slug}`}
                      className="flex items-center gap-2.5 px-2.5 py-2 rounded-lg hover:bg-white text-xs"
                    >
                      <span className="px-1.5 py-0.5 rounded brand-grad text-white text-[10px] font-bold shrink-0">
                        {inst.code}
                      </span>
                      <span className="font-medium text-slate-800 truncate">{inst.name}</span>
                    </Link>
                  ))}
                </div>
              )}
            </div>

            <NavLink to="/contact" className={({ isActive }) => `block ${navLinkClass({ isActive })}`}>
              Contact Us
            </NavLink>

            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-2.5 space-y-1 text-xs">
              <div className="font-semibold text-slate-800 px-1 pb-1">Payment Policies</div>
              <Link to="/payment-policy" className="block px-2.5 py-1.5 rounded-lg hover:bg-white text-slate-700 font-medium">
                1. Payment Terms &amp; Conditions
              </Link>
              <Link to="/refund-policy" className="block px-2.5 py-1.5 rounded-lg hover:bg-white text-slate-700 font-medium">
                2. Refund Policy
              </Link>
              <Link to="/cancellation-policy" className="block px-2.5 py-1.5 rounded-lg hover:bg-white text-slate-700 font-medium">
                3. Cancellation Policy
              </Link>
            </div>

            <div className="pt-2 flex gap-2">
              <Link
                to="/admin/login"
                className="flex-1 text-center py-2.5 rounded-xl brand-grad text-white text-xs font-semibold"
              >
                Admin Panel Login
              </Link>
            </div>
          </div>
        )}
      </header>

      {/* Page Body */}
      <main className="flex-1">{children}</main>

      {/* Footer */}
      <footer className="bg-slate-900 text-slate-300 mt-14">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 grid grid-cols-1 md:grid-cols-12 gap-8 text-xs">
          <div className="md:col-span-4 space-y-3">
            <div className="flex items-center gap-3">
              <img
                src="/logo.png"
                alt="New Indian Group of Institutions"
                className="w-10 h-10 rounded-full bg-white p-0.5 object-contain"
              />
              <div>
                <div className="font-bold text-sm text-white">New Indian Group of Institutions</div>
                <div className="text-slate-400">Dundlod · Nawalgarh · Jhunjhunu</div>
              </div>
            </div>
            <p className="text-slate-400 leading-relaxed">
              Dedicated to practical technical, pharmaceutical, allied healthcare, and special teacher education across
              6 constituent campuses in Rajasthan.
            </p>
            <div className="text-slate-400">Email: nipsnawalgarh@gmail.com · Phone: 9982632828</div>
          </div>

          <div className="md:col-span-5 space-y-2.5">
            <div className="font-bold text-white uppercase tracking-wider text-[11px]">All 6 Institutions</div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
              {institutions.map((inst) => (
                <Link
                  key={inst.code}
                  to={`/institutions/${inst.slug}`}
                  className="text-slate-300 hover:text-amber-300 transition py-0.5 truncate"
                >
                  <span className="font-mono text-indigo-300 mr-1">{inst.code}</span> · {inst.shortName}
                </Link>
              ))}
            </div>
          </div>

          <div className="md:col-span-3 space-y-2.5">
            <div className="font-bold text-white uppercase tracking-wider text-[11px]">Payment Policies &amp; Links</div>
            <div className="flex flex-col gap-1.5">
              <Link to="/" className="hover:text-white transition">Home</Link>
              <Link to="/about" className="hover:text-white transition">About Us</Link>
              <Link to="/contact" className="hover:text-white transition">Contact &amp; Admission Enquiry</Link>
              <Link to="/payment-policy" className="hover:text-white transition">Payment Terms &amp; Conditions</Link>
              <Link to="/refund-policy" className="hover:text-white transition">Refund Policy</Link>
              <Link to="/cancellation-policy" className="hover:text-white transition">Cancellation Policy</Link>
              <Link to="/admin/login" className="text-amber-300 hover:text-amber-200 font-semibold transition pt-1">
                Staff &amp; Super Admin Portal →
              </Link>
            </div>
          </div>
        </div>
        <div className="border-t border-slate-800 py-4 px-4 text-center text-[11px] text-slate-500">
          © {new Date().getFullYear()} New Indian Group of Institutions. All rights reserved.
        </div>
      </footer>
    </div>
  );
}
