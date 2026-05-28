import "dotenv/config";
import express from "express";
import path from "path";
import fs from "fs";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI, Type } from "@google/genai";
import { User, Subject, Question, ExamSession, ExamResult, LeaderboardEntry } from "./src/types";

const PORT = 3000;
console.log("GEMINI_API_KEY loaded:", process.env.GEMINI_API_KEY ? "Yes (starts with " + process.env.GEMINI_API_KEY.substring(0, 5) + "...)" : "No");
const DB_FILE = path.join(process.cwd(), "database.json");

// Helper interface for our entire DB state
interface DatabaseState {
  users: User[];
  passwords: Record<string, string>; // user_id -> password
  subjects: Subject[];
  questions: Question[];
  exam_sessions: ExamSession[];
  exam_results: ExamResult[];
}

// Initial default seed database state
const defaultDbState: DatabaseState = {
  users: [
    {
      id: "usr-admin",
      name: "Admin Sistem",
      email: "admin@cbt.com",
      role: "admin",
      identifier: "ADMIN-001"
    },
    {
      id: "usr-dosen",
      name: "Dr. Ir. Budi Santoso",
      email: "dosen@cbt.com",
      role: "lecturer",
      identifier: "NIP-19850412"
    },
    {
      id: "usr-student-1",
      name: "Latif Nugraha",
      email: "mail.latif09@gmail.com", // Dedicated registered user
      role: "student",
      identifier: "NIM-240109012"
    },
    {
      id: "usr-student-2",
      name: "Ahmad Rifai",
      email: "ahmad@student.com",
      role: "student",
      identifier: "NIM-240109002"
    },
    {
      id: "usr-student-3",
      name: "Devina Wijaya",
      email: "devina@student.com",
      role: "student",
      identifier: "NIM-240109003"
    }
  ],
  passwords: {
    "usr-admin": "admin123",
    "usr-dosen": "dosen123",
    "usr-student-1": "student123",
    "usr-student-2": "student123",
    "usr-student-3": "student123"
  },
  subjects: [
    { id: "sub-1", code: "IF-101", name: "Struktur Data" },
    { id: "sub-2", code: "IF-102", name: "Basis Data" },
    { id: "sub-3", code: "IF-103", name: "Pemrograman Web" }
  ],
  questions: [
    // Struktur Data questions
    {
      id: "q-sd-1",
      subject_id: "sub-1",
      question_text: "Struktur data non-linier yang merepresentasikan hubungan hierarki antar elemen disebut...",
      option_a: "Graph",
      option_b: "Tree (Pohon)",
      option_c: "Stack (Tumpukan)",
      option_d: "Queue (Antrean)",
      correct_option: "B"
    },
    {
      id: "q-sd-2",
      subject_id: "sub-1",
      question_text: "Operasi penambahan elemen baru pada struktur data Stack dikenal dengan istilah...",
      option_a: "Push",
      option_b: "Pop",
      option_c: "Enqueue",
      option_d: "Dequeue",
      correct_option: "A"
    },
    {
      id: "q-sd-3",
      subject_id: "sub-1",
      question_text: "Prinsip dasar penyimpanan data pada struktur Queue/Antrean adalah...",
      option_a: "Last In First Out (LIFO)",
      option_b: "First In First Out (FIFO)",
      option_c: "Random Access Mode (RAM)",
      option_d: "Last In Last Out (LILO)",
      correct_option: "B"
    },
    {
      id: "q-sd-4",
      subject_id: "sub-1",
      question_text: "Struktur data linier di mana operasi penambahan dan penghapusan elemen hanya dapat dilakukan pada satu ujung yang sama disebut...",
      option_a: "Queue",
      option_b: "Tree",
      option_c: "Stack",
      option_d: "Graph",
      correct_option: "C"
    },
    // Basis Data questions
    {
      id: "q-bd-1",
      subject_id: "sub-2",
      question_text: "Kategori bahasa SQL yang digunakan untuk mendefinisikan skema atau struktur database seperti CREATE, ALTER, dan DROP disebut...",
      option_a: "Data Manipulation Language (DML)",
      option_b: "Data Control Language (DCL)",
      option_c: "Data Definition Language (DDL)",
      option_d: "Transaction Control Language (TCL)",
      correct_option: "C"
    },
    {
      id: "q-bd-2",
      subject_id: "sub-2",
      question_text: "Primary key pengganti yang didefinisikan secara unik oleh sistem sebagai kunci internal baris tabel (seringkali berupa auto-increment integer) disebut...",
      option_a: "Foreign Key",
      option_b: "Composite Key",
      option_c: "Candidate Key",
      option_d: "Surrogate Key",
      correct_option: "D"
    },
    {
      id: "q-bd-3",
      subject_id: "sub-2",
      question_text: "Fungsi agregat SQL manakah yang digunakan untuk menampilkan jumlah total baris record yang memenuhi kriteria tertentu?",
      option_a: "COUNT",
      option_b: "SUM",
      option_c: "TOTAL",
      option_d: "MIN",
      correct_option: "A"
    },
    {
      id: "q-bd-4",
      subject_id: "sub-2",
      question_text: "Relasi antara entitas Mahasiswa dan entitas Mata Kuliah dalam sistem akademik umumnya memiliki kardinalitas...",
      option_a: "One-to-One",
      option_b: "One-to-Many",
      option_c: "Many-to-Many",
      option_d: "Many-to-One",
      correct_option: "C"
    },
    // Pemrograman Web questions
    {
      id: "q-pw-1",
      subject_id: "sub-3",
      question_text: "Elemen HTML manakah yang digunakan untuk membuat baris (row) baru di dalam tabel?",
      option_a: "<td>",
      option_b: "<th>",
      option_c: "<tr>",
      option_d: "<tbody>",
      correct_option: "C"
    },
    {
      id: "q-pw-2",
      subject_id: "sub-3",
      question_text: "Dalam arsitektur frontend web, kepanjangan resmi dari CSS adalah...",
      option_a: "Computer Style Sheets",
      option_b: "Cascading Style Sheets",
      option_c: "Creative System Sheets",
      option_d: "Custom Styled Script",
      correct_option: "B"
    },
    {
      id: "q-pw-3",
      subject_id: "sub-3",
      question_text: "Metode pemformatan HTTP request manakah yang paling direkomendasikan untuk mengirimkan berkas berkredensial tinggi atau formulir sensitif?",
      option_a: "GET",
      option_b: "POST",
      option_c: "PUT",
      option_d: "HEAD",
      correct_option: "B"
    }
  ],
  exam_sessions: [],
  exam_results: [
    // Seed some initial score mock record for cool dashboard look
    {
      id: "result-seed-1",
      student_id: "usr-student-2",
      student_name: "Ahmad Rifai",
      nim: "NIM-240109002",
      subject_id: "sub-1",
      subject_name: "Struktur Data",
      score: 75,
      total_questions: 4,
      correct_answers: 3,
      timestamp: "2026-05-27T10:15:00.000Z"
    },
    {
      id: "result-seed-2",
      student_id: "usr-student-2",
      student_name: "Ahmad Rifai",
      nim: "NIM-240109002",
      subject_id: "sub-2",
      subject_name: "Basis Data",
      score: 100,
      total_questions: 4,
      correct_answers: 4,
      timestamp: "2026-05-27T11:30:00.000Z"
    },
    {
      id: "result-seed-3",
      student_id: "usr-student-3",
      student_name: "Devina Wijaya",
      nim: "NIM-240109003",
      subject_id: "sub-1",
      subject_name: "Struktur Data",
      score: 100,
      total_questions: 4,
      correct_answers: 4,
      timestamp: "2026-05-27T08:20:00.000Z"
    }
  ]
};

