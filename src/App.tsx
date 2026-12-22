/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useMemo } from 'react';
import { AppShell } from './components/AppShell';
import { LiveSharedPortalView } from './components/LiveSharedPortalView';
import { SharedPortalView } from './components/SharedPortalView';
import { AppProvider, useApp } from './context/AppContext';
import { CompanyHandbookPage } from './pages/CompanyHandbookPage';
import { DashboardPage } from './pages/DashboardPage';
import { DocumentChecklistPage } from './pages/DocumentChecklistPage';
import { DocumentLibraryPage } from './pages/DocumentLibraryPage';
import { OTCalculatorPage } from './pages/OTCalculatorPage';
import { RecruitmentStatusPage } from './pages/RecruitmentStatusPage';
import { TodoHandoverPage } from './pages/TodoHandoverPage';
import { parseLiveShareFromUrl, parseSharePortalFromUrl } from './utils/sharePortal';

const WorkspaceContent: React.FC = () => {
  const {
    page,
    lang,
    setLang,
    applicants,
    internshipPositions,
    previewPortalSnapshot,
    closePortalPreview,
  } = useApp();

  const liveShareTarget = useMemo(() => parseLiveShareFromUrl(), []);
  const urlPortalSnapshot = useMemo(() => parseSharePortalFromUrl(), []);

  if (liveShareTarget) {
    return (
      <LiveSharedPortalView
        target={liveShareTarget}
        lang={lang}
        onChangeLang={setLang}
      />
    );
  }

  if (previewPortalSnapshot) {
    return (
      <SharedPortalView
        snapshot={previewPortalSnapshot}
        lang={lang}
        onChangeLang={setLang}
        liveApplicants={applicants}
        livePositions={internshipPositions}
        isPreview
        onExitPreview={closePortalPreview}
      />
    );
  }

  if (urlPortalSnapshot) {
    return (
      <SharedPortalView
        snapshot={urlPortalSnapshot}
        lang={lang}
        onChangeLang={setLang}
        liveApplicants={applicants}
        livePositions={internshipPositions}
      />
    );
  }

  return (
    <AppShell>
      {page === 'dashboard' && <DashboardPage />}
      {page === 'handbook' && <CompanyHandbookPage />}
      {page === 'recruitment' && <RecruitmentStatusPage />}
      {page === 'documents' && <DocumentChecklistPage />}
      {page === 'library' && <DocumentLibraryPage />}
      {page === 'handover' && <TodoHandoverPage />}
      {page === 'ot' && <OTCalculatorPage />}
    </AppShell>
  );
};

export default function App() {
  return (
    <AppProvider>
      <WorkspaceContent />
    </AppProvider>
  );
}
