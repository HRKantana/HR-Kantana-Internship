import React, { useEffect, useState } from 'react';
import { AlertCircle, Link2Off, Loader2 } from 'lucide-react';
import { SharedPortalView } from './SharedPortalView';
import { KANTANA_LOGO_URL } from '../data/seedData';
import { Lang, SharePortalSnapshot } from '../types';
import {
  subscribeApplicantLiveShare,
  subscribeSupervisorLiveShare,
} from '../utils/liveShareService';
import { LiveShareUrlTarget } from '../utils/sharePortal';

interface LiveSharedPortalViewProps {
  target: LiveShareUrlTarget;
  lang: Lang;
  onChangeLang: (lang: Lang) => void;
}

export const LiveSharedPortalView: React.FC<LiveSharedPortalViewProps> = ({
  target,
  lang,
  onChangeLang,
}) => {
  const [snapshot, setSnapshot] = useState<SharePortalSnapshot | null>(null);
  const [updatedAtIso, setUpdatedAtIso] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    setLoading(true);
    setErrorMsg(null);

    const onUpdate = (
      nextSnap: SharePortalSnapshot | null,
      nextUpdatedIso: string | null
    ) => {
      setSnapshot(nextSnap);
      setUpdatedAtIso(nextUpdatedIso);
      setLoading(false);
    };

    const onError = (err: Error) => {
      const msg = err.message || '';
      if (msg.toLowerCase().includes('quota exceeded')) {
        setErrorMsg(
          lang === 'th'
            ? 'โควต้าการอ่านฐานข้อมูลเต็มชั่วคราว กรุณาลองใหม่อีกครั้งในภายหลัง'
            : 'Database quota temporarily exceeded. Please try again later.'
        );
      } else {
        setErrorMsg(
          lang === 'th'
            ? 'ไม่สามารถโหลดข้อมูลเรียลไทม์ได้ในขณะนี้ กรุณาตรวจสอบการเชื่อมต่ออินเทอร์เน็ต'
            : 'Unable to load real-time status right now. Please check your connection.'
        );
      }
      setLoading(false);
    };

    const unsubscribe =
      target.kind === 'applicant'
        ? subscribeApplicantLiveShare(target.token, onUpdate, onError)
        : subscribeSupervisorLiveShare(target.token, onUpdate, onError);

    return () => {
      unsubscribe();
    };
  }, [lang, target.kind, target.token]);

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F7F9FC] flex flex-col items-center justify-center px-6 text-center gap-4">
        <img
          src={KANTANA_LOGO_URL}
          alt="Kantana Holdings Co.,Ltd."
          className="h-10 w-auto object-contain rounded-sm bg-white"
        />
        <div className="inline-flex items-center gap-2 text-sm font-label font-medium text-[#00468B]">
          <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
          <span>
            {lang === 'th'
              ? 'กำลังเชื่อมต่อข้อมูลสถานะล่าสุด...'
              : 'Connecting to live status...'}
          </span>
        </div>
      </div>
    );
  }

  if (errorMsg) {
    return (
      <div className="min-h-screen bg-[#F7F9FC] flex flex-col items-center justify-center px-6">
        <div className="max-w-md w-full bg-white border border-[#C3CBD6] rounded-xl p-6 text-center flex flex-col items-center gap-3">
          <AlertCircle className="w-8 h-8 text-[#BA1A1A]" aria-hidden="true" />
          <h1 className="font-title font-semibold text-base text-[#161B22]">
            {lang === 'th' ? 'เกิดข้อผิดพลาดในการเชื่อมต่อ' : 'Connection Error'}
          </h1>
          <p className="font-body text-sm text-[#424B57]">{errorMsg}</p>
        </div>
      </div>
    );
  }

  if (!snapshot) {
    return (
      <div className="min-h-screen bg-[#F7F9FC] flex flex-col items-center justify-center px-6">
        <div className="max-w-md w-full bg-white border border-[#C3CBD6] rounded-xl p-6 text-center flex flex-col items-center gap-3">
          <Link2Off className="w-8 h-8 text-[#424B57]" aria-hidden="true" />
          <h1 className="font-title font-semibold text-base text-[#161B22]">
            {lang === 'th'
              ? 'ไม่พบลิงก์นี้หรือลิงก์ถูกปิดใช้งานแล้ว'
              : 'Link Not Found or Deactivated'}
          </h1>
          <p className="font-body text-sm text-[#424B57]">
            {lang === 'th'
              ? 'หากต้องการติดตามสถานะการสมัครงาน กรุณาติดต่อฝ่ายทรัพยากรบุคคล (HR) Kantana Holdings'
              : 'Please contact Kantana Holdings HR for an updated status link.'}
          </p>
        </div>
      </div>
    );
  }

  return (
    <SharedPortalView
      snapshot={snapshot}
      lang={lang}
      onChangeLang={onChangeLang}
      isLive
      liveUpdatedAtIso={updatedAtIso}
    />
  );
};
