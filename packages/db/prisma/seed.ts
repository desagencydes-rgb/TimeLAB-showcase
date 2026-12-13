// Seed (D0-M1-04).
//   pnpm db:seed          settings, Normal time grid, approval policies, first Direction account (D9)
//   pnpm db:seed --demo   + demo school data for development. NEVER run --demo in production.
import { createHash } from 'node:crypto';
import { resolve } from 'node:path';
import { config } from 'dotenv';
import { PrismaClient, type Day, type Prisma, type SessionType } from '@prisma/client';
import { SETTING_DEFAULTS, type Op } from '@timelab/contracts';
import { encryptSecret, hashPassword } from '@timelab/security';
import { currentDirection, issueDirectionInvite } from '../src/direction';
import { DEMO_TOTP_ROLES, DEMO_TOTP_SECRET } from './demo-totp';

config({ path: resolve(import.meta.dirname, '../../../.env') });

const prisma = new PrismaClient();
const DEMO = process.argv.includes('--demo');

// The four national professor categories, as editable defaults: the school sets each type's
// daily limit (rule H1) in Structure → Professors. 4 h a day until the school decides (Q22–Q24).
const PROFESSOR_TYPES = [
  ['PES', "Professeur de l'enseignement supérieur"],
  ['PH', 'Professeur habilité'],
  ['PA', 'Professeur assistant'],
  ['VAC', 'Vacataire'],
] as const;

const DAYS: Day[] = ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];
const NORMAL_SLOTS = [
  ['08:30', '10:15'],
  ['10:30', '12:15'],
  ['14:30', '16:15'],
  ['16:30', '18:15'],
] as const;

async function base() {
  for (const [key, value] of Object.entries(SETTING_DEFAULTS)) {
    await prisma.setting.upsert({
      where: { key },
      update: {},
      create: { key, value: value as Prisma.InputJsonValue },
    });
  }

  const normal = await prisma.scheduleMode.upsert({
    where: { code: 'NORMAL' },
    update: { isActive: true },
    create: { code: 'NORMAL', name: 'Normal', isActive: true },
  });
  for (const day of DAYS) {
    for (const [i, [start, end]] of NORMAL_SLOTS.entries()) {
      await prisma.timeSlot.upsert({
        where: { modeId_day_start: { modeId: normal.id, day, start } },
        update: {},
        create: { modeId: normal.id, day, start, end, order: i + 1 },
      });
    }
  }

  for (const [code, name] of PROFESSOR_TYPES) {
    await prisma.professorType.upsert({
      where: { code },
      update: {},
      create: { code, name, dailyLimitMinutes: 240 },
    });
  }

  const policies = [
    { changeType: 'TIMETABLE_PUBLISH', rule: 'ALL', roles: ['DIRECTION', 'ADMIN_ACTING'] },
    { changeType: 'TIMETABLE_CHANGE', rule: 'MAJORITY', roles: ['DIRECTION', 'ADMIN_ACTING'] },
    { changeType: 'SCHEDULE_MODE', rule: 'MAJORITY', roles: ['DIRECTION', 'ADMIN_ACTING'] },
    { changeType: 'SETTINGS', rule: 'ALL', roles: ['DIRECTION'] },
  ] as const;
  for (const p of policies) {
    await prisma.approvalPolicy.upsert({
      where: { changeType: p.changeType },
      update: {},
      create: { changeType: p.changeType, rule: p.rule, roles: [...p.roles] },
    });
  }

  // D9: the Direction account is set once from SEED_DIRECTOR_EMAIL and never changes by itself.
  const email = process.env.SEED_DIRECTOR_EMAIL?.trim().toLowerCase();
  if (!email) throw new Error('SEED_DIRECTOR_EMAIL is not set (see .env.example)');
  const current = await currentDirection(prisma);
  if (!current) {
    const user = await prisma.$transaction(async (tx) => {
      const u = await tx.user.upsert({
        where: { email },
        update: { status: 'ACTIVE' },
        create: { email, name: 'Direction', status: 'ACTIVE' },
      });
      const role = await tx.roleAssignment.create({
        data: {
          userId: u.id,
          role: 'DIRECTION',
          scopeType: 'SCHOOL',
          status: 'GRANTED',
          decidedAt: new Date(),
        },
      });
      await tx.auditLog.create({
        data: {
          actorId: null,
          action: 'direction.create',
          entity: 'RoleAssignment',
          entityId: role.id,
          after: { email },
        },
      });
      return u;
    });
    console.log(`Direction account created for ${email}.`);
    await issueDirectionInvite(prisma, user.id);
  } else if (current.email !== email) {
    console.warn(
      `\nWARNING: the Direction account is ${current.email}, but SEED_DIRECTOR_EMAIL is ${email}.\n` +
        `Nothing was changed. To hand the role over on purpose, run:\n` +
        `  pnpm direction transfer --to ${email} --confirm\n`,
    );
  } else {
    console.log(`Direction account ${email} unchanged.`);
  }
}

