import React, { useState } from 'react';
import {
  ArrowLeftRight,
  BookOpen,
  Calculator,
  CheckSquare,
  LayoutDashboard,
  Menu,
  RotateCcw,
  Settings,
  UserSearch,
  X,
} from 'lucide-react';
import { Modal } from './Modal';
import { getInitials, useApp } from '../context/AppContext';
import { KANTANA_LOGO_URL } from '../data/seedData';
import { PageId } from '../types';

const BrandLogo: React.FC<{ compact?: boolean }> = ({ compact = false }) => {
  const [imgError, setImgError] = useState(false);

  if (imgError) {
    return (
      <div
        className={`${
          compact ? 'h-8 w-8 text-xs' : 'h-11 w-11 text-sm'
        } rounded-sm bg-[#00468B] text-white font-bold flex items-center justify-center shrink-0 tracking-tight`}
        aria-label="Kantana Holdings Co., Ltd."
      >
        KTN
      </div>
    );
  }

  return (
    <img
      src={KANTANA_LOGO_URL}
      alt="Kantana Holdings Co.,Ltd."
      onError={() => setImgError(true)}
      className={`${
        compact ? 'h-8' : 'h-12'
      } w-auto object-contain rounded-sm bg-white shrink-0`}
    />
  );
};

export const AppShell: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const {
    lang,
    setLang,
    t,
    page,
    setPage,
    toast,
    userProfile,
    displayUserName,
    displayUserInitials,
    displayUserRole,
    hasCustomUserProfile,
    updateUserProfile,
    resetUserProfile,
  } = useApp();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const [draftName, setDraftName] = useState('');
  const [draftRole, setDraftRole] = useState('');

  const openProfileModal = () => {
    setDraftName(userProfile.name || displayUserName);
    setDraftRole(userProfile.role || displayUserRole);
    setProfileModalOpen(true);
  };

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    if (!draftName.trim()) return;
    updateUserProfile(draftName, draftRole);
    setProfileModalOpen(false);
  };

  const handleResetProfile = () => {
    resetUserProfile();
    setProfileModalOpen(false);
  };

  const navItems: { id: PageId; label: string; icon: React.ReactNode }[] = [
    {
      id: 'dashboard',
      label: t.navDashboard,
      icon: <LayoutDashboard className="w-5 h-5 shrink-0" aria-hidden="true" />,
    },
    {
      id: 'handbook',
      label: t.navHandbook,
      icon: <BookOpen className="w-5 h-5 shrink-0" aria-hidden="true" />,
    },
    {
      id: 'recruitment',
      label: t.navRecruitment,
      icon: <UserSearch className="w-5 h-5 shrink-0" aria-hidden="true" />,
    },
    {
      id: 'documents',
      label: t.navDocuments,
      icon: <CheckSquare className="w-5 h-5 shrink-0" aria-hidden="true" />,
    },
    {
      id: 'handover',
      label: t.navHandover,
      icon: <ArrowLeftRight className="w-5 h-5 shrink-0" aria-hidden="true" />,
    },
    {
      id: 'ot',
      label: t.navOt,
      icon: <Calculator className="w-5 h-5 shrink-0" aria-hidden="true" />,
    },
  ];

  const isNavActive = (id: PageId) => {
    if (id === 'documents' && page === 'library') return true;
    return page === id;
  };

  const handleNavigate = (id: PageId) => {
    setPage(id);
    setMobileOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-[#F7F9FC]">
      {/* Mobile Header */}
      <header className="lg:hidden flex items-center justify-between px-4 py-3 bg-white border-b border-[#C3CBD6] sticky top-0 z-30">
        <button
          type="button"
          onClick={() => handleNavigate('dashboard')}
          className="flex items-center gap-3 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#00468B]"
        >
          <BrandLogo compact />
          <span className="font-title font-semibold text-base text-[#161B22] whitespace-nowrap">
            {t.brandTitle}
          </span>
        </button>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={openProfileModal}
            aria-label={lang === 'th' ? 'ตั้งค่าชื่อผู้ใช้งาน' : 'User profile settings'}
            title={lang === 'th' ? 'ตั้งค่าชื่อผู้ใช้งาน' : 'User profile settings'}
            className="inline-flex items-center gap-1.5 px-2 py-1.5 rounded-lg bg-[#EFF3F8] hover:bg-[#DCE7F7] text-[#0E223D] transition-colors"
          >
            <span className="w-6 h-6 rounded-full bg-[#00468B] text-white flex items-center justify-center font-title font-semibold text-[11px] shrink-0">
              {displayUserInitials}
            </span>
            <Settings className="w-3.5 h-3.5 text-[#424B57]" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-label={lang === 'th' ? 'เปิดเมนูนำทาง' : 'Toggle navigation menu'}
            aria-expanded={mobileOpen}
            className="inline-flex items-center justify-center w-10 h-10 rounded text-[#161B22] hover:bg-[#E8EDF4] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#00468B]"
          >
            {mobileOpen ? (
              <X className="w-5 h-5" aria-hidden="true" />
            ) : (
              <Menu className="w-5 h-5" aria-hidden="true" />
            )}
          </button>
        </div>
      </header>

      {/* Mobile Backdrop */}
      {mobileOpen && (
        <div
          className="fixed inset-0 bg-[#161B22]/40 z-30 lg:hidden"
          onClick={() => setMobileOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Persistent Sidebar */}
      <aside
        aria-label={lang === 'th' ? 'แถบเมนูหลัก' : 'Main sidebar'}
        className={`${
          mobileOpen ? 'flex fixed inset-y-0 left-0 shadow-xl' : 'hidden'
        } lg:flex lg:flex-col lg:w-[260px] lg:shrink-0 lg:sticky lg:top-0 lg:h-screen bg-white border-r border-[#C3CBD6] justify-between z-40 w-[260px]`}
      >
        <div className="flex flex-col gap-6 p-5 overflow-y-auto">
          {/* Brand */}
          <div className="flex flex-col gap-3 px-1">
            <button
              type="button"
              onClick={() => handleNavigate('dashboard')}
              className="flex items-center gap-3 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#00468B] rounded"
            >
              <BrandLogo />
              <div className="min-w-0">
                <p className="font-title font-semibold text-sm text-[#161B22] truncate">
                  {t.brandTitle}
                </p>
                <p className="font-body text-xs text-[#424B57] truncate">
                  {t.brandSubtitle}
                </p>
              </div>
            </button>
            <div
              className="h-0.5 w-full rounded-full bg-gradient-to-r from-[#FCE300] via-[#00AEEF] to-[#EC008C]"
              aria-hidden="true"
            />
          </div>

          {/* Navigation */}
          <nav
            aria-label={lang === 'th' ? 'เมนูหลัก' : 'Main navigation'}
            className="flex flex-col gap-1.5"
          >
            {navItems.map((item) => {
              const active = isNavActive(item.id);
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleNavigate(item.id)}
                  aria-current={active ? 'page' : undefined}
                  className={`flex items-center gap-3 px-3 py-2.5 rounded text-left font-label text-sm font-medium transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#00468B] ${
                    active
                      ? 'bg-[#00468B] text-white'
                      : 'text-[#424B57] hover:bg-[#EFF3F8] hover:text-[#161B22]'
                  }`}
                >
                  {item.icon}
                  <span className="leading-snug">{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        {/* Bottom Language Switcher & User Card */}
        <div className="p-5 border-t border-[#C3CBD6] flex flex-col gap-3 bg-white">
          <div
            role="group"
            aria-label={lang === 'th' ? 'สลับภาษา' : 'Language switcher'}
            className="grid grid-cols-2 gap-1 p-1 rounded bg-[#EFF3F8] border border-[#C3CBD6]"
          >
            <button
              type="button"
              onClick={() => setLang('en')}
              className={`py-1.5 rounded font-label text-xs font-medium transition-colors ${
                lang === 'en'
                  ? 'bg-[#00468B] text-white'
                  : 'text-[#424B57] hover:text-[#161B22]'
              }`}
            >
              EN
            </button>
            <button
              type="button"
              onClick={() => setLang('th')}
              className={`py-1.5 rounded font-label text-xs font-medium transition-colors ${
                lang === 'th'
                  ? 'bg-[#00468B] text-white'
                  : 'text-[#424B57] hover:text-[#161B22]'
              }`}
            >
              ไทย
            </button>
          </div>

          <button
            type="button"
            onClick={openProfileModal}
            aria-label={lang === 'th' ? 'ตั้งค่าชื่อผู้ใช้งาน' : 'Change user name and settings'}
            title={lang === 'th' ? 'คลิกเพื่อเปลี่ยนชื่อผู้ใช้งาน' : 'Click to edit user name'}
            className="w-full flex items-center justify-between gap-2.5 p-3 rounded-lg bg-[#EFF3F8] hover:bg-[#DCE7F7]/75 border border-transparent hover:border-[#C3CBD6] text-left transition-colors group focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#00468B]"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-full bg-[#DCE7F7] text-[#0E223D] flex items-center justify-center font-title font-semibold text-xs shrink-0">
                {displayUserInitials}
              </div>
              <div className="min-w-0">
                <p className="font-title font-semibold text-sm text-[#161B22] truncate">
                  {displayUserName}
                </p>
                <p className="font-body text-xs text-[#424B57] truncate">
                  {displayUserRole}
                </p>
              </div>
            </div>
            <Settings
              className="w-4 h-4 text-[#424B57] group-hover:text-[#00468B] shrink-0 transition-colors"
              aria-hidden="true"
            />
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 min-w-0 p-4 md:p-6 lg:p-8">
        <div className="max-w-7xl mx-auto">{children}</div>
      </main>

      {/* User Profile Settings Modal */}
      <Modal
        open={profileModalOpen}
        onClose={() => setProfileModalOpen(false)}
        kicker={lang === 'th' ? 'ตั้งค่าระบบผู้ใช้' : 'Workspace Profile'}
        title={lang === 'th' ? 'ตั้งค่าชื่อผู้ใช้งาน' : 'User Profile Settings'}
        subtitle={
          lang === 'th'
            ? 'ชื่อนี้จะแสดงที่แถบเมนู หน้าต้อนรับ และผู้รับผิดชอบเริ่มต้นเมื่อสร้างงานใหม่'
            : 'Shown in the sidebar, welcome greeting, and default owner when creating tasks'
        }
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleSaveProfile}>
          <div className="px-6 py-5 flex flex-col gap-4">
            <div className="flex items-center gap-3 p-3.5 rounded-lg bg-[#EFF3F8] border border-[#C3CBD6]">
              <div className="w-11 h-11 rounded-full bg-[#00468B] text-white flex items-center justify-center font-title font-semibold text-sm shrink-0">
                {getInitials(draftName.trim() || displayUserName)}
              </div>
              <div className="min-w-0">
                <p className="font-title font-semibold text-sm text-[#161B22] truncate">
                  {draftName.trim() || displayUserName}
                </p>
                <p className="font-body text-xs text-[#424B57] truncate">
                  {draftRole.trim() || displayUserRole}
                </p>
              </div>
            </div>

            <div>
              <label
                htmlFor="profile-display-name"
                className="block font-label text-xs font-medium text-[#161B22] mb-1"
              >
                {lang === 'th' ? 'ชื่อผู้ใช้งาน *' : 'Display Name *'}
              </label>
              <input
                id="profile-display-name"
                type="text"
                required
                autoFocus
                value={draftName}
                onChange={(e) => setDraftName(e.target.value)}
                placeholder={lang === 'th' ? 'เช่น พิมพ์พลอย ส.' : 'e.g. Pimploy S.'}
                className="w-full px-3 py-2 rounded-lg border border-[#C3CBD6] bg-[#F7F9FC] text-sm text-[#161B22] focus:outline-none focus:ring-2 focus:ring-[#00468B]"
              />
            </div>

            <div>
              <label
                htmlFor="profile-display-role"
                className="block font-label text-xs font-medium text-[#161B22] mb-1"
              >
                {lang === 'th' ? 'ตำแหน่ง / บทบาท' : 'Role / Subtitle'}
              </label>
              <input
                id="profile-display-role"
                type="text"
                value={draftRole}
                onChange={(e) => setDraftRole(e.target.value)}
                placeholder={
                  lang === 'th'
                    ? 'เช่น นักศึกษาฝึกงาน HR · มีสิทธิ์เข้าถึง'
                    : 'e.g. HR Trainee · Authorized'
                }
                className="w-full px-3 py-2 rounded-lg border border-[#C3CBD6] bg-[#F7F9FC] text-sm text-[#161B22] focus:outline-none focus:ring-2 focus:ring-[#00468B]"
              />
            </div>
          </div>

          <footer className="flex flex-wrap items-center justify-between gap-3 px-6 py-4 bg-[#EFF3F8] border-t border-[#C3CBD6]">
            {hasCustomUserProfile ? (
              <button
                type="button"
                onClick={handleResetProfile}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-label font-medium text-[#424B57] hover:bg-[#E8EDF4] hover:text-[#161B22]"
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{lang === 'th' ? 'คืนค่าเริ่มต้น' : 'Reset Default'}</span>
              </button>
            ) : (
              <span />
            )}
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setProfileModalOpen(false)}
                className="px-4 py-2 rounded-lg bg-white border border-[#C3CBD6] font-label text-sm font-medium text-[#161B22] hover:bg-[#E8EDF4]"
              >
                {t.cancel}
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-[#00468B] text-white font-label text-sm font-medium hover:bg-[#00356B]"
              >
                {t.save}
              </button>
            </div>
          </footer>
        </form>
      </Modal>

      {/* Toast Notification */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-6 right-6 z-50 px-4 py-3 rounded bg-[#232933] text-[#F1F4F8] font-label text-sm font-medium shadow-lg border border-[#424B57]/40"
        >
          {toast}
        </div>
      )}
    </div>
  );
};
