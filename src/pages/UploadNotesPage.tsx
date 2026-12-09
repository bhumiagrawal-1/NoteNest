import React, { useEffect, useRef, useState } from 'react';
import { SearchableSelect } from '../components/SearchableSelect';
import { useNoteNest } from '../context/NoteNestContext';
import { isSupabaseConfigured } from '../lib/supabase';
import { uploadPdfToSupabaseStorage } from '../lib/supabaseDb';
import type { NotePageContent } from '../types';
import { validatePdfFileSignature } from '../utils/pdfSignature';
import { savePdfBlob } from '../utils/pdfStorage';
import { extractPdfContent } from '../utils/pdfTextExtractor';

export function UploadNotesPage() {
  const {
    state,
    uploadPrefill,
    navigate,
    addSubject,
    addSemester,
    associateSubjectSemester,
    addUnit,
    submitNoteUpload,
    showToast,
  } = useNoteNest();

  const fileInputRef = useRef<HTMLInputElement>(null);

  const [selectedFile, setSelectedFile] = useState<{
    fileObj?: File;
    name: string;
    sizeLabel: string;
    pages: number;
    valid: boolean;
    hexSignature?: string;
    extractedText?: string;
    pagesContent?: NotePageContent[];
    hasReadableText?: boolean;
    previewUrl?: string;
  } | null>(null);
  const [uploadProgress, setUploadProgress] = useState<number>(0);
  const [extractingPdf, setExtractingPdf] = useState(false);
  const [fileError, setFileError] = useState<string>('');
  const [showFilePreview, setShowFilePreview] = useState(false);
  const [isDragging, setIsDragging] = useState(false);

  const [title, setTitle] = useState('');
  const [selectedSubject, setSelectedSubject] = useState('');
  const [semester, setSemester] = useState('');
  const [unit, setUnit] = useState('');
  const [fileType, setFileType] = useState<'PDF' | 'Slides'>('PDF');
  const [description, setDescription] = useState('');
  const [tags, setTags] = useState('');

  // Inline add panels
  const [showAddSubj, setShowAddSubj] = useState(false);
  const [newSubjName, setNewSubjName] = useState('');
  const [newSubjCode, setNewSubjCode] = useState('');
  const [inlineSubjErr, setInlineSubjErr] = useState('');

  const [showAddSem, setShowAddSem] = useState(false);
  const [newSemName, setNewSemName] = useState('');
  const [inlineSemErr, setInlineSemErr] = useState('');

  const [showAddUnit, setShowAddUnit] = useState(false);
  const [newUnitNum, setNewUnitNum] = useState('');
  const [newUnitTopic, setNewUnitTopic] = useState('');
  const [inlineUnitErr, setInlineUnitErr] = useState('');

  const [preselectText, setPreselectText] = useState('');
  const [errors, setErrors] = useState<{
    title?: boolean;
    subject?: boolean;
    semester?: boolean;
    unit?: boolean;
  }>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submittedNoteId, setSubmittedNoteId] = useState<string | null>(null);

  // Revoke object URL on unmount or file replacement
  useEffect(() => {
    const url = selectedFile?.previewUrl;
    return () => {
      if (url) URL.revokeObjectURL(url);
    };
  }, [selectedFile?.previewUrl]);

  // Handle prefill from Unit Coverage / Gap Finder
  useEffect(() => {
    if (!uploadPrefill?.subject) return;
    const match = state.curriculum.subjects.find(
      (s) => s.name.toLowerCase() === uploadPrefill.subject!.toLowerCase()
    );
    if (match) {
      setSelectedSubject(match.name);
      const sems = match.semesters.length ? match.semesters : state.curriculum.semesters;
      const targetSem =
        uploadPrefill.semester && sems.includes(uploadPrefill.semester)
          ? uploadPrefill.semester
          : sems[0] || '';
      setSemester(targetSem);
      const units = match.units[targetSem] || [];
      const unitMatch = units.find(
        (u) => u.num === uploadPrefill.unit || `${u.num} — ${u.name}` === uploadPrefill.unit
      );
      setUnit(unitMatch ? unitMatch.num : uploadPrefill.unit || '');
      const parts = [match.name, uploadPrefill.semester, uploadPrefill.unit].filter(Boolean);
      setPreselectText(`Preselected from Unit Coverage: ${parts.join(' · ')}`);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [uploadPrefill]);

  useEffect(() => {
    if (!uploadPrefill?.subject && !semester && state.curriculum.semesters.length > 0) {
      setSemester(state.curriculum.semesters[0]);
    }
  }, [uploadPrefill, semester, state.curriculum.semesters]);

  const activeSubjectObj = state.curriculum.subjects.find((s) => s.name === selectedSubject);
  const availableSemesters =
    activeSubjectObj && activeSubjectObj.semesters.length > 0
      ? activeSubjectObj.semesters
      : state.curriculum.semesters;
  const availableUnits =
    activeSubjectObj && semester && activeSubjectObj.units[semester]
      ? activeSubjectObj.units[semester]
      : [];

  const handleSelectSubject = (subjName: string) => {
    setSelectedSubject(subjName);
    setErrors((prev) => ({ ...prev, subject: false }));
    const subj = state.curriculum.subjects.find((s) => s.name === subjName);
    const sems = subj && subj.semesters.length > 0 ? subj.semesters : state.curriculum.semesters;
    const nextSem = sems.includes(semester) ? semester : sems[0] || '';
    setSemester(nextSem);
    const nextUnits = subj?.units[nextSem] || [];
    setUnit(nextUnits[0]?.num || '');
  };

  const resetFileInputElement = () => {
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleFile = async (file: File) => {
    setFileError('');
    setShowFilePreview(false);
    const sizeLabel =
      file.size < 1024 * 1024
        ? `${Math.max(1, Math.round(file.size / 1024))} KB`
        : `${(file.size / (1024 * 1024)).toFixed(2)} MB`;

    // 1. Validate actual first four bytes via FileReader (25 50 44 46 / %PDF)
    const sigCheck = await validatePdfFileSignature(file);
    if (!sigCheck.valid) {
      setFileError(
        sigCheck.errorMessage ||
          'Security Alert: Invalid file signature. Only authentic PDF files (%PDF / 25 50 44 46) are permitted.'
      );
      setSelectedFile({
        name: file.name,
        sizeLabel,
        pages: 0,
        valid: false,
        hexSignature: sigCheck.hexSignature,
      });
      setUploadProgress(100);
      resetFileInputElement();
      return;
    }

    const maxBytes = 25 * 1024 * 1024;
    if (file.size > maxBytes) {
      setFileError('File exceeds the 25 MB upload limit. Please compress your PDF and retry.');
      setSelectedFile({
        name: file.name,
        sizeLabel,
        pages: 0,
        valid: false,
        hexSignature: sigCheck.hexSignature,
      });
      setUploadProgress(100);
      resetFileInputElement();
      return;
    }

    // 2. Server-side header re-verification when Express backend is connected
    try {
      const headerSlice = await file.slice(0, 16).arrayBuffer();
      const headerHex = Array.from(new Uint8Array(headerSlice))
        .map((b) => b.toString(16).toUpperCase().padStart(2, '0'))
        .join('');
      const serverCheckRes = await fetch('/api/notes/validate-pdf', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ filename: file.name, sizeBytes: file.size, headerHex }),
      });
      const contentType = (serverCheckRes.headers.get('content-type') || '').toLowerCase();
      if (contentType.includes('application/json') && !serverCheckRes.ok) {
        const errData = (await serverCheckRes.json()) as { error?: string };
        setFileError(
          errData.error || 'Server rejected file signature. Only valid %PDF files are allowed.'
        );
        setSelectedFile({
          name: file.name,
          sizeLabel,
          pages: 0,
          valid: false,
          hexSignature: sigCheck.hexSignature,
        });
        setUploadProgress(100);
        resetFileInputElement();
        return;
      }
    } catch {
      // Backend optional in offline demo mode; FileReader verification already passed
    }

    setExtractingPdf(true);
    setUploadProgress(40);
    const previewUrl = URL.createObjectURL(file);

    try {
      const info = await extractPdfContent(file, {
        title: title.trim() || file.name.replace(/\.pdf$/i, ''),
        subject: selectedSubject,
        unit,
      });
      setSelectedFile({
        fileObj: file,
        name: file.name,
        sizeLabel,
        pages: info.pageCount,
        valid: true,
        hexSignature: sigCheck.hexSignature,
        extractedText: info.extractedText,
        pagesContent: info.pagesContent,
        hasReadableText: info.hasReadableText,
        previewUrl,
      });
      setUploadProgress(100);
      setShowFilePreview(true);
    } catch {
      const sizeMb = Math.max(0.1, file.size / (1024 * 1024));
      const estimatedPages = Math.max(1, Math.min(45, Math.round(sizeMb * 6)));
      setSelectedFile({
        fileObj: file,
        name: file.name,
        sizeLabel,
        pages: estimatedPages,
        valid: true,
        hexSignature: sigCheck.hexSignature,
        hasReadableText: false,
        previewUrl,
      });
      setUploadProgress(100);
    } finally {
      setExtractingPdf(false);
    }
  };

  const handleLoadSamplePdf = () => {
    setFileError('');
    const sampleTitle = title.trim() || 'Java_Unit3_Packages_Collections.pdf';
    const sampleText =
      'Programming in Java Unit 3: Packages, Access Modifiers, and Collections Framework (ArrayList, HashMap, HashSet, Iterator). Covers Comparable vs Comparator and Fail-Fast iterators.';
    const samplePdfContent = `%PDF-1.4
1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj
2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj
3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >> endobj
4 0 obj << /Length 120 >> stream
BT /F1 12 Tf 50 740 Td (NoteNest Sample Lecture PDF - ${sampleTitle.replace(/[()\\]/g, '')}) Tj ET
endstream endobj
5 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj
xref
0 6
0000000000 65535 f 
trailer << /Size 6 /Root 1 0 R >>
startxref
380
%%EOF`;
    const sampleBlob = new File(
      [samplePdfContent],
      sampleTitle.endsWith('.pdf') ? sampleTitle : `${sampleTitle.replace(/\s+/g, '_')}.pdf`,
      { type: 'application/pdf' }
    );
    const previewUrl = URL.createObjectURL(sampleBlob);

    setSelectedFile({
      fileObj: sampleBlob,
      name: sampleBlob.name,
      sizeLabel: '1.40 MB',
      pages: 10,
      valid: true,
      hexSignature: '25 50 44 46',
      extractedText: sampleText,
      hasReadableText: true,
      previewUrl,
      pagesContent: [
        {
          sectionTag: `${activeSubjectObj?.code || 'NOTE'} · SAMPLE PDF`,
          heading: title.trim() || 'Sample Lecture Notes PDF',
          body: sampleText,
        },
      ],
    });
    setUploadProgress(100);
    setShowFilePreview(true);
  };

  const handleSaveInlineSubject = () => {
    const trimmed = newSubjName.trim();
    if (!trimmed) {
      setInlineSubjErr('Please enter a subject name.');
      return;
    }
    setInlineSubjErr('');
    const existing = state.curriculum.subjects.find(
      (s) => s.name.toLowerCase() === trimmed.toLowerCase()
    );
    const targetSem = semester || state.curriculum.semesters[0] || 'Semester 1';
    const subj = existing || addSubject(trimmed, newSubjCode.trim() || 'NEW101', [targetSem]);
    setNewSubjName('');
    setNewSubjCode('');
    setShowAddSubj(false);
    setSelectedSubject(subj.name);
    if (!subj.semesters.includes(targetSem) && subj.semesters.length > 0) {
      setSemester(subj.semesters[0]);
    } else {
      setSemester(targetSem);
    }
    setUnit((subj.units[targetSem] || [])[0]?.num || '');
    setErrors((prev) => ({ ...prev, subject: false }));
  };

  const handleSaveInlineSemester = () => {
    const trimmed = newSemName.trim();
    if (!trimmed) {
      setInlineSemErr('Please enter a semester name.');
      return;
    }
    setInlineSemErr('');
    addSemester(trimmed);
    if (activeSubjectObj) {
      associateSubjectSemester(activeSubjectObj.id, trimmed);
    }
    setSemester(trimmed);
    setUnit('');
    setNewSemName('');
    setShowAddSem(false);
    setErrors((prev) => ({ ...prev, semester: false }));
  };

  const handleSaveInlineUnit = () => {
    const num = newUnitNum.trim();
    const topic = newUnitTopic.trim();
    if (!num || !topic) {
      setInlineUnitErr('Please enter both unit number and topic.');
      return;
    }
    if (!activeSubjectObj) {
      setInlineUnitErr('Please select or add a subject first.');
      return;
    }
    setInlineUnitErr('');
    const targetSem = semester || state.curriculum.semesters[0] || 'Semester 1';
    addUnit(activeSubjectObj.id, targetSem, { num, name: topic });
    setUnit(num);
    setNewUnitNum('');
    setNewUnitTopic('');
    setShowAddUnit(false);
    setErrors((prev) => ({ ...prev, unit: false }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;

    const finalTitle = title.trim();
    const finalSubject = selectedSubject.trim();
    const finalSemester = semester.trim();
    const finalUnit = unit.trim();

    const nextErrors = {
      title: !finalTitle,
      subject: !finalSubject,
      semester: !finalSemester,
      unit: !finalUnit,
    };
    setErrors(nextErrors);

    if (!selectedFile || !selectedFile.valid) {
      if (!fileError) {
        setFileError('Please select a valid PDF file (%PDF / 25 50 44 46) under 25 MB before submitting.');
      }
      return;
    }
    if (nextErrors.title || nextErrors.subject || nextErrors.semester || nextErrors.unit) {
      return;
    }

    setIsSubmitting(true);
    const tagList = tags
      .split(',')
      .map((t) => t.trim().replace(/^#/, ''))
      .filter(Boolean);

    const subjCode = activeSubjectObj?.code || 'ENG101';
    const descText =
      description.trim() ||
      `Peer-contributed ${finalSubject} notes for ${finalSemester} (${finalUnit}).`;

    const hasReadableText = Boolean(selectedFile.hasReadableText);
    const fallbackPages: NotePageContent[] =
      selectedFile.pagesContent && selectedFile.pagesContent.length > 0
        ? selectedFile.pagesContent
        : hasReadableText
        ? [
            {
              sectionTag: `${subjCode} · ${finalUnit.toUpperCase()} SUBMISSION`,
              heading: finalTitle,
              body: descText,
              codeOrFormula: `// ${finalSubject} (${finalSemester}) — Uploaded by ${state.user.name}`,
              subheading: 'Syllabus Coverage & Key Takeaways',
              subBody: `Structured notes prepared for ${finalSubject} ${finalUnit}. Ready for Class Representative verification.`,
            },
          ]
        : [];

    let storagePath = `indexeddb/${Date.now()}/${selectedFile.name}`;
    let cloudFileUrl: string | undefined;

    try {
      if (selectedFile.fileObj) {
        await savePdfBlob(storagePath, selectedFile.fileObj, selectedFile.name);
      }
    } catch {
      if (!isSupabaseConfigured) {
        showToast('IndexedDB unavailable; metadata saved without raw PDF binary.', 'warning');
      }
    }

    if (isSupabaseConfigured && selectedFile.fileObj) {
      const uploadResult = await uploadPdfToSupabaseStorage(selectedFile.fileObj);
      if ('error' in uploadResult) {
        setIsSubmitting(false);
        showToast(`Cloud PDF upload failed: ${uploadResult.error}`, 'error');
        return;
      }
      cloudFileUrl = uploadResult.fileUrl;
      storagePath = uploadResult.storagePath;
    }

    const created = await submitNoteUpload({
      title: finalTitle,
      description: descText,
      subject: finalSubject,
      semester: finalSemester,
      unit: finalUnit,
      fileType,
      filename: selectedFile.name,
      file_url: cloudFileUrl,
      storage_path: storagePath,
      uploader_email: state.user.email,
      pages: selectedFile.pages,
      size: selectedFile.sizeLabel,
      contributor: state.user.name,
      dept: state.user.department.split('·')[0].trim() || 'B.Tech CSE',
      tags: tagList.length
        ? tagList
        : [
            finalSubject.toLowerCase().split(' ')[0],
            finalUnit.toLowerCase().replace(/\s+/g, ''),
          ],
      snippet: `${subjCode} · ${finalUnit}: ${finalTitle}`,
      pagesContent: fallbackPages,
      rawPdfText: hasReadableText ? selectedFile.extractedText || '' : '',
      hasReadableText,
    });

    setIsSubmitting(false);
    setSubmittedNoteId(created.id);
  };

  const handleResetForm = () => {
    setTitle('');
    setSelectedSubject('');
    setSemester(state.curriculum.semesters[0] || 'Semester 1');
    setUnit('');
    setDescription('');
    setTags('');
    setSelectedFile(null);
    setUploadProgress(0);
    setErrors({});
    setFileError('');
    setShowFilePreview(false);
    setSubmittedNoteId(null);
    resetFileInputElement();
  };

  return (
    <main className="flex-1 min-w-0 max-w-3xl w-full mx-auto px-gutter-md md:px-gutter-xl py-gutter-xl flex flex-col gap-gutter-lg">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-gutter-sm">
        <div className="flex flex-col gap-gutter-xs">
          <h1 className="font-headline text-headline-lg-mobile md:text-headline-lg text-[#F5F0E7]">
            Upload Notes
          </h1>
          <p className="font-body text-body-md text-[#E4CFC9]">
            Share verified PDF notes with your batchmates. Files are stored in IndexedDB and checked for authentic PDF headers.
          </p>
        </div>
        {state.user.role === 'moderator' && (
          <button
            type="button"
            onClick={() => navigate('manage')}
            className="btn-interactive self-start sm:self-auto inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded-lg border border-[#D98B78]/35 bg-[#1E0A11]/80 text-[#F5F0E7] hover:border-[#FFB49A] font-label text-label-md whitespace-nowrap"
          >
            <span className="material-symbols-outlined text-[16px] text-[#FFB49A]" aria-hidden="true">
              tune
            </span>
            <span>Manage Subjects &amp; Units</span>
          </button>
        )}
      </div>

      {/* Review & Security Policy Banner */}
      <div className="luminous-panel-soft rounded-lg p-gutter-md flex items-start gap-gutter-sm">
        <span
          className="material-symbols-outlined text-[#511D2B] text-[22px] shrink-0"
          aria-hidden="true"
        >
          verified_user
        </span>
        <div className="flex flex-col gap-gutter-xs">
          <span className="font-title text-title-sm text-[#252322]">
            Signature Verification &amp; Class Rep Review
          </span>
          <p className="font-body text-body-sm text-[#57524C]">
            Every file&apos;s first four bytes are checked for the authentic PDF signature (%PDF / hex 25 50 44 46) to reject renamed executables. Valid PDFs enter Pending review until approved by a Class Representative.
          </p>
        </div>
      </div>

      {/* Gap Finder Preselection Notice */}
      {preselectText && !submittedNoteId && (
        <div className="bg-brass-container border border-[#D98B78]/45 rounded-lg p-gutter-md flex items-center gap-gutter-sm">
          <span
            className="material-symbols-outlined text-on-brass-container text-[20px]"
            aria-hidden="true"
          >
            find_in_page
          </span>
          <span className="font-body text-body-sm text-on-brass-container">{preselectText}</span>
        </div>
      )}

      {!submittedNoteId ? (
        <form
          onSubmit={handleSubmit}
          noValidate
          className="luminous-panel border-t-2 border-t-[#D98B78] rounded-lg p-gutter-lg flex flex-col gap-gutter-lg"
        >
          {/* PDF Drag & Drop Zone */}
          <div className="flex flex-col gap-gutter-sm">
            <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
              <span className="font-label text-label-md text-light-on-surface">PDF Document *</span>
              <span className="font-mono text-mono-sm text-light-on-surface-variant">
                Accepts genuine .pdf (%PDF · 25 50 44 46) up to 25 MB
              </span>
            </div>
            <div
              tabIndex={0}
              role="button"
              aria-label="Select PDF file to upload"
              onClick={() => fileInputRef.current?.click()}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  fileInputRef.current?.click();
                }
              }}
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIsDragging(false);
                const dropped = e.dataTransfer.files?.[0];
                if (dropped) void handleFile(dropped);
              }}
              className={`border-2 border-dashed rounded-lg p-gutter-lg flex flex-col items-center text-center gap-gutter-sm cursor-pointer transition-all duration-state-change ${
                isDragging
                  ? 'border-[#D98B78] bg-[#FFE8DF]/55 shadow-[0_0_24px_-6px_rgba(255,180,154,0.45)]'
                  : 'border-[#D9D0C3] bg-[#F5F0E7]/70 hover:border-[#D98B78] hover:bg-[#FAF3EB]/80'
              }`}
            >
              <span
                className="material-symbols-outlined text-[#511D2B] text-[34px]"
                aria-hidden="true"
              >
                picture_as_pdf
              </span>
              <p className="font-title text-title-sm text-light-on-surface">
                Drag and drop your PDF here, or click to select
              </p>
              <p className="font-body text-body-sm text-light-on-surface-variant">
                Reads actual file header bytes and extracts text automatically for the AI Study Assistant.
              </p>
              <input
                ref={fileInputRef}
                type="file"
                accept=".pdf,application/pdf"
                className="sr-only"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void handleFile(f);
                }}
              />
            </div>

            <div className="flex items-center justify-end">
              <button
                type="button"
                onClick={handleLoadSamplePdf}
                className="font-label text-label-sm text-light-primary hover:underline"
              >
                Or attach sample lecture PDF for quick testing
              </button>
            </div>

            {/* Red Security Alert on Invalid Signature / Executable Rejection */}
            {fileError && (
              <div
                role="alert"
                className="bg-[#9E2A2B] text-white border border-[#5C1314] rounded-md px-gutter-md py-gutter-sm font-body text-body-sm flex items-start gap-gutter-sm shadow-sm"
              >
                <span className="material-symbols-outlined text-[20px] shrink-0 mt-0.5" aria-hidden="true">
                  gpp_bad
                </span>
                <div className="flex flex-col gap-0.5">
                  <strong className="font-title text-title-sm text-white">
                    File Rejected — Invalid Signature
                  </strong>
                  <span>{fileError}</span>
                </div>
              </div>
            )}

            {/* Selected File & Upload Progress + Inline PDF Preview */}
            {selectedFile && (
              <div className="bg-light-surface-container-low border border-light-outline-variant rounded p-gutter-md flex flex-col gap-gutter-sm">
                <div className="flex items-center justify-between gap-gutter-sm">
                  <div className="flex items-center gap-gutter-sm min-w-0">
                    <span
                      className={`material-symbols-outlined text-[22px] shrink-0 ${
                        selectedFile.valid ? 'text-success' : 'text-light-error'
                      }`}
                      aria-hidden="true"
                    >
                      {selectedFile.valid ? 'verified' : 'dangerous'}
                    </span>
                    <div className="flex flex-col min-w-0">
                      <span className="font-title text-title-sm text-light-on-surface truncate">
                        {selectedFile.name}
                      </span>
                      <span className="font-mono text-mono-sm text-light-on-surface-variant tabular-nums">
                        {selectedFile.sizeLabel} ·{' '}
                        {extractingPdf
                          ? 'Reading PDF content…'
                          : selectedFile.valid
                          ? `Signature ${selectedFile.hexSignature || '25 50 44 46'} (%PDF) · ${selectedFile.pages} pages · ${
                              selectedFile.hasReadableText
                                ? 'Text extracted'
                                : 'Scanned / image PDF (OCR needed for AI)'
                            }`
                          : `Rejected signature (${selectedFile.hexSignature || 'invalid'})`}
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-gutter-xs shrink-0">
                    {selectedFile.valid && selectedFile.previewUrl && (
                      <button
                        type="button"
                        onClick={() => setShowFilePreview((v) => !v)}
                        className="px-gutter-sm py-1 rounded border border-[#D9D0C3] bg-[#FCF9F2] text-[#252322] hover:border-[#D98B78] font-label text-label-sm"
                      >
                        {showFilePreview ? 'Hide Preview' : 'Preview PDF'}
                      </button>
                    )}
                    <span className="font-mono text-mono-sm text-light-primary tabular-nums">
                      {selectedFile.valid ? `${uploadProgress}%` : 'Blocked'}
                    </span>
                  </div>
                </div>
                <div className="w-full h-2 rounded-full bg-light-surface-container-high overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-200 ${
                      selectedFile.valid ? 'bg-light-primary' : 'bg-light-error'
                    }`}
                    style={{ width: `${selectedFile.valid ? uploadProgress : 100}%` }}
                  />
                </div>
                {showFilePreview && selectedFile.valid && selectedFile.previewUrl && (
                  <iframe
                    title={`Preview of ${selectedFile.name}`}
                    src={selectedFile.previewUrl}
                    className="w-full h-72 rounded border border-[#D9D0C3] bg-white mt-gutter-xs"
                  />
                )}
              </div>
            )}
          </div>

          {/* Metadata Fields */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-md">
            <label className="md:col-span-2 flex flex-col gap-gutter-xs">
              <span className="font-label text-label-md text-light-on-surface">Note Title *</span>
              <input
                type="text"
                value={title}
                onChange={(e) => {
                  setTitle(e.target.value);
                  if (e.target.value.trim()) setErrors((prev) => ({ ...prev, title: false }));
                }}
                placeholder="e.g., Exception Handling & Custom Exceptions in Java"
                className="w-full px-gutter-md py-gutter-sm rounded luminous-input text-body-md text-light-on-surface"
              />
              {errors.title && (
                <span role="alert" className="font-body text-body-sm text-light-error">
                  Please give your notes a clear title so students know what topic is covered.
                </span>
              )}
            </label>

            {/* Searchable Subject Combobox + Add Subject */}
            <div className="md:col-span-2 flex flex-col gap-gutter-xs">
              <label
                htmlFor="upload-subject-select"
                className="font-label text-label-md text-light-on-surface"
              >
                Subject *
              </label>
              <div className="flex flex-col sm:flex-row gap-gutter-sm items-stretch sm:items-center">
                <SearchableSelect
                  id="upload-subject-select"
                  className="flex-1"
                  value={selectedSubject}
                  placeholder="Search or select subject…"
                  options={state.curriculum.subjects.map((s) => ({
                    value: s.name,
                    label: s.name,
                    meta: s.code,
                  }))}
                  onChange={handleSelectSubject}
                  addNewLabel="Add new subject"
                  onAddNew={(draft) => {
                    if (draft) setNewSubjName(draft);
                    setShowAddSubj(true);
                  }}
                />
                <button
                  type="button"
                  onClick={() => setShowAddSubj((v) => !v)}
                  className="inline-flex items-center justify-center gap-gutter-xs px-gutter-md py-gutter-sm rounded border border-[#D98B78] text-[#511D2B] hover:bg-[#511D2B] hover:text-[#F5F0E7] font-label text-label-md whitespace-nowrap shrink-0 transition-colors duration-state-change"
                >
                  <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                    add
                  </span>
                  <span>Add Subject</span>
                </button>
              </div>

              {errors.subject && (
                <span role="alert" className="font-body text-body-sm text-light-error">
                  Please choose or add the subject for these notes.
                </span>
              )}

              {showAddSubj && (
                <div className="mt-gutter-xs bg-light-surface-container-low border border-light-outline-variant rounded p-gutter-md flex flex-col gap-gutter-sm">
                  <span className="font-title text-title-sm text-light-on-surface">
                    Add New Subject
                  </span>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-gutter-sm">
                    <input
                      type="text"
                      value={newSubjName}
                      onChange={(e) => setNewSubjName(e.target.value)}
                      placeholder="Subject name (e.g., Operating Systems)"
                      className="sm:col-span-2 px-gutter-sm py-gutter-xs rounded bg-light-surface border border-light-outline-variant text-body-sm text-light-on-surface"
                    />
                    <input
                      type="text"
                      value={newSubjCode}
                      onChange={(e) => setNewSubjCode(e.target.value)}
                      placeholder="Code (e.g., CS204)"
                      className="px-gutter-sm py-gutter-xs rounded bg-light-surface border border-light-outline-variant text-body-sm text-light-on-surface"
                    />
                  </div>
                  {inlineSubjErr && (
                    <span className="font-body text-body-sm text-light-error">{inlineSubjErr}</span>
                  )}
                  <div className="flex justify-end gap-gutter-xs">
                    <button
                      type="button"
                      onClick={() => setShowAddSubj(false)}
                      className="px-gutter-sm py-gutter-xs rounded border border-light-outline-variant font-label text-label-sm"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={handleSaveInlineSubject}
                      className="px-gutter-md py-gutter-xs rounded bg-light-primary text-light-on-primary font-label text-label-sm"
                    >
                      Save &amp; Select
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Dynamic Semester + Add Semester */}
            <div className="md:col-span-2 grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
              <div className="flex flex-col gap-gutter-xs">
                <label
                  htmlFor="note-semester"
                  className="font-label text-label-md text-light-on-surface"
                >
                  Semester *
                </label>
                <div className="flex gap-gutter-xs items-center">
                  <select
                    id="note-semester"
                    value={semester}
                    onChange={(e) => {
                      const nextSem = e.target.value;
                      setSemester(nextSem);
                      setErrors((prev) => ({ ...prev, semester: false }));
                      const nextUnits = activeSubjectObj?.units[nextSem] || [];
                      setUnit(nextUnits[0]?.num || '');
                    }}
                    className="flex-1 min-w-0 px-gutter-sm py-gutter-sm rounded luminous-input text-body-md text-light-on-surface"
                  >
                    <option value="">Select semester…</option>
                    {availableSemesters.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => setShowAddSem((v) => !v)}
                    className="px-gutter-sm py-gutter-sm rounded border border-light-outline-variant hover:border-light-primary text-light-primary font-label text-label-sm whitespace-nowrap shrink-0"
                  >
                    + Add Semester
                  </button>
                </div>
                {errors.semester && (
                  <span role="alert" className="font-body text-body-sm text-light-error">
                    Please select or add a semester.
                  </span>
                )}
                {showAddSem && (
                  <div className="mt-gutter-xs bg-light-surface-container-low border border-light-outline-variant rounded p-gutter-sm flex flex-col gap-gutter-xs">
                    <input
                      type="text"
                      value={newSemName}
                      onChange={(e) => setNewSemName(e.target.value)}
                      placeholder="e.g., Semester 4"
                      className="w-full px-gutter-sm py-gutter-xs rounded bg-light-surface border border-light-outline-variant text-body-sm text-light-on-surface"
                    />
                    {inlineSemErr && (
                      <span className="font-body text-body-sm text-light-error">
                        {inlineSemErr}
                      </span>
                    )}
                    <div className="flex justify-end gap-gutter-xs">
                      <button
                        type="button"
                        onClick={() => setShowAddSem(false)}
                        className="px-gutter-sm py-0.5 rounded border border-light-outline-variant font-label text-label-sm"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={handleSaveInlineSemester}
                        className="px-gutter-sm py-0.5 rounded bg-light-primary text-light-on-primary font-label text-label-sm"
                      >
                        Add
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Dynamic Unit + Add Unit */}
              <div className="flex flex-col gap-gutter-xs">
                <label
                  htmlFor="note-unit"
                  className="font-label text-label-md text-light-on-surface"
                >
                  Unit *
                </label>
                <div className="flex gap-gutter-xs items-center">
                  <select
                    id="note-unit"
                    value={unit}
                    onChange={(e) => {
                      setUnit(e.target.value);
                      if (e.target.value) setErrors((prev) => ({ ...prev, unit: false }));
                    }}
                    className="flex-1 min-w-0 px-gutter-sm py-gutter-sm rounded luminous-input text-body-md text-light-on-surface"
                  >
                    <option value="">Select unit…</option>
                    {availableUnits.map((u) => (
                      <option key={u.num} value={u.num}>
                        {u.num} — {u.name}
                      </option>
                    ))}
                    {unit && !availableUnits.some((u) => u.num === unit) && (
                      <option value={unit}>{unit}</option>
                    )}
                  </select>
                  <button
                    type="button"
                    onClick={() => setShowAddUnit((v) => !v)}
                    className="px-gutter-sm py-gutter-sm rounded border border-light-outline-variant hover:border-light-primary text-light-primary font-label text-label-sm whitespace-nowrap shrink-0"
                  >
                    + Add Unit
                  </button>
                </div>
                {errors.unit && (
                  <span role="alert" className="font-body text-body-sm text-light-error">
                    Please select or add a unit.
                  </span>
                )}
                {showAddUnit && (
                  <div className="mt-gutter-xs bg-light-surface-container-low border border-light-outline-variant rounded p-gutter-sm flex flex-col gap-gutter-xs">
                    <div className="grid grid-cols-3 gap-gutter-xs">
                      <input
                        type="text"
                        value={newUnitNum}
                        onChange={(e) => setNewUnitNum(e.target.value)}
                        placeholder="Unit 5"
                        className="px-gutter-sm py-gutter-xs rounded bg-light-surface border border-light-outline-variant text-body-sm text-light-on-surface"
                      />
                      <input
                        type="text"
                        value={newUnitTopic}
                        onChange={(e) => setNewUnitTopic(e.target.value)}
                        placeholder="Unit topic name"
                        className="col-span-2 px-gutter-sm py-gutter-xs rounded bg-light-surface border border-light-outline-variant text-body-sm text-light-on-surface"
                      />
                    </div>
                    {inlineUnitErr && (
                      <span className="font-body text-body-sm text-light-error">
                        {inlineUnitErr}
                      </span>
                    )}
                    <div className="flex justify-end gap-gutter-xs">
                      <button
                        type="button"
                        onClick={() => setShowAddUnit(false)}
                        className="px-gutter-sm py-0.5 rounded border border-light-outline-variant font-label text-label-sm"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={handleSaveInlineUnit}
                        className="px-gutter-sm py-0.5 rounded bg-light-primary text-light-on-primary font-label text-label-sm"
                      >
                        Add Unit
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>

            <label className="md:col-span-2 flex flex-col gap-gutter-xs">
              <span className="font-label text-label-md text-light-on-surface">
                Short Description
              </span>
              <textarea
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Briefly describe what chapters, theorems, or lab exercises are included…"
                className="w-full px-gutter-md py-gutter-sm rounded luminous-input text-body-md text-light-on-surface"
              />
            </label>

            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-md text-light-on-surface">Tags</span>
              <input
                type="text"
                value={tags}
                onChange={(e) => setTags(e.target.value)}
                placeholder="e.g., java, interfaces, exam-prep"
                className="w-full px-gutter-md py-gutter-sm rounded luminous-input text-body-md text-light-on-surface"
              />
            </label>

            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-md text-light-on-surface">Format</span>
              <select
                value={fileType}
                onChange={(e) => setFileType(e.target.value as 'PDF' | 'Slides')}
                className="w-full px-gutter-sm py-gutter-sm rounded luminous-input text-body-md text-light-on-surface"
              >
                <option value="PDF">Handwritten / Typed PDF</option>
                <option value="Slides">Lecture Slides PDF</option>
              </select>
            </label>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-gutter-sm pt-gutter-sm border-t border-[#D9D0C3]">
            <button
              type="button"
              disabled={isSubmitting}
              onClick={() => navigate('home')}
              className="btn-interactive px-gutter-md py-gutter-sm rounded border border-[#D9D0C3] text-[#252322] hover:border-[#D98B78] font-label text-label-lg disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting || extractingPdf}
              className="btn-interactive px-gutter-lg py-gutter-sm rounded bg-gradient-to-r from-[#511D2B] to-[#3A121D] text-[#F5F0E7] border border-[#D98B78]/65 hover:border-[#FFB49A] font-label text-label-lg disabled:opacity-50"
            >
              {isSubmitting ? 'Submitting…' : 'Submit for Review'}
            </button>
          </div>
        </form>
      ) : (
        <section className="luminous-panel border-t-2 border-t-[#D98B78] rounded-lg p-gutter-xl text-center flex flex-col items-center gap-gutter-md">
          <div className="w-12 h-12 rounded-full bg-success-container text-on-success-container flex items-center justify-center">
            <span className="material-symbols-outlined text-[28px]" aria-hidden="true">
              check_circle
            </span>
          </div>
          <span
            role="status"
            className="inline-flex items-center gap-gutter-xs px-gutter-md py-0.5 rounded-full bg-warning-container text-on-warning-container font-label text-label-sm"
          >
            <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
              schedule
            </span>
            <span>Pending Review</span>
          </span>
          <h2 className="font-headline text-headline-md text-light-on-surface">
            Your notes are submitted for Class Rep review.
          </h2>
          <p className="font-body text-body-md text-light-on-surface-variant max-w-md">
            Pending notes are visible in My Contributions and the Class Representative Review Queue, and become visible in public Browse Notes once approved.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-gutter-sm">
            <button
              type="button"
              onClick={handleResetForm}
              className="px-gutter-md py-gutter-sm rounded border border-light-outline-variant text-light-on-surface font-label text-label-lg hover:border-light-primary"
            >
              Upload Another
            </button>
            <button
              type="button"
              onClick={() => navigate('contributions')}
              className="px-gutter-md py-gutter-sm rounded border border-light-primary text-light-primary font-label text-label-lg hover:bg-light-surface-container-low"
            >
              View My Contributions
            </button>
            <button
              type="button"
              onClick={() => navigate('details', { noteId: submittedNoteId })}
              className="px-gutter-md py-gutter-sm rounded bg-light-primary text-light-on-primary font-label text-label-lg hover:bg-light-primary-container"
            >
              Open Note Details
            </button>
          </div>
        </section>
      )}
    </main>
  );
}