/**
 * Demo data never goes on an instance that will hold real data: refused in production, and
 * refused on a database that already holds anything else than the base seed.
 */
async function demoAllowed(): Promise<boolean> {
  if (process.env.NODE_ENV === 'production') {
    console.error('Refused: --demo never runs with NODE_ENV=production.');
    return false;
  }
  const direction = process.env.SEED_DIRECTOR_EMAIL?.trim().toLowerCase() ?? '';
  const [filieres, users, professors, rooms] = await Promise.all([
    prisma.filiere.count(),
    prisma.user.count({
      where: { NOT: [{ email: { endsWith: '@demo.test' } }, { email: direction }] },
    }),
    prisma.professor.count(),
    prisma.room.count(),
  ]);
  if (filieres + users + professors + rooms > 0) {
    console.error(
      'Refused: this database already holds school data or accounts. Demo data only goes on an ' +
        'empty development database.',
    );
    return false;
  }
  return true;
}

async function demo() {
  if (await prisma.filiere.findUnique({ where: { code: 'SDBDIA' } })) {
    console.log('Demo data already present; skipped. Reset the database to reseed it.');
    return;
  }
  if (!(await demoAllowed())) process.exit(1);
  const password = process.env.DEMO_PASSWORD;
  if (!password) throw new Error('DEMO_PASSWORD is not set (see .env.example)');
  const passwordHash = await hashPassword(password);
  const mfaKey = process.env.MFA_ENCRYPTION_KEY;
  if (!mfaKey) throw new Error('MFA_ENCRYPTION_KEY is not set (see .env.example)');
  // Demo staff have two-factor sign-in on, all with DEMO_TOTP_SECRET (add it to an
  // authenticator app to sign in as them). The Direction account enrols on its first sign-in.
  const demoTwoFactor = { secret: encryptSecret(DEMO_TOTP_SECRET, mfaKey), enabledAt: new Date() };
  const now = new Date();

  // Professor types come from base().
  const types = Object.fromEntries(
    await Promise.all(
      PROFESSOR_TYPES.map(async ([code]) => [
        code,
        await prisma.professorType.findUniqueOrThrow({ where: { code } }),
      ]),
    ),
  );

  // Filières, years, classes (demo names)
  const sd = await prisma.filiere.create({
    data: { code: 'SDBDIA', name: 'Science des données, big data et IA (démo)', language: 'FR' },
  });
  const de = await prisma.filiere.create({
    data: { code: 'DEIS', name: 'Filière DEIS (démo)', language: 'FR' },
  });
  const sdY = await prisma.year.create({
    data: { filiereId: sd.id, code: 'CI1', name: '1re année cycle ingénieur' },
  });
  const deY = await prisma.year.create({
    data: { filiereId: de.id, code: 'CI1', name: '1re année cycle ingénieur' },
  });
  const sdC = await prisma.class.create({
    data: { yearId: sdY.id, code: 'SDBDIA-CI1', name: 'SDBDIA CI1' },
  });
  const deC = await prisma.class.create({
    data: { yearId: deY.id, code: 'DEIS-CI1', name: 'DEIS CI1' },
  });

  // Groups: whole class → TD1, TD2 → TP1..TP4
  const g = async (
    classId: string,
    code: string,
    kind: 'CLASS' | 'TD' | 'TP',
    size: number,
    parentGroupId?: string,
  ) =>
    prisma.group.create({
      data: { classId, code, kind, size, parentGroupId: parentGroupId ?? null },
    });
  const all = await g(sdC.id, 'CI1', 'CLASS', 60);
  const td1 = await g(sdC.id, 'TD1', 'TD', 30, all.id);
  const td2 = await g(sdC.id, 'TD2', 'TD', 30, all.id);
  const tp1 = await g(sdC.id, 'TP1', 'TP', 15, td1.id);
  const tp2 = await g(sdC.id, 'TP2', 'TP', 15, td1.id);
  await g(sdC.id, 'TP3', 'TP', 15, td2.id);
  await g(sdC.id, 'TP4', 'TP', 15, td2.id);
  const deAll = await g(deC.id, 'CI1', 'CLASS', 45);

  // Rooms
  const room = async (name: string, kind: 'AMPHI' | 'CLASSROOM' | 'LAB', capacity: number) =>
    prisma.room.create({ data: { name, kind, capacity } });
  const amphiA = await room('Amphi A', 'AMPHI', 120);
  const amphiB = await room('Amphi B', 'AMPHI', 100);
  const salle1 = await room('Salle 1', 'CLASSROOM', 40);
  const salle2 = await room('Salle 2', 'CLASSROOM', 40);
  const labo1 = await room('Labo info 1', 'LAB', 20);
  const labo2 = await room('Labo info 2', 'LAB', 20);

  // Users, one per role (all with DEMO_PASSWORD)
  const user = async (
    email: string,
    name: string,
    role: Prisma.RoleAssignmentCreateWithoutUserInput['role'],
    scopeType: Prisma.RoleAssignmentCreateWithoutUserInput['scopeType'],
    scopeId: string | null,
    granted = true,
  ) =>
    prisma.user.create({
      data: {
        email,
        name,
        passwordHash,
        status: granted ? 'ACTIVE' : 'PENDING',
        emailVerifiedAt: now,
        idType: role === 'STUDENT' ? 'CNE' : 'STAFF',
        idNumber:
          role === 'STUDENT' ? 'D130000001' : String(100000 + Math.floor(Math.random() * 899999)),
        roles: {
          create: {
            role,
            scopeType,
            scopeId,
            status: granted ? 'GRANTED' : 'REQUESTED',
            decidedAt: granted ? now : null,
          },
        },
        ...(granted && (DEMO_TOTP_ROLES as readonly string[]).includes(role)
          ? { twoFactor: { create: demoTwoFactor } }
          : {}),
      },
    });
  // The demo reuses the real Direction account (D9: there is only ever one).
  const direction = (await currentDirection(prisma))!;
  const acting1 = await user(
    'admin1@demo.test',
    'Admin agissant 1',
    'ADMIN_ACTING',
    'SCHOOL',
    null,
  );
  await user('admin2@demo.test', 'Admin agissant 2', 'ADMIN_ACTING', 'SCHOOL', null);
  await user('viewer@demo.test', 'Admin lecture seule', 'ADMIN_VIEWER', 'SCHOOL', null);
  await user('scolarite@demo.test', 'Scolarité', 'SCOLARITE', 'SCHOOL', null);
  const coordinator = await user(
    'coordinator@demo.test',
    'Coordinatrice SDBDIA',
    'COORDINATOR',
    'FILIERE',
    sd.id,
  );
  const profUser = await user('professor@demo.test', 'Pr. Amrani', 'PROFESSOR', 'SCHOOL', null);
  const student = await user('student@demo.test', 'Étudiant Démo', 'STUDENT', 'GROUP', tp1.id);
  for (const groupId of [all.id, td1.id, tp1.id]) {
    await prisma.studentGroup.create({ data: { userId: student.id, groupId } });
  }
  // Fictional classmates so attendance rosters are not empty (D3-M2-06). Mock data only (law
  // 09-08): no password, so nobody signs in as them; @demo.test addresses receive no mail.
  const classmates: [string, string[]][] = [
    ['Yassine A.', [all.id, td1.id, tp1.id]],
    ['Salma B.', [all.id, td1.id, tp2.id]],
    ['Omar C.', [all.id, td2.id]],
    ['Imane D.', [deAll.id]],
    ['Hamza E.', [deAll.id]],
    ['Khadija F.', [deAll.id]],
  ];
  for (const [i, [name, groupIds]] of classmates.entries()) {
    const n = String(i + 1).padStart(2, '0');
    await prisma.user.create({
      data: {
        email: `classmate${n}@demo.test`,
        name,
        status: 'ACTIVE',
        emailVerifiedAt: now,
        idType: 'CNE',
        idNumber: `D1300001${n}`,
        roles: {
          create: {
            role: 'STUDENT',
            scopeType: 'GROUP',
            scopeId: groupIds[groupIds.length - 1]!,
            status: 'GRANTED',
            decidedAt: now,
          },
        },
        studentGroups: { create: groupIds.map((groupId) => ({ groupId })) },
      },
    });
  }
  // Waiting account requests for the review queue (u11)
  await user('pending.student@demo.test', 'Nouvel étudiant', 'STUDENT', 'GROUP', tp2.id, false);
  await user(
    'pending.coordinator@demo.test',
    'Nouveau coordinateur',
    'COORDINATOR',
    'FILIERE',
    de.id,
    false,
  );

  // Professors
  const prof = async (name: string, type: string, email: string, userId?: string) =>
    prisma.professor.create({
      data: { name, typeId: types[type]!.id, email, staffNumber: email.split('@')[0], userId },
    });
  const p1 = await prof('Pr. Amrani', 'PES', 'professor@demo.test', profUser.id);
  const p2 = await prof('Pr. Benali', 'PH', 'benali@demo.test');
  const p3 = await prof('Pr. Chraibi', 'PA', 'chraibi@demo.test');
  const p4 = await prof('Pr. Doukkali', 'PA', 'doukkali@demo.test');
  const p5 = await prof('M. El Fassi', 'VAC', 'elfassi@demo.test');

  // Modules, one element each, budgets in hours per semester
  const mod = async (
    classId: string,
    code: string,
    name: string,
    budgets: [SessionType, number][],
  ) => {
    const m = await prisma.module.create({ data: { classId, code, name, semesterIndex: 1 } });
    const e = await prisma.element.create({ data: { moduleId: m.id, code, name } });
    for (const [type, hours] of budgets)
      await prisma.elementBudget.create({ data: { elementId: e.id, type, hours } });
    return { m, e };
  };
  const analyse = await mod(sdC.id, 'M11', 'Analyse', [
    ['CM', 24.5],
    ['TD', 24.5],
  ]);
  const algebre = await mod(sdC.id, 'M12', 'Algèbre', [
    ['CM', 24.5],
    ['TD', 24.5],
  ]);
  const proba = await mod(sdC.id, 'M13', 'Probabilités', [
    ['CM', 24.5],
    ['TD', 24.5],
  ]);
  const algo = await mod(sdC.id, 'M14', 'Algorithmique', [
    ['CM', 24.5],
    ['TP', 24.5],
  ]);
  const bd = await mod(sdC.id, 'M15', 'Bases de données', [
    ['CM', 24.5],
    ['TP', 24.5],
  ]);
  const lang = await mod(sdC.id, 'M16', 'Langues et communication', [['TD', 24.5]]);
  const deMath = await mod(deC.id, 'M11', 'Mathématiques', [['CM', 24.5]]);

  // Teaching assignments
  const ta = (elementId: string, type: SessionType, groupId: string, professorId: string) =>
    prisma.teachingAssignment.create({ data: { elementId, type, groupId, professorId } });
  await ta(analyse.e.id, 'CM', all.id, p1.id);
  await ta(analyse.e.id, 'TD', td1.id, p1.id);
  await ta(analyse.e.id, 'TD', td2.id, p3.id);
  await ta(algebre.e.id, 'CM', all.id, p2.id);
  await ta(algebre.e.id, 'TD', td1.id, p2.id);
  await ta(algebre.e.id, 'TD', td2.id, p2.id);
  await ta(proba.e.id, 'CM', all.id, p3.id);
  await ta(proba.e.id, 'TD', td1.id, p3.id);
  await ta(proba.e.id, 'TD', td2.id, p3.id);
  await ta(algo.e.id, 'CM', all.id, p4.id);
  await ta(algo.e.id, 'TP', tp1.id, p4.id);
  await ta(algo.e.id, 'TP', tp2.id, p5.id);
  await ta(bd.e.id, 'CM', all.id, p5.id);
  await ta(lang.e.id, 'TD', td1.id, p2.id);
  await ta(lang.e.id, 'TD', td2.id, p5.id);
  await ta(deMath.e.id, 'CM', deAll.id, p1.id);

  // Semester and slots
  const semester = await prisma.semester.create({
    data: {
      code: 'AUT-2026',
      name: "Session d'automne · 2026–2027",
      half: 'AUTUMN',
      start: new Date('2026-10-05'),
      end: new Date('2027-01-29'),
      weeks: 14,
      active: true,
    },
  });
  const slots = await prisma.timeSlot.findMany({ where: { mode: { code: 'NORMAL' } } });
  const slot = (day: Day, order: number) =>
    slots.find((s) => s.day === day && s.order === order)!.id;

  // Published version 1 of SDBDIA CI1 (valid against H1–H8) and of DEIS CI1 (shares Pr. Amrani and Amphi A)
  type S = {
    elementId: string;
    type: SessionType;
    groupId: string;
    professorId: string;
    roomId: string | null;
    remote?: boolean;
    day: Day;
    order: number;
  };
  const publish = async (classId: string, sessions: S[]) => {
    const timetable = await prisma.timetable.create({ data: { classId, semesterId: semester.id } });
    const rows = sessions.map(({ order, ...s }) => ({
      ...s,
      remote: s.remote ?? false,
      slotId: slot(s.day, order),
    }));
    const hash = createHash('sha256').update(JSON.stringify(rows)).digest('hex');
    const version = await prisma.timetableVersion.create({
      data: {
        timetableId: timetable.id,
        number: 1,
        publishedBy: direction.id,
        hash,
        sessions: { create: rows },
      },
      include: { sessions: true },
    });
    return { timetable, version };
  };
  const sdT = await publish(sdC.id, [
    {
      elementId: analyse.e.id,
      type: 'CM',
      groupId: all.id,
      professorId: p1.id,
      roomId: amphiA.id,
      day: 'MON',
      order: 1,
    },
    {
      elementId: algebre.e.id,
      type: 'CM',
      groupId: all.id,
      professorId: p2.id,
      roomId: amphiA.id,
      day: 'MON',
      order: 2,
    },
    {
      elementId: analyse.e.id,
      type: 'TD',
      groupId: td1.id,
      professorId: p1.id,
      roomId: salle1.id,
      day: 'MON',
      order: 3,
    },
    {
      elementId: analyse.e.id,
      type: 'TD',
      groupId: td2.id,
      professorId: p3.id,
      roomId: salle2.id,
      day: 'MON',
      order: 3,
    },
    {
      elementId: proba.e.id,
      type: 'CM',
      groupId: all.id,
      professorId: p3.id,
      roomId: amphiB.id,
      day: 'TUE',
      order: 1,
    },
    {
      elementId: algo.e.id,
      type: 'CM',
      groupId: all.id,
      professorId: p4.id,
      roomId: amphiA.id,
      day: 'TUE',
      order: 2,
    },
    {
      elementId: algo.e.id,
      type: 'TP',
      groupId: tp1.id,
      professorId: p4.id,
      roomId: labo1.id,
      day: 'TUE',
      order: 3,
    },
    {
      elementId: algo.e.id,
      type: 'TP',
      groupId: tp2.id,
      professorId: p5.id,
      roomId: labo2.id,
      day: 'TUE',
      order: 3,
    },
    {
      elementId: bd.e.id,
      type: 'CM',
      groupId: all.id,
      professorId: p5.id,
      roomId: amphiA.id,
      day: 'WED',
      order: 1,
    },
    {
      elementId: algebre.e.id,
      type: 'TD',
      groupId: td1.id,
      professorId: p2.id,
      roomId: salle1.id,
      day: 'WED',
      order: 2,
    },
    {
      elementId: lang.e.id,
      type: 'TD',
      groupId: td2.id,
      professorId: p5.id,
      // In person: one weekly remote session is 24.5 h of this 24.5 h module, far above the
      // 30 % remote cap (H5). In a weekly template, a remote session only fits a module of
      // at least 82 h (24.5 h ÷ 0.30).
      roomId: salle2.id,
      day: 'WED',
      order: 2,
    },
  ]);
  const deT = await publish(deC.id, [
    {
      elementId: deMath.e.id,
      type: 'CM',
      groupId: deAll.id,
      professorId: p1.id,
      roomId: amphiA.id,
      day: 'THU',
      order: 1,
    },
  ]);

  // A draft change request on SDBDIA CI1 (coordinator) and a pending one on DEIS CI1 (for the inbox)
  const draftOps: Op[] = [
    {
      kind: 'add',
      session: {
        id: 'draft-1',
        elementId: proba.e.id,
        moduleId: proba.m.id,
        type: 'TD',
        groupId: td1.id,
        professorId: p3.id,
        roomId: salle1.id,
        remote: false,
        day: 'THU',
        slotId: slot('THU', 2),
      },
    },
    {
      kind: 'move',
      sessionId: sdT.version.sessions.find((x) => x.elementId === algebre.e.id && x.type === 'TD')!
        .id,
      day: 'THU',
      slotId: slot('THU', 3),
    },
  ];
  await prisma.changeRequest.create({
    data: {
      type: 'TIMETABLE',
      status: 'DRAFT',
      timetableId: sdT.timetable.id,
      baseVersionId: sdT.version.id,
      baseHash: sdT.version.hash,
      ops: draftOps as unknown as Prisma.InputJsonValue,
      createdBy: coordinator.id,
    },
  });
  const pendingOps: Op[] = [
    { kind: 'move', sessionId: deT.version.sessions[0]!.id, day: 'THU', slotId: slot('THU', 2) },
  ];
  await prisma.changeRequest.create({
    data: {
      type: 'TIMETABLE',
      status: 'PENDING',
      timetableId: deT.timetable.id,
      baseVersionId: deT.version.id,
      baseHash: deT.version.hash,
      ops: pendingOps as unknown as Prisma.InputJsonValue,
      createdBy: acting1.id,
      comment: 'Move DEIS Mathématiques one slot later (demo)',
      submittedAt: now,
      expiresAt: new Date(now.getTime() + 7 * 24 * 3600 * 1000),
    },
  });

  // Attendance: the demo student missed one Analyse TD (D3-M2-06 counter)
  await prisma.attendance.create({
    data: {
      sessionDate: new Date('2026-11-30'),
      sessionTemplateId: sdT.version.sessions.find(
        (x) => x.elementId === analyse.e.id && x.groupId === td1.id,
      )!.id,
      studentId: student.id,
      status: 'A',
      markedBy: profUser.id,
    },
  });

  // A notification and an audit entry so those pages are not empty
  await prisma.notification.create({
    data: {
      userId: coordinator.id,
      type: 'timetable.published',
      payload: { classCode: 'SDBDIA-CI1', version: 1 },
    },
  });
  await prisma.auditLog.create({
    data: {
      actorId: direction.id,
      action: 'timetable.publish',
      entity: 'TimetableVersion',
      entityId: sdT.version.id,
      after: { number: 1 },
    },
  });

  console.log(
    `Demo data created. Every demo user signs in with DEMO_PASSWORD, or through /dev/login.\n` +
      `Demo staff also need a code: add the key ${DEMO_TOTP_SECRET} to an authenticator app.`,
  );
}

base()
  .then(() => (DEMO ? demo() : undefined))
  .then(() => prisma.$disconnect())
  .catch(async (e) => {
    console.error(e);
    await prisma.$disconnect();
    process.exit(1);
  });
