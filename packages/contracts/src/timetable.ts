// Timetable data shared by the builder (M3), the rules engine and the workflow (M4).
import { z } from 'zod';
import { Day, RoomKind, SessionType } from './enums';

/** One weekly session, as placed in the builder or stored in a published version. */
export const Session = z.object({
  id: z.string(),
  elementId: z.string(),
  moduleId: z.string(),
  type: SessionType,
  groupId: z.string(),
  professorId: z.string(),
  roomId: z.string().nullable(),
  remote: z.boolean(),
  day: Day,
  slotId: z.string(),
});
export type Session = z.infer<typeof Session>;

/** A change to a draft timetable. A change request stores a list of ops. */
export const Op = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('add'), session: Session }),
  z.object({
    kind: z.literal('move'),
    sessionId: z.string(),
    day: Day,
    slotId: z.string(),
  }),
  z.object({ kind: z.literal('remove'), sessionId: z.string() }),
  z.object({
    kind: z.literal('change'),
    sessionId: z.string(),
    roomId: z.string().nullable().optional(),
    professorId: z.string().optional(),
    remote: z.boolean().optional(),
  }),
]);
export type Op = z.infer<typeof Op>;

export type Slot = { id: string; day: Day; start: string; end: string; minutes: number };

/** Everything the rules engine needs, school-wide. Built by loadSnapshot (M4). */
export type Snapshot = {
  classId: string;
  semesterWeeks: number;
  sessions: Session[];
  /** Published sessions of other classes sharing a professor, group or room. */
  otherSessions: Session[];
  professors: { id: string; name: string; dailyLimitMinutes: number }[];
  groups: {
    id: string;
    code: string;
    kind: 'CLASS' | 'TD' | 'TP';
    parentGroupId: string | null;
    size: number;
  }[];
  rooms: { id: string; name: string; kind: RoomKind; capacity: number }[];
  /** Names for messages (H4, H5): the engine has no other way to name a module or element. */
  modules: { id: string; name: string }[];
  elements: { id: string; name: string }[];
  budgets: { elementId: string; moduleId: string; type: SessionType; hours: number }[];
  availability: {
    professorId: string;
    day: Day;
    slotId: string;
    level: 'PREFERRED' | 'AVAILABLE' | 'UNAVAILABLE';
  }[];
  slots: Slot[];
  settings: { remoteCapPercent: number; remoteWarnMarginPoints: number };
};

export type RuleId = 'H1' | 'H2' | 'H3' | 'H4' | 'H5' | 'H6' | 'H7' | 'H8';

export type Violation = {
  rule: RuleId;
  severity: 'error' | 'warning';
  sessionIds: string[];
  /** Key in packages/i18n/messages/{fr,en}/rules.json, e.g. "H1.overLimit". */
  messageKey: string;
  params: Record<string, string | number>;
};

export type BudgetLine = {
  elementId: string;
  moduleId: string;
  type: SessionType;
  budgetHours: number;
  plannedHours: number;
  remainingHours: number;
};

export type BudgetReport = {
  lines: BudgetLine[];
  remoteShare: { moduleId: string; remoteHours: number; totalHours: number; percent: number }[];
};
