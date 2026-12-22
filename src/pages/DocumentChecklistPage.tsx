import React, { useMemo, useState } from 'react';
import {
  CheckSquare,
  Download,
  Eye,
  FolderOpen,
  FolderPlus,
  Plus,
  Trash2,
  Upload,
} from 'lucide-react';
import { Modal } from '../components/Modal';
import { useApp } from '../context/AppContext';
import { CATEGORY_TH_MAP } from '../data/seedData';
import { pickLocalized } from '../i18n';
import { ChecklistItem, ReferenceDocument, WorkflowKey } from '../types';

type DocTab = 'checklist' | 'references' | 'workflow';

export const DocumentChecklistPage: React.FC = () => {
  const {
    lang,
    t,
    setPage,
    displayUserName,
    categories,
    setCategories,
    checklistItems,
    setChecklistItems,
    references,
    setReferences,
    workflows,
    setWorkflows,
    showToast,
    downloadSampleFile,
  } = useApp();

  const [activeTab, setActiveTab] = useState<DocTab>('checklist');
  const [activeCategory, setActiveCategory] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'INCOMPLETE' | 'COMPLETED'>('ALL');
  const [selectedWorkflow, setSelectedWorkflow] = useState<WorkflowKey>('criminal');

  // Checklist item modal
  const [clModalOpen, setClModalOpen] = useState(false);
  const [editingClId, setEditingClId] = useState<number | null>(null);
  const [clName, setClName] = useState('');
  const [clCategory, setClCategory] = useState(categories[0] || '');
  const [clOwner, setClOwner] = useState('');
  const [clDesc, setClDesc] = useState('');
  const [clRequired, setClRequired] = useState('');
  const [clInstructions, setClInstructions] = useState('');
  const [clRef, setClRef] = useState('');
  const [clNotes, setClNotes] = useState('');

  // New Category modal
  const [catModalOpen, setCatModalOpen] = useState(false);
  const [newCatName, setNewCatName] = useState('');

  // Preview Reference modal
  const [previewRef, setPreviewRef] = useState<ReferenceDocument | null>(null);

  // Attach Reference modal
  const [refModalOpen, setRefModalOpen] = useState(false);
  const [refName, setRefName] = useState('');
  const [refPurpose, setRefPurpose] = useState('');
  const [refFile, setRefFile] = useState('');
  const [refGuide, setRefGuide] = useState('');
  const [refNotes, setRefNotes] = useState('');

  // Workflow step modal
  const [wfModalOpen, setWfModalOpen] = useState(false);
  const [wfStepTitle, setWfStepTitle] = useState('');
  const [wfStepDesc, setWfStepDesc] = useState('');

  const getCategoryLabel = (cat: string) => {
    if (lang === 'th') return CATEGORY_TH_MAP[cat] || cat;
    return cat;
  };

  const progress = useMemo(() => {
    const total = checklistItems.length;
    const done = checklistItems.filter((i) => i.status === 'Completed').length;
    const pct = total ? Math.round((done / total) * 100) : 0;
    return { total, done, pct };
  }, [checklistItems]);

  const filteredChecklist = useMemo(() => {
    return checklistItems.filter((i) => {
      const matchCat = activeCategory === 'ALL' || i.category === activeCategory;
      const matchStat =
        statusFilter === 'ALL' ||
        (statusFilter === 'COMPLETED' ? i.status === 'Completed' : i.status !== 'Completed');
      return matchCat && matchStat;
    });
  }, [activeCategory, checklistItems, statusFilter]);

  const toggleChecklistStatus = (item: ChecklistItem) => {
    const nextStatus = item.status === 'Completed' ? 'Pending' : 'Completed';
    setChecklistItems((prev) =>
      prev.map((x) => (x.id === item.id ? { ...x, status: nextStatus } : x))
    );
    const label =
      nextStatus === 'Completed'
        ? lang === 'th'
          ? 'เสร็จสิ้น'
          : 'Completed'
        : lang === 'th'
        ? 'รอดำเนินการ'
        : 'Pending';
    showToast(
      lang === 'th'
        ? `อัปเดตสถานะ "${pickLocalized(lang, item.name, item.nameTh)}" เป็น ${label}`
        : `Marked "${item.name}" as ${label}.`
    );
  };

  const openChecklistModal = (item?: ChecklistItem) => {
    if (item) {
      setEditingClId(item.id);
      setClName(pickLocalized(lang, item.name, item.nameTh));
      setClCategory(item.category);
      setClOwner(pickLocalized(lang, item.owner, item.ownerTh));
      setClDesc(pickLocalized(lang, item.desc, item.descTh));
      setClRequired(pickLocalized(lang, item.required, item.requiredTh));
      setClInstructions(pickLocalized(lang, item.instructions, item.instructionsTh, ''));
      setClRef(item.ref);
      setClNotes(pickLocalized(lang, item.notes, item.notesTh, ''));
    } else {
      setEditingClId(null);
      setClName('');
      setClCategory(activeCategory !== 'ALL' ? activeCategory : categories[0] || '');
      setClOwner(displayUserName);
      setClDesc('');
      setClRequired('');
      setClInstructions('');
      setClRef('');
      setClNotes('');
    }
    setClModalOpen(true);
  };

  const handleSaveChecklist = (e: React.FormEvent) => {
    e.preventDefault();
    const today = new Date().toISOString().slice(0, 10);
    if (editingClId !== null) {
      setChecklistItems((prev) =>
        prev.map((x) => {
          if (x.id !== editingClId) return x;
          return {
            ...x,
            category: clCategory,
            name: lang === 'en' ? clName.trim() : x.name || clName.trim(),
            nameTh: lang === 'th' ? clName.trim() : x.nameTh || clName.trim(),
            owner: lang === 'en' ? clOwner.trim() : x.owner || clOwner.trim(),
            ownerTh: lang === 'th' ? clOwner.trim() : x.ownerTh || clOwner.trim(),
            desc: lang === 'en' ? clDesc.trim() : x.desc || clDesc.trim(),
            descTh: lang === 'th' ? clDesc.trim() : x.descTh || clDesc.trim(),
            required: lang === 'en' ? clRequired.trim() : x.required || clRequired.trim(),
            requiredTh: lang === 'th' ? clRequired.trim() : x.requiredTh || clRequired.trim(),
            instructions:
              lang === 'en'
                ? clInstructions.trim()
                : x.instructions || clInstructions.trim(),
            instructionsTh:
              lang === 'th'
                ? clInstructions.trim()
                : x.instructionsTh || clInstructions.trim(),
            ref: clRef.trim(),
            notes: lang === 'en' ? clNotes.trim() : x.notes || clNotes.trim(),
            notesTh: lang === 'th' ? clNotes.trim() : x.notesTh || clNotes.trim(),
            updatedAt: today,
          };
        })
      );
      showToast(lang === 'th' ? 'อัปเดตรายการเช็กลิสต์แล้ว' : 'Checklist item updated.');
    } else {
      const nextId = checklistItems.length
        ? Math.max(...checklistItems.map((x) => x.id)) + 1
        : 1;
      const newItem: ChecklistItem = {
        id: nextId,
        category: clCategory,
        name: clName.trim(),
        nameTh: clName.trim(),
        owner: clOwner.trim(),
        ownerTh: clOwner.trim(),
        desc: clDesc.trim(),
        descTh: clDesc.trim(),
        required: clRequired.trim(),
        requiredTh: clRequired.trim(),
        instructions: clInstructions.trim(),
        instructionsTh: clInstructions.trim(),
        ref: clRef.trim(),
        notes: clNotes.trim(),
        notesTh: clNotes.trim(),
        status: 'Pending',
        updatedAt: today,
      };
      setChecklistItems((prev) => [newItem, ...prev]);
      showToast(lang === 'th' ? 'เพิ่มรายการเช็กลิสต์แล้ว' : 'Checklist item added.');
    }
    setClModalOpen(false);
  };

  const handleDeleteChecklist = (item: ChecklistItem) => {
    setChecklistItems((prev) => prev.filter((x) => x.id !== item.id));
    showToast(
      lang === 'th'
        ? `ลบรายการ "${pickLocalized(lang, item.name, item.nameTh)}" แล้ว`
        : `Deleted "${item.name}".`
    );
  };

  const handleAddCategory = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newCatName.trim();
    if (!trimmed) return;
    if (!categories.includes(trimmed)) {
      setCategories((prev) => [...prev, trimmed]);
    }
    setActiveCategory(trimmed);
    setNewCatName('');
    setCatModalOpen(false);
    showToast(lang === 'th' ? 'เพิ่มหมวดหมู่ใหม่แล้ว' : 'Category added.');
  };

  const handleSaveReference = (e: React.FormEvent) => {
    e.preventDefault();
    const nextId = references.length ? Math.max(...references.map((r) => r.id)) + 1 : 1;
    const fileVal = refFile.trim();
    const format: '.pdf' | '.docx' | '.xlsx' = fileVal.endsWith('.docx')
      ? '.docx'
      : fileVal.endsWith('.xlsx')
      ? '.xlsx'
      : '.pdf';
    const newRef: ReferenceDocument = {
      id: nextId,
      code: `HR-REF-0${nextId}`,
      name: refName.trim(),
      nameTh: refName.trim(),
      category: categories[0] || 'Internal HR Administration',
      categoryTh: getCategoryLabel(categories[0] || 'Internal HR Administration'),
      purpose: refPurpose.trim(),
      purposeTh: refPurpose.trim(),
      owner: displayUserName,
      ownerTh: displayUserName,
      file: fileVal,
      format,
      guidelines: refGuide.trim(),
      guidelinesTh: refGuide.trim(),
      notes: refNotes.trim(),
      notesTh: refNotes.trim(),
      updated: '11 Dec 2026',
      updatedTh: '11 ธ.ค. 2569',
      status: 'Active',
    };
    setReferences((prev) => [newRef, ...prev]);
    setRefName('');
    setRefPurpose('');
    setRefFile('');
    setRefGuide('');
    setRefNotes('');
    setRefModalOpen(false);
    showToast(lang === 'th' ? 'แนบเอกสารอ้างอิงเรียบร้อยแล้ว' : 'Reference document attached.');
  };

  const toggleWorkflowStep = (key: WorkflowKey, stepId: number) => {
    setWorkflows((prev) => ({
      ...prev,
      [key]: prev[key].map((step) =>
        step.id === stepId ? { ...step, done: !step.done } : step
      ),
    }));
  };

  const handleSaveWorkflowStep = (e: React.FormEvent) => {
    e.preventDefault();
    const currentSteps = workflows[selectedWorkflow] || [];
    const nextId = currentSteps.length
      ? Math.max(...currentSteps.map((s) => s.id)) + 1
      : 1;
    setWorkflows((prev) => ({
      ...prev,
      [selectedWorkflow]: [
        ...prev[selectedWorkflow],
        {
          id: nextId,
          title: wfStepTitle.trim(),
          titleTh: wfStepTitle.trim(),
          desc: wfStepDesc.trim(),
          descTh: wfStepDesc.trim(),
          done: false,
        },
      ],
    }));
    setWfStepTitle('');
    setWfStepDesc('');
    setWfModalOpen(false);
    showToast(lang === 'th' ? 'เพิ่มขั้นตอน Workflow แล้ว' : 'Workflow step added.');
  };

  const handleDownloadSample = (refDoc: ReferenceDocument) => {
    const content = [
      'KANTANA HOLDINGS CO., LTD. — AUTHORIZED HR REFERENCE',
      `Code: ${refDoc.code}`,
      `Document: ${pickLocalized(lang, refDoc.name, refDoc.nameTh)}`,
      `Category: ${pickLocalized(lang, refDoc.category, refDoc.categoryTh)}`,
      `Purpose: ${pickLocalized(lang, refDoc.purpose, refDoc.purposeTh)}`,
      `Guidelines: ${pickLocalized(lang, refDoc.guidelines, refDoc.guidelinesTh)}`,
      `Notes: ${pickLocalized(lang, refDoc.notes, refDoc.notesTh)}`,
      `Last Updated: ${pickLocalized(lang, refDoc.updated, refDoc.updatedTh)}`,
    ].join('\n');
    downloadSampleFile(refDoc.file, content);
  };

  return (
    <div className="flex flex-col gap-6">
      {/* Header */}
      <header className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-5 border-b border-[#C3CBD6]">
        <div className="flex flex-col gap-2">
          <p className="font-mono text-[13px] font-medium text-[#9E005D] uppercase tracking-wider">
            {t.docKicker}
          </p>
          <h1 className="font-headline text-[28px] md:text-[36px] leading-[1.2] text-[#161B22]">
            {t.docTitle}
          </h1>
          <p className="font-body text-sm text-[#424B57]">{t.docSub}</p>
        </div>
        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => openChecklistModal()}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#00468B] text-white font-label text-sm font-medium hover:bg-[#00356B] transition-colors duration-150 whitespace-nowrap"
          >
            <CheckSquare className="w-4 h-4" aria-hidden="true" />
            <span>{t.docAddBtn}</span>
          </button>
        </div>
      </header>

      {/* Sub-navigation Tabs */}
      <div
        role="tablist"
        aria-label={lang === 'th' ? 'ส่วนงานเอกสาร' : 'Document module sections'}
        className="flex flex-wrap items-center gap-2 border-b border-[#C3CBD6] pb-3"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'checklist'}
          onClick={() => setActiveTab('checklist')}
          className={`px-4 py-2 rounded-lg font-label text-sm font-medium transition-colors whitespace-nowrap ${
            activeTab === 'checklist'
              ? 'bg-[#00468B] text-white'
              : 'bg-[#EFF3F8] text-[#424B57] hover:text-[#161B22]'
          }`}
        >
          {t.docTabChecklist}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'references'}
          onClick={() => setActiveTab('references')}
          className={`px-4 py-2 rounded-lg font-label text-sm font-medium transition-colors whitespace-nowrap ${
            activeTab === 'references'
              ? 'bg-[#00468B] text-white'
              : 'bg-[#EFF3F8] text-[#424B57] hover:text-[#161B22]'
          }`}
        >
          {t.docTabReferences}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'workflow'}
          onClick={() => setActiveTab('workflow')}
          className={`px-4 py-2 rounded-lg font-label text-sm font-medium transition-colors whitespace-nowrap ${
            activeTab === 'workflow'
              ? 'bg-[#00468B] text-white'
              : 'bg-[#EFF3F8] text-[#424B57] hover:text-[#161B22]'
          }`}
        >
          {t.docTabWorkflow}
        </button>
      </div>

      {/* TAB 1: Document Checklist */}
      {activeTab === 'checklist' && (
        <section role="tabpanel" className="flex flex-col gap-6">
          {/* Overall Progress Card */}
          <div className="bg-white border border-[#C3CBD6] rounded-xl p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex flex-col gap-1 flex-1">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-title font-semibold text-base text-[#161B22]">
                  {t.docProgressTitle}
                </h2>
                <span className="font-mono text-[13px] font-medium text-[#00468B] tabular-nums">
                  {lang === 'th'
                    ? `${progress.done} / ${progress.total} เสร็จสิ้น (${progress.pct}%)`
                    : `${progress.done} / ${progress.total} Completed (${progress.pct}%)`}
                </span>
              </div>
              <div className="w-full h-2.5 rounded-full bg-[#E8EDF4] overflow-hidden mt-1">
                <div
                  className="h-full bg-[#00468B] rounded-full transition-all duration-300"
                  style={{ width: `${progress.pct}%` }}
                />
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <select
                value={statusFilter}
                onChange={(e) =>
                  setStatusFilter(e.target.value as 'ALL' | 'INCOMPLETE' | 'COMPLETED')
                }
                aria-label={lang === 'th' ? 'กรองตามสถานะ' : 'Filter checklist by completion'}
                className="px-3 py-2 rounded-lg border border-[#C3CBD6] bg-[#F7F9FC] text-sm text-[#161B22]"
              >
                <option value="ALL">{t.docAllItems}</option>
                <option value="INCOMPLETE">{t.docIncompleteOnly}</option>
                <option value="COMPLETED">{t.docCompletedOnly}</option>
              </select>
            </div>
          </div>

          {/* Category Filter Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setActiveCategory('ALL')}
                className={`px-3 py-1.5 rounded-full font-label text-xs font-medium transition-colors whitespace-nowrap ${
                  activeCategory === 'ALL'
                    ? 'bg-[#00468B] text-white'
                    : 'bg-white border border-[#C3CBD6] text-[#424B57] hover:text-[#161B22]'
                }`}
              >
                {t.docAllCats}
              </button>
              {categories.map((c) => {
                const active = activeCategory === c;
                return (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setActiveCategory(c)}
                    className={`px-3 py-1.5 rounded-full font-label text-xs font-medium transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-[#00468B] text-white'
                        : 'bg-white border border-[#C3CBD6] text-[#424B57] hover:text-[#161B22]'
                    }`}
                  >
                    {getCategoryLabel(c)}
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              onClick={() => setCatModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#C3CBD6] bg-white text-[#00468B] font-label text-xs font-medium hover:bg-[#EFF3F8] whitespace-nowrap"
            >
              <FolderPlus className="w-4 h-4" aria-hidden="true" />
              <span>{t.docNewCat}</span>
            </button>
          </div>

          {/* Checklist Items */}
          <div className="grid grid-cols-1 gap-4">
            {filteredChecklist.length === 0 ? (
              <div className="bg-white border border-[#C3CBD6] rounded-xl py-10 px-6 text-center">
                <p className="font-body text-sm text-[#424B57]">
                  {lang === 'th'
                    ? 'ไม่มีรายการเช็กลิสต์ที่ตรงกับตัวกรองนี้'
                    : 'No checklist items match this filter.'}
                </p>
              </div>
            ) : (
              filteredChecklist.map((item) => {
                const isDone = item.status === 'Completed';
                const itemName = pickLocalized(lang, item.name, item.nameTh);
                return (
                  <article
                    key={item.id}
                    className="bg-white border border-[#C3CBD6] rounded-xl p-5 flex flex-col gap-3"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                      <div className="flex items-start gap-3">
                        <input
                          type="checkbox"
                          checked={isDone}
                          onChange={() => toggleChecklistStatus(item)}
                          aria-label={`Mark ${itemName} complete`}
                          className="mt-1 w-5 h-5 rounded border-[#C3CBD6] text-[#00468B] focus:ring-[#00468B] cursor-pointer"
                        />
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <h3
                              className={`font-title font-semibold text-base text-[#161B22] ${
                                isDone ? 'line-through opacity-70' : ''
                              }`}
                            >
                              {itemName}
                            </h3>
                            <span
                              className={`px-2.5 py-0.5 rounded-full font-label text-[11px] font-medium whitespace-nowrap ${
                                isDone
                                  ? 'bg-[#DCFCE7] text-[#14532D]'
                                  : 'bg-[#FEF3C7] text-[#78350F]'
                              }`}
                            >
                              {isDone
                                ? lang === 'th'
                                  ? 'เสร็จสิ้น'
                                  : 'Completed'
                                : lang === 'th'
                                ? 'รอดำเนินการ'
                                : 'Pending'}
                            </span>
                          </div>
                          <p className="font-body text-xs text-[#424B57] mt-0.5">
                            {getCategoryLabel(item.category)} · {t.docResponsible}:{' '}
                            <strong className="text-[#161B22]">
                              {pickLocalized(lang, item.owner, item.ownerTh)}
                            </strong>
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => openChecklistModal(item)}
                          className="px-3 py-1.5 rounded-lg border border-[#C3CBD6] font-label text-xs font-medium text-[#00468B] hover:bg-[#EFF3F8]"
                        >
                          {t.edit}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteChecklist(item)}
                          aria-label={`${t.delete} ${itemName}`}
                          className="inline-flex items-center justify-center w-8 h-8 rounded-lg border border-[#C3CBD6] text-[#BA1A1A] hover:bg-[#FFDAD6]"
                        >
                          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    </div>

                    <p className="font-body text-sm text-[#424B57]">
                      {pickLocalized(lang, item.desc, item.descTh)}
                    </p>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-3 border-t border-[#C3CBD6] text-xs">
                      <div>
                        <span className="font-label font-medium text-[#161B22] block mb-0.5">
                          {t.docRequired}
                        </span>
                        <span className="text-[#424B57]">
                          {pickLocalized(lang, item.required, item.requiredTh)}
                        </span>
                      </div>
                      <div>
                        <span className="font-label font-medium text-[#161B22] block mb-0.5">
                          {t.docInstructions}
                        </span>
                        <span className="text-[#424B57]">
                          {pickLocalized(lang, item.instructions, item.instructionsTh, '—')}
                        </span>
                      </div>
                      <div>
                        <span className="font-label font-medium text-[#161B22] block mb-0.5">
                          {t.docRefNotes}
                        </span>
                        <span className="font-mono text-[11px] text-[#00468B]">
                          {item.ref || '—'}
                        </span>
                        <span className="text-[#424B57] block">
                          {pickLocalized(lang, item.notes, item.notesTh, '')}
                        </span>
                      </div>
                    </div>
                  </article>
                );
              })
            )}
          </div>
        </section>
      )}

      {/* TAB 2: Document Examples & References */}
      {activeTab === 'references' && (
        <section role="tabpanel" className="flex flex-col gap-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="font-headline text-[22px] text-[#161B22]">
                {t.docRefHeading}
              </h2>
              <p className="font-body text-xs text-[#424B57]">{t.docRefSub}</p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setPage('library')}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#00468B] text-white font-label text-sm font-medium hover:bg-[#00356B] transition-colors whitespace-nowrap"
              >
                <FolderOpen className="w-4 h-4" aria-hidden="true" />
                <span>{t.docOpenLibrary}</span>
              </button>
              <button
                type="button"
                onClick={() => setRefModalOpen(true)}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-white border border-[#C3CBD6] text-[#00468B] font-label text-sm font-medium hover:bg-[#EFF3F8] whitespace-nowrap"
              >
                <Upload className="w-4 h-4" aria-hidden="true" />
                <span>{t.docAttachRef}</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-stretch">
            {references.map((r) => (
              <article
                key={r.id}
                className="h-full bg-white border border-[#C3CBD6] rounded-xl p-6 flex flex-col justify-between gap-4"
              >
                <div className="flex flex-col gap-2">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="font-title font-semibold text-base text-[#161B22]">
                      {pickLocalized(lang, r.name, r.nameTh)}
                    </h3>
                    <span className="font-mono text-[11px] text-[#424B57] shrink-0 tabular-nums">
                      {pickLocalized(lang, r.updated, r.updatedTh)}
                    </span>
                  </div>
                  <p className="font-body text-sm text-[#424B57]">
                    {pickLocalized(lang, r.purpose, r.purposeTh)}
                  </p>
                  <div className="p-3 rounded-lg bg-[#EFF3F8] border border-[#C3CBD6] mt-1 flex flex-col gap-1 text-xs">
                    <p>
                      <strong className="text-[#161B22]">
                        {lang === 'th' ? 'ไฟล์ตัวอย่าง: ' : 'Template: '}
                      </strong>
                      <span className="font-mono text-[#00468B]">{r.file}</span>
                    </p>
                    <p className="text-[#424B57]">
                      <strong className="text-[#161B22]">
                        {lang === 'th' ? 'คำแนะนำ: ' : 'Guidelines: '}
                      </strong>
                      {pickLocalized(lang, r.guidelines, r.guidelinesTh)}
                    </p>
                    <p className="text-[#424B57]">
                      <strong className="text-[#161B22]">
                        {lang === 'th' ? 'หมายเหตุ: ' : 'Notes: '}
                      </strong>
                      {pickLocalized(lang, r.notes, r.notesTh, '—')}
                    </p>
                  </div>
                </div>
                <footer className="flex items-center gap-3 pt-3 border-t border-[#C3CBD6]">
                  <button
                    type="button"
                    onClick={() => setPreviewRef(r)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#00468B] text-white font-label text-xs font-medium hover:bg-[#00356B]"
                  >
                    <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{t.docPreview}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDownloadSample(r)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#C3CBD6] text-[#161B22] font-label text-xs font-medium hover:bg-[#EFF3F8]"
                  >
                    <Download className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{t.docDownload}</span>
                  </button>
                </footer>
              </article>
            ))}
          </div>
        </section>
      )}

      {/* TAB 3: Workflow System */}
      {activeTab === 'workflow' && (
        <section role="tabpanel" className="flex flex-col gap-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white border border-[#C3CBD6] rounded-xl p-6">
            <div className="flex flex-col gap-1">
              <label
                htmlFor="workflow-select"
                className="font-label text-xs font-medium text-[#424B57]"
              >
                {t.docSelectWorkflow}
              </label>
              <select
                id="workflow-select"
                value={selectedWorkflow}
                onChange={(e) => setSelectedWorkflow(e.target.value as WorkflowKey)}
                className="px-3 py-2 rounded-lg border border-[#C3CBD6] bg-[#F7F9FC] text-sm font-title font-semibold text-[#161B22]"
              >
                <option value="criminal">{t.docWorkflowCriminal}</option>
                <option value="onboarding">{t.docWorkflowOnboarding}</option>
              </select>
            </div>
            <button
              type="button"
              onClick={() => setWfModalOpen(true)}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#00468B] text-white font-label text-sm font-medium hover:bg-[#00356B] shrink-0 whitespace-nowrap"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              <span>{t.docAddStep}</span>
            </button>
          </div>

          <div className="flex flex-col gap-4">
            {(workflows[selectedWorkflow] || []).map((step, idx) => (
              <article
                key={step.id}
                className="bg-white border border-[#C3CBD6] rounded-xl p-5 flex items-start justify-between gap-4"
              >
                <div className="flex items-start gap-4">
                  <div
                    className={`w-8 h-8 rounded-full flex items-center justify-center font-mono text-[13px] font-medium shrink-0 tabular-nums ${
                      step.done
                        ? 'bg-[#DCFCE7] text-[#14532D]'
                        : 'bg-[#00468B] text-white'
                    }`}
                  >
                    {idx + 1}
                  </div>
                  <div className="flex flex-col gap-1">
                    <h3 className="font-title font-semibold text-base text-[#161B22]">
                      {pickLocalized(lang, step.title, step.titleTh)}
                    </h3>
                    <p className="font-body text-sm text-[#424B57]">
                      {pickLocalized(lang, step.desc, step.descTh)}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => toggleWorkflowStep(selectedWorkflow, step.id)}
                  className={`px-3 py-1.5 rounded-full font-label text-xs font-medium shrink-0 whitespace-nowrap transition-colors ${
                    step.done
                      ? 'bg-[#DCFCE7] text-[#14532D]'
                      : 'bg-[#E8EDF4] text-[#424B57] hover:text-[#161B22]'
                  }`}
                >
                  {step.done ? t.docDone : t.docMarkDone}
                </button>
              </article>
            ))}
          </div>
        </section>
      )}

      {/* Add / Edit Checklist Item Modal */}
      <Modal
        open={clModalOpen}
        onClose={() => setClModalOpen(false)}
        title={
          editingClId !== null
            ? lang === 'th'
              ? 'แก้ไขรายการเช็กลิสต์'
              : 'Edit Checklist Item'
            : t.docAddBtn
        }
      >
        <form onSubmit={handleSaveChecklist}>
          <div className="px-6 py-5 grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label
                htmlFor="cl-name"
                className="block font-label text-xs font-medium mb-1"
              >
                {lang === 'th' ? 'ชื่อหัวข้อเอกสาร / งาน *' : 'Document or Task Name *'}
              </label>
              <input
                id="cl-name"
                type="text"
                required
                value={clName}
                onChange={(e) => setClName(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-[#C3CBD6] bg-[#F7F9FC] text-sm"
              />
            </div>
            <div>
              <label
                htmlFor="cl-category"
                className="block font-label text-xs font-medium mb-1"
              >
                {lang === 'th' ? 'หมวดหมู่เอกสาร *' : 'Category *'}
              </label>
              <select
                id="cl-category"
                value={clCategory}
                onChange={(e) => setClCategory(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-[#C3CBD6] bg-[#F7F9FC] text-sm"
              >
                {categories.map((c) => (
                  <option key={c} value={c}>
                    {getCategoryLabel(c)}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label
                htmlFor="cl-owner"
                className="block font-label text-xs font-medium mb-1"
              >
                {t.docResponsible} *
              </label>
              <input
                id="cl-owner"
                type="text"
                required
                value={clOwner}
                onChange={(e) => setClOwner(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-[#C3CBD6] bg-[#F7F9FC] text-sm"
              />
            </div>
            <div className="sm:col-span-2">
              <label
                htmlFor="cl-desc"
                className="block font-label text-xs font-medium mb-1"
              >
                {lang === 'th' ? 'รายละเอียดเอกสาร *' : 'Document Description *'}
              </label>
              <input
                id="cl-desc"
                type="text"
                required
                value={clDesc}
                onChange={(e) => setClDesc(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-[#C3CBD6] bg-[#F7F9FC] text-sm"
              />
            </div>
            <div className="sm:col-span-2">
              <label
                htmlFor="cl-required"
                className="block font-label text-xs font-medium mb-1"
              >
                {t.docRequired} *
              </label>
              <input
                id="cl-required"
                type="text"
                required
                value={clRequired}
                onChange={(e) => setClRequired(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-[#C3CBD6] bg-[#F7F9FC] text-sm"
              />
            </div>
            <div className="sm:col-span-2">
              <label
                htmlFor="cl-instructions"
                className="block font-label text-xs font-medium mb-1"
              >
                {t.docInstructions}
              </label>
              <textarea
                id="cl-instructions"
                rows={2}
                value={clInstructions}
                onChange={(e) => setClInstructions(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-[#C3CBD6] bg-[#F7F9FC] text-sm"
              />
            </div>
            <div>
              <label
                htmlFor="cl-ref"
                className="block font-label text-xs font-medium mb-1"
              >
                {lang === 'th' ? 'ไฟล์ตัวอย่างอ้างอิง' : 'Reference Example'}
              </label>
              <input
                id="cl-ref"
                type="text"
                value={clRef}
                onChange={(e) => setClRef(e.target.value)}
                placeholder="Form-HR-04.pdf"
                className="w-full px-3 py-2 rounded-lg border border-[#C3CBD6] bg-[#F7F9FC] text-sm"
              />
            </div>
            <div>
              <label
                htmlFor="cl-notes"
                className="block font-label text-xs font-medium mb-1"
              >
                {lang === 'th' ? 'หมายเหตุเพิ่มเติม' : 'Additional Notes'}
              </label>
              <input
                id="cl-notes"
                type="text"
                value={clNotes}
                onChange={(e) => setClNotes(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-[#C3CBD6] bg-[#F7F9FC] text-sm"
              />
            </div>
          </div>
          <footer className="flex items-center justify-end gap-3 px-6 py-4 bg-[#EFF3F8] border-t border-[#C3CBD6]">
            <button
              type="button"
              onClick={() => setClModalOpen(false)}
              className="px-4 py-2 rounded-lg bg-white border border-[#C3CBD6] font-label text-sm font-medium"
            >
              {t.cancel}
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-[#00468B] text-white font-label text-sm font-medium hover:bg-[#00356B]"
            >
              {t.save}
            </button>
          </footer>
        </form>
      </Modal>

      {/* New Category Modal */}
      <Modal
        open={catModalOpen}
        onClose={() => setCatModalOpen(false)}
        title={t.docNewCat}
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleAddCategory}>
          <div className="px-6 py-5">
            <label
              htmlFor="new-cat-input"
              className="block font-label text-xs font-medium mb-1"
            >
              {lang === 'th' ? 'ชื่อหมวดหมู่เอกสารใหม่ *' : 'New Document Category Name *'}
            </label>
            <input
              id="new-cat-input"
              type="text"
              required
              autoFocus
              value={newCatName}
              onChange={(e) => setNewCatName(e.target.value)}
              placeholder={
                lang === 'th'
                  ? 'เช่น เอกสารสวัสดิการพนักงาน'
                  : 'e.g. Employee Welfare & Benefits'
              }
              className="w-full px-3 py-2 rounded-lg border border-[#C3CBD6] bg-[#F7F9FC] text-sm"
            />
          </div>
          <footer className="flex items-center justify-end gap-3 px-6 py-4 bg-[#EFF3F8] border-t border-[#C3CBD6]">
            <button
              type="button"
              onClick={() => setCatModalOpen(false)}
              className="px-4 py-2 rounded-lg bg-white border border-[#C3CBD6] font-label text-sm font-medium"
            >
              {t.cancel}
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-[#00468B] text-white font-label text-sm font-medium"
            >
              {t.save}
            </button>
          </footer>
        </form>
      </Modal>

      {/* Document Preview Modal */}
      <Modal
        open={previewRef !== null}
        onClose={() => setPreviewRef(null)}
        title={previewRef ? pickLocalized(lang, previewRef.name, previewRef.nameTh) : ''}
        subtitle={
          previewRef
            ? `${previewRef.file} · ${
                lang === 'th' ? 'อัปเดตล่าสุด' : 'Last Updated'
              } ${pickLocalized(lang, previewRef.updated, previewRef.updatedTh)}`
            : ''
        }
        maxWidthClass="max-w-lg"
      >
        {previewRef && (
          <>
            <div className="px-6 py-5 flex flex-col gap-3">
              <p className="font-body text-sm text-[#161B22]">
                <strong>{lang === 'th' ? 'วัตถุประสงค์: ' : 'Purpose: '}</strong>
                {pickLocalized(lang, previewRef.purpose, previewRef.purposeTh)}
              </p>
              <p className="font-body text-sm text-[#424B57]">
                <strong>
                  {lang === 'th' ? 'แนวทางจัดเตรียม: ' : 'Preparation Guidelines: '}
                </strong>
                {pickLocalized(lang, previewRef.guidelines, previewRef.guidelinesTh)}
              </p>
              <div className="p-4 rounded-lg bg-[#EFF3F8] border border-[#C3CBD6] font-mono text-xs text-[#161B22] flex flex-col gap-1">
                <span>[KANTANA HOLDINGS — AUTHORIZED HR REFERENCE PREVIEW]</span>
                <span>Document ID: {previewRef.file}</span>
                <span>Confidentiality: Internal HR Use Only</span>
                <span>
                  Notes: {pickLocalized(lang, previewRef.notes, previewRef.notesTh, 'Standard template')}
                </span>
              </div>
            </div>
            <footer className="flex items-center justify-between gap-3 px-6 py-4 bg-[#EFF3F8] border-t border-[#C3CBD6]">
              <button
                type="button"
                onClick={() => handleDownloadSample(previewRef)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-[#C3CBD6] bg-white text-[#00468B] font-label text-sm font-medium hover:bg-[#E8EDF4]"
              >
                <Download className="w-4 h-4" aria-hidden="true" />
                <span>{t.docDownload}</span>
              </button>
              <button
                type="button"
                onClick={() => setPreviewRef(null)}
                className="px-4 py-2 rounded-lg bg-[#00468B] text-white font-label text-sm font-medium"
              >
                {t.close}
              </button>
            </footer>
          </>
        )}
      </Modal>

      {/* Attach Reference Modal */}
      <Modal
        open={refModalOpen}
        onClose={() => setRefModalOpen(false)}
        title={t.docAttachRef}
        maxWidthClass="max-w-lg"
      >
        <form onSubmit={handleSaveReference}>
          <div className="px-6 py-5 flex flex-col gap-4">
            <div>
              <label
                htmlFor="ref-name"
                className="block font-label text-xs font-medium mb-1"
              >
                {lang === 'th' ? 'ชื่อเอกสารอ้างอิง *' : 'Document Name *'}
              </label>
              <input
                id="ref-name"
                type="text"
                required
                value={refName}
                onChange={(e) => setRefName(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-[#C3CBD6] bg-[#F7F9FC] text-sm"
              />
            </div>
            <div>
              <label
                htmlFor="ref-purpose"
                className="block font-label text-xs font-medium mb-1"
              >
                {lang === 'th' ? 'วัตถุประสงค์การใช้งาน *' : 'Document Purpose *'}
              </label>
              <input
                id="ref-purpose"
                type="text"
                required
                value={refPurpose}
                onChange={(e) => setRefPurpose(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-[#C3CBD6] bg-[#F7F9FC] text-sm"
              />
            </div>
            <div>
              <label
                htmlFor="ref-file"
                className="block font-label text-xs font-medium mb-1"
              >
                {lang === 'th' ? 'ชื่อไฟล์ตัวอย่าง / เทมเพลต *' : 'Sample Document or Template *'}
              </label>
              <input
                id="ref-file"
                type="text"
                required
                value={refFile}
                onChange={(e) => setRefFile(e.target.value)}
                placeholder="Kantana_Offer_Template_v3.docx"
                className="w-full px-3 py-2 rounded-lg border border-[#C3CBD6] bg-[#F7F9FC] text-sm font-mono"
              />
            </div>
            <div>
              <label
                htmlFor="ref-guide"
                className="block font-label text-xs font-medium mb-1"
              >
                {lang === 'th' ? 'คำแนะนำการจัดเตรียม *' : 'Preparation Guidelines *'}
              </label>
              <textarea
                id="ref-guide"
                rows={2}
                required
                value={refGuide}
                onChange={(e) => setRefGuide(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-[#C3CBD6] bg-[#F7F9FC] text-sm"
              />
            </div>
            <div>
              <label
                htmlFor="ref-notes"
                className="block font-label text-xs font-medium mb-1"
              >
                {lang === 'th' ? 'หมายเหตุสำคัญ' : 'Important Notes'}
              </label>
              <input
                id="ref-notes"
                type="text"
                value={refNotes}
                onChange={(e) => setRefNotes(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-[#C3CBD6] bg-[#F7F9FC] text-sm"
              />
            </div>
          </div>
          <footer className="flex items-center justify-end gap-3 px-6 py-4 bg-[#EFF3F8] border-t border-[#C3CBD6]">
            <button
              type="button"
              onClick={() => setRefModalOpen(false)}
              className="px-4 py-2 rounded-lg bg-white border border-[#C3CBD6] font-label text-sm font-medium"
            >
              {t.cancel}
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-[#00468B] text-white font-label text-sm font-medium"
            >
              {t.save}
            </button>
          </footer>
        </form>
      </Modal>

      {/* Add Workflow Step Modal */}
      <Modal
        open={wfModalOpen}
        onClose={() => setWfModalOpen(false)}
        title={t.docAddStep}
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleSaveWorkflowStep}>
          <div className="px-6 py-5 flex flex-col gap-4">
            <div>
              <label
                htmlFor="wf-step-title"
                className="block font-label text-xs font-medium mb-1"
              >
                {lang === 'th' ? 'ชื่อขั้นตอน *' : 'Step Title *'}
              </label>
              <input
                id="wf-step-title"
                type="text"
                required
                value={wfStepTitle}
                onChange={(e) => setWfStepTitle(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-[#C3CBD6] bg-[#F7F9FC] text-sm"
              />
            </div>
            <div>
              <label
                htmlFor="wf-step-desc"
                className="block font-label text-xs font-medium mb-1"
              >
                {lang === 'th' ? 'รายละเอียดการปฏิบัติงาน *' : 'Instructions *'}
              </label>
              <textarea
                id="wf-step-desc"
                rows={2}
                required
                value={wfStepDesc}
                onChange={(e) => setWfStepDesc(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-[#C3CBD6] bg-[#F7F9FC] text-sm"
              />
            </div>
          </div>
          <footer className="flex items-center justify-end gap-3 px-6 py-4 bg-[#EFF3F8] border-t border-[#C3CBD6]">
            <button
              type="button"
              onClick={() => setWfModalOpen(false)}
              className="px-4 py-2 rounded-lg bg-white border border-[#C3CBD6] font-label text-sm font-medium"
            >
              {t.cancel}
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-[#00468B] text-white font-label text-sm font-medium"
            >
              {t.docAddStep}
            </button>
          </footer>
        </form>
      </Modal>
    </div>
  );
};
