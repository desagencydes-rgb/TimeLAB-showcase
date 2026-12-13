'use server';
// Attendance action (D3-M2-06). Owner: M2. The server rebuilds the roster: it never trusts the
// list of students the browser sent, only which mark each of them got.
import { revalidatePath } from 'next/cache';
import { requireRole } from '@/modules/accounts';
import type { Mark } from './core';
import { saveMarks, type SaveResult } from './data';

export type MarkState = { result?: SaveResult };

export async function saveMarksAction(_prev: MarkState, formData: FormData): Promise<MarkState> {
  const user = await requireRole(['PROFESSOR']);
  const sessionId = formData.get('sessionId');
  const date = formData.get('date');
  if (typeof sessionId !== 'string' || typeof date !== 'string')
    return { result: { ok: false, error: 'INVALID' } };
  const marks: { studentId: string; status: Mark; minutesLate: number }[] = [];
  for (const [key, value] of formData.entries()) {
    if (!key.startsWith('mark:') || typeof value !== 'string') continue;
    const studentId = key.slice(5);
    const late = formData.get(`late:${studentId}`);
    const minutes = typeof late === 'string' && late.trim() !== '' ? Number(late) : 0;
    marks.push({ studentId, status: value as Mark, minutesLate: minutes });
  }
  if (marks.length === 0) return { result: { ok: false, error: 'INVALID' } };
  const result = await saveMarks(user, sessionId, date, marks);
  if (result.ok) revalidatePath('/attendance');
  return { result };
}
