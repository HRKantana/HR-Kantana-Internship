import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Download,
  Eye,
  FilePlus,
  FileText,
  FolderCheck,
  FolderPlus,
  FolderX,
  Info,
  LayoutGrid,
  NotebookPen,
  RotateCcw,
  Search,
  Table2,
  Trash2,
  Upload,
} from 'lucide-react';
import { Modal } from '../components/Modal';
import { useApp } from '../context/AppContext';
import { CATEGORY_TH_MAP } from '../data/seedData';
import { pickLocalized } from '../i18n';
import { ReferenceDocument } from '../types';

export const DocumentLibraryPage: React.FC = () => {
  const {
    lang,
    t,
    setPage,
    categories,
    setCategories,
    references,
    setReferences,
    showToast,
    downloadSampleFile,
  } = useApp();

  const [filterCat, setFilterCat] = useState<string>('ALL');
  const [search, setSearch] = useState('');
  const [viewMode, setViewMode] = useState<'card' | 'table'>('card');

  // Create / Edit modal
  const [docModalOpen, setDocModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [docCode, setDocCode] = useState('');
  const [docCat, setDocCat] = useState(categories[0] || '');
  const [docTitle, setDocTitle] = useState('');
  const [docOwner, setDocOwner] = useState('');
  const [docFormat, setDocFormat] = useState<'.pdf' | '.docx' | '.xlsx'>('.pdf');
  const [docFile, setDocFile] = useState('');
  const [docGuidelines, setDocGuidelines] = useState('');

  // Preview & Add Category modals
  const [previewDoc, setPreviewDoc] = useState<ReferenceDocument | null>(null);
  const [catModalOpen, setCatModalOpen] = useState(false);
  const [newCatName, setNewCatName] = useState('');

  const getCategoryLabel = (cat: string) =>
    lang === 'th' ? CATEGORY_TH_MAP[cat] || cat : cat;

  const filteredDocs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return references.filter((d) => {
      const matchCat = filterCat === 'ALL' || d.category === filterCat;
      const nameEn = d.name.toLowerCase();
      const nameTh = (d.nameTh || '').toLowerCase();
      const ownerEn = d.owner.toLowerCase();
      const ownerTh = (d.ownerTh || '').toLowerCase();
      const catEn = d.category.toLowerCase();
      const catTh = (d.categoryTh || '').toLowerCase();
      const matchQ =
        !q ||
        nameEn.includes(q) ||
        nameTh.includes(q) ||
        d.code.toLowerCase().includes(q) ||
        catEn.includes(q) ||
        catTh.includes(q) ||
        ownerEn.includes(q) ||
        ownerTh.includes(q) ||
        d.file.toLowerCase().includes(q);
      return matchCat && matchQ;
    });
  }, [filterCat, references, search]);

  const pct = references.length
    ? Math.round((filteredDocs.length / references.length) * 100)
    : 0;

  const resetFilters = () => {
    setFilterCat('ALL');
    setSearch('');
    showToast(lang === 'th' ? 'รีเซ็ตตัวกรองเรียบร้อยแล้ว' : 'Filters reset.');
  };

  const openDocModal = (doc?: ReferenceDocument) => {
    if (doc) {
      setEditingId(doc.id);
      setDocCode(doc.code);
      setDocCat(doc.category);
      setDocTitle(pickLocalized(lang, doc.name, doc.nameTh));
      setDocOwner(pickLocalized(lang, doc.owner, doc.ownerTh));
      setDocFormat(doc.format);
      setDocFile(doc.file);
      setDocGuidelines(pickLocalized(lang, doc.guidelines, doc.guidelinesTh, ''));
    } else {
      setEditingId(null);
      setDocCode(`HR-DOC-0${references.length + 1}`);
      setDocCat(filterCat !== 'ALL' ? filterCat : categories[0] || '');
      setDocTitle('');
      setDocOwner(
        lang === 'th'
          ? 'ฝ่ายบุคคล / นักศึกษาฝึกงาน HR'
          : 'HR Department / HR Trainee'
      );
      setDocFormat('.pdf');
      setDocFile('');
      setDocGuidelines('');
    }
    setDocModalOpen(true);
  };

  const handleFilePick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setDocFile(file.name);
    if (file.name.endsWith('.docx') || file.name.endsWith('.doc')) {
      setDocFormat('.docx');
    } else if (file.name.endsWith('.xlsx') || file.name.endsWith('.xls')) {
      setDocFormat('.xlsx');
    } else {
      setDocFormat('.pdf');
    }
  };

  const handleSaveDoc = (e: React.FormEvent) => {
    e.preventDefault();
    const defaultGuide =
      lang === 'th'
        ? 'ตรวจสอบความถูกต้องของข้อมูลและลายมือชื่อก่อนจัดเก็บเข้าแฟ้ม HR'
        : 'Verify all required fields and signatures before archiving in HR drive.';

    if (editingId !== null) {
      setReferences((prev) =>
        prev.map((d) => {
          if (d.id !== editingId) return d;
          return {
            ...d,
            code: docCode.trim(),
            category: docCat,
            categoryTh: getCategoryLabel(docCat),
            name: lang === 'en' ? docTitle.trim() : d.name || docTitle.trim(),
            nameTh: lang === 'th' ? docTitle.trim() : d.nameTh || docTitle.trim(),
            owner: lang === 'en' ? docOwner.trim() : d.owner || docOwner.trim(),
            ownerTh: lang === 'th' ? docOwner.trim() : d.ownerTh || docOwner.trim(),
            format: docFormat,
            file: docFile.trim(),
            guidelines:
              lang === 'en'
                ? docGuidelines.trim() || defaultGuide
                : d.guidelines || docGuidelines.trim() || defaultGuide,
            guidelinesTh:
              lang === 'th'
                ? docGuidelines.trim() || defaultGuide
                : d.guidelinesTh || docGuidelines.trim() || defaultGuide,
            updated: '11 Dec 2026',
            updatedTh: '11 ธ.ค. 2569',
          };
        })
      );
      showToast(
        lang === 'th' ? 'อัปเดตเอกสารตัวอย่างเรียบร้อยแล้ว' : 'Sample document updated.'
      );
    } else {
      const nextId = references.length ? Math.max(...references.map((x) => x.id)) + 1 : 1;
      const newDoc: ReferenceDocument = {
        id: nextId,
        code: docCode.trim(),
        category: docCat,
        categoryTh: getCategoryLabel(docCat),
        name: docTitle.trim(),
        nameTh: docTitle.trim(),
        purpose:
          lang === 'th'
            ? 'เอกสารอ้างอิงมาตรฐานสำหรับฝ่ายทรัพยากรบุคคล Kantana Holdings'
            : 'Standardized HR reference template for Kantana Holdings.',
        purposeTh: 'เอกสารอ้างอิงมาตรฐานสำหรับฝ่ายทรัพยากรบุคคล Kantana Holdings',
        owner: docOwner.trim(),
        ownerTh: docOwner.trim(),
        format: docFormat,
        file: docFile.trim(),
        guidelines: docGuidelines.trim() || defaultGuide,
        guidelinesTh: docGuidelines.trim() || defaultGuide,
        notes: 'Standard template',
        notesTh: 'เอกสารมาตรฐานฝ่ายบุคคล',
        updated: '11 Dec 2026',
        updatedTh: '11 ธ.ค. 2569',
        status: 'Active',
      };
      setReferences((prev) => [newDoc, ...prev]);
      showToast(
        lang === 'th'
          ? 'สร้างเอกสารตัวอย่างใหม่เข้าคลังแล้ว'
          : 'New sample document added to library.'
      );
    }
    setDocModalOpen(false);
  };

  const handleDeleteDoc = (doc: ReferenceDocument) => {
    setReferences((prev) => prev.filter((x) => x.id !== doc.id));
    showToast(
      lang === 'th' ? `ลบเอกสาร "${doc.code}" แล้ว` : `Deleted "${doc.code}".`
    );
  };

  const handleAddCategory = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newCatName.trim();
    if (!trimmed) return;
    if (!categories.includes(trimmed)) {
      setCategories((prev) => [...prev, trimmed]);
    }
    setFilterCat(trimmed);
    setNewCatName('');
    setCatModalOpen(false);
    showToast(
      lang === 'th' ? `เพิ่มหมวดหมู่ "${trimmed}" แล้ว` : `Added category "${trimmed}".`
    );
  };

  const handleDownload = (doc: ReferenceDocument) => {
    const content = [
      'KANTANA HOLDINGS CO., LTD. — HR DOCUMENT LIBRARY TEMPLATE',
      `Document Code: ${doc.code}`,
      `Title: ${pickLocalized(lang, doc.name, doc.nameTh)}`,
      `Category: ${pickLocalized(lang, doc.category, doc.categoryTh)}`,
      `Owner / Filler: ${pickLocalized(lang, doc.owner, doc.ownerTh)}`,
      `File Name: ${doc.file}`,
      `Guidelines: ${pickLocalized(lang, doc.guidelines, doc.guidelinesTh)}`,
    ].join('\n');
    downloadSampleFile(doc.file, content);
  };

  return (
    <div className="flex flex-col gap-6">
      {/* Contextual Header */}
      <header className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-5 border-b border-[#C3CBD6]">
        <div className="flex flex-col gap-2">
          <button
            type="button"
            onClick={() => setPage('documents')}
            className="inline-flex items-center gap-1.5 font-label text-xs font-medium text-[#00468B] hover:underline w-fit"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            <span>{t.libBack}</span>
          </button>
          <p className="font-mono text-[13px] font-medium text-[#9E005D] uppercase tracking-wider">
            {t.libKicker}
          </p>
          <h1 className="font-headline text-[28px] md:text-[36px] leading-[1.2] text-[#161B22]">
            {t.libTitle}
          </h1>
          <p className="font-body text-sm text-[#424B57]">{t.libSub}</p>
        </div>
        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => openDocModal()}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#00468B] text-white font-label text-sm font-medium hover:bg-[#00356B] transition-colors whitespace-nowrap"
          >
            <FilePlus className="w-4 h-4" aria-hidden="true" />
            <span>{t.libCreateBtn}</span>
          </button>
        </div>
      </header>

      {/* Summary Bar + Info Callout */}
      <section className="flex flex-col gap-4" aria-label="Document Library Summary">
        <div className="bg-white border border-[#C3CBD6] rounded-xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="w-11 h-11 rounded-lg bg-[#DCFCE7] text-[#14532D] flex items-center justify-center shrink-0">
              <FolderCheck className="w-6 h-6" aria-hidden="true" />
            </div>
            <div>
              <p className="font-title font-semibold text-lg text-[#161B22] tabular-nums">
                {lang === 'th'
                  ? `${filteredDocs.length} / ${references.length} เอกสาร`
                  : `${filteredDocs.length} / ${references.length} Documents`}
              </p>
              <p className="font-body text-xs text-[#424B57]">
                {lang === 'th'
                  ? `ครอบคลุม ${categories.length} หมวดหมู่หลักของฝ่ายบุคคล Kantana Holdings`
                  : `Covering ${categories.length} main HR categories at Kantana Holdings`}
              </p>
            </div>
          </div>
          <div className="flex-1 max-w-md w-full">
            <div className="w-full h-2.5 rounded-full bg-[#E8EDF4] overflow-hidden">
              <div
                className="h-full bg-[#14532D] rounded-full transition-all duration-300"
                style={{ width: `${pct}%` }}
              />
            </div>
          </div>
        </div>

        <div className="bg-[#DCE7F7]/45 border border-[#C3CBD6] rounded-xl p-4 flex items-start gap-3">
          <Info className="w-5 h-5 text-[#00468B] shrink-0 mt-0.5" aria-hidden="true" />
          <div className="flex flex-col gap-0.5">
            <h2 className="font-title font-semibold text-sm text-[#161B22]">
              {t.libGuideTitle}
            </h2>
            <p className="font-body text-xs text-[#424B57] leading-relaxed">
              {t.libGuideDesc}
            </p>
          </div>
        </div>
      </section>

      {/* Search, Category Filter & View Toggle Bar */}
      <section
        className="bg-white border border-[#C3CBD6] rounded-xl p-5 flex flex-col gap-4"
        aria-label="Search and filter documents"
      >
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-center">
          <div className="md:col-span-4">
            <label htmlFor="filter-category" className="sr-only">
              Category
            </label>
            <select
              id="filter-category"
              value={filterCat}
              onChange={(e) => setFilterCat(e.target.value)}
              className="w-full px-3 py-2.5 rounded-lg border border-[#C3CBD6] bg-[#F7F9FC] text-sm text-[#161B22]"
            >
              <option value="ALL">
                {lang === 'th'
                  ? `หมวดหมู่ทั้งหมด (${references.length})`
                  : `All Categories (${references.length})`}
              </option>
              {categories.map((c) => {
                const count = references.filter((d) => d.category === c).length;
                return (
                  <option key={c} value={c}>
                    {getCategoryLabel(c)} ({count})
                  </option>
                );
              })}
            </select>
          </div>

          <div className="md:col-span-5 relative">
            <label htmlFor="search-doc" className="sr-only">
              Search documents
            </label>
            <Search
              className="w-4 h-4 text-[#424B57] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              id="search-doc"
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t.libSearchPlaceholder}
              className="w-full pl-9 pr-3 py-2.5 rounded-lg border border-[#C3CBD6] bg-[#F7F9FC] text-sm text-[#161B22]"
            />
          </div>

          <div className="md:col-span-3 flex items-center justify-between md:justify-end gap-2">
            <button
              type="button"
              onClick={resetFilters}
              title={t.libReset}
              aria-label={t.libReset}
              className="w-10 h-10 rounded-full bg-[#00468B] text-white flex items-center justify-center hover:bg-[#00356B] transition-colors shrink-0"
            >
              <RotateCcw className="w-4 h-4" aria-hidden="true" />
            </button>
            <div
              role="group"
              aria-label="View mode"
              className="inline-flex rounded-lg border border-[#C3CBD6] bg-[#EFF3F8] p-1"
            >
              <button
                type="button"
                onClick={() => setViewMode('card')}
                className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded font-label text-xs font-medium ${
                  viewMode === 'card'
                    ? 'bg-[#00468B] text-white'
                    : 'text-[#424B57] hover:text-[#161B22]'
                }`}
              >
                <LayoutGrid className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{t.libViewCard}</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('table')}
                className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded font-label text-xs font-medium ${
                  viewMode === 'table'
                    ? 'bg-[#00468B] text-white'
                    : 'text-[#424B57] hover:text-[#161B22]'
                }`}
              >
                <Table2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{t.libViewTable}</span>
              </button>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#C3CBD6]">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setFilterCat('ALL')}
              className={`px-3 py-1 rounded-full font-label text-xs font-medium transition-colors whitespace-nowrap ${
                filterCat === 'ALL'
                  ? 'bg-[#00468B] text-white'
                  : 'bg-[#EFF3F8] text-[#424B57] hover:text-[#161B22]'
              }`}
            >
              {lang === 'th' ? 'ทั้งหมด' : 'All'}
            </button>
            {categories.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setFilterCat(c)}
                className={`px-3 py-1 rounded-full font-label text-xs font-medium transition-colors whitespace-nowrap ${
                  filterCat === c
                    ? 'bg-[#00468B] text-white'
                    : 'bg-[#EFF3F8] text-[#424B57] hover:text-[#161B22]'
                }`}
              >
                {getCategoryLabel(c)}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => setCatModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#C3CBD6] bg-[#F7F9FC] text-[#00468B] font-label text-xs font-medium hover:bg-[#EFF3F8]"
          >
            <FolderPlus className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{t.libAddCat}</span>
          </button>
        </div>
      </section>

      {/* Empty State */}
      {filteredDocs.length === 0 ? (
        <div className="bg-white border border-[#C3CBD6] rounded-xl p-10 text-center flex flex-col items-center gap-3">
          <FolderX className="w-10 h-10 text-[#424B57]" aria-hidden="true" />
          <p className="font-title font-semibold text-base text-[#161B22]">
            {lang === 'th'
              ? 'ไม่พบเอกสารตัวอย่างที่ตรงกับการค้นหา'
              : 'No sample documents match your search'}
          </p>
          <p className="font-body text-xs text-[#424B57]">
            {lang === 'th'
              ? 'ลองเปลี่ยนคำค้นหา เลือกหมวดหมู่ทั้งหมด หรือกดปุ่มสร้างเอกสารตัวอย่างใหม่'
              : 'Try clearing filters or create a new sample document.'}
          </p>
        </div>
      ) : viewMode === 'card' ? (
        <section
          className="grid grid-cols-1 md:grid-cols-2 gap-6 items-stretch"
          aria-label="Document cards"
        >
          {filteredDocs.map((d) => (
            <article
              key={d.id}
              className="h-full bg-white border border-[#C3CBD6] rounded-xl p-5 flex flex-col justify-between gap-4 hover:border-[#00468B] transition-colors"
            >
              <div className="flex flex-col gap-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <div className="w-9 h-9 rounded-lg bg-[#DCFCE7] text-[#14532D] flex items-center justify-center shrink-0 mt-0.5">
                      <Check className="w-5 h-5" aria-hidden="true" />
                    </div>
                    <div>
                      <p className="font-mono text-[11px] text-[#424B57]">
                        {d.code} · {pickLocalized(lang, d.category, d.categoryTh)}
                      </p>
                      <h3 className="font-title font-semibold text-base text-[#161B22] mt-0.5">
                        {pickLocalized(lang, d.name, d.nameTh)}
                      </h3>
                      <p className="font-body text-xs text-[#424B57] mt-0.5 flex items-center gap-1">
                        <NotebookPen className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span>{pickLocalized(lang, d.owner, d.ownerTh)}</span>
                      </p>
                    </div>
                  </div>
                  <span className="px-2.5 py-0.5 rounded-full bg-[#DCFCE7] text-[#14532D] font-label text-[11px] font-medium shrink-0 whitespace-nowrap">
                    {lang === 'th' ? 'พร้อมใช้งาน' : 'Ready'}
                  </span>
                </div>

                {/* Embedded File Box */}
                <div className="p-3 rounded-lg bg-[#EFF3F8] border border-[#C3CBD6] flex items-center gap-3">
                  <FileText
                    className={`w-6 h-6 shrink-0 ${
                      d.format === '.pdf' ? 'text-[#7F1D1D]' : 'text-[#00468B]'
                    }`}
                    aria-hidden="true"
                  />
                  <div className="min-w-0 flex-1">
                    <button
                      type="button"
                      onClick={() => setPreviewDoc(d)}
                      className="font-title font-semibold text-sm text-[#00468B] hover:underline text-left truncate block w-full"
                    >
                      {d.file}
                    </button>
                    <p className="font-body text-xs text-[#424B57] tabular-nums">
                      {lang === 'th' ? 'อัปโหลดเมื่อ' : 'Uploaded'}{' '}
                      {pickLocalized(lang, d.updated, d.updatedTh)}
                    </p>
                  </div>
                </div>

                {/* Quick Links */}
                <div className="flex flex-wrap items-center gap-4 text-xs">
                  <button
                    type="button"
                    onClick={() => handleDownload(d)}
                    className="inline-flex items-center gap-1.5 font-label font-medium text-[#00468B] hover:underline"
                  >
                    <Download className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>
                      {lang === 'th'
                        ? `ดาวน์โหลดแบบฟอร์ม (${d.format})`
                        : `Download Form (${d.format})`}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewDoc(d)}
                    className="inline-flex items-center gap-1.5 font-label font-medium text-[#00468B] hover:underline"
                  >
                    <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{t.docPreview}</span>
                  </button>
                </div>
              </div>

              <footer className="flex items-center gap-2 pt-3 border-t border-[#C3CBD6]">
                <button
                  type="button"
                  onClick={() => openDocModal(d)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#C3CBD6] bg-[#F7F9FC] text-[#00468B] font-label text-xs font-medium hover:bg-[#EFF3F8]"
                >
                  <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{lang === 'th' ? 'แก้ไข / เปลี่ยนไฟล์' : 'Edit / Replace File'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleDeleteDoc(d)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#C3CBD6] bg-[#F7F9FC] text-[#7F1D1D] font-label text-xs font-medium hover:bg-[#FEE2E2]"
                >
                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{t.delete}</span>
                </button>
              </footer>
            </article>
          ))}
        </section>
      ) : (
        <section
          className="bg-white border border-[#C3CBD6] rounded-xl overflow-hidden"
          aria-label="Document table"
        >
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#C3CBD6] bg-[#EFF3F8]">
                  <th className="px-4 py-3 font-label text-xs font-medium text-[#424B57] w-16">
                    {t.recColNo}
                  </th>
                  <th className="px-4 py-3 font-label text-xs font-medium text-[#424B57]">
                    {lang === 'th' ? 'เอกสาร' : 'Document'}
                  </th>
                  <th className="px-4 py-3 font-label text-xs font-medium text-[#424B57]">
                    {lang === 'th' ? 'หมวดหมู่' : 'Category'}
                  </th>
                  <th className="px-4 py-3 font-label text-xs font-medium text-[#424B57]">
                    {lang === 'th' ? 'วันที่อัปโหลด' : 'Updated'}
                  </th>
                  <th className="px-4 py-3 font-label text-xs font-medium text-[#424B57] text-right">
                    {lang === 'th' ? 'ดาวน์โหลด / จัดการ' : 'Actions'}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#C3CBD6]">
                {filteredDocs.map((d, idx) => (
                  <tr key={d.id} className="hover:bg-[#EFF3F8] transition-colors">
                    <td className="px-4 py-3 font-mono text-[13px] text-[#424B57] tabular-nums">
                      {idx + 1}
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-title font-semibold text-sm text-[#161B22]">
                        {pickLocalized(lang, d.name, d.nameTh)}
                      </p>
                      <p className="font-mono text-[11px] text-[#00468B]">
                        {d.code} · {d.file}
                      </p>
                    </td>
                    <td className="px-4 py-3 font-body text-xs text-[#424B57]">
                      {pickLocalized(lang, d.category, d.categoryTh)}
                    </td>
                    <td className="px-4 py-3 font-body text-xs text-[#424B57] tabular-nums">
                      {pickLocalized(lang, d.updated, d.updatedTh)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setPreviewDoc(d)}
                          className="px-2.5 py-1 rounded-lg border border-[#C3CBD6] text-[#00468B] font-label text-xs font-medium hover:bg-[#E8EDF4]"
                        >
                          {t.docPreview}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDownload(d)}
                          className="px-2.5 py-1 rounded-lg bg-[#00468B] text-white font-label text-xs font-medium hover:bg-[#00356B]"
                        >
                          {t.docDownload}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="px-4 py-3 bg-[#EFF3F8] border-t border-[#C3CBD6] flex items-center justify-between">
            <span className="font-body text-xs text-[#424B57] tabular-nums">
              {lang === 'th'
                ? `แสดง ${filteredDocs.length} จาก ${references.length} รายการ`
                : `Showing ${filteredDocs.length} of ${references.length} items`}
            </span>
            <span className="font-body text-xs text-[#424B57]">
              Kantana Holdings · HR Document Repository
            </span>
          </div>
        </section>
      )}

      {/* Create / Edit Sample Document Modal */}
      <Modal
        open={docModalOpen}
        onClose={() => setDocModalOpen(false)}
        title={
          editingId !== null
            ? lang === 'th'
              ? 'แก้ไข / อัปเดตเอกสารตัวอย่าง'
              : 'Edit Sample Document'
            : t.libCreateBtn
        }
        subtitle={
          lang === 'th'
            ? 'เพิ่มแบบฟอร์มหรือไฟล์อ้างอิงเข้าคลังเอกสาร HR'
            : 'Add or update a template in the HR document repository'
        }
      >
        <form onSubmit={handleSaveDoc}>
          <div className="px-6 py-5 grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="doc-code"
                className="block font-label text-xs font-medium mb-1"
              >
                {lang === 'th' ? 'รหัสเอกสาร *' : 'Document Code *'}
              </label>
              <input
                id="doc-code"
                type="text"
                required
                value={docCode}
                onChange={(e) => setDocCode(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-[#C3CBD6] bg-[#F7F9FC] text-sm font-mono"
              />
            </div>
            <div>
              <label
                htmlFor="doc-category"
                className="block font-label text-xs font-medium mb-1"
              >
                {lang === 'th' ? 'หมวดหมู่เอกสาร *' : 'Category *'}
              </label>
              <select
                id="doc-category"
                value={docCat}
                onChange={(e) => setDocCat(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-[#C3CBD6] bg-[#F7F9FC] text-sm"
              >
                {categories.map((c) => (
                  <option key={c} value={c}>
                    {getCategoryLabel(c)}
                  </option>
                ))}
              </select>
            </div>
            <div className="sm:col-span-2">
              <label
                htmlFor="doc-title"
                className="block font-label text-xs font-medium mb-1"
              >
                {lang === 'th' ? 'ชื่อเอกสารตัวอย่าง *' : 'Document Title *'}
              </label>
              <input
                id="doc-title"
                type="text"
                required
                value={docTitle}
                onChange={(e) => setDocTitle(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-[#C3CBD6] bg-[#F7F9FC] text-sm"
              />
            </div>
            <div>
              <label
                htmlFor="doc-owner"
                className="block font-label text-xs font-medium mb-1"
              >
                {lang === 'th' ? 'ผู้กรอก / ผู้ใช้งาน *' : 'Owner / User *'}
              </label>
              <input
                id="doc-owner"
                type="text"
                required
                value={docOwner}
                onChange={(e) => setDocOwner(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-[#C3CBD6] bg-[#F7F9FC] text-sm"
              />
            </div>
            <div>
              <label
                htmlFor="doc-format"
                className="block font-label text-xs font-medium mb-1"
              >
                {lang === 'th' ? 'ประเภทไฟล์แบบฟอร์ม' : 'File Format'}
              </label>
              <select
                id="doc-format"
                value={docFormat}
                onChange={(e) =>
                  setDocFormat(e.target.value as '.pdf' | '.docx' | '.xlsx')
                }
                className="w-full px-3 py-2 rounded-lg border border-[#C3CBD6] bg-[#F7F9FC] text-sm"
              >
                <option value=".pdf">PDF (.pdf)</option>
                <option value=".docx">Word (.docx)</option>
                <option value=".xlsx">Excel (.xlsx)</option>
              </select>
            </div>
            <div className="sm:col-span-2">
              <label
                htmlFor="doc-file"
                className="block font-label text-xs font-medium mb-1"
              >
                {lang === 'th' ? 'ชื่อไฟล์ตัวอย่างที่แนบ *' : 'Attached File Name *'}
              </label>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  id="doc-file"
                  type="text"
                  required
                  value={docFile}
                  onChange={(e) => setDocFile(e.target.value)}
                  placeholder="Probation_Evaluation_2026.pdf"
                  className="flex-1 px-3 py-2 rounded-lg border border-[#C3CBD6] bg-[#F7F9FC] text-sm font-mono"
                />
                <label className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-[#C3CBD6] bg-[#EFF3F8] text-[#00468B] font-label text-xs font-medium cursor-pointer hover:bg-[#E8EDF4] whitespace-nowrap">
                  <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{lang === 'th' ? 'เลือกไฟล์' : 'Choose File'}</span>
                  <input type="file" className="hidden" onChange={handleFilePick} />
                </label>
              </div>
            </div>
            <div className="sm:col-span-2">
              <label
                htmlFor="doc-guidelines"
                className="block font-label text-xs font-medium mb-1"
              >
                {lang === 'th' ? 'คำแนะนำในการกรอก / จัดทำ' : 'Preparation Guidelines'}
              </label>
              <textarea
                id="doc-guidelines"
                rows={2}
                value={docGuidelines}
                onChange={(e) => setDocGuidelines(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-[#C3CBD6] bg-[#F7F9FC] text-sm"
              />
            </div>
          </div>
          <footer className="flex items-center justify-end gap-3 px-6 py-4 bg-[#EFF3F8] border-t border-[#C3CBD6]">
            <button
              type="button"
              onClick={() => setDocModalOpen(false)}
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

      {/* Preview Modal */}
      <Modal
        open={previewDoc !== null}
        onClose={() => setPreviewDoc(null)}
        kicker={
          previewDoc
            ? `${previewDoc.code} · ${pickLocalized(
                lang,
                previewDoc.category,
                previewDoc.categoryTh
              )}`
            : ''
        }
        title={previewDoc ? pickLocalized(lang, previewDoc.name, previewDoc.nameTh) : ''}
        subtitle={
          previewDoc
            ? `${previewDoc.file} · ${
                lang === 'th' ? 'อัปเดตเมื่อ' : 'Updated'
              } ${pickLocalized(lang, previewDoc.updated, previewDoc.updatedTh)}`
            : ''
        }
        maxWidthClass="max-w-lg"
      >
        {previewDoc && (
          <>
            <div className="px-6 py-5 flex flex-col gap-4">
              <div className="p-4 rounded-lg bg-[#EFF3F8] border border-[#C3CBD6] flex flex-col gap-2">
                <p className="font-title font-semibold text-xs text-[#161B22]">
                  {lang === 'th' ? 'ผู้รับผิดชอบ / ผู้กรอกข้อมูล' : 'Responsible / Owner'}
                </p>
                <p className="font-body text-sm text-[#424B57]">
                  {pickLocalized(lang, previewDoc.owner, previewDoc.ownerTh)}
                </p>
                <p className="font-title font-semibold text-xs text-[#161B22] mt-1">
                  {lang === 'th' ? 'คำแนะนำการจัดเตรียม' : 'Preparation Guidelines'}
                </p>
                <p className="font-body text-sm text-[#424B57]">
                  {pickLocalized(lang, previewDoc.guidelines, previewDoc.guidelinesTh)}
                </p>
              </div>
              <div className="p-4 rounded-lg border border-[#C3CBD6] bg-[#F7F9FC] font-mono text-xs text-[#161B22] flex flex-col gap-1">
                <span>[KANTANA HOLDINGS CO., LTD. — SAMPLE STRUCTURE]</span>
                <span>Form Code: {previewDoc.code}</span>
                <span>File Name: {previewDoc.file}</span>
                <span>Status: {lang === 'th' ? 'พร้อมใช้งาน' : 'Ready'}</span>
              </div>
            </div>
            <footer className="flex items-center justify-between gap-3 px-6 py-4 bg-[#EFF3F8] border-t border-[#C3CBD6]">
              <button
                type="button"
                onClick={() => handleDownload(previewDoc)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-[#C3CBD6] bg-white text-[#00468B] font-label text-sm font-medium hover:bg-[#E8EDF4]"
              >
                <Download className="w-4 h-4" aria-hidden="true" />
                <span>{t.docDownload}</span>
              </button>
              <button
                type="button"
                onClick={() => setPreviewDoc(null)}
                className="px-4 py-2 rounded-lg bg-[#00468B] text-white font-label text-sm font-medium"
              >
                {t.close}
              </button>
            </footer>
          </>
        )}
      </Modal>

      {/* Add Category Modal */}
      <Modal
        open={catModalOpen}
        onClose={() => setCatModalOpen(false)}
        title={t.libAddCat}
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleAddCategory}>
          <div className="px-6 py-5">
            <label
              htmlFor="lib-new-cat"
              className="block font-label text-xs font-medium mb-1"
            >
              {lang === 'th' ? 'ชื่อหมวดหมู่เอกสารใหม่ *' : 'New Document Category Name *'}
            </label>
            <input
              id="lib-new-cat"
              type="text"
              required
              autoFocus
              value={newCatName}
              onChange={(e) => setNewCatName(e.target.value)}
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
    </div>
  );
};