// State-wide database service
class LocalDatabase {
  private state: DatabaseState = { ...defaultDbState };

  constructor() {
    this.load();
  }

  // Load from database.json on startup
  private load() {
    try {
      if (fs.existsSync(DB_FILE)) {
        const raw = fs.readFileSync(DB_FILE, "utf-8");
        this.state = JSON.parse(raw);
        console.log("Database successfully loaded from database.json");
      } else {
        this.save();
        console.log("No database file found. Created populated default database.json");
      }
    } catch (e) {
      console.error("Failed to load database.json, initializing default state", e);
      this.state = { ...defaultDbState };
    }
  }

  // Sync to disk
  public save() {
    try {
      fs.writeFileSync(DB_FILE, JSON.stringify(this.state, null, 2), "utf-8");
    } catch (e) {
      console.error("Failed to write to database.json", e);
    }
  }

  public getUsers() { return this.state.users; }
  public getPasswords() { return this.state.passwords; }
  public getSubjects() { return this.state.subjects; }
  public getQuestions() { return this.state.questions; }
  public getExamSessions() { return this.state.exam_sessions; }
  public getExamResults() { return this.state.exam_results; }

  // Modifiers
  public addUser(user: User, passwordStr: string) {
    this.state.users.push(user);
    this.state.passwords[user.id] = passwordStr;
    this.save();
  }

  public addSubject(subject: Subject) {
    this.state.subjects.push(subject);
    this.save();
  }

