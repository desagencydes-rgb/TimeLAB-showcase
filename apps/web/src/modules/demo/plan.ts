// The demo dataset as rows ready to insert (D4-M2). Owner: M2. Pure: no database. The loader
// writes this plan; the tests check it against the rules engine. Ids are stable strings.
import { DEMO_CLASSES, DEMO_PROFESSORS, DEMO_ROOMS, DEMO_TIMETABLES } from './dataset';

export const WEEKS = 16;
export const SLOT_HOURS = 1.75;
export const PROFESSOR_DAILY_LIMIT_MINUTES = 480;
type SessionType = 'CM' | 'TD' | 'TP';

/** Cohort sizes are mock, except DEIS S1 (30 students, counted in the school's TP list). */
export const cohortOf = (cls: string) => (cls === 'DEIS-CI1' ? 30 : cls.includes('-M') ? 25 : 40);
const moduleOf = (code: string) => code.split('_')[0]!;

export function demoPlan() {
  const filieres: { id: string; code: string; name: string; language: 'FR' | 'EN' }[] = [];
  const years: { id: string; filiereId: string; code: string; name: string }[] = [];
  const classes: { id: string; yearId: string; code: string; name: string }[] = [];
  const groups: {
    id: string;
    classId: string;
    code: string;
    kind: 'CLASS' | 'TP';
    parentGroupId: string | null;
    size: number;
  }[] = [];
  for (const [fc, fn, lang, yc, yn, cc, cn] of DEMO_CLASSES) {
    if (!filieres.some((f) => f.code === fc))
      filieres.push({ id: `filiere:${fc}`, code: fc, name: fn, language: lang });
    if (!years.some((y) => y.id === `year:${fc}:${yc}`))
      years.push({ id: `year:${fc}:${yc}`, filiereId: `filiere:${fc}`, code: yc, name: yn });
    classes.push({ id: `class:${cc}`, yearId: `year:${fc}:${yc}`, code: cc, name: cn });
    groups.push({
      id: `group:${cc}:ALL`,
      classId: `class:${cc}`,
      code: 'ALL',
      kind: 'CLASS',
      parentGroupId: null,
      size: cohortOf(cc),
    });
  }

  const professors = DEMO_PROFESSORS.map(([key, name, email]) => ({
    id: `prof:${key}`,
    name,
    email,
  }));
  const rooms = DEMO_ROOMS.map(([name, kind, capacity]) => ({
    id: `room:${name}`,
    name,
    kind,
    capacity,
  }));

  const modules: {
    id: string;
    classId: string;
    code: string;
    name: string;
    semesterIndex: number;
  }[] = [];
  const elements: { id: string; moduleId: string; code: string; name: string }[] = [];
  const budgets: { elementId: string; type: SessionType; hours: number }[] = [];
  const assignments: {
    elementId: string;
    type: SessionType;
    groupId: string;
    professorId: string;
  }[] = [];
  const timetables: {
    classId: string;
    classCode: string;
    sessions: {
      elementId: string;
      type: SessionType;
      groupId: string;
      professorId: string;
      roomId: string | null;
      remote: false;
      day: 'MON' | 'TUE' | 'WED' | 'THU' | 'FRI' | 'SAT';
      order: number;
    }[];
  }[] = [];

  for (const t of DEMO_TIMETABLES) {
    const classId = `class:${t.cls}`;
    const size = cohortOf(t.cls);
    for (const g of [...new Set(t.sessions.map((s) => s[6]).filter(Boolean))].sort())
      groups.push({
        id: `group:${t.cls}:${g}`,
        classId,
        code: g,
        kind: 'TP',
        parentGroupId: `group:${t.cls}:ALL`,
        size: Math.ceil(size / 2),
      });
    const groupId = (g: string) => `group:${t.cls}:${g || 'ALL'}`;
    // A module groups its elements (M236_1 and M236_2 are two elements of M236).
    for (const m of [...new Set(t.elements.map(([c]) => moduleOf(c)))]) {
      const names = [...new Set(t.elements.filter(([c]) => moduleOf(c) === m).map(([, n]) => n))];
      modules.push({
        id: `module:${t.cls}:${m}`,
        classId,
        code: m,
        name: names.join(' / ').slice(0, 160),
        semesterIndex: t.semester,
      });
    }
    for (const [code, name] of t.elements)
      elements.push({
        id: `element:${t.cls}:${code}`,
        moduleId: `module:${t.cls}:${moduleOf(code)}`,
        code,
        name,
      });

    // One weekly slot over the session's weeks is the element's hours, per group.
    const weekly = new Map<string, number>();
    for (const s of t.sessions) {
      const k = `${s[2]}|${s[3]}|${s[6]}`;
      weekly.set(k, (weekly.get(k) ?? 0) + 1);
    }
    const perElement = new Map<string, number>();
    for (const [k, n] of weekly) {
      const [e, ty] = k.split('|');
      perElement.set(`${e}|${ty}`, Math.max(perElement.get(`${e}|${ty}`) ?? 0, n));
    }
    for (const [k, n] of perElement) {
      const [e, ty] = k.split('|');
      budgets.push({
        elementId: `element:${t.cls}:${e}`,
        type: ty as SessionType,
        hours: n * WEEKS * SLOT_HOURS,
      });
    }
    for (const k of new Set(t.sessions.map((s) => `${s[2]}|${s[3]}|${s[6]}|${s[4]}`))) {
      const [e, ty, g, p] = k.split('|');
      assignments.push({
        elementId: `element:${t.cls}:${e}`,
        type: ty as SessionType,
        groupId: groupId(g!),
        professorId: `prof:${p}`,
      });
    }
    timetables.push({
      classId,
      classCode: t.cls,
      sessions: t.sessions.map((s) => ({
        elementId: `element:${t.cls}:${s[2]}`,
        type: s[3],
        groupId: groupId(s[6]),
        professorId: `prof:${s[4]}`,
        roomId: s[5] ? `room:${s[5]}` : null,
        remote: false,
        day: s[0],
        order: s[1],
      })),
    });
  }
  return {
    filieres,
    years,
    classes,
    groups,
    professors,
    rooms,
    modules,
    elements,
    budgets,
    assignments,
    timetables,
  };
}
