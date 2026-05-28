import React, { useState, useEffect } from 'react';
import { 
  BookOpen, Award, Trophy, History, User, Plus, Trash2, 
  Upload, CheckCircle2, XCircle, LogOut, AlertCircle, 
  ChevronLeft, ChevronRight, GraduationCap, Clock, HelpCircle, 
  RefreshCw, FileSpreadsheet, Lock, Sparkles, UserCheck, Search, Check, Timer, Download, FileText
} from 'lucide-react';
import { User as UserType, Subject, Question, ExamSession, ExamResult } from './types';
import LeaderboardView from './components/LeaderboardView';
import * as XLSX from 'xlsx';

export default function App() {
  // Current user state (stored in localStorage for session restoration)
  const [currentUser, setCurrentUser] = useState<UserType | null>(() => {
    const saved = localStorage.getItem('cbt_user');
    return saved ? JSON.parse(saved) : null;
  });

  // Authentication mode states: 'login' | 'register'
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
  const [authRole, setAuthRole] = useState<'student' | 'lecturer' | 'admin'>('student');
  const [emailInput, setEmailInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [nameInput, setNameInput] = useState('');
  const [nimInput, setNimInput] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [authSuccess, setAuthSuccess] = useState<string | null>(null);

  // App Master data states
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [questionsCountMap, setQuestionsCountMap] = useState<Record<string, number>>({});
  const [historyResults, setHistoryResults] = useState<ExamResult[]>([]);
  
  // Dashboard & Navigation context states
  const [activeTab, setActiveTab] = useState<'dashboard' | 'leaderboard' | 'history' | 'manage_subjects' | 'manage_questions'>('dashboard');
  const [isLoading, setIsLoading] = useState(false);
  const [generalError, setGeneralError] = useState<string | null>(null);
  const [leaderboardRefresh, setLeaderboardRefresh] = useState(0);

  // CBT Live Exam Mode state (restored from localStorage)
  const [activeExam, setActiveExam] = useState<{
    sessionId: string;
    subjectName: string;
    questions: Omit<Question, 'correct_option'>[];
    currentIndex: number;
    answers: Record<string, string>;
    doubted?: Record<string, boolean>;
    materialFilename?: string;
    materialPdfUrl?: string;
  } | null>(() => {
    const saved = localStorage.getItem('cbt_active_exam');
    return saved ? JSON.parse(saved) : null;
  });
  
  // Sync active exam to localStorage
  useEffect(() => {
    if (activeExam) {
      localStorage.setItem('cbt_active_exam', JSON.stringify(activeExam));
    } else {
      localStorage.removeItem('cbt_active_exam');
    }
  }, [activeExam]);

  // Exam Countdown Timer (60 minutes = 3600 seconds)
  const [examTimeLeft, setExamTimeLeft] = useState<number>(3600);

  // Auto-submit exam when time runs out without any user click/confirmation
  const handleAutoSubmitExam = async (sessionId: string) => {
    try {
      setIsSubmittingExam(true);
      const response = await fetch('/api/exams/submit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ session_id: sessionId })
      });

      const data = await response.json();
      if (!response.ok) {
        showCustomAlert('Waktu Habis', data.error || 'Waktu ujian telah habis. Lembar ujian gagal diproses secara otomatis.');
        return;
      }

      // Success
      setExamSubmittedResult(data.result);
      setActiveExam(null); // Clean active session
      localStorage.removeItem(`cbt_start_time_${sessionId}`);
      setLeaderboardRefresh(prev => prev + 1); // Refresh leaderboard
      if (currentUser) {
        fetchStudentHistory(currentUser.id);
      }
      showCustomAlert('Waktu Ujian Habis', 'Waktu ujian Anda telah habis! Jawaban Anda telah disimpan dan dikirim otomatis.');
    } catch (e) {
      showCustomAlert('Waktu Habis', 'Waktu telah habis, namun terjadi gangguan koneksi saat mengirim jawaban otomatis.');
    } finally {
      setIsSubmittingExam(false);
    }
  };

  useEffect(() => {
    if (!activeExam) {
      return;
    }

    const sessionId = activeExam.sessionId;
    let startTimeStr = localStorage.getItem(`cbt_start_time_${sessionId}`);
    
    if (!startTimeStr) {
      startTimeStr = Date.now().toString();
      localStorage.setItem(`cbt_start_time_${sessionId}`, startTimeStr);
    }
    
    const startTime = parseInt(startTimeStr, 10);
    const durationSeconds = 60 * 60; // 60 minutes per exam
    
    const calculateTimeLeft = () => {
      const elapsed = Math.floor((Date.now() - startTime) / 1000);
      const remaining = durationSeconds - elapsed;
      return remaining > 0 ? remaining : 0;
    };

    setExamTimeLeft(calculateTimeLeft());

    const timerInterval = setInterval(() => {
      const remaining = calculateTimeLeft();
      setExamTimeLeft(remaining);

      if (remaining <= 0) {
        clearInterval(timerInterval);
        handleAutoSubmitExam(sessionId);
      }
    }, 1000);

    return () => clearInterval(timerInterval);
  }, [activeExam]);

  const formatTime = (seconds: number) => {
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    const secs = seconds % 60;
    return `${hours > 0 ? String(hours).padStart(2, '0') + ':' : ''}${String(minutes).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  };

  // Custom Alert / Confirm Modal State
  const [modalState, setModalState] = useState<{
    isOpen: boolean;
    type: 'alert' | 'confirm';
    title: string;
    message: string;
    onConfirm?: () => void;
  }>({
    isOpen: false,
    type: 'alert',
    title: '',
    message: ''
  });

  const showCustomAlert = (title: string, message: string) => {
    setModalState({
      isOpen: true,
      type: 'alert',
      title,
      message
    });
  };

  const showCustomConfirm = (title: string, message: string, onConfirm: () => void) => {
    setModalState({
      isOpen: true,
      type: 'confirm',
      title,
      message,
      onConfirm
    });
  };
  
  const [isSubmittingExam, setIsSubmittingExam] = useState(false);
  const [examSubmittedResult, setExamSubmittedResult] = useState<ExamResult | null>(null);

  // Admin & Lecturer Form states
  const [selectedSubjectId, setSelectedSubjectId] = useState<string>('');
  const [subjectQuestions, setSubjectQuestions] = useState<Question[]>([]);
  const [newSubjectName, setNewSubjectName] = useState('');
  const [newSubjectCode, setNewSubjectCode] = useState('');
  
  // Single question form
  const [qText, setQText] = useState('');
  const [qOptA, setQOptA] = useState('');
  const [qOptB, setQOptB] = useState('');
  const [qOptC, setQOptC] = useState('');
  const [qOptD, setQOptD] = useState('');
  const [qCorrect, setQCorrect] = useState<'A' | 'B' | 'C' | 'D'>('A');

  // Bulk Upload states
  const [bulkCsvText, setBulkCsvText] = useState('');
  const [bulkResult, setBulkResult] = useState<{ success: boolean; message: string } | null>(null);
  const [isDraggingExcel, setIsDraggingExcel] = useState(false);
  const [isProcessingFile, setIsProcessingFile] = useState(false);
  const [importerMode, setImporterMode] = useState<'excel' | 'csv' | 'ai'>('ai');

  // AI Generation states
  const [aiTopic, setAiTopic] = useState('');
  const [aiDifficulty, setAiDifficulty] = useState<'mudah' | 'sedang' | 'sulit'>('sedang');
  const [aiNumQuestions, setAiNumQuestions] = useState<number>(5);
  const [useMaterial, setUseMaterial] = useState<boolean>(true);
  const [isGeneratingAI, setIsGeneratingAI] = useState(false);
  const [showExamPdf, setShowExamPdf] = useState(true);

  // Load basic configurations on startup
  useEffect(() => {
    fetchSubjects();
    fetchAllQuestionsMetrics();
    if (currentUser) {
      if (currentUser.role === 'student') {
        fetchStudentHistory(currentUser.id);
      }
    }
  }, [currentUser]);

  // Fetch all registered subjects
  async function fetchSubjects() {
    try {
      const res = await fetch('/api/subjects');
      if (res.ok) {
        const data = await res.json();
        setSubjects(data.subjects || []);
        if (data.subjects && data.subjects.length > 0 && !selectedSubjectId) {
          setSelectedSubjectId(data.subjects[0].id);
        }
      }
    } catch (e) {
      console.error('Gagal mengambil data mata kuliah', e);
    }
  }

  // Fetch all questions to build a metrics map (questions per subject)
  async function fetchAllQuestionsMetrics() {
    try {
      const res = await fetch('/api/questions');
      if (res.ok) {
        const data = await res.json();
        const list: Question[] = data.questions || [];
        const counts: Record<string, number> = {};
        list.forEach(q => {
          counts[q.subject_id] = (counts[q.subject_id] || 0) + 1;
        });
        setQuestionsCountMap(counts);
      }
    } catch (e) {
      console.error('Gagal mengambil metrik soal', e);
    }
  }

  // Fetch individual exam list scores
  async function fetchStudentHistory(studentId: string) {
    try {
      const res = await fetch(`/api/exams/results?student_id=${studentId}`);
      if (res.ok) {
        const data = await res.json();
        setHistoryResults(data.results || []);
      }
    } catch (e) {
      console.error('Gagal mengambil riwayat hasil ujian', e);
    }
  }

  // Fetch specific questions of selected subject (for Lecturer/Admin manager)
  async function fetchSubjectQuestions(subjId: string) {
    if (!subjId) return;
    try {
      setIsLoading(true);
      const res = await fetch(`/api/questions?subject_id=${subjId}`);
      if (res.ok) {
        const data = await res.json();
        setSubjectQuestions(data.questions || []);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setIsLoading(false);
    }
  }

  // Automatically refresh question manager table when subject changes
  useEffect(() => {
    if (currentUser && (currentUser.role === 'admin' || currentUser.role === 'lecturer')) {
      fetchSubjectQuestions(selectedSubjectId);
    }
  }, [selectedSubjectId, currentUser]);

  // Handle Sign In submission
  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthSuccess(null);

    if (!emailInput || !passwordInput) {
      setAuthError('Email dan password wajib diisi.');
      return;
    }

    try {
      setIsLoading(true);
      const response = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: emailInput,
          password: passwordInput,
          role: authRole
        })
      });

      const data = await response.json();
      if (!response.ok) {
        setAuthError(data.error || 'Autentikasi gagal.');
        return;
      }

      // Login success
      const user: UserType = data.user;
      setCurrentUser(user);
      localStorage.setItem('cbt_user', JSON.stringify(user));
      setAuthSuccess(`Selamat datang kembali, ${user.name}!`);
      
      // Default views
      if (user.role === 'student') {
        setActiveTab('dashboard');
      } else {
        setActiveTab('manage_subjects');
      }

      // Reset inputs
      setEmailInput('');
      setPasswordInput('');
    } catch (err) {
      setAuthError('Koneksi server terputus. Silakan coba kembali.');
    } finally {
      setIsLoading(false);
    }
  };

  // Handle Student Registration
  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthSuccess(null);

    if (!nameInput || !emailInput || !nimInput || !passwordInput) {
      setAuthError('Semua formulir pendaftaran wajib diisi.');
      return;
    }

    try {
      setIsLoading(true);
      const response = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: nameInput,
          email: emailInput,
          nim: nimInput,
          password: passwordInput
        })
      });

      const data = await response.json();
      if (!response.ok) {
        setAuthError(data.error || 'Pendaftaran siswa gagal.');
        return;
      }

      setAuthSuccess('Pendaftaran berhasil! Silakan login menggunakan akun baru Anda.');
      setAuthMode('login');
      setAuthRole('student');
      
      // Clean up fields
      setNameInput('');
      setNimInput('');
    } catch (err) {
      setAuthError('Koneksi server gagal saat pendaftaran.');
    } finally {
      setIsLoading(false);
    }
  };

  // Sign out handler
  const handleLogout = () => {
    localStorage.removeItem('cbt_user');
    setCurrentUser(null);
    setActiveExam(null);
    setExamSubmittedResult(null);
    setActiveTab('dashboard');
    setAuthMode('login');
  };

  // Subject Modification handlers
  const handleCreateSubject = async (e: React.FormEvent) => {
    e.preventDefault();
    setGeneralError(null);
    if (!newSubjectName || !newSubjectCode) {
      alert('Nama dan Kode mata kuliah wajib diisi!');
      return;
    }

    try {
      const response = await fetch('/api/subjects', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: newSubjectName, code: newSubjectCode })
      });
      const data = await response.json();
      if (!response.ok) {
        alert(data.error || 'Gagal menyimpan mata kuliah');
        return;
      }
      setNewSubjectName('');
      setNewSubjectCode('');
      fetchSubjects();
    } catch (err) {
      alert('Kesalahan jaringan');
    }
  };

  const handleDeleteSubject = async (id: string, name: string) => {
    showCustomConfirm(
      'Hapus Mata Kuliah',
      `Apakah Anda yakin ingin menghapus mata kuliah "${name}"?\nHati-hati: Seluruh soal terkait juga akan terhapus secara permanen di database.`,
      async () => {
        try {
          const response = await fetch(`/api/subjects/${id}`, { method: 'DELETE' });
          if (response.ok) {
            fetchSubjects();
            fetchAllQuestionsMetrics();
            if (selectedSubjectId === id) {
              setSelectedSubjectId('');
            }
          }
        } catch (e) {
          showCustomAlert('Gagal Hapus', 'Gagal menghapus mata kuliah');
        }
      }
    );
  };

  const handleUploadMaterial = async (subjectId: string, file: File) => {
    if (file.type !== 'application/pdf') {
      alert('Hanya mengizinkan berkas berformat PDF (.pdf) saja!');
      return;
    }

    try {
      setIsLoading(true);
      const reader = new FileReader();
      reader.readAsDataURL(file);
      reader.onload = async () => {
        const base64Data = reader.result as string;

        const response = await fetch(`/api/subjects/${subjectId}/material`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            filename: file.name,
            base64: base64Data
          })
        });

        const data = await response.json();
        setIsLoading(false);
        if (!response.ok) {
          alert(data.error || 'Gagal mengunggah materi.');
        } else {
          showCustomAlert('Sukses', `Berkas materi "${file.name}" berhasil ditautkan ke mata kuliah.`);
          fetchSubjects();
        }
      };
    } catch (e: any) {
      setIsLoading(false);
      alert('Kesalahan pemrosesan berkas: ' + e.message);
    }
  };

  const handleDeleteMaterial = async (subjectId: string) => {
    showCustomConfirm(
      'Hapus Materi PDF',
      'Apakah Anda yakin ingin menghapus dokumen materi mata kuliah ini dari server?',
      async () => {
        try {
          setIsLoading(true);
          const response = await fetch(`/api/subjects/${subjectId}/material`, {
            method: 'DELETE'
          });
          setIsLoading(false);
          if (response.ok) {
            showCustomAlert('Terhapus', 'Berkas materi PDF berhasil dibersihkan.');
            fetchSubjects();
          } else {
            alert('Gagal menghapus berkas materi.');
          }
        } catch (e) {
          setIsLoading(false);
          alert('Masalah koneksi server.');
        }
      }
    );
  };

  // Question Creator Handler
  const handleAddQuestion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSubjectId) {
      alert('Silakan pilih mata kuliah terlebih dahulu');
      return;
    }
    if (!qText || !qOptA || !qOptB || !qOptC || !qOptD) {
      alert('Mohon isi seluruh pertanyaan beserta opsi jawaban lengkap');
      return;
    }

    try {
      const response = await fetch('/api/questions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          subject_id: selectedSubjectId,
          question_text: qText,
          option_a: qOptA,
          option_b: qOptB,
          option_c: qOptC,
          option_d: qOptD,
          correct_option: qCorrect
        })
      });

      const data = await response.json();
      if (!response.ok) {
        alert(data.error || 'Gagal menyimpan soal');
        return;
      }

      // Reload
      fetchSubjectQuestions(selectedSubjectId);
      fetchAllQuestionsMetrics();

      // Reset
      setQText('');
      setQOptA('');
      setQOptB('');
      setQOptC('');
      setQOptD('');
      setQCorrect('A');
    } catch (e) {
      alert('Kesalahan menyimpan soal baru');
    }
  };

  const handleDeleteQuestion = async (qId: string) => {
    try {
      const response = await fetch(`/api/questions/${qId}`, { method: 'DELETE' });
      if (response.ok) {
        fetchSubjectQuestions(selectedSubjectId);
        fetchAllQuestionsMetrics();
      }
    } catch (e) {
      alert('Gagal menghapus pertanyaan');
    }
  };

  // Bulk CSV Question Importer
  const handleBulkUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    setBulkResult(null);
    if (!selectedSubjectId) {
      alert('Silakan tentukan mata kuliah terlebih dahulu');
      return;
    }
    if (!bulkCsvText.trim()) {
      alert('Teks CSV kosong. Silakan salin format data soal terlebih dahulu.');
      return;
    }

    try {
      const response = await fetch('/api/questions/bulk', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          subject_id: selectedSubjectId,
          rawCSV: bulkCsvText
        })
      });

      const data = await response.json();
      if (!response.ok) {
        setBulkResult({ success: false, message: data.error || 'Terjadi kesalahan impor massal' });
      } else {
        setBulkResult({ success: true, message: `Sukses! Berhasil mengunggah massal sejumlah ${data.count} soal ke database.` });
        setBulkCsvText('');
        fetchSubjectQuestions(selectedSubjectId);
        fetchAllQuestionsMetrics();
      }
    } catch (e) {
      setBulkResult({ success: false, message: 'Kesalahan jaringan saat melakukan unggah massal.' });
    }
  };

  // Download Excel template containing headers and custom styled sample questions
  const downloadExcelTemplate = () => {
    try {
      const headers = [
        "Pertanyaan Soal",
        "Pilihan Jawaban A",
        "Pilihan Jawaban B",
        "Pilihan Jawaban C",
        "Pilihan Jawaban D",
        "Kunci Jawaban Benar (A/B/C/D)"
      ];

      const sampleRows = [
        [
          "Siapakah presiden pertama Republik Indonesia?",
          "Ir. Soekarno",
          "Mohammad Hatta",
          "Soeharto",
          "B.J. Habibie",
          "A"
        ],
        [
          "Berapakah hasil perkalian dari 15 dengan 3?",
          "35",
          "40",
          "45",
          "50",
          "C"
        ],
        [
          "Senyawa kimia air dilambangkan dengan rumus?",
          "CO2",
          "H2O",
          "NaCl",
          "O2",
          "B"
        ],
        [
          "Contoh soal: Benar atau Salah, Bumi mengelilingi Matahari?",
          "Benar",
          "Salah",
          "Sama saja",
          "Jawaban tidak tersedia",
          "A"
        ]
      ];

      const data = [headers, ...sampleRows];

      // Convert array of arrays to worksheets
      const ws = XLSX.utils.aoa_to_sheet(data);

      // Define optimized helper column widths for best Excel viewing experience
      ws['!cols'] = [
        { wch: 55 }, // Pertanyaan Soal
        { wch: 22 }, // Pilihan Jawaban A
        { wch: 22 }, // Pilihan Jawaban B
        { wch: 22 }, // Pilihan Jawaban C
        { wch: 22 }, // Pilihan Jawaban D
        { wch: 32 }, // Kunci Jawaban Benar
      ];

      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, "Format Impor Soal CBT");

      // Save formatted file to client
      XLSX.writeFile(wb, "Format_Template_Bank_Soal_CBT.xlsx");
    } catch (error) {
      alert("Gagal mengunduh berkas template Excel: " + error);
    }
  };

  // Process and upload Excel / Sheet file (.xlsx, .xls, .csv)
  const processAndUploadExcel = async (file: File) => {
    if (!selectedSubjectId) {
      alert('Silakan pilih mata kuliah terlebih dahulu');
      return;
    }
    setBulkResult(null);
    setIsProcessingFile(true);

    try {
      const reader = new FileReader();
      reader.onload = async (e) => {
        try {
          const ab = e.target?.result;
          if (!ab) {
            setBulkResult({ success: false, message: 'Gagal membaca isi berkas.' });
            setIsProcessingFile(false);
            return;
          }

          const workbook = XLSX.read(ab, { type: 'array' });
          const sheetName = workbook.SheetNames[0];
          const worksheet = workbook.Sheets[sheetName];
          const rows = XLSX.utils.sheet_to_json<any[]>(worksheet, { header: 1 });

          if (!rows || rows.length === 0) {
            setBulkResult({ success: false, message: 'Berkas kosong atau tidak dapat diuraikan oleh pustaka Excel.' });
            setIsProcessingFile(false);
            return;
          }

          let startIndex = 0;
          // Clean the first row cells to check if it's a header
          const firstRow = rows[0].map(cell => String(cell || '').toLowerCase().trim());
          const isHeader = firstRow.some(cell => 
            cell.includes('soal') || 
            cell.includes('question') || 
            cell.includes('pertanyaan') || 
            cell.includes('kunci') || 
            cell.includes('correct') ||
            cell.includes('pilihan')
          );
          
          if (isHeader) {
            startIndex = 1;
          }

          const parsedQuestions: any[] = [];
          for (let i = startIndex; i < rows.length; i++) {
            const row = rows[i];
            if (!row || row.length < 6) continue;

            const question_text = String(row[0] || '').trim();
            const option_a = String(row[1] || '').trim();
            const option_b = String(row[2] || '').trim();
            const option_c = String(row[3] || '').trim();
            const option_d = String(row[4] || '').trim();
            const correct_option = String(row[5] || '').trim().toUpperCase();

            if (question_text && option_a && option_b && option_c && option_d && ['A', 'B', 'C', 'D'].includes(correct_option)) {
              parsedQuestions.push({
                question_text,
                option_a,
                option_b,
                option_c,
                option_d,
                correct_option
              });
            }
          }

          if (parsedQuestions.length === 0) {
            setBulkResult({ 
              success: false, 
              message: 'Tidak ditemukan baris soal valid. Pastikan template berkas memiliki 6 kolom: Soal, Opsi A, Opsi B, Opsi C, Opsi D, dan Kunci (A/B/C/D) dengan baris data lengkap.' 
            });
            setIsProcessingFile(false);
            return;
          }

          const response = await fetch('/api/questions/bulk', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              subject_id: selectedSubjectId,
              questions: parsedQuestions
            })
          });

          const data = await response.json();
          if (!response.ok) {
            setBulkResult({ success: false, message: data.error || 'Terjadi kesalahan impor massal Excel' });
          } else {
            setBulkResult({ success: true, message: `Sukses! Berhasil mengunggah massal sejumlah ${data.count} soal melalui Excel ke database.` });
            fetchSubjectQuestions(selectedSubjectId);
            fetchAllQuestionsMetrics();
          }
        } catch (innerError) {
          setBulkResult({ success: false, message: 'Kesalahan mengurai sel Excel. Pastikan sel tidak mengandung formula atau tipe data rusak.' });
        } finally {
          setIsProcessingFile(false);
        }
      };

      reader.readAsArrayBuffer(file);
    } catch (err) {
      setBulkResult({ success: false, message: 'Gagal mengunggah berkas Excel yang dipilih.' });
      setIsProcessingFile(false);
    }
  };

  // Generate multi-choice questions with Gemini AI
  const handleGenerateWithAI = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSubjectId) {
      alert('Silakan pilih mata kuliah terlebih dahulu');
      return;
    }
    const selectedSubject = subjects.find(s => s.id === selectedSubjectId);
    const hasMaterial = !!selectedSubject?.material_pdf_url;
    
    if (!useMaterial || !hasMaterial) {
      if (!aiTopic.trim()) {
        alert('Mohon isi topik atau materi spesifik soal yang diinginkan.');
        return;
      }
    }

    setBulkResult(null);
    setIsGeneratingAI(true);

    try {
      const response = await fetch('/api/questions/ai-generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          subject_id: selectedSubjectId,
          topic: aiTopic || (hasMaterial ? `Materi PDF dari dokumen ${selectedSubject?.material_filename}` : ''),
          difficulty: aiDifficulty,
          num_questions: aiNumQuestions,
          use_material: useMaterial && hasMaterial
        })
      });

      const data = await response.json();
      if (!response.ok) {
        setBulkResult({ success: false, message: data.error || 'Terjadi kesalahan pembuatan soal AI.' });
      } else {
        setBulkResult({ 
          success: true, 
          message: `Sukses! Berhasil memformulasikan dan mengunggah sejumlah ${data.count} soal berkualitas tinggi menggunakan Gemini AI ke dalam database.` 
        });
        setAiTopic('');
        fetchSubjectQuestions(selectedSubjectId);
        fetchAllQuestionsMetrics();
      }
    } catch (err) {
      setBulkResult({ success: false, message: 'Kegagalan jaringan saat menghubungi asisten AI.' });
    } finally {
      setIsGeneratingAI(false);
    }
  };

  // Start Exam session (Random Selection matching MySQL logic)
  const handleStartExam = async (subjectId: string) => {
    if (!currentUser) return;
    
    const count = questionsCountMap[subjectId] || 0;
    if (count === 0) {
      showCustomAlert('Belum Ada Soal', 'Maaf, belum ada soal ujian untuk Mata Kuliah ini. Silakan hubungi Dosen/Admin Anda.');
      return;
    }

    showCustomConfirm(
      'Mulai Ujian CBT',
      'Apakah anda yakin ingin memulai sesi ujian CBT sekarang? Waktu pengerjaan akan segera dihitung.',
      async () => {
        try {
          setIsLoading(true);
          const response = await fetch('/api/exams/start', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              student_id: currentUser.id,
              subject_id: subjectId
            })
          });

          const data = await response.json();
          if (!response.ok) {
            showCustomAlert('Gagal Memulai', data.error || 'Gagal memulai ujian.');
            return;
          }

          // Enter active exam visual view
          setActiveExam({
            sessionId: data.session_id,
            subjectName: data.subject_name,
            questions: data.questions,
            currentIndex: data.current_index || 0,
            answers: data.answers || {},
            doubted: {},
            materialFilename: data.material_filename,
            materialPdfUrl: data.material_pdf_url
          });
          setExamSubmittedResult(null);
        } catch (err) {
          showCustomAlert('Masalah Koneksi', 'Gagal berkomunikasi dengan server ujian.');
        } finally {
          setIsLoading(false);
        }
      }
    );
  };

  // Answer Choice Selection
  const handleSelectAnswerOption = async (optionLetter: string) => {
    if (!activeExam) return;

    const currentQ = activeExam.questions[activeExam.currentIndex];
    if (!currentQ) return;

    // Fast local state update
    const updatedAnswers = { ...activeExam.answers, [currentQ.id]: optionLetter };
    setActiveExam({
      ...activeExam,
      answers: updatedAnswers
    });

    // Save to server instantly (safe from accidental page reloads)
    try {
      await fetch('/api/exams/answer', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          session_id: activeExam.sessionId,
          question_id: currentQ.id,
          option: optionLetter,
          current_index: activeExam.currentIndex
        })
      });
    } catch (e) {
      console.warn('Gagal melakukan sinkronisasi jawaban ke server. Mencoba kembali...', e);
    }
  };

  // Toggle Doubt (Ragu-Ragu) state for a specific question
  const handleToggleDoubt = (questionId: string) => {
    if (!activeExam) return;
    const currentDoubted = activeExam.doubted || {};
    const updatedDoubted = {
      ...currentDoubted,
      [questionId]: !currentDoubted[questionId]
    };
    setActiveExam({
      ...activeExam,
      doubted: updatedDoubted
    });
  };

  // Finish exam calculation with instant score reveal & leaderboard refresh
  const handleSubmitExam = async () => {
    if (!activeExam) return;

    const answeredCount = Object.keys(activeExam.answers).length;
    const totalCount = activeExam.questions.length;
    const unansweredCount = totalCount - answeredCount;

    let confirmMsg = 'Apakah Anda yakin ingin mengakhiri dan mengirim lembar jawaban ujian Anda sekarang?';
    if (unansweredCount > 0) {
      confirmMsg = `⚠️ Perhatian! Anda masih memiliki ${unansweredCount} soal yang BELUM dijawab dari total ${totalCount} soal. Apakah anda yakin ingin mengumpulkan ujian sekarang?`;
    }

    showCustomConfirm(
      'Kumpulkan Ujian',
      confirmMsg,
      async () => {
        try {
          setIsSubmittingExam(true);
          const response = await fetch('/api/exams/submit', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ session_id: activeExam.sessionId })
          });

          const data = await response.json();
          if (!response.ok) {
            showCustomAlert('Gagal Mengirim', data.error || 'Lembar ujian gagal diproses.');
            return;
          }

          // Success
          setExamSubmittedResult(data.result);
          localStorage.removeItem(`cbt_start_time_${activeExam.sessionId}`);
          setActiveExam(null); // Clean state
          setLeaderboardRefresh(prev => prev + 1); // Refresh leaderboard positions
          if (currentUser) {
            fetchStudentHistory(currentUser.id);
          }
        } catch (e) {
          showCustomAlert('Koneksi Gagal', 'Pemberitahuan: Terjadi gangguan jaringan saat pengiriman. Mohon klik kumpulkan kembali.');
        } finally {
          setIsSubmittingExam(false);
        }
      }
    );
  };

  // Helper template string for lecturers copy-pasting
  const sampleCsvTemplate = `Soal, Pilihan A, Pilihan B, Pilihan C, Pilihan D, Kunci (A/B/C/D)
"Manakah yang merupakan elemen styling utama dalam web modern?","XML","VBScript","CSS","C#",C
"Protocol default yang digunakan untuk mentransfer berkas halaman web di internet adalah...","FTP","HTTP","SMTP","SSH",B
"Sintaks yang dipakai untuk mendefinisikan variabel lokal di Javascript ES6 adalah...","var","local","const / let","dim",C`;

  // Display active exam UI (Distortion-free, dark header focus)
  if (activeExam) {
    const totalQNum = activeExam.questions.length;
    const curIdx = activeExam.currentIndex;
    const currentQuestion = activeExam.questions[curIdx];
    const answeredCount = Object.keys(activeExam.answers).length;

    return (
      <div id="active_exam_sandbox" className="min-h-screen bg-slate-900 text-slate-100 flex flex-col font-sans selection:bg-indigo-500 selection:text-white">
        {/* Anti-cheat & Focus Top Header */}
        <header className="bg-slate-950 border-b border-slate-800 px-6 py-4 sticky top-0 z-50 flex flex-col md:flex-row justify-between items-center gap-4">
          <div className="flex items-center gap-3">
            <span className="p-2 bg-indigo-600 rounded-lg text-white font-mono animate-pulse">CBT LOCK</span>
            <div>
              <h2 className="text-base font-display font-extrabold text-white leading-tight">{activeExam.subjectName}</h2>
              <p className="text-xs text-slate-400 mt-1 flex items-center gap-1">
                <GraduationCap className="w-3 h-3 text-indigo-400" />
                Sebagai: <span className="text-slate-200">{currentUser?.name} ({currentUser?.identifier})</span>
              </p>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row items-center gap-4">
            {/* Countdown timer */}
            <div className={`flex items-center gap-2 border px-3 py-1.5 rounded-lg text-xs font-mono font-bold tracking-wider ${
              examTimeLeft < 300 
                ? 'bg-rose-950/60 border-rose-500 text-rose-400 animate-pulse' 
                : 'bg-indigo-950/60 border-indigo-900 text-indigo-400 font-extrabold'
            }`}>
              <Timer className="w-3.5 h-3.5 text-indigo-400 animate-spin-slow" />
              <span>SISA WAKTU: {formatTime(examTimeLeft)}</span>
            </div>

            {/* Live Clock time of 2026-05-28 */}
            <div className="flex items-center gap-2 bg-slate-900 border border-slate-800 px-3 py-1.5 rounded-lg text-xs text-slate-300 font-mono">
              <Clock className="w-3.5 h-3.5 text-indigo-400" />
              <span>CBT SERVER TIME: 2026-05-28</span>
            </div>

            <button
              onClick={handleSubmitExam}
              disabled={isSubmittingExam}
              className="px-5 py-2.5 bg-rose-600 hover:bg-rose-500 active:bg-rose-700 text-white text-sm font-semibold rounded-xl shadow-lg shadow-rose-950/40 hover:scale-[1.02] transform transition-all flex items-center gap-1.5 cursor-pointer"
            >
              <Check className="w-4 h-4" />
              Selesaikan Ujian
            </button>
          </div>
        </header>

        {/* Exam Body Layout */}
        <main className="flex-1 max-w-6xl w-full mx-auto p-4 md:p-8 grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left Block: Question Panel */}
          <div className="lg:col-span-8 flex flex-col justify-between bg-slate-950 rounded-2xl border border-slate-800 p-6 md:p-8 shadow-2xl">
            {currentQuestion ? (
              <div>
                {/* Meta Question Info */}
                <div className="flex justify-between items-center border-b border-slate-800 pb-4 mb-6">
                  <span className="text-xs font-mono font-bold tracking-wider text-indigo-400 uppercase bg-indigo-950/50 px-3 py-1 rounded-md">
                    Pertanyaan Ke-{curIdx + 1} dari {totalQNum}
                  </span>
                  <span className="text-xs font-mono text-slate-400">
                    Dijawab: {answeredCount} / {totalQNum} Soal
                  </span>
                </div>

                {/* Question Paragraph */}
                <h3 className="text-lg md:text-xl font-display font-medium text-white mb-8 leading-relaxed">
                  {currentQuestion.question_text}
                </h3>

                {/* Options Choices Column (A, B, C, D) */}
                <div className="space-y-4">
                  {[
                    { key: 'A', text: currentQuestion.option_a },
                    { key: 'B', text: currentQuestion.option_b },
                    { key: 'C', text: currentQuestion.option_c },
                    { key: 'D', text: currentQuestion.option_d }
                  ].map((opt) => {
                    const isSelected = activeExam.answers[currentQuestion.id] === opt.key;
                    return (
                      <button
                        key={opt.key}
                        onClick={() => handleSelectAnswerOption(opt.key)}
                        className={`w-full text-left p-4 rounded-xl border transition-all duration-150 flex items-start gap-3.5 cursor-pointer group ${
                          isSelected
                            ? 'bg-indigo-950/60 border-indigo-500 text-white shadow-xs shadow-indigo-900/10'
                            : 'bg-slate-900/60 border-slate-800 text-slate-300 hover:bg-slate-800/80 hover:border-slate-700 hover:text-white'
                        }`}
                      >
                        <div className={`mt-0.5 w-6 h-6 rounded-lg font-mono font-bold text-xs flex items-center justify-center shrink-0 transition-all ${
                          isSelected 
                            ? 'bg-indigo-600 text-white' 
                            : 'bg-slate-800 text-slate-400 group-hover:bg-slate-700 group-hover:text-slate-200'
                        }`}>
                          {opt.key}
                        </div>
                        <span className="text-sm md:text-base leading-relaxed">{opt.text}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : (
              <div className="text-center text-slate-400 py-12">Tidak dapat menarik data soal ujian saat ini.</div>
            )}

            {/* Footer Navigation within Questions */}
            <div className="flex justify-between items-center border-t border-slate-800 pt-6 mt-12 gap-3 flex-wrap">
              <button
                type="button"
                onClick={() => setActiveExam({ ...activeExam, currentIndex: Math.max(0, curIdx - 1) })}
                disabled={curIdx === 0}
                className="px-4 py-2 bg-slate-900 border border-slate-800 hover:bg-slate-800 text-slate-300 disabled:opacity-30 disabled:hover:bg-slate-900 text-xs md:text-sm font-semibold rounded-xl flex items-center gap-1 transition-all cursor-pointer select-none"
              >
                <ChevronLeft className="w-4 h-4" />
                Sebelumnya
              </button>

              {currentQuestion && (
                <button
                  type="button"
                  onClick={() => handleToggleDoubt(currentQuestion.id)}
                  className={`px-4 py-2 border rounded-xl text-xs md:text-sm font-bold flex items-center gap-1.5 transition-all cursor-pointer select-none ${
                    activeExam.doubted?.[currentQuestion.id]
                      ? 'bg-amber-500 border-amber-400 text-slate-950 hover:bg-amber-400 shadow-sm shadow-amber-900/30'
                      : 'bg-slate-900 border-slate-800 text-amber-500 hover:bg-slate-800 hover:border-amber-500'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={!!activeExam.doubted?.[currentQuestion.id]}
                    onChange={() => {}} // Handled by button onClick
                    className="w-3.5 h-3.5 accent-amber-600 pointer-events-none"
                  />
                  <span>Ragu-Ragu</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => setActiveExam({ ...activeExam, currentIndex: Math.min(totalQNum - 1, curIdx + 1) })}
                disabled={curIdx === totalQNum - 1}
                className="px-4 py-2 bg-slate-900 border border-slate-800 hover:bg-slate-800 text-slate-300 disabled:opacity-30 disabled:hover:bg-slate-900 text-xs md:text-sm font-semibold rounded-xl flex items-center gap-1 transition-all cursor-pointer select-none"
              >
                Selanjutnya
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Right Block: Navigation Grid Drawer */}
          <div className="lg:col-span-4 bg-slate-950 rounded-2xl border border-slate-800 p-6 shadow-2xl flex flex-col justify-between">
            <div>
              <div className="flex justify-between items-start mb-2">
                <h4 className="font-display font-bold text-sm text-white">Daftar Navigasi Soal</h4>
              </div>
              <p className="text-xs text-slate-400 mb-2">Klik tombol angka soal di bawah untuk beralih langsung</p>
              <p className="text-[10px] text-slate-500 font-mono mb-6 truncate" title={activeExam.sessionId}>ID Sesi: {activeExam.sessionId}</p>

              {/* Number Map Grid */}
              <div className="grid grid-cols-5 md:grid-cols-6 lg:grid-cols-5 gap-2.5">
                {activeExam.questions.map((q, index) => {
                  const hasAnswered = !!activeExam.answers[q.id];
                  const isActive = index === curIdx;
                  const isDoubted = !!activeExam.doubted?.[q.id];

                  let buttonStyles = '';
                  if (isActive) {
                    if (isDoubted) {
                      buttonStyles = 'bg-amber-500 border border-indigo-400 text-slate-950 scale-105 shadow-md shadow-amber-900/40 ring-2 ring-indigo-500 font-extrabold';
                    } else {
                      buttonStyles = 'bg-indigo-600 border border-indigo-400 text-white scale-105 shadow-md shadow-indigo-900/30 font-extrabold';
                    }
                  } else if (isDoubted) {
                    buttonStyles = 'bg-amber-500 border border-amber-400 text-slate-950 font-bold';
                  } else if (hasAnswered) {
                    buttonStyles = 'bg-indigo-950/80 border border-indigo-900 text-indigo-300';
                  } else {
                    buttonStyles = 'bg-slate-900 border border-slate-800 text-slate-500 hover:border-slate-700 hover:text-slate-300';
                  }

                  return (
                    <button
                      key={q.id}
                      type="button"
                      onClick={() => setActiveExam({ ...activeExam, currentIndex: index })}
                      className={`h-11 rounded-xl text-xs font-mono font-bold flex flex-col justify-center items-center cursor-pointer transition-all ${buttonStyles}`}
                    >
                      <span>{index + 1}</span>
                      {isDoubted ? (
                        <span className="text-[9px] font-bold text-slate-900 leading-none mt-0.5 uppercase">
                          {activeExam.answers[q.id] ? `${activeExam.answers[q.id]}(?)` : '?'}
                        </span>
                      ) : hasAnswered ? (
                        <div className="w-1.5 h-1.5 rounded-full bg-indigo-400 mt-0.5 animate-pulse" />
                      ) : null}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Quick Map Legend */}
            <div className="border-t border-slate-800 pt-6 mt-8 space-y-3">
              <div className="flex items-center gap-2.5 text-xs text-slate-400">
                <div className="w-3.5 h-3.5 rounded-sm bg-indigo-600 border border-indigo-400" />
                <span>Pertanyaan Aktif Saat Ini</span>
              </div>
              <div className="flex items-center gap-2.5 text-xs text-slate-400">
                <div className="w-3.5 h-3.5 rounded-sm bg-indigo-950 border border-indigo-900" />
                <span>Soal Sudah Dijawab (Tersimpan)</span>
              </div>
              <div className="flex items-center gap-2.5 text-xs text-slate-400 font-medium">
                <div className="w-3.5 h-3.5 rounded-sm bg-amber-500 border border-amber-400" />
                <span className="text-amber-400">Soal Ditandai Ragu-Ragu</span>
              </div>
              <div className="flex items-center gap-2.5 text-xs text-slate-400">
                <div className="w-3.5 h-3.5 rounded-sm bg-slate-950 border border-slate-800" />
                <span>Soal Belum Dijawab</span>
              </div>
            </div>
          </div>
        </main>

        {/* Modern High-Fidelity Custom Dialog Modal (Iframe-safe alternative to alert/confirm) */}
        {modalState.isOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/65 backdrop-blur-md animate-fade-in text-slate-800">
            <div className="bg-white rounded-2xl border border-slate-200/80 max-w-md w-full p-6 shadow-2xl relative transform scale-100 transition-all duration-200">
              <div className="flex items-start gap-4">
                <div className={`p-2.5 rounded-full shrink-0 ${
                  modalState.type === 'confirm' ? 'bg-indigo-50 text-indigo-600' : 'bg-amber-50 text-amber-600'
                }`}>
                  {modalState.type === 'confirm' ? (
                    <HelpCircle className="w-6 h-6" />
                  ) : (
                    <AlertCircle className="w-6 h-6" />
                  )}
                </div>
                <div className="flex-1">
                  <h4 className="text-base font-display font-bold text-slate-900 leading-tight">
                    {modalState.title}
                  </h4>
                  <p className="text-xs text-slate-500 mt-2 leading-relaxed">
                    {modalState.message}
                  </p>
                </div>
              </div>

              <div className="flex justify-end gap-2.5 mt-6 border-t border-slate-100 pt-4">
                {modalState.type === 'confirm' && (
                  <button
                    type="button"
                    onClick={() => setModalState(prev => ({ ...prev, isOpen: false }))}
                    className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-600 text-xs font-semibold rounded-xl cursor-pointer transition-colors"
                  >
                    Batal
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setModalState(prev => ({ ...prev, isOpen: false }));
                    if (modalState.type === 'confirm' && modalState.onConfirm) {
                      modalState.onConfirm();
                    }
                  }}
                  className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold rounded-xl cursor-pointer transition-colors"
                >
                  {modalState.type === 'confirm' ? 'Lanjutkan' : 'Ok, Mengerti'}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800 font-sans">
      {/* 1. Header (Navbar) */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-40 shadow-xs">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex justify-between items-center">
          {/* Logo Brand */}
          <div className="flex items-center gap-2.5">
            <div className="p-2 bg-indigo-600 rounded-xl text-white shadow-sm shadow-indigo-200">
              <GraduationCap className="w-5 h-5" />
            </div>
            <div>
              <h1 className="font-display font-extrabold text-slate-900 text-base leading-tight tracking-tight">Sistem Ujian CBT</h1>
              <p className="text-[10px] text-slate-400 font-mono">Modern computer-based testing hub</p>
            </div>
          </div>

          {/* User Meta & Logged In navigation */}
          {currentUser ? (
            <div className="flex items-center gap-4">
              {/* User Identity Info */}
              <div className="text-right hidden sm:block">
                <p className="text-xs font-mono text-indigo-600 font-semibold uppercase tracking-wider bg-indigo-50 px-2 py-0.5 rounded-md inline-block mb-0.5">
                  Role: {currentUser.role === 'admin' ? 'Administrator' : currentUser.role === 'lecturer' ? 'Dosen' : 'Mahasiswa'}
                </p>
                <h4 className="text-sm font-display font-bold text-slate-800">{currentUser.name}</h4>
                <p className="text-[10px] text-slate-400 font-mono">{currentUser.identifier}</p>
              </div>

              {/* Logout Button */}
              <button
                onClick={handleLogout}
                className="p-2.5 sm:px-3 sm:py-2 bg-slate-100 hover:bg-slate-200 text-slate-600 hover:text-slate-900 rounded-xl text-sm font-semibold transition-all flex items-center gap-1.5 cursor-pointer"
                title="Keluar dari Akun"
              >
                <LogOut className="w-4 h-4" />
                <span className="hidden sm:inline">Keluar</span>
              </button>
            </div>
          ) : (
            <span className="text-xs text-slate-400 font-mono">Tamu Terdaftar</span>
          )}
        </div>
      </header>

      {/* Main Container */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        
        {/* Render Form blocks if User anonymous */}
        {!currentUser ? (
          <div className="max-w-md mx-auto my-12 bg-white rounded-2xl border border-slate-200/80 shadow-xl overflow-hidden">
            {/* Header Form banner */}
            <div className="bg-slate-900 text-white p-6 text-center relative overflow-hidden">
              <div className="absolute top-0 right-0 w-32 h-32 bg-indigo-600 rounded-full blur-2xl opacity-40 transform translate-x-8 -translate-y-8" />
              <div className="relative z-10 flex flex-col items-center">
                <div className="p-3 bg-white/10 rounded-2xl backdrop-blur-md mb-3">
                  <Lock className="w-6 h-6 text-indigo-400" />
                </div>
                <h3 className="font-display font-medium text-lg">Gerbang Masuk CBT</h3>
                <p className="text-slate-400 text-xs mt-1">Silakan masuk atau daftarkan akun baru Anda</p>
              </div>
            </div>

            {/* Selector State Tabs */}
            <div className="grid grid-cols-2 text-center border-b border-slate-100">
              <button
                onClick={() => { setAuthMode('login'); setAuthError(null); }}
                className={`py-3 text-sm font-semibold transition-colors cursor-pointer ${
                  authMode === 'login' 
                    ? 'text-indigo-600 border-b-2 border-indigo-600 bg-indigo-50/20' 
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                Masuk (Sign In)
              </button>
              <button
                onClick={() => { setAuthMode('register'); setAuthError(null); }}
                className={`py-3 text-sm font-semibold transition-colors cursor-pointer ${
                  authMode === 'register' 
                    ? 'text-indigo-600 border-b-2 border-indigo-600 bg-indigo-50/20' 
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                Pendaftaran (Register)
              </button>
            </div>

            <div className="p-6 md:p-8">
              {/* Feedback banners */}
              {authError && (
                <div id="auth_error_banner" className="mb-4 p-3 bg-rose-50 border border-rose-200 text-rose-700 rounded-xl text-xs flex items-start gap-2.5">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{authError}</span>
                </div>
              )}
              {authSuccess && (
                <div id="auth_success_banner" className="mb-4 p-3 bg-emerald-50 border border-emerald-200 text-emerald-700 rounded-xl text-xs flex items-center gap-2.5">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>{authSuccess}</span>
                </div>
              )}

              {/* Login Form code */}
              {authMode === 'login' ? (
                <form onSubmit={handleLogin} className="space-y-4">
                  {/* Role Segmenter */}
                  <div>
                    <label className="block text-xs font-mono font-bold text-slate-400 uppercase tracking-widest mb-2">
                      HAK AKSES / ROLE
                    </label>
                    <div className="grid grid-cols-3 gap-2">
                      {[
                        { key: 'student', label: 'Student' },
                        { key: 'lecturer', label: 'Lecturer' },
                        { key: 'admin', label: 'Admin' }
                      ].map((item) => (
                        <button
                          key={item.key}
                          type="button"
                          onClick={() => setAuthRole(item.key as any)}
                          className={`py-2 px-1 text-xs font-semibold rounded-lg border transition-all cursor-pointer ${
                            authRole === item.key
                              ? 'bg-indigo-600 border-indigo-600 text-white font-bold'
                              : 'bg-white border-slate-200 text-slate-500 hover:bg-slate-50/50'
                          }`}
                        >
                          {item.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Inputs */}
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">
                      Alamat Email
                    </label>
                    <input
                      type="email"
                      required
                      placeholder="contoh@cbt.com"
                      value={emailInput}
                      onChange={(e) => setEmailInput(e.target.value)}
                      className="w-full px-4 py-2 bg-white border border-slate-200 rounded-xl text-sm text-slate-800 placeholder-slate-400 focus:outline-hidden focus:border-indigo-600 transition-colors"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">
                      Password (Kata Sandi)
                    </label>
                    <input
                      type="password"
                      required
                      placeholder="Masukkan kata sandi..."
                      value={passwordInput}
                      onChange={(e) => setPasswordInput(e.target.value)}
                      className="w-full px-4 py-2 bg-white border border-slate-200 rounded-xl text-sm text-slate-800 placeholder-slate-400 focus:outline-hidden focus:border-indigo-600 transition-colors"
                    />
                  </div>

                  <div className="pt-2">
                    <button
                      type="submit"
                      disabled={isLoading}
                      className="w-full py-2.5 bg-indigo-600 hover:bg-indigo-500 active:bg-indigo-700 text-white font-bold rounded-xl text-sm cursor-pointer shadow-md shadow-indigo-100 transition-all flex items-center justify-center gap-1.5"
                    >
                      {isLoading ? 'Memproses...' : 'Masuk ke Sistem'}
                    </button>
                  </div>

                  {/* Seed Account guidelines */}
                  <div className="bg-slate-50 p-3 rounded-xl border border-slate-100 mt-6 text-[11px] text-slate-500 leading-relaxed font-mono">
                    <p className="font-bold text-slate-600 mb-1 flex items-center gap-1">
                      <Sparkles className="w-3.5 h-3.5 text-amber-500" /> Akun Demo Bawaan:
                    </p>
                    <p>• Student: <span className="text-indigo-600 font-semibold">mail.latif09@gmail.com</span> / password <span className="text-indigo-600 font-semibold">student123</span></p>
                    <p>• Lecturer: <span className="text-indigo-600 font-semibold">dosen@cbt.com</span> / password <span className="text-indigo-600 font-semibold">dosen123</span></p>
                    <p>• Admin: <span className="text-indigo-600 font-semibold">admin@cbt.com</span> / password <span className="text-indigo-600 font-semibold">admin123</span></p>
                  </div>
                </form>
              ) : (
                <form onSubmit={handleRegister} className="space-y-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">
                      Nama Lengkap Anda
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="M. Latif Nugraha"
                      value={nameInput}
                      onChange={(e) => setNameInput(e.target.value)}
                      className="w-full px-4 py-2 bg-white border border-slate-200 rounded-xl text-sm text-slate-800 placeholder-slate-400 focus:outline-hidden focus:border-indigo-600 transition-colors"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">
                      Nomor Induk Mahasiswa (NIM)
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="NIM-24010100"
                      value={nimInput}
                      onChange={(e) => setNimInput(e.target.value)}
                      className="w-full px-4 py-2 bg-white border border-slate-200 rounded-xl text-sm text-slate-800 placeholder-slate-400 focus:outline-hidden focus:border-indigo-600 transition-colors"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">
                      Alamat Email Kontak
                    </label>
                    <input
                      type="email"
                      required
                      placeholder="peserta@domain.com"
                      value={emailInput}
                      onChange={(e) => setEmailInput(e.target.value)}
                      className="w-full px-4 py-2 bg-white border border-slate-200 rounded-xl text-sm text-slate-800 placeholder-slate-400 focus:outline-hidden focus:border-indigo-600 transition-colors"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">
                      Kata Sandi (Min. 6 karakter)
                    </label>
                    <input
                      type="password"
                      required
                      placeholder="Tentukan kunci rahasia..."
                      value={passwordInput}
                      onChange={(e) => setPasswordInput(e.target.value)}
                      className="w-full px-4 py-2 bg-white border border-slate-200 rounded-xl text-sm text-slate-800 placeholder-slate-400 focus:outline-hidden focus:border-indigo-600 transition-colors"
                    />
                  </div>

                  <div className="pt-2">
                    <button
                      type="submit"
                      disabled={isLoading}
                      className="w-full py-2.5 bg-indigo-600 hover:bg-indigo-500 active:bg-indigo-700 text-white font-bold rounded-xl text-sm cursor-pointer shadow-md shadow-indigo-100 transition-all"
                    >
                      {isLoading ? 'Mendaftarkan Kami...' : 'Daftar Sekarang'}
                    </button>
                  </div>
                </form>
              )}
            </div>
          </div>
        ) : (
          /* Logical dashboard split depending on user type */
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
            
            {/* LEFT COLUMN: Main functional Tab Navigation Panel */}
            <div className="lg:col-span-3 flex flex-col gap-4">
              
              {/* Profile card design */}
              <div className="bg-white rounded-2xl border border-slate-100 p-5 shadow-xs flex flex-col items-center text-center relative overflow-hidden">
                <div className="absolute top-0 left-0 right-0 h-1.5 bg-indigo-600" />
                <div className="w-16 h-16 bg-slate-100 rounded-2xl flex items-center justify-center text-indigo-600 mt-2">
                  <User className="w-8 h-8" />
                </div>
                <h3 className="font-display font-medium text-slate-800 text-sm mt-3 line-clamp-1">{currentUser.name}</h3>
                <p className="text-[10px] text-slate-400 font-mono tracking-wider uppercase mt-1">
                  ID: {currentUser.identifier}
                </p>
                <div className="bg-indigo-50 text-indigo-700 font-semibold text-[11px] px-2.5 py-1 rounded-sm uppercase tracking-wide mt-3 inline-block">
                  {currentUser.role.toUpperCase()} Portal
                </div>
              </div>

              {/* Side Navigation list bar */}
              <div className="bg-white rounded-2xl border border-slate-100 p-3 shadow-xs flex flex-row lg:flex-col gap-1 overflow-x-auto">
                {currentUser.role === 'student' ? (
                  <>
                    <button
                      onClick={() => setActiveTab('dashboard')}
                      className={`px-4 py-2.5 rounded-xl font-semibold text-sm transition-all flex items-center gap-2.5 shrink-0 grow lg:grow-0 text-left cursor-pointer ${
                        activeTab === 'dashboard'
                          ? 'bg-indigo-600 text-white shadow-sm'
                          : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                      }`}
                    >
                      <BookOpen className="w-4 h-4" />
                      Mata Kuliah Ujian
                    </button>

                    <button
                      onClick={() => { setActiveTab('history'); fetchStudentHistory(currentUser.id); }}
                      className={`px-4 py-2.5 rounded-xl font-semibold text-sm transition-all flex items-center gap-2.5 shrink-0 grow lg:grow-0 text-left cursor-pointer ${
                        activeTab === 'history'
                          ? 'bg-indigo-600 text-white shadow-sm'
                          : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                      }`}
                    >
                      <History className="w-4 h-4" />
                      Rapor & Riwayat Skor
                    </button>

                    <button
                      onClick={() => { setActiveTab('leaderboard'); setLeaderboardRefresh(p => p + 1); }}
                      className={`px-4 py-2.5 rounded-xl font-semibold text-sm transition-all flex items-center gap-2.5 shrink-0 grow lg:grow-0 text-left cursor-pointer ${
                        activeTab === 'leaderboard'
                          ? 'bg-indigo-600 text-white shadow-sm'
                          : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                      }`}
                    >
                      <Trophy className="w-4 h-4" />
                      Papan Peringkat
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      onClick={() => setActiveTab('manage_subjects')}
                      className={`px-4 py-2.5 rounded-xl font-semibold text-sm transition-all flex items-center gap-2.5 shrink-0 grow lg:grow-0 text-left cursor-pointer ${
                        activeTab === 'manage_subjects'
                          ? 'bg-indigo-600 text-white shadow-sm'
                          : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                      }`}
                    >
                      <BookOpen className="w-4 h-4" />
                      Kelola Mata Kuliah
                    </button>

                    <button
                      onClick={() => setActiveTab('manage_questions')}
                      className={`px-4 py-2.5 rounded-xl font-semibold text-sm transition-all flex items-center gap-2.5 shrink-0 grow lg:grow-0 text-left cursor-pointer ${
                        activeTab === 'manage_questions'
                          ? 'bg-indigo-600 text-white shadow-sm'
                          : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                      }`}
                    >
                      <HelpCircle className="w-4 h-4" />
                      Kelola Bank Soal ({Object.values(questionsCountMap).reduce((a: number, b: number) => a + b, 0)})
                    </button>

                    <button
                      onClick={() => { setActiveTab('leaderboard'); setLeaderboardRefresh(p => p + 1); }}
                      className={`px-4 py-2.5 rounded-xl font-semibold text-sm transition-all flex items-center gap-2.5 shrink-0 grow lg:grow-0 text-left cursor-pointer ${
                        activeTab === 'leaderboard'
                          ? 'bg-indigo-600 text-white shadow-sm'
                          : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                      }`}
                    >
                      <Trophy className="w-4 h-4" />
                      Papan Peringkat Global
                    </button>
                  </>
                )}
              </div>

              {/* Tips block */}
              <div className="bg-slate-100 rounded-2xl p-4 border border-slate-200/50 text-[11px] text-slate-500 leading-relaxed font-mono hidden lg:block">
                <span className="font-bold text-slate-700 block mb-1">Pedoman Ujian CBT:</span>
                <p>Ujian bersifat individual. Jangan menutup halaman browser saat ujian berlangsung untuk mencegah pembatalan data sesi darurat.</p>
              </div>

            </div>

            {/* RIGHT COLUMN: Tab Contents workspace */}
            <div className="lg:col-span-9 space-y-6">

              {/* Score summary toast reveal right after submit */}
              {examSubmittedResult && (
                <div className="bg-gradient-to-br from-indigo-900 to-slate-900 text-white rounded-2xl p-6 md:p-8 border-4 border-indigo-500/30 shadow-xl relative overflow-hidden animate-fade-in">
                  <div className="absolute -right-8 -bottom-8 w-48 h-48 bg-indigo-500 rounded-full blur-3xl opacity-20" />
                  <div className="relative z-10 flex flex-col md:flex-row justify-between items-center gap-6">
                    <div>
                      <span className="bg-indigo-500 text-white font-mono font-bold text-xs uppercase tracking-wider px-2.5 py-1 rounded-md">
                        Hasil Real-time Terkirim
                      </span>
                      <h3 className="font-display font-extrabold text-2xl text-white mt-3 leading-tight">
                        Ujian CBT Selesai Dikalkulasi!
                      </h3>
                      <p className="text-slate-300 text-sm mt-1">
                        Lembar jawaban untuk mata kuliah <strong className="text-white">{examSubmittedResult.subject_name}</strong> berhasil dikoreksi secara otomatis oleh sistem pencatat CBT.
                      </p>

                      <div className="grid grid-cols-2 gap-4 mt-6">
                        <div className="bg-white/10 rounded-xl p-3 border border-white/5">
                          <span className="text-[11px] text-slate-400 block font-mono">Soal Dijawab Benar</span>
                          <span className="text-md font-bold text-emerald-400 flex items-center gap-1 mt-0.5">
                            <CheckCircle2 className="w-4 h-4" />
                            {examSubmittedResult.correct_answers} dari {examSubmittedResult.total_questions}
                          </span>
                        </div>
                        <div className="bg-white/10 rounded-xl p-3 border border-white/5">
                          <span className="text-[11px] text-slate-400 block font-mono">Ketepatan Jawaban</span>
                          <span className="text-md font-bold text-indigo-300 mt-0.5">
                            {((examSubmittedResult.correct_answers / (examSubmittedResult.total_questions || 1)) * 100).toFixed(0)}%
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-col items-center bg-white/10 rounded-2xl px-6 py-5 border border-white/10 shrink-0 text-center">
                      <span className="text-xs text-slate-400 font-mono tracking-wider uppercase mb-1">SKOR AKHIR</span>
                      <span className="text-5xl font-display font-extrabold text-white font-mono">
                        {examSubmittedResult.score}
                      </span>
                      <span className="text-[10px] text-slate-400 mt-2 font-mono">Terdaftar: {new Date(examSubmittedResult.timestamp).toLocaleTimeString() || 'Hari Ini'}</span>
                    </div>
                  </div>

                  <button
                    onClick={() => setExamSubmittedResult(null)}
                    className="absolute top-4 right-4 text-white/50 hover:text-white p-1 rounded-full cursor-pointer hover:bg-white/10 transition-colors"
                  >
                    ×
                  </button>
                </div>
              )}

              {/* Tab: STUDENT DASHBOARD (Subject picker list) */}
              {activeTab === 'dashboard' && currentUser.role === 'student' && (
                <div className="space-y-6">
                  {/* Banner */}
                  <div className="bg-white rounded-2xl border border-slate-100 p-6 shadow-xs flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                    <div>
                      <h3 className="font-display font-bold text-lg text-slate-800">Dua Langkah Memulai Ujian:</h3>
                      <p className="text-xs text-slate-400 mt-0.5">Pilih salah satu mata kuliah aktif, lalu mulai konfirmasi pengerjaan lembar soal CBT.</p>
                    </div>
                    <div className="flex items-center gap-2 bg-slate-50 border border-slate-200/60 px-4 py-2 rounded-xl text-xs text-slate-500 font-mono">
                      <span>Mahasiswa Aktif</span>
                      <UserCheck className="w-4 h-4 text-emerald-500" />
                    </div>
                  </div>

                  {/* List grid */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {subjects.length === 0 ? (
                      <div className="col-span-full bg-white p-12 text-center text-slate-400 border border-slate-100 rounded-2xl">
                        Tidak ada materi kuliah aktif untuk diujikan saat ini.
                      </div>
                    ) : (
                      subjects.map((sub) => {
                        const count = questionsCountMap[sub.id] || 0;
                        const isNoSoal = count === 0;

                        return (
                          <div
                            key={sub.id}
                            className="bg-white rounded-2xl border border-slate-100 hover:border-indigo-100 transition-all p-5 shadow-xs hover:shadow-md flex flex-col justify-between group"
                          >
                            <div className="mb-4">
                              <span className="text-[10px] font-mono font-bold bg-slate-100 text-slate-500 px-2.5 py-0.5 rounded-md uppercase tracking-wider">
                                KODE: {sub.code}
                              </span>
                              <h4 className="font-display font-bold text-slate-800 text-base mt-2 group-hover:text-indigo-600 transition-colors">
                                {sub.name}
                              </h4>
                              <p className="text-xs text-slate-400 mt-2 flex items-center gap-1.5 font-mono">
                                <HelpCircle className="w-3.5 h-3.5 text-slate-400" />
                                Tersedia: {count} Butir Soal Acak
                              </p>
                              <p className="text-[11px] text-slate-500 mt-1.5 flex items-center gap-1.5 font-mono font-semibold">
                                <Timer className="w-3.5 h-3.5 text-indigo-500 animate-pulse" />
                                Durasi Ujian: 60 Menit
                              </p>
                            </div>

                            <div className="border-t border-slate-50 pt-4 mt-4 flex items-center justify-between">
                              <span className="text-xs text-slate-400">Status: <span className="text-emerald-500 font-bold">Terbuka</span></span>
                              <button
                                onClick={() => handleStartExam(sub.id)}
                                disabled={isNoSoal}
                                className={`px-4 py-2 rounded-xl text-xs font-bold transition-all transform flex items-center gap-1 shadow-sm cursor-pointer ${
                                  isNoSoal
                                    ? 'bg-slate-100 text-slate-400 border border-slate-200 pointer-events-none'
                                    : 'bg-indigo-600 hover:bg-indigo-500 text-white hover:scale-[1.02]'
                                }`}
                              >
                                {isNoSoal ? 'Belum Ada Soal' : 'Mulai Ujian CBT'}
                                {!isNoSoal && <ChevronRight className="w-3.5 h-3.5" />}
                              </button>
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              )}

              {/* Tab: HISTORIS SKOR / RAPOR */}
              {activeTab === 'history' && currentUser.role === 'student' && (
                <div className="bg-white rounded-2xl border border-slate-100 p-6 shadow-xs space-y-6">
                  <div className="flex justify-between items-center border-b border-slate-100 pb-4">
                    <div>
                      <h3 className="font-display font-bold text-lg text-slate-800">Rapor & Riwayat Ujian CBT</h3>
                      <p className="text-xs text-slate-400 mt-0.5">Arsip seluruh rekapitulasi penilaian yang sudah pernah Anda selesaikan</p>
                    </div>
                    <button
                      onClick={() => fetchStudentHistory(currentUser.id)}
                      className="p-2 text-slate-400 hover:text-slate-800 hover:bg-slate-100 rounded-xl transition-all cursor-pointer"
                    >
                      <RefreshCw className="w-4 h-4" />
                    </button>
                  </div>

                  {historyResults.length === 0 ? (
                    <div className="p-12 text-center text-slate-400 border border-dashed border-slate-200 rounded-xl">
                      Anda belum pernah mengerjakan ujian CBT manapun. Silakan pilih "Mata Kuliah Ujian" untuk memulai.
                    </div>
                  ) : (
                    <div className="space-y-4">
                      {/* Overall Average Card widget */}
                      <div className="bg-slate-50 rounded-xl p-4 md:p-5 border border-slate-200/50 grid grid-cols-2 gap-4">
                        <div>
                          <span className="text-xs text-slate-400 font-mono tracking-wider block">TOTAL UJIAN SELESAI</span>
                          <span className="text-2xl font-bold font-mono text-slate-800">{historyResults.length} kali</span>
                        </div>
                        <div>
                          <span className="text-xs text-slate-400 font-mono tracking-wider block font-semibold">SKOR TERAKUMULASI</span>
                          <span className="text-2xl font-bold font-mono text-indigo-600">
                            {(() => {
                              const highestScores: Record<string, number> = {};
                              historyResults.forEach(item => {
                                const subId = item.subject_id;
                                if (highestScores[subId] === undefined || item.score > highestScores[subId]) {
                                  highestScores[subId] = item.score;
                                }
                              });
                              return Object.values(highestScores).reduce((a, b) => a + b, 0);
                            })()} pts
                          </span>
                        </div>
                      </div>

                      {/* Timeline table */}
                      <div className="overflow-x-auto">
                        <table className="w-full text-left">
                          <thead>
                            <tr className="border-b border-slate-100 text-[11px] font-mono font-bold text-slate-400 uppercase">
                              <th className="py-2.5 px-3">Mata Kuliah</th>
                              <th className="py-2.5 px-3 text-center">Ketepatan Jawaban</th>
                              <th className="py-2.5 px-3 text-center">Tanggal Pengerjaan</th>
                              <th className="py-2.5 px-3 text-right">Skor</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-50">
                            {historyResults.map((res) => (
                              <tr key={res.id} className="hover:bg-slate-50/50">
                                <td className="py-3 px-3">
                                  <div className="font-semibold text-slate-800 text-sm leading-tight">{res.subject_name}</div>
                                  <div className="text-[10px] text-slate-400 font-mono mt-0.5">Sesi ID: {res.id}</div>
                                </td>
                                <td className="py-3 px-3 text-center">
                                  <span className="inline-flex items-center gap-1 text-xs font-mono font-semibold text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-full">
                                    {res.correct_answers} / {res.total_questions} Benar
                                  </span>
                                </td>
                                <td className="py-3 px-3 text-center text-xs text-slate-500 font-mono">
                                  {new Date(res.timestamp).toLocaleDateString()} {new Date(res.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                </td>
                                <td className="py-3 px-3 text-right font-mono font-bold text-sm text-indigo-600">
                                  {res.score}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Tab: LEADERBOARD BOARD VIEW */}
              {activeTab === 'leaderboard' && (
                <div className="space-y-4">
                  <LeaderboardView currentUser={currentUser} refreshTrigger={leaderboardRefresh} />
                </div>
              )}

              {/* Tab: SKELOLA MATA KULIAH (Admin & Lecturer only) */}
              {activeTab === 'manage_subjects' && currentUser.role !== 'student' && (
                <div className="space-y-6">
                  {/* Create panel form */}
                  <div className="bg-white rounded-2xl border border-slate-100 p-6 shadow-xs">
                    <h3 className="font-display font-bold text-md text-slate-800 mb-1">Tambah Mata Kuliah Baru</h3>
                    <p className="text-xs text-slate-400 mb-5">Admin dapat menyusun data mata kuliah awal sebelum bank soal diunggah.</p>

                    <form onSubmit={handleCreateSubject} className="flex flex-col sm:flex-row gap-3">
                      <div className="sm:w-1/3">
                        <input
                          type="text"
                          required
                          placeholder="Kode Kuliah (misal: IF-101)"
                          value={newSubjectCode}
                          onChange={(e) => setNewSubjectCode(e.target.value)}
                          className="w-full px-4 py-2 bg-slate-50 hover:bg-slate-100 focus:bg-white border border-slate-200 focus:border-indigo-500 rounded-xl text-sm focus:outline-hidden transition-all uppercase placeholder-slate-400"
                        />
                      </div>
                      <div className="sm:flex-1">
                        <input
                          type="text"
                          required
                          placeholder="Nama Lengkap Mata Kuliah"
                          value={newSubjectName}
                          onChange={(e) => setNewSubjectName(e.target.value)}
                          className="w-full px-4 py-2 bg-slate-50 hover:bg-slate-100 focus:bg-white border border-slate-200 focus:border-indigo-500 rounded-xl text-sm focus:outline-hidden transition-all placeholder-slate-400"
                        />
                      </div>
                      <button
                        type="submit"
                        className="py-2 px-5 bg-indigo-600 hover:bg-indigo-505 text-white text-sm font-semibold rounded-xl flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                      >
                        <Plus className="w-4 h-4" />
                        Simpan
                      </button>
                    </form>
                  </div>

                  {/* List block */}
                  <div className="bg-white rounded-2xl border border-slate-100 p-6 shadow-xs">
                    <h3 className="font-display font-medium text-slate-800 text-base mb-4">Daftar Mata Kuliah Utama</h3>
                    {subjects.length === 0 ? (
                      <div className="p-8 text-center text-slate-400 border border-dashed border-slate-200 rounded-xl">
                        Belum ada mata kuliah yang terbuat. Isikan form di atas untuk membuat mata kuliah perdana.
                      </div>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-left">
                          <thead>
                            <tr className="border-b border-slate-100 text-[11px] font-mono font-bold text-slate-400 uppercase">
                              <th className="py-2.5 px-3">Kode</th>
                              <th className="py-2.5 px-3">Nama Mata Kuliah</th>
                              <th className="py-2.5 px-3">Materi PDF (Bahan Ujian)</th>
                              <th className="py-2.5 px-3 text-center">Jumlah Bank Soal</th>
                              <th className="py-2.5 px-3 text-right">Aksi</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-50">
                            {subjects.map((sub) => {
                              const count = questionsCountMap[sub.id] || 0;
                              return (
                                <tr key={sub.id} className="hover:bg-slate-50/50">
                                  <td className="py-3 px-3 font-mono font-semibold text-xs text-indigo-600">{sub.code}</td>
                                  <td className="py-3 px-3 text-sm font-semibold text-slate-700">{sub.name}</td>
                                  <td className="py-3 px-3">
                                    {sub.material_filename ? (
                                      <div className="flex items-center gap-1.5 justify-start text-xs font-semibold text-emerald-600">
                                        <FileText className="w-4 h-4 shrink-0 text-emerald-500" />
                                        <a 
                                          href={sub.material_pdf_url} 
                                          target="_blank" 
                                          referrerPolicy="no-referrer"
                                          rel="noreferrer" 
                                          className="underline hover:text-emerald-800 max-w-[140px] truncate" 
                                          title={sub.material_filename}
                                        >
                                          {sub.material_filename}
                                        </a>
                                        <button
                                          onClick={() => handleDeleteMaterial(sub.id)}
                                          className="text-rose-500 hover:text-rose-700 bg-transparent border-none p-1 cursor-pointer transition-colors"
                                          title="Hapus berkas materi"
                                        >
                                          <XCircle className="w-3.5 h-3.5" />
                                        </button>
                                      </div>
                                    ) : (
                                      <div className="flex items-center">
                                        <input
                                          type="file"
                                          accept="application/pdf"
                                          onChange={(e) => {
                                            const file = e.target.files?.[0];
                                            if (file) handleUploadMaterial(sub.id, file);
                                          }}
                                          id={`pdf-upload-${sub.id}`}
                                          className="hidden"
                                        />
                                        <button
                                          onClick={() => document.getElementById(`pdf-upload-${sub.id}`)?.click()}
                                          className="p-1 px-2.5 bg-slate-50 hover:bg-slate-100 text-slate-600 hover:text-slate-800 text-[10px] font-bold rounded-lg transition-colors cursor-pointer inline-flex items-center gap-1 border border-slate-200"
                                        >
                                          <Upload className="w-3 h-3 text-slate-500" />
                                          Unggah PDF
                                        </button>
                                      </div>
                                    )}
                                  </td>
                                  <td className="py-3 px-3 text-center">
                                    <span className="inline-flex items-center gap-1 text-xs font-mono font-medium text-slate-600 bg-slate-100 px-2.5 py-0.5 rounded-full">
                                      {count} soal
                                    </span>
                                  </td>
                                  <td className="py-3 px-3 text-right">
                                    <button
                                      onClick={() => handleDeleteSubject(sub.id, sub.name)}
                                      className="p-1 px-2 hover:bg-rose-50 text-rose-500 hover:text-rose-700 text-xs rounded-lg transition-colors inline-flex items-center gap-1 cursor-pointer"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                      Hapus
                                    </button>
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Tab: KELOLA BANK SOAL MULTI-INPUT (Single and Impor Massal) */}
              {activeTab === 'manage_questions' && currentUser.role !== 'student' && (
                <div className="space-y-6">
                  {/* Subject selector header */}
                  <div className="bg-white rounded-2xl border border-slate-100 p-5 shadow-xs flex flex-col md:flex-row items-center justify-between gap-4">
                    <div className="w-full md:w-3/5">
                      <label className="block text-xs font-semibold text-slate-600 mb-1.5">PILIH MATA KULIAH TARGET:</label>
                      <select
                        value={selectedSubjectId}
                        onChange={(e) => setSelectedSubjectId(e.target.value)}
                        className="w-full px-3.5 py-2.5 bg-slate-100 border border-slate-200 focus:bg-white rounded-xl text-sm focus:outline-hidden text-slate-700 transition-colors"
                      >
                        <option value="">-- Pilih Mata Kuliah --</option>
                        {subjects.map(s => (
                          <option key={s.id} value={s.id}>{s.code} - {s.name}</option>
                        ))}
                      </select>
                    </div>
                    <div className="bg-indigo-50 border border-indigo-100 rounded-xl p-3.5 text-xs text-indigo-700 font-mono w-full md:w-1/3 text-center">
                      <span className="block font-bold">Terdaftar pada mata kuliah ini:</span>
                      <span className="text-xl font-extrabold mt-1 block">
                        {subjectQuestions.length} Soal
                      </span>
                    </div>
                  </div>

                  {/* Bulk Excel & CSV Importer and AI Generator tool */}
                  <div className="bg-white rounded-2xl border border-slate-100 p-6 shadow-xs">
                    <div className="flex items-center justify-between border-b border-slate-100 pb-3 mb-4">
                      <h3 className="font-display font-bold text-md text-slate-800 flex items-center gap-1.5">
                        <FileSpreadsheet className="w-4.5 h-4.5 text-indigo-600" />
                        Kelola & Impor Soal Massal (Excel, CSV, AI)
                      </h3>
                      {importerMode === 'csv' ? (
                        <button
                          type="button"
                          onClick={() => {
                            setBulkCsvText(sampleCsvTemplate);
                            alert('Template berhasil disalin ke editor massal di bawah!');
                          }}
                          className="text-[11px] font-semibold text-indigo-600 hover:text-indigo-800 hover:underline cursor-pointer flex items-center gap-1"
                        >
                          <Upload className="w-3.5 h-3.5" /> Salin Template Demo CSV
                        </button>
                      ) : importerMode === 'excel' ? (
                        <button
                          type="button"
                          onClick={downloadExcelTemplate}
                          className="text-[11px] font-bold text-emerald-600 hover:text-emerald-800 hover:underline cursor-pointer flex items-center gap-1 bg-emerald-50 px-2.5 py-1 rounded-lg border border-emerald-100 transition-colors"
                        >
                          <Download className="w-3.5 h-3.5 text-emerald-600" /> Download Template Excel
                        </button>
                      ) : (
                        <span className="text-[11px] font-bold text-amber-600 bg-amber-50 px-2.5 py-1 rounded-lg border border-amber-100 flex items-center gap-1">
                          <Sparkles className="w-3.5 h-3.5 animate-bounce text-amber-500 fill-amber-300/40" /> Powered by Gemini AI
                        </span>
                      )}
                    </div>

                    {/* Importer tab toggler */}
                    <div className="flex flex-wrap border-b border-slate-150 mb-5 gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setBulkResult(null);
                          setImporterMode('ai');
                        }}
                        className={`pb-2.5 px-4 text-xs font-semibold border-b-2 transition-all cursor-pointer flex items-center gap-1 ${
                          importerMode === 'ai'
                            ? 'border-indigo-600 text-indigo-600 font-bold'
                            : 'border-transparent text-slate-450 hover:text-slate-650'
                        }`}
                      >
                        <Sparkles className="w-3.5 h-3.5 text-indigo-500 fill-indigo-100" /> Buat Soal dengan AI (Otomatis)
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setBulkResult(null);
                          setImporterMode('excel');
                        }}
                        className={`pb-2.5 px-4 text-xs font-semibold border-b-2 transition-all cursor-pointer ${
                          importerMode === 'excel'
                            ? 'border-indigo-600 text-indigo-600 font-bold'
                            : 'border-transparent text-slate-400 hover:text-slate-650'
                        }`}
                      >
                        Unggah Fail Excel / CSV (.xlsx, .xls, .csv)
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setBulkResult(null);
                          setImporterMode('csv');
                        }}
                        className={`pb-2.5 px-4 text-xs font-semibold border-b-2 transition-all cursor-pointer ${
                          importerMode === 'csv'
                            ? 'border-indigo-600 text-indigo-600 font-bold'
                            : 'border-transparent text-slate-400 hover:text-slate-650'
                        }`}
                      >
                        Salin-Tempel Teks Komparatif (Raw CSV)
                      </button>
                    </div>

                    {!selectedSubjectId && (
                      <div className="p-3 mb-4 rounded-xl text-xs bg-amber-50 text-amber-700 border border-amber-100 font-medium">
                        ⚠️ Silakan tentukan mata kuliah target di atas terlebih dahulu sebelum mengunggah atau menghasilkan soal.
                      </div>
                    )}

                    {importerMode === 'excel' ? (
                      <div className="space-y-4">
                        <div
                          onDragOver={(e) => {
                            e.preventDefault();
                            if (selectedSubjectId) setIsDraggingExcel(true);
                          }}
                          onDragLeave={() => setIsDraggingExcel(false)}
                          onDrop={(e) => {
                            e.preventDefault();
                            setIsDraggingExcel(false);
                            if (!selectedSubjectId) return;
                            const file = e.dataTransfer.files?.[0];
                            if (file) {
                              processAndUploadExcel(file);
                            }
                          }}
                          onClick={() => {
                            if (!selectedSubjectId) return;
                            document.getElementById('excel-file-picker')?.click();
                          }}
                          className={`border-2 border-dashed rounded-2xl p-8 text-center transition-all ${
                            isDraggingExcel
                              ? 'border-indigo-500 bg-indigo-50/50 scale-[1.01]'
                              : 'border-slate-200 hover:border-slate-300 bg-slate-50/50'
                          } ${!selectedSubjectId ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}`}
                        >
                          <input
                            id="excel-file-picker"
                            type="file"
                            accept=".xlsx,.xls,.csv"
                            className="hidden"
                            disabled={!selectedSubjectId}
                            onChange={(e) => {
                              const file = e.target.files?.[0];
                              if (file) {
                                processAndUploadExcel(file);
                              }
                            }}
                          />
                          <div className="flex flex-col items-center justify-center">
                            <div className="p-3.5 bg-indigo-50 text-indigo-600 rounded-full mb-3 animate-pulse">
                              <Upload className="w-6 h-6" />
                            </div>
                            <p className="text-xs font-bold text-slate-700">
                              {isDraggingExcel ? 'Lepaskan berkas di sini...' : 'Pilih Berkas atau Seret Fail ke Sini'}
                            </p>
                            <p className="text-[11px] text-slate-400 mt-1">
                              Mendukung format halaman kerja Excel (.xlsx, .xls) serta (.csv)
                            </p>
                          </div>
                        </div>

                        {isProcessingFile && (
                          <div className="flex items-center justify-center gap-2 text-xs font-semibold text-indigo-600 py-3 bg-indigo-50/40 rounded-xl border border-indigo-100">
                            <RefreshCw className="w-4 h-4 animate-spin text-indigo-600" />
                            <span>Sedang menerjemahkan baris data Excel / CSV...</span>
                          </div>
                        )}

                        <div className="bg-indigo-50/50 border border-indigo-100/60 rounded-xl p-4 text-[11px] text-slate-600 leading-relaxed font-mono">
                          <span className="font-bold text-indigo-900 block mb-1">Panduan Format Kolom Excel:</span>
                          Susun berkas Excel Anda dengan 6 kolom berurutan sebagai berikut:
                          <ul className="list-decimal pl-4 mt-1.5 space-y-1 text-slate-500">
                            <li><strong>Kolom A:</strong> Teks Pertanyaan Soal</li>
                            <li><strong>Kolom B:</strong> Pilihan Jawaban A</li>
                            <li><strong>Kolom C:</strong> Pilihan Jawaban B</li>
                            <li><strong>Kolom D:</strong> Pilihan Jawaban C</li>
                            <li><strong>Kolom E:</strong> Pilihan Jawaban D</li>
                            <li><strong>Kolom F:</strong> Kunci Jawaban Benar (Ketik hanya satu huruf: <strong>A, B, C, atau D</strong>)</li>
                          </ul>
                          <span className="text-slate-400 block mt-2 text-[10px]">
                            * Jika terdapat header tabel (misal baris 1 berisi "Soal", "Opsi A", dst), sistem akan otomatis mendeteksinya secara cerdas dan melompatinya untuk mengimpor dari data baris ke-2.
                          </span>
                        </div>
                      </div>
                    ) : importerMode === 'csv' ? (
                      <form onSubmit={handleBulkUpload} className="space-y-4">
                        <p className="text-xs text-slate-400 leading-relaxed">
                          Gunakan format manual teks terkompresi dipisahkan dengan tanda koma (CSV). Pastikan setiap baris memiliki 5 buah tanda koma pembatas agar sistem dapat menguraikan data dengan sempurna.
                        </p>
                        <div>
                          <textarea
                            rows={6}
                            required
                            value={bulkCsvText}
                            onChange={(e) => setBulkCsvText(e.target.value)}
                            placeholder={`"Pertanyaan Soal","Pilihan A","Pilihan B","Pilihan C","Pilihan D",Kunci(A/B/C/D)`}
                            className="w-full p-4 bg-slate-900 text-indigo-200 font-mono text-xs rounded-xl focus:outline-hidden border border-slate-800 focus:border-indigo-500"
                          />
                        </div>

                        <div className="flex justify-end">
                          <button
                            type="submit"
                            disabled={!selectedSubjectId || !bulkCsvText.trim()}
                            className="px-5 py-2 bg-slate-900 border border-slate-850 hover:bg-slate-800 text-white font-bold text-xs rounded-xl flex items-center gap-1.5 cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed"
                          >
                            <Upload className="w-3.5 h-3.5" />
                            Proses Unggah Massal CSV
                          </button>
                        </div>
                      </form>
                    ) : (
                      // AI Generation UI
                      <form onSubmit={handleGenerateWithAI} className="space-y-4">
                        <p className="text-xs text-slate-400 leading-relaxed">
                          Tuliskan topik atau materi spesifik yang Anda inginkan. Sistem asisten cerdas Gemini AI akan merangkai naskah butir-butir soal CBT lengkap dengan skema pilihan ganda berkualitas tinggi.
                        </p>

                        {selectedSubjectId && (() => {
                          const currentSelSub = subjects.find(s => s.id === selectedSubjectId);
                          const pdfUrl = currentSelSub?.material_pdf_url;
                          if (!pdfUrl) return null;
                          return (
                            <div className="p-3 bg-indigo-50/50 border border-indigo-150/50 rounded-xl flex items-center justify-between text-xs text-indigo-900 transition-all">
                              <div className="flex items-center gap-2">
                                <FileSpreadsheet className="w-4 h-4 text-indigo-600 shrink-0" />
                                <div>
                                  <p className="font-bold text-indigo-950">Terdeteksi Materi PDF: <span className="underline">{currentSelSub.material_filename}</span></p>
                                  <p className="text-[10px] text-slate-500">Soal yang diuji akan diselaraskan sepenuhnya dengan naskah materi PDF ini.</p>
                                </div>
                              </div>
                              <label className="flex items-center gap-2 cursor-pointer font-bold select-none p-1.5 rounded-lg hover:bg-indigo-100/40 shrink-0">
                                <input
                                  type="checkbox"
                                  checked={useMaterial}
                                  onChange={(e) => setUseMaterial(e.target.checked)}
                                  className="w-4 h-4 accent-indigo-600 cursor-pointer"
                                />
                                Gunakan PDF
                              </label>
                            </div>
                          );
                        })()}
                        
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                          <div className="md:col-span-2">
                            <label className="block text-xs font-semibold text-slate-600 mb-1">
                              Materi / Sifat Spesifik Topik Soal {subjects.find(s => s.id === selectedSubjectId)?.material_pdf_url && useMaterial && <span className="text-slate-400 font-normal">(Opsional jika gunakan PDF)</span>}:
                            </label>
                            <input
                              type="text"
                              required={!(subjects.find(s => s.id === selectedSubjectId)?.material_pdf_url && useMaterial)}
                              value={aiTopic}
                              onChange={(e) => setAiTopic(e.target.value)}
                              placeholder={subjects.find(s => s.id === selectedSubjectId)?.material_pdf_url && useMaterial ? "Opsional (Ambil otomatis dari seluruh isi PDF)..." : "Contoh: Aljabar Linear, Fotosintesis, Struktur Sistem Operasi, Sejarah Kemerdekaan..."}
                              className="w-full px-4 py-2 bg-slate-50 hover:bg-slate-100 focus:bg-white border border-slate-200 focus:border-indigo-500 rounded-xl text-xs focus:outline-hidden transition-colors"
                              disabled={isGeneratingAI || !selectedSubjectId}
                            />
                          </div>

                          <div>
                            <label className="block text-xs font-semibold text-slate-600 mb-1">
                              Tingkat Kesulitan Soal:
                            </label>
                            <select
                              value={aiDifficulty}
                              onChange={(e) => setAiDifficulty(e.target.value as any)}
                              className="w-full px-4 py-2.5 bg-slate-50 hover:bg-slate-100 focus:bg-white border border-slate-200 focus:border-indigo-500 rounded-xl text-xs focus:outline-hidden transition-colors text-slate-700"
                              disabled={isGeneratingAI || !selectedSubjectId}
                            >
                              <option value="mudah">Mudah (Basic)</option>
                              <option value="sedang">Sedang (Intermediate)</option>
                              <option value="sulit">Sulit (Advanced / HOTS)</option>
                            </select>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-end">
                          <div>
                            <label className="block text-xs font-semibold text-slate-600 mb-1">
                              Jumlah Pertanyaan (1 s.d 30):
                            </label>
                            <input
                              type="number"
                              min={1}
                              max={30}
                              required
                              value={aiNumQuestions}
                              onChange={(e) => setAiNumQuestions(Math.min(Math.max(Number(e.target.value) || 1, 1), 30))}
                              className="w-full px-4 py-2 bg-slate-50 hover:bg-slate-100 focus:bg-white border border-slate-200 focus:border-indigo-500 rounded-xl text-xs focus:outline-hidden transition-colors font-mono"
                              disabled={isGeneratingAI || !selectedSubjectId}
                            />
                          </div>

                          <div className="md:col-span-2 flex justify-end">
                            <button
                              type="submit"
                              disabled={isGeneratingAI || !selectedSubjectId || (!(useMaterial && subjects.find(s => s.id === selectedSubjectId)?.material_pdf_url) && !aiTopic.trim())}
                              className="w-full sm:w-auto px-6 py-2.5 bg-slate-900 border border-slate-850 hover:bg-slate-800 text-white font-bold text-xs rounded-xl flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed transition-all shadow-xs"
                            >
                              {isGeneratingAI ? (
                                <>
                                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                                  Sedang Memikirkan & Merangkai Soal...
                                </>
                              ) : (
                                <>
                                  <Sparkles className="w-3.5 h-3.5 text-amber-400 fill-amber-400" />
                                  Hasilkan Soal Otomatis Seketika (Gemini AI)
                                </>
                              )}
                            </button>
                          </div>
                        </div>

                        {isGeneratingAI && (
                          <div className="p-4 bg-indigo-50/70 border border-indigo-100 rounded-xl text-xs leading-relaxed flex items-start gap-3 animate-pulse">
                            <RefreshCw className="w-4 h-4 text-indigo-600 animate-spin shrink-0 mt-0.5" />
                            <div>
                              <span className="font-bold text-indigo-900 block">Kecerdasan Buatan Sedang Bekerja...</span>
                              <p className="text-slate-600 mt-0.5">Gemini dan model asisten sedang memetakan {useMaterial && subjects.find(s => s.id === selectedSubjectId)?.material_pdf_url ? 'berkas PDF dokumen materi' : 'topik Anda'} dan merumuskan {aiNumQuestions} bank soal pilihan ganda yang akurat secara real-time. Mohon tidak menutup halaman ini.</p>
                            </div>
                          </div>
                        )}
                      </form>
                    )}

                    {bulkResult && (
                      <div className={`mt-4 p-3.5 rounded-xl text-xs flex items-start gap-2.5 border ${
                        bulkResult.success ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-rose-50 text-rose-700 border-rose-200'
                      }`}>
                        <div className="mt-0.5 shrink-0">
                          {bulkResult.success ? <CheckCircle2 className="w-4.5 h-4.5 text-emerald-600" /> : <AlertCircle className="w-4.5 h-4.5 text-rose-600" />}
                        </div>
                        <span>{bulkResult.message}</span>
                      </div>
                    )}
                  </div>

                  {/* Inline question creator */}
                  <div className="bg-white rounded-2xl border border-slate-100 p-6 shadow-xs">
                    <h3 className="font-display font-medium text-slate-800 text-sm mb-4">Formulir Tambah Soal Manual</h3>
                    <form onSubmit={handleAddQuestion} className="space-y-4">
                      <div>
                        <label className="block text-xs font-semibold text-slate-600 mb-1">Pertanyaan Soal:</label>
                        <textarea
                          rows={3}
                          required
                          value={qText}
                          onChange={(e) => setQText(e.target.value)}
                          placeholder="Ketik detail pertanyaan ujian pilihan ganda..."
                          className="w-full px-4 py-2 bg-slate-50 hover:bg-slate-100 focus:bg-white border border-slate-200 focus:border-indigo-500 rounded-xl text-sm focus:outline-hidden transition-colors"
                        />
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div>
                          <label className="block text-xs font-semibold text-slate-600 mb-1">Pilihan Pilihan A:</label>
                          <input
                            type="text"
                            required
                            placeholder="Jawaban opsi A..."
                            value={qOptA}
                            onChange={(e) => setQOptA(e.target.value)}
                            className="w-full px-4 py-2 bg-slate-50 hover:bg-slate-100 focus:bg-white border border-slate-200 focus:border-indigo-500 rounded-xl text-sm focus:outline-hidden transition-colors"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-slate-600 mb-1">Pilihan Pilihan B:</label>
                          <input
                            type="text"
                            required
                            placeholder="Jawaban opsi B..."
                            value={qOptB}
                            onChange={(e) => setQOptB(e.target.value)}
                            className="w-full px-4 py-2 bg-slate-50 hover:bg-slate-100 focus:bg-white border border-slate-200 focus:border-indigo-500 rounded-xl text-sm focus:outline-hidden transition-colors"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-slate-600 mb-1">Pilihan Pilihan C:</label>
                          <input
                            type="text"
                            required
                            placeholder="Jawaban opsi C..."
                            value={qOptC}
                            onChange={(e) => setQOptC(e.target.value)}
                            className="w-full px-4 py-2 bg-slate-50 hover:bg-slate-100 focus:bg-white border border-slate-200 focus:border-indigo-500 rounded-xl text-sm focus:outline-hidden transition-colors"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-slate-600 mb-1">Pilihan Pilihan D:</label>
                          <input
                            type="text"
                            required
                            placeholder="Jawaban opsi D..."
                            value={qOptD}
                            onChange={(e) => setQOptD(e.target.value)}
                            className="w-full px-4 py-2 bg-slate-50 hover:bg-slate-100 focus:bg-white border border-slate-200 focus:border-indigo-500 rounded-xl text-sm focus:outline-hidden transition-colors"
                          />
                        </div>
                      </div>

                      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 border-t border-slate-50 pt-4">
                        <div className="w-full sm:w-1/2">
                          <label className="block text-xs font-semibold text-slate-650 mb-1.5">KUNCI JAWABAN YANG BENAR:</label>
                          <div className="flex gap-2">
                            {['A', 'B', 'C', 'D'].map((opt) => (
                              <button
                                key={opt}
                                type="button"
                                onClick={() => setQCorrect(opt as any)}
                                className={`flex-1 py-1.5 font-bold font-mono text-xs rounded-lg border transition-all cursor-pointer ${
                                  qCorrect === opt
                                    ? 'bg-indigo-600 text-white border-indigo-600'
                                    : 'bg-white text-slate-500 hover:bg-slate-100'
                                }`}
                              >
                                {opt}
                              </button>
                            ))}
                          </div>
                        </div>

                        <button
                          type="submit"
                          disabled={!selectedSubjectId}
                          className="w-full sm:w-auto px-5 py-2.5 bg-indigo-600 hover:bg-indigo-550 text-white font-bold text-xs rounded-xl flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-30 self-end"
                        >
                          <Plus className="w-4 h-4" />
                          Simpan Pertanyaan Baru
                        </button>
                      </div>
                    </form>
                  </div>

                  {/* List of current questions of selected subject */}
                  <div className="bg-white rounded-2xl border border-slate-100 p-6 shadow-xs">
                    <h3 className="font-display font-semibold text-slate-800 text-base mb-4">Daftar Bank Soal Keaktifan</h3>
                    
                    {!selectedSubjectId ? (
                      <div className="text-center p-8 text-slate-400">Silakan pilih salah satu mata kuliah di atas terlebih dahulu.</div>
                    ) : subjectQuestions.length === 0 ? (
                      <div className="text-center p-8 text-slate-400 border border-dashed border-slate-200 rounded-xl">
                        Mata kuliah ini belum memiliki pertanyaan ujian. Anda bisa menambahkan pertanyaan secara manual atau impor masal melalui panel di atas.
                      </div>
                    ) : (
                      <div className="space-y-4">
                        {subjectQuestions.map((q, index) => {
                          return (
                            <div key={q.id} className="p-4 bg-slate-50 rounded-xl border border-slate-150 flex flex-col md:flex-row justify-between items-start gap-4">
                              <div className="space-y-2">
                                <p className="font-mono text-xs font-semibold text-indigo-600 uppercase">Soal #{index + 1}</p>
                                <p className="text-sm font-semibold text-slate-800 leading-relaxed font-display">{q.question_text}</p>
                                
                                <div className="grid grid-cols-2 gap-2 max-w-2xl text-xs text-slate-500 mt-2 font-mono">
                                  <span className={q.correct_option === 'A' ? 'text-indigo-600 font-bold bg-indigo-50 px-1.5 py-0.5 rounded-sm' : ''}>A: {q.option_a}</span>
                                  <span className={q.correct_option === 'B' ? 'text-indigo-600 font-bold bg-indigo-50 px-1.5 py-0.5 rounded-sm' : ''}>B: {q.option_b}</span>
                                  <span className={q.correct_option === 'C' ? 'text-indigo-600 font-bold bg-indigo-50 px-1.5 py-0.5 rounded-sm' : ''}>C: {q.option_c}</span>
                                  <span className={q.correct_option === 'D' ? 'text-indigo-600 font-bold bg-indigo-50 px-1.5 py-0.5 rounded-sm' : ''}>D: {q.option_d}</span>
                                </div>
                                <div className="text-xs text-slate-500 font-medium">
                                  Kunci Jawaban Benar: <span className="bg-indigo-100 text-indigo-700 font-bold font-mono px-2 py-0.5 rounded-md inline-block mt-1">{q.correct_option}</span>
                                </div>
                              </div>

                              <button
                                onClick={() => handleDeleteQuestion(q.id)}
                                className="p-1.5 bg-rose-50 hover:bg-rose-100 text-rose-600 hover:text-rose-700 rounded-lg text-xs self-end md:self-start cursor-pointer transition-colors"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              )}

            </div>

          </div>
        )}

      </div>

      {/* Modern High-Fidelity Custom Dialog Modal (Iframe-safe alternative to alert/confirm) */}
      {modalState.isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-md animate-fade-in">
          <div className="bg-white rounded-2xl border border-slate-200/80 max-w-sm w-full p-6 shadow-2xl relative transform scale-100 transition-all duration-200">
            <div className="flex items-start gap-4">
              <div className={`p-2.5 rounded-full shrink-0 ${
                modalState.type === 'confirm' ? 'bg-indigo-50 text-indigo-600' : 'bg-amber-50 text-amber-600'
              }`}>
                {modalState.type === 'confirm' ? (
                  <HelpCircle className="w-6 h-6" />
                ) : (
                  <AlertCircle className="w-6 h-6" />
                )}
              </div>
              <div className="flex-1">
                <h4 className="text-base font-display font-bold text-slate-900 leading-tight">
                  {modalState.title}
                </h4>
                <p className="text-xs text-slate-500 mt-2 leading-relaxed">
                  {modalState.message}
                </p>
              </div>
            </div>

            <div className="flex justify-end gap-2.5 mt-6 border-t border-slate-100 pt-4">
              {modalState.type === 'confirm' && (
                <button
                  type="button"
                  onClick={() => setModalState(prev => ({ ...prev, isOpen: false }))}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-600 text-xs font-semibold rounded-xl cursor-pointer transition-colors"
                >
                  Batal
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setModalState(prev => ({ ...prev, isOpen: false }));
                  if (modalState.type === 'confirm' && modalState.onConfirm) {
                    modalState.onConfirm();
                  }
                }}
                className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold rounded-xl cursor-pointer transition-colors"
              >
                {modalState.type === 'confirm' ? 'Lanjutkan' : 'Ok, Mengerti'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