  public deleteSubject(id: string) {
    const subject = this.state.subjects.find(s => s.id === id);
    if (subject && subject.material_pdf_url) {
      try {
        const relativePath = subject.material_pdf_url.startsWith("/") ? subject.material_pdf_url.substring(1) : subject.material_pdf_url;
        const filePath = path.join(process.cwd(), relativePath);
        if (fs.existsSync(filePath)) {
          fs.unlinkSync(filePath);
          console.log(`Deleted material file: ${filePath}`);
        }
      } catch (e) {
        console.warn("Failed to delete material physical file:", e);
      }
    }
    this.state.subjects = this.state.subjects.filter(s => s.id !== id);
    // Cascade delete questions
    this.state.questions = this.state.questions.filter(q => q.subject_id !== id);
    this.save();
  }

  public addQuestion(question: Question) {
    this.state.questions.push(question);
    this.save();
  }

  public addQuestionsBulk(questions: Question[]) {
    this.state.questions.push(...questions);
    this.save();
  }

  public deleteQuestion(id: string) {
    this.state.questions = this.state.questions.filter(q => q.id !== id);
    this.save();
  }

  public addExamSession(session: ExamSession) {
    this.state.exam_sessions.push(session);
    this.save();
  }

  public updateExamSession(updated: ExamSession) {
    this.state.exam_sessions = this.state.exam_sessions.map(s => s.id === updated.id ? updated : s);
    this.save();
  }

  public addExamResult(result: ExamResult) {
    this.state.exam_results.push(result);
    this.save();
  }
}

const db = new LocalDatabase();

