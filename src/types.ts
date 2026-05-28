export type UserRole = 'admin' | 'lecturer' | 'student';

export interface User {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  identifier: string; // NIP for lecturer, NIM for student, or username for Admin
}

export interface Subject {
  id: string;
  name: string;
  code: string;
  material_filename?: string;
  material_pdf_url?: string;
  material_text?: string;
}

export interface Question {
  id: string;
  subject_id: string;
  question_text: string;
  option_a: string;
  option_b: string;
  option_c: string;
  option_d: string;
  correct_option: 'A' | 'B' | 'C' | 'D';
}

export interface ExamSession {
  id: string;
  student_id: string;
  subject_id: string;
  start_time: string;
  end_time?: string;
  status: 'running' | 'completed';
  questions: string[]; // Randomized question IDs
  current_index: number;
  answers: Record<string, string>; // question_id -> 'A' | 'B' | 'C' | 'D'
  score?: number;
}

export interface ExamResult {
  id: string;
  student_id: string;
  student_name: string;
  nim: string;
  subject_id: string;
  subject_name: string;
  score: number;
  total_questions: number;
  correct_answers: number;
  timestamp: string;
}

export interface LeaderboardEntry {
  student_id: string;
  name: string;
  nim: string;
  total_score: number;
  avg_score: number;
  exams_taken: number;
  rank?: number;
}
