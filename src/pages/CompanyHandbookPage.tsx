import React from 'react';
import {
  ArrowUpRight,
  Badge,
  Check,
  Clock,
  ExternalLink,
  Headphones,
  Lock,
  ShieldCheck,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { KANTANA_HANDBOOK_URL } from '../data/seedData';

export const CompanyHandbookPage: React.FC = () => {
  const { lang, t, orientationDone, toggleOrientationStep, showToast } = useApp();

  const orientationSteps = [
    {
      num: 1,
      title: t.hbOrient1Title,
      desc: t.hbOrient1Desc,
    },
    {
      num: 2,
      title: t.hbOrient2Title,
      desc: t.hbOrient2Desc,
    },
    {
      num: 3,
      title: t.hbOrient3Title,
      desc: t.hbOrient3Desc,
    },
  ];

  const policies = [
    {
      icon: <Clock className="w-5 h-5 text-[#00468B] shrink-0" aria-hidden="true" />,
      title: t.hbPol1Title,
      desc: t.hbPol1Desc,
    },
    {
      icon: <Badge className="w-5 h-5 text-[#00468B] shrink-0" aria-hidden="true" />,
      title: t.hbPol2Title,
      desc: t.hbPol2Desc,
    },
    {
      icon: <Lock className="w-5 h-5 text-[#00468B] shrink-0" aria-hidden="true" />,
      title: t.hbPol3Title,
      desc: t.hbPol3Desc,
    },
    {
      icon: <Headphones className="w-5 h-5 text-[#00468B] shrink-0" aria-hidden="true" />,
      title: t.hbPol4Title,
      desc: t.hbPol4Desc,
    },
  ];

  return (
    <div className="flex flex-col gap-8">
      {/* Module Header */}
      <header className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-6 border-b border-[#C3CBD6]">
        <div className="flex flex-col gap-2 max-w-2xl">
          <p className="font-mono text-[13px] font-medium text-[#9E005D] uppercase tracking-wider">
            {t.hbKicker}
          </p>
          <h1 className="font-headline text-[28px] md:text-[36px] leading-[1.2] text-[#161B22]">
            {t.hbTitle}
          </h1>
          <p className="font-body text-base text-[#424B57] text-pretty">{t.hbSub}</p>
        </div>
        <div className="shrink-0">
          <a
            href={KANTANA_HANDBOOK_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-lg bg-[#00468B] text-white font-label text-sm font-medium hover:bg-[#00356B] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#00468B] transition-colors duration-150 whitespace-nowrap"
          >
            <ExternalLink className="w-4 h-4" aria-hidden="true" />
            <span>{t.hbCta}</span>
          </a>
        </div>
      </header>

      {/* Official Reference Banner */}
      <section
        aria-labelledby="official-portal-heading"
        className="bg-white border border-[#C3CBD6] rounded-xl p-6 flex flex-col md:flex-row items-start md:items-center justify-between gap-6"
      >
        <div className="flex items-start gap-4 max-w-2xl">
          <div className="w-11 h-11 rounded-lg bg-[#DCE7F7] text-[#0E223D] flex items-center justify-center shrink-0">
            <ShieldCheck className="w-6 h-6" aria-hidden="true" />
          </div>
          <div className="flex flex-col gap-1">
            <h2
              id="official-portal-heading"
              className="font-title font-semibold text-lg text-[#161B22]"
            >
              {t.hbPortalTitle}
            </h2>
            <p className="font-body text-sm text-[#424B57]">{t.hbPortalDesc}</p>
          </div>
        </div>
        <a
          href={KANTANA_HANDBOOK_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#EFF3F8] border border-[#C3CBD6] text-[#00468B] font-label text-sm font-medium hover:bg-[#E8EDF4] transition-colors duration-150 shrink-0 whitespace-nowrap"
        >
          <span>{t.hbPortalBtn}</span>
          <ArrowUpRight className="w-4 h-4" aria-hidden="true" />
        </a>
      </section>

      {/* Company Introduction & Trainee Orientation */}
      <section
        aria-labelledby="company-intro-heading"
        className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start"
      >
        <article className="lg:col-span-7 bg-white border border-[#C3CBD6] rounded-xl p-6 flex flex-col gap-4">
          <h2 id="company-intro-heading" className="font-headline text-[22px] text-[#161B22]">
            {t.hbAboutTitle}
          </h2>
          <p className="font-body text-sm text-[#424B57] leading-relaxed text-pretty">
            {t.hbAboutP1}
          </p>
          <p className="font-body text-sm text-[#424B57] leading-relaxed text-pretty">
            {t.hbAboutP2}
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-4 border-t border-[#C3CBD6]">
            <div className="flex flex-col gap-1">
              <span className="font-label text-xs font-medium text-[#424B57]">
                {t.hbHoursLabel}
              </span>
              <span className="font-title font-semibold text-sm text-[#161B22] tabular-nums">
                {t.hbHoursVal}
              </span>
            </div>
            <div className="flex flex-col gap-1">
              <span className="font-label text-xs font-medium text-[#424B57]">
                {t.hbLocationLabel}
              </span>
              <span className="font-title font-semibold text-sm text-[#161B22]">
                {t.hbLocationVal}
              </span>
            </div>
            <div className="flex flex-col gap-1">
              <span className="font-label text-xs font-medium text-[#424B57]">
                {t.hbHelpdeskLabel}
              </span>
              <span className="font-mono text-[13px] font-medium text-[#161B22]">
                hr-ops@kantana.co.th
              </span>
            </div>
          </div>
        </article>

        {/* Trainee Orientation Guide */}
        <article className="lg:col-span-5 bg-white border border-[#C3CBD6] rounded-xl p-6 flex flex-col gap-4">
          <header className="flex items-center justify-between gap-2">
            <h2 className="font-headline text-[22px] text-[#161B22]">{t.hbOrientTitle}</h2>
            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-[#FFE6F2] text-[#4D002B] font-label text-[11px] font-medium whitespace-nowrap">
              {t.hbOrientBadge}
            </span>
          </header>
          <ol className="flex flex-col gap-3">
            {orientationSteps.map((step) => {
              const checked = orientationDone.includes(step.num);
              return (
                <li key={step.num}>
                  <button
                    type="button"
                    onClick={() => {
                      toggleOrientationStep(step.num);
                      showToast(
                        checked
                          ? lang === 'th'
                            ? `ยกเลิกเครื่องหมายขั้นตอนที่ ${step.num}`
                            : `Unchecked orientation step ${step.num}`
                          : lang === 'th'
                          ? `บันทึกความคืบหน้าขั้นตอนที่ ${step.num} แล้ว`
                          : `Marked orientation step ${step.num} complete`
                      );
                    }}
                    className="w-full flex items-start gap-3 text-left rounded-lg p-1.5 -m-1.5 hover:bg-[#EFF3F8] transition-colors"
                  >
                    <span
                      className={`w-6 h-6 rounded-full flex items-center justify-center font-mono text-xs font-medium shrink-0 mt-0.5 transition-colors ${
                        checked
                          ? 'bg-[#DCFCE7] text-[#14532D]'
                          : 'bg-[#00468B] text-white'
                      }`}
                    >
                      {checked ? <Check className="w-3.5 h-3.5" aria-hidden="true" /> : step.num}
                    </span>
                    <div>
                      <p
                        className={`font-title font-semibold text-sm text-[#161B22] ${
                          checked ? 'line-through opacity-70' : ''
                        }`}
                      >
                        {step.title}
                      </p>
                      <p className="font-body text-xs text-[#424B57] mt-0.5">{step.desc}</p>
                    </div>
                  </button>
                </li>
              );
            })}
          </ol>
        </article>
      </section>

      {/* Core Policies & Employee Guidelines */}
      <section aria-labelledby="policies-heading" className="flex flex-col gap-4">
        <h2 id="policies-heading" className="font-headline text-[22px] text-[#161B22]">
          {t.hbPoliciesTitle}
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-stretch">
          {policies.map((pol) => (
            <article
              key={pol.title}
              className="h-full bg-white border border-[#C3CBD6] rounded-xl p-6 flex flex-col gap-2"
            >
              <div className="flex items-center gap-3">
                {pol.icon}
                <h3 className="font-title font-semibold text-base text-[#161B22]">
                  {pol.title}
                </h3>
              </div>
              <p className="font-body text-sm text-[#424B57] leading-relaxed">{pol.desc}</p>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
};