async function startServer() {
  const app = express();
  
  // Set larger limits for handling base64 PDFs
  app.use(express.json({ limit: "50mb" }));
  app.use(express.urlencoded({ limit: "55mb", extended: true }));

  const uploadsDir = path.join(process.cwd(), "uploads");
  if (!fs.existsSync(uploadsDir)) {
    fs.mkdirSync(uploadsDir, { recursive: true });
  }
  app.use("/uploads", express.static(uploadsDir));

  // API Route - Healthcheck
  app.get("/api/health", (req, res) => {
    res.json({ status: "ok", time: new Date().toISOString() });
  });

  // API Route - Autentikasi (Login)
  app.post("/api/auth/login", (req, res) => {
    const { email, password, role } = req.body;
    if (!email || !password || !role) {
      res.status(400).json({ error: "Email, password, dan role wajib diisi." });
      return;
    }

    const user = db.getUsers().find(u => u.email.toLowerCase() === email.toLowerCase() && u.role === role);
    if (!user) {
      res.status(401).json({ error: "Akun tidak ditemukan untuk email dan hak akses ini." });
      return;
    }

    const storedPassStr = db.getPasswords()[user.id];
    if (storedPassStr !== password) {
      res.status(401).json({ error: "Kata sandi salah. Silakan coba lagi." });
      return;
    }

    res.json({ success: true, user });
  });

  // API Route - Registrasi Student
  app.post("/api/auth/register", (req, res) => {
    const { name, email, password, nim } = req.body;
    if (!name || !email || !password || !nim) {
      res.status(400).json({ error: "Semua kolom registrasi (Nama, Email, Nim, Password) harus diisi." });
      return;
    }

    const existingUser = db.getUsers().find(u => u.email.toLowerCase() === email.toLowerCase());
    if (existingUser) {
      res.status(400).json({ error: "Email ini sudah terdaftar sebagai pengguna lain." });
      return;
    }

    const existingNim = db.getUsers().find(u => u.identifier === nim);
    if (existingNim) {
      res.status(400).json({ error: "NIM ini sudah terdaftar dalam sistem." });
      return;
    }

    const newStudent: User = {
      id: "usr-" + Math.random().toString(36).substring(2, 9),
      name,
      email,
      role: "student",
      identifier: nim
    };

    db.addUser(newStudent, password);
    res.json({ success: true, user: newStudent });
  });

  // API Route - Papan Peringkat (Leaderboard)
  app.get("/api/leaderboard", (req, res) => {
    // Collect all results and score them per student
    const results = db.getExamResults();
    const students = db.getUsers().filter(u => u.role === "student");

    // Group results and calculate maximum score for each unique subject per student
    const studentResults: Record<string, Record<string, number>> = {}; // student_id -> subject_id -> max_score
    const studentAttemptsCount: Record<string, number> = {}; // student_id -> total attempts count
    const studentMeta: Record<string, { nim: string; name: string }> = {};

    results.forEach(resItem => {
      const sId = resItem.student_id;
      const subId = resItem.subject_id;

      // Save metadata
      if (!studentMeta[sId]) {
        studentMeta[sId] = {
          nim: resItem.nim,
          name: resItem.student_name
        };
      }

      // Track total attempts count
      studentAttemptsCount[sId] = (studentAttemptsCount[sId] || 0) + 1;

      // Track highest score per subject
      if (!studentResults[sId]) {
        studentResults[sId] = {};
      }
      if (studentResults[sId][subId] === undefined || resItem.score > studentResults[sId][subId]) {
        studentResults[sId][subId] = resItem.score;
      }
    });

    const scoreboard: Record<string, { total_score: number; avg_score: number; exams_taken: number; nim: string; name: string }> = {};

    students.forEach(stud => {
      const sId = stud.id;
      const attempts = studentAttemptsCount[sId] || 0;
      const maxScoresMap = studentResults[sId] || {};
      const maxScoresArray = Object.values(maxScoresMap);

      const totalScore = maxScoresArray.reduce((sum, score) => sum + score, 0);
      const avgScore = maxScoresArray.length > 0 ? (totalScore / maxScoresArray.length) : 0;

      scoreboard[sId] = {
        total_score: totalScore,
        avg_score: avgScore,
        exams_taken: attempts,
        nim: stud.identifier,
        name: stud.name
      };
    });

    // Format array of leaderboards
    const leaderboard: LeaderboardEntry[] = Object.entries(scoreboard).map(([studentId, data]) => ({
      student_id: studentId,
      name: data.name,
      nim: data.nim,
      total_score: Number(data.total_score.toFixed(1)),
      avg_score: Number(data.avg_score.toFixed(1)),
      exams_taken: data.exams_taken
    }));

    // Sort leaderboard by aggregate score DESC, then avg_score DESC
    leaderboard.sort((a, b) => b.total_score - a.total_score || b.avg_score - a.avg_score);

    // Apply ranking layout with SQL RANK() equivalent in JS
    let currentRank = 1;
    for (let i = 0; i < leaderboard.length; i++) {
      if (i > 0 && leaderboard[i].total_score < leaderboard[i - 1].total_score) {
        currentRank = i + 1;
      }
      leaderboard[i].rank = currentRank;
    }

    res.json({ leaderboard });
  });

  // API Route - Mata Kuliah (Subjects)
  app.get("/api/subjects", (req, res) => {
    res.json({ subjects: db.getSubjects() });
  });

  app.post("/api/subjects", (req, res) => {
    const { name, code } = req.body;
    if (!name || !code) {
      res.status(400).json({ error: "Nama mata kuliah dan Kode mata kuliah wajib diisi." });
      return;
    }

    const collision = db.getSubjects().find(s => s.code.toUpperCase() === code.toUpperCase());
    if (collision) {
      res.status(400).json({ error: `Mata kuliah dengan kode ${code} sudah ada.` });
      return;
    }

    const newSubject: Subject = {
      id: "sub-" + Math.random().toString(36).substring(2, 9),
      name,
      code: code.toUpperCase()
    };

    db.addSubject(newSubject);
    res.json({ success: true, subject: newSubject });
  });

  app.delete("/api/subjects/:id", (req, res) => {
    const { id } = req.params;
    db.deleteSubject(id);
    res.json({ success: true, message: "Mata kuliah dan seluruh soal terkait berhasil dihapus." });
  });

  // API Route - Upload PDF/Material for a Subject
  app.post("/api/subjects/:id/material", (req, res) => {
    const { id } = req.params;
    const { filename, base64, material_text } = req.body;

    const subject = db.getSubjects().find(s => s.id === id);
    if (!subject) {
      res.status(404).json({ error: "Mata kuliah tidak ditemukan." });
      return;
    }

    if (!filename || !base64) {
      res.status(400).json({ error: "Nama berkas dan naskah base64 wajib dilampirkan." });
      return;
    }

    try {
      const uploadsDir = path.join(process.cwd(), "uploads");
      if (!fs.existsSync(uploadsDir)) {
        fs.mkdirSync(uploadsDir, { recursive: true });
      }

      const safeFilename = `${id}-${filename.replace(/[^a-zA-Z0-9.-]/g, "_")}`;
      const filePath = path.join(uploadsDir, safeFilename);

      // Clean up base64 metadata prefix if present
      let cleanBase64 = base64;
      if (base64.includes(";base64,")) {
        cleanBase64 = base64.split(";base64,")[1];
      }

      fs.writeFileSync(filePath, Buffer.from(cleanBase64, "base64"));

      // Update subject
      subject.material_filename = filename;
      subject.material_pdf_url = `/uploads/${safeFilename}`;
      if (material_text) {
        subject.material_text = material_text;
      } else {
        subject.material_text = undefined;
      }

      db.save();
      console.log(`Successfully saved PDF material for ${subject.name} at /uploads/${safeFilename}`);
      res.json({ success: true, subject });
    } catch (err: any) {
      console.error("Gagal mengunggah naskah PDF materi:", err);
      res.status(500).json({ error: "Gagal memproses berkas PDF: " + err.message });
    }
  });

  // API Route - Clear/Delete PDF Material for a Subject
  app.delete("/api/subjects/:id/material", (req, res) => {
    const { id } = req.params;
    const subject = db.getSubjects().find(s => s.id === id);
    if (!subject) {
      res.status(404).json({ error: "Mata kuliah tidak ditemukan." });
      return;
    }

    if (subject.material_pdf_url) {
      try {
        const relativePath = subject.material_pdf_url.startsWith("/") ? subject.material_pdf_url.substring(1) : subject.material_pdf_url;
        const filePath = path.join(process.cwd(), relativePath);
        if (fs.existsSync(filePath)) {
          fs.unlinkSync(filePath);
        }
      } catch (e) {
        console.warn("Error deleting physical file:", e);
      }
    }

    subject.material_filename = undefined;
    subject.material_pdf_url = undefined;
    subject.material_text = undefined;

    db.save();
    res.json({ success: true, subject });
  });

  // API Route - Soal (Questions)
  app.get("/api/questions", (req, res) => {
    // Admin & Lecturer can fetch all, grouped, or filtered
    const { subject_id } = req.query;
    let questions = db.getQuestions();
    if (subject_id) {
      questions = questions.filter(q => q.subject_id === subject_id);
    }
    res.json({ questions });
  });

  app.post("/api/questions", (req, res) => {
    const { subject_id, question_text, option_a, option_b, option_c, option_d, correct_option } = req.body;

    if (!subject_id || !question_text || !option_a || !option_b || !option_c || !option_d || !correct_option) {
      res.status(400).json({ error: "Semua kolom pertanyaan, opsi pilihan (A, B, C, D), dan Kunci Jawaban wajib diisi." });
      return;
    }

    const validatedOption = correct_option.toUpperCase();
    if (!["A", "B", "C", "D"].includes(validatedOption)) {
      res.status(400).json({ error: "Kunci jawaban harus berupa salah satu dari opsi berikut: A, B, C, atau D." });
      return;
    }

    const newQuestion: Question = {
      id: "q-" + Math.random().toString(36).substring(2, 9),
      subject_id,
      question_text,
      option_a,
      option_b,
      option_c,
      option_d,
      correct_option: validatedOption as "A" | "B" | "C" | "D"
    };

    db.addQuestion(newQuestion);
    res.json({ success: true, question: newQuestion });
  });

  // BULK UPLOAD - Accepts raw CSV string or JSON array
  app.post("/api/questions/bulk", (req, res) => {
    const { subject_id, questions: inputQuestions, rawCSV } = req.body;

    if (!subject_id) {
      res.status(400).json({ error: "ID Mata Kuliah wajib dilampirkan untuk proses upload massal." });
      return;
    }

    // Identify and find matching subject name
    const subject = db.getSubjects().find(s => s.id === subject_id);
    if (!subject) {
      res.status(404).json({ error: "Mata kuliah tidak ditemukan." });
      return;
    }

    let parsedQuestions: Omit<Question, "id">[] = [];

    if (rawCSV && typeof rawCSV === "string") {
      // Custom robust CSV parser that splits by row, and handles optional headers.
      // Format: Soal, Opsi A, Opsi B, Opsi C, Opsi D, Kunci (A/B/C/D)
      const lines = rawCSV.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
      let startIndex = 0;

      // Skip dynamic headers if present
      if (lines[0] && (lines[0].toLowerCase().includes("soal") || lines[0].toLowerCase().includes("question"))) {
        startIndex = 1;
      }

      for (let i = startIndex; i < lines.length; i++) {
        // Split with care (considering comma separation)
        const parts = lines[i].split(",").map(cell => {
          // Remove wrapping quotes if present
          let val = cell.trim();
          if (val.startsWith('"') && val.endsWith('"')) {
            val = val.substring(1, val.length - 1);
          }
          return val;
        });

        if (parts.length >= 6) {
          const [question_text, option_a, option_b, option_c, option_d, raw_correct] = parts;
          const correct_option = raw_correct.toUpperCase().trim();

          if (question_text && option_a && option_b && option_c && option_d && ["A", "B", "C", "D"].includes(correct_option)) {
            parsedQuestions.push({
              subject_id,
              question_text,
              option_a,
              option_b,
              option_c,
              option_d,
              correct_option: correct_option as "A" | "B" | "C" | "D"
            });
          }
        }
      }
    } else if (Array.isArray(inputQuestions)) {
      // Parse JSON payload list
      inputQuestions.forEach(q => {
        const { question_text, option_a, option_b, option_c, option_d, correct_option } = q;
        const validatedCorrect = correct_option?.toUpperCase().trim();

        if (question_text && option_a && option_b && option_c && option_d && ["A", "B", "C", "D"].includes(validatedCorrect)) {
          parsedQuestions.push({
            subject_id,
            question_text,
            option_a,
            option_b,
            option_c,
            option_d,
            correct_option: validatedCorrect as "A" | "B" | "C" | "D"
          });
        }
      });
    }

    if (parsedQuestions.length === 0) {
      res.status(400).json({ error: "Sistem gagal menguraikan soal. Pastikan format CSV/JSON benar dan memiliki semua kolom wajib (Soal, Pilihan A-D, dan Kunci)." });
      return;
    }

    // Allocate database unique string IDs
    const finalQuestions: Question[] = parsedQuestions.map(pq => ({
      id: "q-" + Math.random().toString(36).substring(2, 9),
      ...pq
    }));

    db.addQuestionsBulk(finalQuestions);
    res.json({ success: true, count: finalQuestions.length });
  });

  // AUTO GENERATE QUESTIONS WITH GEMINI AI
  app.post("/api/questions/ai-generate", async (req, res) => {
    const { subject_id, topic, difficulty, num_questions, use_material } = req.body;

    if (!subject_id) {
      res.status(400).json({ error: "ID Mata Kuliah wajib ditentukan." });
      return;
    }

    const subject = db.getSubjects().find(s => s.id === subject_id);
    if (!subject) {
      res.status(450).json({ error: "Mata kuliah tidak ditemukan." });
      return;
    }

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      res.status(500).json({
        error: "Kunci API Gemini tidak ditemukan (GEMINI_API_KEY). Silakan hubungi admin atau konfigurasikan kunci API Anda di Settings > Secrets."
      });
      return;
    }

    const ai = new GoogleGenAI({
      apiKey: apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        }
      }
    });

    const num = Math.min(Math.max(Number(num_questions) || 5, 1), 30);
    const diff = difficulty || "sedang";

    let prompt = "";
    let promptContents: any = null;

    if (use_material && subject.material_pdf_url) {
      prompt = `Anda adalah seorang ahli pembuat soal ujian akademis yang sangat berpengalaman dan profesional.
Tugas Anda adalah memformulasikan ${num} butir soal pilihan ganda (Multiple Choice Questions) yang berkualitas tinggi dalam Bahasa Indonesia untuk Mata Kuliah: "${subject.name}".
Anda HARUS mendasarkan penyusunan naskah pertanyaan ini sepenuhnya dan secara AKURAT dari berkas PDF Materi Terlampir. Pastikan naskah pertanyaan yang diajukan beserta kunci jawabannya dapat divalidasi dan ditemukan jawabannya dengan jelas di dalam isi dokumen materi PDF terlampir, sehingga apa yang dibaca oleh peserta ujian sama persis dengan soal yang diujikan.
Gunakan fokus topik berikut jika relevan untuk menyaring materi: "${topic || 'Seluruh isi dokumen'}".
Tingkat kesulitan materi soal harus disesuaikan secara dinamis pada level: ${diff}.

Persyaratan Soal:
1. Setiap soal harus unik, jelas, berwujud akademis tingkat tinggi, dan tidak rancu.
2. Sediakan 4 pilihan jawaban (A, B, C, D) yang relevan dan menguji pemahaman mahasiswa tentang materi di PDF (bukan pengecoh konyol).
3. Tentukan tepat 1 kunci jawaban yang benar (A, B, C, atau D).`;

      try {
        const relativePath = subject.material_pdf_url.startsWith("/") ? subject.material_pdf_url.substring(1) : subject.material_pdf_url;
        const filePath = path.join(process.cwd(), relativePath);
        if (fs.existsSync(filePath)) {
          const pdfBuffer = fs.readFileSync(filePath);
          const pdfBase64 = pdfBuffer.toString("base64");
          promptContents = [
            {
              inlineData: {
                mimeType: "application/pdf",
                data: pdfBase64
              }
            },
            {
              text: prompt
            }
          ];
          console.log(`Successfully attached PDF material to Gemini API request for Subject: ${subject.name}`);
        } else {
          console.warn(`PDF material path not found on disk, continuing with text-only generation: ${filePath}`);
          promptContents = prompt;
        }
      } catch (err: any) {
        console.error("Gagal melampirkan berkas PDF untuk Gemini AI:", err);
        promptContents = prompt;
      }
    } else {
      prompt = `Anda adalah seorang ahli pembuat soal ujian akademis yang sangat berpengalaman dan profesional.
Tugas Anda adalah memformulasikan ${num} butir soal pilihan ganda (Multiple Choice Questions) yang berkualitas tinggi dalam Bahasa Indonesia untuk Mata Kuliah: "${subject.name}".
Gunakan topik/materi spesifik berikut untuk menyusun pertanyaan: "${topic || 'Umum'}".
Tingkat kesulitan materi soal harus disesuaikan secara dinamis pada level: ${diff}.

Persyaratan Soal:
1. Setiap soal harus unik, jelas, berwujud akademis tingkat tinggi, dan tidak rancu.
2. Sediakan 4 pilihan jawaban (A, B, C, D) yang relevan dan cukup menantang (bukan pengecoh konyol).
3. Tentukan tepat 1 kunci jawaban yang benar (A, B, C, atau D).`;
      
      promptContents = prompt;
    }

    let response;
    let usedModel = "gemini-3.5-flash";
    const requestConfig = {
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            question_text: {
              type: Type.STRING,
              description: "Teks lengkap pertanyaan soal ujian dalam Bahasa Indonesia yang baik dan benar."
            },
            option_a: {
              type: Type.STRING,
              description: "Teks untuk pilihan jawaban Opsi A."
            },
            option_b: {
              type: Type.STRING,
              description: "Teks untuk pilihan jawaban Opsi B."
            },
            option_c: {
              type: Type.STRING,
              description: "Teks untuk pilihan jawaban Opsi C."
            },
            option_d: {
              type: Type.STRING,
              description: "Teks untuk pilihan jawaban Opsi D."
            },
            correct_option: {
              type: Type.STRING,
              description: "Opsi jawaban yang benar, harus berupa karakter tunggal huruf kapital: A, B, C, atau D."
            }
          },
          required: ["question_text", "option_a", "option_b", "option_c", "option_d", "correct_option"]
        }
      }
    };

    try {
      response = await ai.models.generateContent({
        model: usedModel,
        contents: promptContents,
        config: requestConfig
      });
    } catch (primaryError: any) {
      console.warn(`Model ${usedModel} mengalami gangguan (503/terbatas). Mencoba model alternatif gemini-3.1-flash-lite...`);
      try {
        usedModel = "gemini-3.1-flash-lite";
        response = await ai.models.generateContent({
          model: usedModel,
          contents: promptContents,
          config: requestConfig
        });
      } catch (fallbackError: any) {
        console.error("Kedua model kecerdasan buatan mengalami kendala traffic tinggi di Google Server:", fallbackError);
        res.status(503).json({
          error: "Asisten AI saat ini sedang mengalami lonjakan beban respon/antrean yang sangat tinggi di server Google (Overloaded/503). Silakan coba beberapa saat lagi, atau sementara gunakan menu Impor melalui Excel / CSV di samping."
        });
        return;
      }
    }

    try {
      const responseText = response.text;
      if (!responseText) {
        throw new Error("Respon kosong diterima dari generator Gemini AI.");
      }

      const generatedList = JSON.parse(responseText.trim());
      if (!Array.isArray(generatedList)) {
        throw new Error("Format respon data dari AI tidak beraliansi array.");
      }

      const finalQuestions: Question[] = [];
      for (const item of generatedList) {
        const question_text = String(item.question_text || "").trim();
        const option_a = String(item.option_a || "").trim();
        const option_b = String(item.option_b || "").trim();
        const option_c = String(item.option_c || "").trim();
        const option_d = String(item.option_d || "").trim();
        const correct_option = String(item.correct_option || "").trim().toUpperCase();

        if (question_text && option_a && option_b && option_c && option_d && ["A", "B", "C", "D"].includes(correct_option)) {
          finalQuestions.push({
            id: "q-" + Math.random().toString(36).substring(2, 9),
            subject_id: subject.id,
            question_text,
            option_a,
            option_b,
            option_c,
            option_d,
            correct_option: correct_option as "A" | "B" | "C" | "D"
          });
        }
      }

      if (finalQuestions.length === 0) {
        res.status(400).json({ error: "Sistem gagal menemukan atau menghasilkan data pertanyaan valid dari respon AI." });
        return;
      }

      db.addQuestionsBulk(finalQuestions);
      res.json({ success: true, count: finalQuestions.length, questions: finalQuestions });

    } catch (err: any) {
      console.error("Kesalahan pembuatan soal otomatis dengan Gemini AI:", err);
      res.status(500).json({ error: "Kolaborasi AI gagal: " + (err.message || String(err)) });
    }
  });

  app.delete("/api/questions/:id", (req, res) => {
    const { id } = req.params;
    db.deleteQuestion(id);
    res.json({ success: true, message: "Pertanyaan berhasil dihapus." });
  });

  // START EXAM - Randomizes questions list dynamically (No correct answers visible to student!)
  app.post("/api/exams/start", (req, res) => {
    const { student_id, subject_id } = req.body;

    if (!student_id || !subject_id) {
      res.status(400).json({ error: "ID Peserta (student_id) dan ID Mata Kuliah (subject_id) wajib diberikan." });
      return;
    }

    const student = db.getUsers().find(u => u.id === student_id);
    const subject = db.getSubjects().find(s => s.id === subject_id);

    if (!student || !subject) {
      res.status(404).json({ error: "Siswa atau mata kuliah tidak ditemukan." });
      return;
    }

    // Gather all questions belonging to this subject
    const allQuestions = db.getQuestions().filter(q => q.subject_id === subject_id);
    if (allQuestions.length === 0) {
      res.status(400).json({ error: "Maaf, belum ada soal ujian yang diunggah untuk Mata Kuliah ini." });
      return;
    }

    // Shuffle implementation matching MySQL random `ORDER BY RAND()`
    const shuffled = [...allQuestions].sort(() => Math.random() - 0.5);
    const questionIds = shuffled.map(q => q.id);

    const newSession: ExamSession = {
      id: "exam-" + Math.random().toString(36).substring(2, 9),
      student_id,
      subject_id,
      start_time: new Date().toISOString(),
      status: "running",
      questions: questionIds,
      current_index: 0,
      answers: {}
    };

    db.addExamSession(newSession);

    // Return the session state to the frontend (ensure we strip out keys to prevent cheating!)
    const safeQuestions = shuffled.map(({ id, question_text, option_a, option_b, option_c, option_d }) => ({
      id,
      question_text,
      option_a,
      option_b,
      option_c,
      option_d
    }));

    res.json({
      session_id: newSession.id,
      subject_id: subject.id,
      subject_name: subject.name,
      material_pdf_url: subject.material_pdf_url,
      material_filename: subject.material_filename,
      questions: safeQuestions,
      answers: newSession.answers,
      current_index: newSession.current_index
    });
  });

  // SUBMIT INDIVIDUAL QUESTION ANSWERS (Progress is saved on server so refresh doesn't wipe)
  app.post("/api/exams/answer", (req, res) => {
    const { session_id, question_id, option, current_index } = req.body;
    if (!session_id || !question_id || !option) {
      res.status(400).json({ error: "Sistem membutuhkan Data Sesi, ID Soal, dan Pilihan Jawaban." });
      return;
    }

    const session = db.getExamSessions().find(s => s.id === session_id && s.status === "running");
    if (!session) {
      res.status(404).json({ error: "Sesi ujian tidak aktif atau sudah selesai." });
      return;
    }

    session.answers[question_id] = option;
    if (typeof current_index === "number") {
      session.current_index = current_index;
    }

    db.updateExamSession(session);
    res.json({ success: true, answers: session.answers });
  });

  // SUBMIT EXAM SESSION - Calculate Score real-time and save results instantly
  app.post("/api/exams/submit", (req, res) => {
    const { session_id } = req.body;
    if (!session_id) {
      res.status(400).json({ error: "Sesi ujian wajib disertakan." });
      return;
    }

    const session = db.getExamSessions().find(s => s.id === session_id && s.status === "running");
    if (!session) {
      res.status(404).json({ error: "Sesi ujian sedang tidak aktif atau sudah dikirimkan." });
      return;
    }

    const student = db.getUsers().find(u => u.id === session.student_id);
    const subject = db.getSubjects().find(s => s.id === session.subject_id);

    if (!student || !subject) {
      res.status(404).json({ error: "Data siswa atau mata kuliah tidak valid." });
      return;
    }

    // Retrieve full correct question details
    const totalQuestions = session.questions.length;
    let correctAnswersCount = 0;

    session.questions.forEach(qId => {
      const dbQ = db.getQuestions().find(q => q.id === qId);
      const studentAns = session.answers[qId];

      if (dbQ && studentAns && dbQ.correct_option === studentAns) {
        correctAnswersCount++;
      }
    });

    // Score on 0 to 100 scale
    const rawScore = totalQuestions > 0 ? (correctAnswersCount / totalQuestions) * 100 : 0;
    const finalScore = Math.round(rawScore);

    // Save result entry
    const newResult: ExamResult = {
      id: "res-" + Math.random().toString(36).substring(2, 9),
      student_id: student.id,
      student_name: student.name,
      nim: student.identifier,
      subject_id: subject.id,
      subject_name: subject.name,
      score: finalScore,
      total_questions: totalQuestions,
      correct_answers: correctAnswersCount,
      timestamp: new Date().toISOString()
    };

    // Close the session
    session.status = "completed";
    session.end_time = new Date().toISOString();
    session.score = finalScore;

    db.updateExamSession(session);
    db.addExamResult(newResult);

    res.json({
      success: true,
      result: newResult
    });
  });

  // GET PERSONAL SCORES HISTORY
  app.get("/api/exams/results", (req, res) => {
    const { student_id } = req.query;
    if (!student_id || typeof student_id !== "string") {
      res.status(400).json({ error: "ID Peserta (student_id) tidak disertakan." });
      return;
    }

    const results = db.getExamResults()
      .filter(r => r.student_id === student_id)
      .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());

    res.json({ results });
  });

  // Vite middleware setup with complete production handling
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server is running at http://localhost:${PORT}`);
  });
}

startServer();
