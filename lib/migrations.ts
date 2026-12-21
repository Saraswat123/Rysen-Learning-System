// Idempotent schema migrations applied by POST /api/admin/migrate. Each entry's
// `check` returns a row when the change is already in place (or, with `invert`,
// when it is still needed).
export type Migration = {
  label: string;
  check: string;
  sql: string;
  invert?: boolean;
};

export const MIGRATIONS: Migration[] = [
  {
    label: "Question.docGroupId",
    check: `SELECT 1 FROM information_schema.columns WHERE table_name='Question' AND column_name='docGroupId'`,
    sql: `ALTER TABLE "Question" ADD COLUMN IF NOT EXISTS "docGroupId" TEXT`,
  },
  {
    label: "Stage.weeks",
    check: `SELECT 1 FROM information_schema.columns WHERE table_name='Stage' AND column_name='weeks'`,
    sql: `ALTER TABLE "Stage" ADD COLUMN IF NOT EXISTS "weeks" JSONB NOT NULL DEFAULT '[]'`,
  },
  {
    label: "Program table",
    check: `SELECT 1 FROM information_schema.tables WHERE table_name='Program'`,
    sql: `CREATE TABLE IF NOT EXISTS "Program" (
      "id" TEXT PRIMARY KEY,
      "name" TEXT NOT NULL,
      "description" TEXT,
      "isPublished" BOOLEAN NOT NULL DEFAULT false,
      "applicableTo" TEXT NOT NULL DEFAULT 'BOTH',
      "order" INTEGER NOT NULL DEFAULT 0,
      "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`,
  },
  {
    label: "Stage.programId",
    check: `SELECT 1 FROM information_schema.columns WHERE table_name='Stage' AND column_name='programId'`,
    sql: `ALTER TABLE "Stage" ADD COLUMN IF NOT EXISTS "programId" TEXT REFERENCES "Program"("id") ON DELETE SET NULL`,
  },
  {
    label: "Stage.number unique constraint drop",
    check: `SELECT 1 FROM information_schema.table_constraints WHERE constraint_name='Stage_number_key' AND table_name='Stage'`,
    sql: `ALTER TABLE "Stage" DROP CONSTRAINT IF EXISTS "Stage_number_key"`,
    // This one: if constraint EXISTS we run the drop. Invert check logic below.
    invert: true,
  },
  {
    label: "Default Orientation Program seed",
    check: `SELECT 1 FROM "Program" WHERE "id" = 'default-orientation'`,
    sql: `INSERT INTO "Program" ("id","name","description","isPublished","applicableTo","order","createdAt")
          VALUES ('default-orientation','Orientation Program','The core 5-stage teacher orientation',true,'BOTH',0,NOW())`,
  },
  {
    label: "Assign existing stages to Orientation Program",
    check: `SELECT 1 FROM "Stage" WHERE "programId" IS NULL LIMIT 1`,
    sql: `UPDATE "Stage" SET "programId" = 'default-orientation' WHERE "programId" IS NULL`,
  },
  {
    label: "ProgramEnrollment table",
    check: `SELECT 1 FROM information_schema.tables WHERE table_name='ProgramEnrollment'`,
    sql: `CREATE TABLE IF NOT EXISTS "ProgramEnrollment" (
      "id" TEXT PRIMARY KEY,
      "userId" TEXT NOT NULL REFERENCES "User"("id") ON DELETE CASCADE,
      "programId" TEXT NOT NULL REFERENCES "Program"("id") ON DELETE CASCADE,
      "enrolledAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
      UNIQUE("userId","programId")
    )`,
  },
  {
    label: "Auto-enroll existing educators in Orientation Program",
    check: `SELECT 1 FROM "ProgramEnrollment" WHERE "programId" = 'default-orientation' LIMIT 1`,
    sql: `INSERT INTO "ProgramEnrollment" ("id","userId","programId","enrolledAt")
          SELECT gen_random_uuid()::text, u."id", 'default-orientation', NOW()
          FROM "User" u
          WHERE u."role" IN ('EDUCATOR','PRINCIPAL')
          AND NOT EXISTS (
            SELECT 1 FROM "ProgramEnrollment" e WHERE e."userId"=u."id" AND e."programId"='default-orientation'
          )`,
  },
  {
    label: "Student table",
    check: `SELECT 1 FROM information_schema.tables WHERE table_name='Student'`,
    sql: `CREATE TABLE IF NOT EXISTS "Student" (
      "id" TEXT PRIMARY KEY,
      "name" TEXT NOT NULL,
      "class" TEXT NOT NULL,
      "section" TEXT NOT NULL DEFAULT '',
      "subject" TEXT NOT NULL DEFAULT '',
      "branchId" TEXT REFERENCES "Branch"("id") ON DELETE SET NULL,
      "isActive" BOOLEAN NOT NULL DEFAULT true,
      "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`,
  },
  {
    label: "StudentSession table",
    check: `SELECT 1 FROM information_schema.tables WHERE table_name='StudentSession'`,
    sql: `CREATE TABLE IF NOT EXISTS "StudentSession" (
      "id" TEXT PRIMARY KEY,
      "studentId" TEXT NOT NULL REFERENCES "Student"("id") ON DELETE CASCADE,
      "token" TEXT NOT NULL UNIQUE,
      "expiresAt" TIMESTAMP(3) NOT NULL,
      "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`,
  },
  {
    label: "StudentTest table",
    check: `SELECT 1 FROM information_schema.tables WHERE table_name='StudentTest'`,
    sql: `CREATE TABLE IF NOT EXISTS "StudentTest" (
      "id" TEXT PRIMARY KEY,
      "title" TEXT NOT NULL,
      "description" TEXT,
      "subject" TEXT NOT NULL DEFAULT '',
      "targetClass" TEXT NOT NULL DEFAULT '',
      "timeLimitMinutes" INTEGER NOT NULL DEFAULT 30,
      "passScore" INTEGER NOT NULL DEFAULT 60,
      "isPublished" BOOLEAN NOT NULL DEFAULT false,
      "order" INTEGER NOT NULL DEFAULT 0,
      "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`,
  },
  {
    label: "StudentQuestion table",
    check: `SELECT 1 FROM information_schema.tables WHERE table_name='StudentQuestion'`,
    sql: `CREATE TABLE IF NOT EXISTS "StudentQuestion" (
      "id" TEXT PRIMARY KEY,
      "testId" TEXT NOT NULL REFERENCES "StudentTest"("id") ON DELETE CASCADE,
      "type" TEXT NOT NULL DEFAULT 'MCQ',
      "text" TEXT NOT NULL,
      "imageUrl" TEXT,
      "videoUrl" TEXT,
      "options" JSONB NOT NULL DEFAULT '[]',
      "correctId" TEXT NOT NULL DEFAULT '',
      "explanation" TEXT,
      "order" INTEGER NOT NULL DEFAULT 0,
      "marks" INTEGER NOT NULL DEFAULT 1
    )`,
  },
  {
    label: "StudentTest.createdBy column",
    check: `SELECT 1 FROM information_schema.columns WHERE table_name='StudentTest' AND column_name='createdBy'`,
    sql: `ALTER TABLE "StudentTest" ADD COLUMN IF NOT EXISTS "createdBy" TEXT NOT NULL DEFAULT 'ADMIN'`,
  },
  {
    label: "StudentTest.branchId column",
    check: `SELECT 1 FROM information_schema.columns WHERE table_name='StudentTest' AND column_name='branchId'`,
    sql: `ALTER TABLE "StudentTest" ADD COLUMN IF NOT EXISTS "branchId" TEXT REFERENCES "Branch"("id") ON DELETE SET NULL`,
  },
  {
    label: "StudentAttempt table",
    check: `SELECT 1 FROM information_schema.tables WHERE table_name='StudentAttempt'`,
    sql: `CREATE TABLE IF NOT EXISTS "StudentAttempt" (
      "id" TEXT PRIMARY KEY,
      "studentId" TEXT NOT NULL REFERENCES "Student"("id") ON DELETE CASCADE,
      "testId" TEXT NOT NULL REFERENCES "StudentTest"("id") ON DELETE CASCADE,
      "score" INTEGER NOT NULL DEFAULT 0,
      "totalMarks" INTEGER NOT NULL DEFAULT 0,
      "passed" BOOLEAN NOT NULL DEFAULT false,
      "answers" JSONB NOT NULL DEFAULT '{}',
      "completedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`,
  },
  {
    label: "TaskGroup table",
    check: `SELECT 1 FROM information_schema.tables WHERE table_name='TaskGroup'`,
    sql: `CREATE TABLE IF NOT EXISTS "TaskGroup" (
      "id" TEXT PRIMARY KEY,
      "title" TEXT NOT NULL,
      "description" TEXT,
      "color" TEXT NOT NULL DEFAULT '#033D4C',
      "createdById" TEXT NOT NULL REFERENCES "User"("id") ON DELETE CASCADE,
      "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`,
  },
  {
    label: "Task table",
    check: `SELECT 1 FROM information_schema.tables WHERE table_name='Task'`,
    sql: `CREATE TABLE IF NOT EXISTS "Task" (
      "id" TEXT PRIMARY KEY,
      "groupId" TEXT REFERENCES "TaskGroup"("id") ON DELETE SET NULL,
      "title" TEXT NOT NULL,
      "description" TEXT,
      "deadline" TIMESTAMP(3),
      "priority" TEXT NOT NULL DEFAULT 'NORMAL',
      "createdById" TEXT NOT NULL REFERENCES "User"("id") ON DELETE CASCADE,
      "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
      "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`,
  },
  {
    label: "SubTask table",
    check: `SELECT 1 FROM information_schema.tables WHERE table_name='SubTask'`,
    sql: `CREATE TABLE IF NOT EXISTS "SubTask" (
      "id" TEXT PRIMARY KEY,
      "taskId" TEXT NOT NULL REFERENCES "Task"("id") ON DELETE CASCADE,
      "title" TEXT NOT NULL,
      "order" INTEGER NOT NULL DEFAULT 0,
      "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`,
  },
  {
    label: "TaskResource table",
    check: `SELECT 1 FROM information_schema.tables WHERE table_name='TaskResource'`,
    sql: `CREATE TABLE IF NOT EXISTS "TaskResource" (
      "id" TEXT PRIMARY KEY,
      "taskId" TEXT NOT NULL REFERENCES "Task"("id") ON DELETE CASCADE,
      "type" TEXT NOT NULL DEFAULT 'URL',
      "title" TEXT NOT NULL,
      "url" TEXT NOT NULL,
      "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`,
  },
  {
    label: "TaskAssignment table",
    check: `SELECT 1 FROM information_schema.tables WHERE table_name='TaskAssignment'`,
    sql: `CREATE TABLE IF NOT EXISTS "TaskAssignment" (
      "id" TEXT PRIMARY KEY,
      "taskId" TEXT NOT NULL REFERENCES "Task"("id") ON DELETE CASCADE,
      "userId" TEXT NOT NULL REFERENCES "User"("id") ON DELETE CASCADE,
      "completedAt" TIMESTAMP(3),
      "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
      UNIQUE("taskId","userId")
    )`,
  },
  {
    label: "SubTaskProgress table",
    check: `SELECT 1 FROM information_schema.tables WHERE table_name='SubTaskProgress'`,
    sql: `CREATE TABLE IF NOT EXISTS "SubTaskProgress" (
      "id" TEXT PRIMARY KEY,
      "assignmentId" TEXT NOT NULL REFERENCES "TaskAssignment"("id") ON DELETE CASCADE,
      "subtaskId" TEXT NOT NULL REFERENCES "SubTask"("id") ON DELETE CASCADE,
      "completed" BOOLEAN NOT NULL DEFAULT false,
      "completedAt" TIMESTAMP(3),
      UNIQUE("assignmentId","subtaskId")
    )`,
  },
  {
    label: "TaskComment table",
    check: `SELECT 1 FROM information_schema.tables WHERE table_name='TaskComment'`,
    sql: `CREATE TABLE IF NOT EXISTS "TaskComment" (
      "id" TEXT PRIMARY KEY,
      "taskId" TEXT NOT NULL REFERENCES "Task"("id") ON DELETE CASCADE,
      "userId" TEXT NOT NULL REFERENCES "User"("id") ON DELETE CASCADE,
      "text" TEXT NOT NULL,
      "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`,
  },
  {
    label: "Notification table",
    check: `SELECT 1 FROM information_schema.tables WHERE table_name='Notification'`,
    sql: `CREATE TABLE IF NOT EXISTS "Notification" (
      "id" TEXT PRIMARY KEY,
      "userId" TEXT NOT NULL REFERENCES "User"("id") ON DELETE CASCADE,
      "title" TEXT NOT NULL,
      "message" TEXT NOT NULL,
      "type" TEXT NOT NULL DEFAULT 'TASK',
      "read" BOOLEAN NOT NULL DEFAULT false,
      "relatedId" TEXT,
      "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`,
  },
  {
    label: "Task.notes column",
    check: `SELECT 1 FROM information_schema.columns WHERE table_name='Task' AND column_name='notes'`,
    sql: `ALTER TABLE "Task" ADD COLUMN IF NOT EXISTS "notes" TEXT`,
  },
  {
    label: "SubTask.deadline column",
    check: `SELECT 1 FROM information_schema.columns WHERE table_name='SubTask' AND column_name='deadline'`,
    sql: `ALTER TABLE "SubTask" ADD COLUMN IF NOT EXISTS "deadline" TIMESTAMP(3)`,
  },
  {
    label: "TaskResource.description column",
    check: `SELECT 1 FROM information_schema.columns WHERE table_name='TaskResource' AND column_name='description'`,
    sql: `ALTER TABLE "TaskResource" ADD COLUMN IF NOT EXISTS "description" TEXT`,
  },
  {
    label: "User.phone column",
    check: `SELECT 1 FROM information_schema.columns WHERE table_name='User' AND column_name='phone'`,
    sql: `ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "phone" TEXT`,
  },
  {
    label: "EducatorGroup table",
    check: `SELECT 1 FROM information_schema.tables WHERE table_name='EducatorGroup'`,
    sql: `CREATE TABLE IF NOT EXISTS "EducatorGroup" (
      "id" TEXT PRIMARY KEY,
      "name" TEXT NOT NULL,
      "description" TEXT,
      "color" TEXT NOT NULL DEFAULT '#033D4C',
      "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`,
  },
  {
    label: "EducatorGroupMember table",
    check: `SELECT 1 FROM information_schema.tables WHERE table_name='EducatorGroupMember'`,
    sql: `CREATE TABLE IF NOT EXISTS "EducatorGroupMember" (
      "id" TEXT PRIMARY KEY,
      "groupId" TEXT NOT NULL REFERENCES "EducatorGroup"("id") ON DELETE CASCADE,
      "userId" TEXT NOT NULL REFERENCES "User"("id") ON DELETE CASCADE,
      "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
      UNIQUE("groupId","userId")
    )`,
  },
  {
    label: "Resource table",
    check: `SELECT 1 FROM information_schema.tables WHERE table_name='Resource'`,
    sql: `CREATE TABLE IF NOT EXISTS "Resource" (
      "id" TEXT PRIMARY KEY,
      "title" TEXT NOT NULL,
      "description" TEXT,
      "url" TEXT NOT NULL,
      "type" TEXT NOT NULL DEFAULT 'LINK',
      "category" TEXT NOT NULL DEFAULT 'General',
      "isPublished" BOOLEAN NOT NULL DEFAULT true,
      "isPinned" BOOLEAN NOT NULL DEFAULT false,
      "branchId" TEXT REFERENCES "Branch"("id") ON DELETE SET NULL,
      "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
      "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`,
  },
  {
    label: "Task.visibility",
    check: `SELECT 1 FROM information_schema.columns WHERE table_name='Task' AND column_name='visibility'`,
    sql: `ALTER TABLE "Task" ADD COLUMN IF NOT EXISTS "visibility" TEXT NOT NULL DEFAULT 'ALL_ADMINS'`,
  },
  {
    label: "Resource.url nullable",
    check: `SELECT 1 FROM information_schema.columns WHERE table_name='Resource' AND column_name='url' AND is_nullable='YES'`,
    sql: `ALTER TABLE "Resource" ALTER COLUMN "url" DROP NOT NULL`,
  },
  {
    label: "Resource.groupId column",
    check: `SELECT 1 FROM information_schema.columns WHERE table_name='Resource' AND column_name='groupId'`,
    sql: `ALTER TABLE "Resource" ADD COLUMN IF NOT EXISTS "groupId" TEXT REFERENCES "EducatorGroup"("id") ON DELETE SET NULL`,
  },
  {
    label: "GroupMessage table",
    check: `SELECT 1 FROM information_schema.tables WHERE table_name='GroupMessage'`,
    sql: `CREATE TABLE IF NOT EXISTS "GroupMessage" (
      "id" TEXT PRIMARY KEY,
      "groupId" TEXT NOT NULL REFERENCES "EducatorGroup"("id") ON DELETE CASCADE,
      "userId" TEXT NOT NULL REFERENCES "User"("id") ON DELETE CASCADE,
      "text" TEXT NOT NULL,
      "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`,
  },
  {
    label: "User.password column",
    check: `SELECT 1 FROM information_schema.columns WHERE table_name='User' AND column_name='password'`,
    sql: `ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "password" TEXT`,
  },
  {
    label: "User.passwordSetAt column",
    check: `SELECT 1 FROM information_schema.columns WHERE table_name='User' AND column_name='passwordSetAt'`,
    sql: `ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "passwordSetAt" TIMESTAMP(3)`,
  },
  {
    label: "User.avatarUrl column",
    check: `SELECT 1 FROM information_schema.columns WHERE table_name='User' AND column_name='avatarUrl'`,
    sql: `ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "avatarUrl" TEXT`,
  },
  {
    label: "Drop legacy fixed-KRA EducatorRating table",
    // Needed only while the legacy kra1 column exists. Without `invert` this ran on
    // every migrate call against the CURRENT table and wiped all ratings.
    check: `SELECT 1 FROM information_schema.columns WHERE table_name='EducatorRating' AND column_name='kra1'`,
    invert: true,
    sql: `DO $$ BEGIN
      IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='EducatorRating' AND column_name='kra1') THEN
        DROP TABLE "EducatorRating";
      END IF;
    END $$`,
  },
  {
    label: "RecognitionCategory table",
    check: `SELECT 1 FROM information_schema.tables WHERE table_name='RecognitionCategory'`,
    sql: `CREATE TABLE IF NOT EXISTS "RecognitionCategory" (
      "id" TEXT PRIMARY KEY,
      "name" TEXT NOT NULL,
      "groupId" TEXT NOT NULL UNIQUE REFERENCES "EducatorGroup"("id") ON DELETE CASCADE,
      "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`,
  },
  {
    label: "RatingCriterion table",
    check: `SELECT 1 FROM information_schema.tables WHERE table_name='RatingCriterion'`,
    sql: `CREATE TABLE IF NOT EXISTS "RatingCriterion" (
      "id" TEXT PRIMARY KEY,
      "categoryId" TEXT NOT NULL REFERENCES "RecognitionCategory"("id") ON DELETE CASCADE,
      "label" TEXT NOT NULL,
      "order" INTEGER NOT NULL DEFAULT 0,
      "isAutoTest" BOOLEAN NOT NULL DEFAULT false,
      "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`,
  },
  {
    label: "EducatorRating table (dynamic criteria)",
    check: `SELECT 1 FROM information_schema.tables WHERE table_name='EducatorRating'`,
    sql: `CREATE TABLE IF NOT EXISTS "EducatorRating" (
      "id" TEXT PRIMARY KEY,
      "userId" TEXT NOT NULL REFERENCES "User"("id") ON DELETE CASCADE,
      "categoryId" TEXT NOT NULL REFERENCES "RecognitionCategory"("id") ON DELETE CASCADE,
      "period" TEXT NOT NULL,
      "scores" JSONB NOT NULL DEFAULT '{}',
      "comment" TEXT,
      "ratedById" TEXT NOT NULL REFERENCES "User"("id"),
      "finalized" BOOLEAN NOT NULL DEFAULT false,
      "finalizedAt" TIMESTAMP(3),
      "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
      "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
      UNIQUE ("userId", "categoryId", "period")
    )`,
  },
  {
    label: "Seed STEM recognition category (5 KRAs, hackathon removed)",
    check: `SELECT 1 FROM "RecognitionCategory" WHERE name = 'STEM Educators'`,
    sql: `
      INSERT INTO "RecognitionCategory" ("id", "name", "groupId")
      SELECT 'stem-rc-' || substr(md5(random()::text), 1, 20), 'STEM Educators', eg.id
      FROM "EducatorGroup" eg
      WHERE eg.name ILIKE '%STEM%'
      LIMIT 1
      ON CONFLICT ("groupId") DO NOTHING;

      INSERT INTO "RatingCriterion" ("id", "categoryId", "label", "order", "isAutoTest")
      SELECT 'stem-rc-crit-' || substr(md5(random()::text || v.label), 1, 16), rc.id, v.label, v.ord, v.auto
      FROM "RecognitionCategory" rc
      CROSS JOIN (VALUES
        ('STEM Model Activity Kit Completion', 1, false),
        ('Student Test Conduction', 2, false),
        ('Software Training & On-Site Technical Work', 3, false),
        ('STEM Data Entry on Excel Sheets', 4, false),
        ('Sub-Departments, Event Planning & Coordination', 5, false),
        ('Student Test Understanding', 6, true)
      ) AS v(label, ord, auto)
      WHERE rc.name = 'STEM Educators'
      AND NOT EXISTS (SELECT 1 FROM "RatingCriterion" WHERE "categoryId" = rc.id);
    `,
  },
  {
    label: "Student.pinHash column",
    check: `SELECT 1 FROM information_schema.columns WHERE table_name='Student' AND column_name='pinHash'`,
    sql: `ALTER TABLE "Student" ADD COLUMN IF NOT EXISTS "pinHash" TEXT`,
  },
  {
    label: "RateLimit table",
    check: `SELECT 1 FROM information_schema.tables WHERE table_name='RateLimit'`,
    sql: `CREATE TABLE IF NOT EXISTS "RateLimit" ("key" TEXT PRIMARY KEY, "count" INTEGER NOT NULL, "resetAt" TIMESTAMP(3) NOT NULL)`,
  },
  {
    label: "EducatorRating.ratedById nullable, ON DELETE SET NULL",
    check: `SELECT 1 FROM information_schema.columns WHERE table_name='EducatorRating' AND column_name='ratedById' AND is_nullable='NO'`,
    invert: true,
    sql: `DO $$ BEGIN
      ALTER TABLE "EducatorRating" ALTER COLUMN "ratedById" DROP NOT NULL;
      ALTER TABLE "EducatorRating" DROP CONSTRAINT IF EXISTS "EducatorRating_ratedById_fkey";
      ALTER TABLE "EducatorRating" ADD CONSTRAINT "EducatorRating_ratedById_fkey"
        FOREIGN KEY ("ratedById") REFERENCES "User"("id") ON DELETE SET NULL;
    END $$`,
  },
  {
    label: "Index StudentAttempt_studentId_completedAt_idx",
    check: `SELECT 1 FROM pg_indexes WHERE indexname='StudentAttempt_studentId_completedAt_idx'`,
    sql: `CREATE INDEX CONCURRENTLY IF NOT EXISTS "StudentAttempt_studentId_completedAt_idx" ON "StudentAttempt" ("studentId", "completedAt")`,
  },
  {
    label: "Index StudentAttempt_testId_idx",
    check: `SELECT 1 FROM pg_indexes WHERE indexname='StudentAttempt_testId_idx'`,
    sql: `CREATE INDEX CONCURRENTLY IF NOT EXISTS "StudentAttempt_testId_idx" ON "StudentAttempt" ("testId")`,
  },
  {
    label: "Index Student_branchId_isActive_idx",
    check: `SELECT 1 FROM pg_indexes WHERE indexname='Student_branchId_isActive_idx'`,
    sql: `CREATE INDEX CONCURRENTLY IF NOT EXISTS "Student_branchId_isActive_idx" ON "Student" ("branchId", "isActive")`,
  },
  {
    label: "Index User_branchId_role_idx",
    check: `SELECT 1 FROM pg_indexes WHERE indexname='User_branchId_role_idx'`,
    sql: `CREATE INDEX CONCURRENTLY IF NOT EXISTS "User_branchId_role_idx" ON "User" ("branchId", "role")`,
  },
  {
    label: "Index Notification_userId_createdAt_idx",
    check: `SELECT 1 FROM pg_indexes WHERE indexname='Notification_userId_createdAt_idx'`,
    sql: `CREATE INDEX CONCURRENTLY IF NOT EXISTS "Notification_userId_createdAt_idx" ON "Notification" ("userId", "createdAt")`,
  },
  {
    label: "Index GroupMessage_groupId_createdAt_idx",
    check: `SELECT 1 FROM pg_indexes WHERE indexname='GroupMessage_groupId_createdAt_idx'`,
    sql: `CREATE INDEX CONCURRENTLY IF NOT EXISTS "GroupMessage_groupId_createdAt_idx" ON "GroupMessage" ("groupId", "createdAt")`,
  },
  {
    label: "Index StageProgress_stageId_idx",
    check: `SELECT 1 FROM pg_indexes WHERE indexname='StageProgress_stageId_idx'`,
    sql: `CREATE INDEX CONCURRENTLY IF NOT EXISTS "StageProgress_stageId_idx" ON "StageProgress" ("stageId")`,
  },
  {
    label: "Index TaskAssignment_userId_idx",
    check: `SELECT 1 FROM pg_indexes WHERE indexname='TaskAssignment_userId_idx'`,
    sql: `CREATE INDEX CONCURRENTLY IF NOT EXISTS "TaskAssignment_userId_idx" ON "TaskAssignment" ("userId")`,
  },
  {
    label: "Index Task_createdAt_idx",
    check: `SELECT 1 FROM pg_indexes WHERE indexname='Task_createdAt_idx'`,
    sql: `CREATE INDEX CONCURRENTLY IF NOT EXISTS "Task_createdAt_idx" ON "Task" ("createdAt")`,
  },
  {
    label: "Index Session_userId_idx",
    check: `SELECT 1 FROM pg_indexes WHERE indexname='Session_userId_idx'`,
    sql: `CREATE INDEX CONCURRENTLY IF NOT EXISTS "Session_userId_idx" ON "Session" ("userId")`,
  },
  {
    label: "Index StudentSession_studentId_idx",
    check: `SELECT 1 FROM pg_indexes WHERE indexname='StudentSession_studentId_idx'`,
    sql: `CREATE INDEX CONCURRENTLY IF NOT EXISTS "StudentSession_studentId_idx" ON "StudentSession" ("studentId")`,
  },
  {
    label: "Index EducatorGroupMember_userId_idx",
    check: `SELECT 1 FROM pg_indexes WHERE indexname='EducatorGroupMember_userId_idx'`,
    sql: `CREATE INDEX CONCURRENTLY IF NOT EXISTS "EducatorGroupMember_userId_idx" ON "EducatorGroupMember" ("userId")`,
  },
  {
    label: "Index TextResponse_questionId_idx",
    check: `SELECT 1 FROM pg_indexes WHERE indexname='TextResponse_questionId_idx'`,
    sql: `CREATE INDEX CONCURRENTLY IF NOT EXISTS "TextResponse_questionId_idx" ON "TextResponse" ("questionId")`,
  },
  {
    label: "Index StudentTest_branchId_idx",
    check: `SELECT 1 FROM pg_indexes WHERE indexname='StudentTest_branchId_idx'`,
    sql: `CREATE INDEX CONCURRENTLY IF NOT EXISTS "StudentTest_branchId_idx" ON "StudentTest" ("branchId")`,
  },
  {
    label: "StudentProgramContent table",
    check: `SELECT 1 FROM information_schema.tables WHERE table_name='StudentProgramContent'`,
    sql: `CREATE TABLE IF NOT EXISTS "StudentProgramContent" (
      "id" TEXT PRIMARY KEY,
      "programId" TEXT NOT NULL REFERENCES "StudentProgram"("id") ON DELETE CASCADE,
      "type" TEXT NOT NULL,
      "title" TEXT NOT NULL,
      "body" TEXT,
      "url" TEXT,
      "order" INTEGER NOT NULL DEFAULT 0,
      "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE INDEX IF NOT EXISTS "StudentProgramContent_programId_order_idx"
      ON "StudentProgramContent"("programId", "order");`,
  },
  {
    label: "StudentProgramEnrollment table",
    check: `SELECT 1 FROM information_schema.tables WHERE table_name='StudentProgramEnrollment'`,
    sql: `CREATE TABLE IF NOT EXISTS "StudentProgramEnrollment" (
      "id" TEXT PRIMARY KEY,
      "studentId" TEXT NOT NULL REFERENCES "Student"("id") ON DELETE CASCADE,
      "programId" TEXT NOT NULL REFERENCES "StudentProgram"("id") ON DELETE CASCADE,
      "enrolledAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
      CONSTRAINT "StudentProgramEnrollment_studentId_programId_key" UNIQUE ("studentId", "programId")
    );
    CREATE INDEX IF NOT EXISTS "StudentProgramEnrollment_programId_idx"
      ON "StudentProgramEnrollment"("programId");`,
  },
  {
    label: "_StudentTestBranches join table",
    check: `SELECT 1 FROM information_schema.tables WHERE table_name='_StudentTestBranches'`,
    sql: `CREATE TABLE IF NOT EXISTS "_StudentTestBranches" (
      "A" TEXT NOT NULL REFERENCES "Branch"("id") ON DELETE CASCADE,
      "B" TEXT NOT NULL REFERENCES "StudentTest"("id") ON DELETE CASCADE,
      CONSTRAINT "_StudentTestBranches_AB_pkey" PRIMARY KEY ("A", "B")
    );
    CREATE INDEX IF NOT EXISTS "_StudentTestBranches_B_index" ON "_StudentTestBranches"("B");`,
  },
  {
    // Backfill: every test that already had a single campus gets that one campus
    // in the new join table, so existing tests keep showing to exactly the same
    // campus once the app starts reading `branches` instead of `branchId`.
    label: "Backfill StudentTest.branches from legacy branchId",
    // A row here means there's still a legacy-scoped test not yet in the join
    // table — the opposite of every "does this column/table exist" check above.
    invert: true,
    check: `SELECT 1 FROM "StudentTest" st
      WHERE st."branchId" IS NOT NULL
      AND NOT EXISTS (SELECT 1 FROM "_StudentTestBranches" j WHERE j."B" = st."id" AND j."A" = st."branchId")
      LIMIT 1`,
    sql: `INSERT INTO "_StudentTestBranches" ("A", "B")
      SELECT st."branchId", st."id" FROM "StudentTest" st
      WHERE st."branchId" IS NOT NULL
      ON CONFLICT DO NOTHING`,
  },
  {
    label: "DailyReportType / DailyReportAnswerKind enums",
    check: `SELECT 1 FROM pg_type WHERE typname = 'DailyReportType'`,
    sql: `DO $$ BEGIN
      CREATE TYPE "DailyReportType" AS ENUM ('MORNING', 'END_OF_DAY');
    EXCEPTION WHEN duplicate_object THEN NULL; END $$;
    DO $$ BEGIN
      CREATE TYPE "DailyReportAnswerKind" AS ENUM ('YES_NO', 'TEXT');
    EXCEPTION WHEN duplicate_object THEN NULL; END $$;`,
  },
  {
    label: "DailyReportSubject table",
    check: `SELECT 1 FROM information_schema.tables WHERE table_name='DailyReportSubject'`,
    sql: `CREATE TABLE IF NOT EXISTS "DailyReportSubject" (
      "id" TEXT PRIMARY KEY,
      "name" TEXT NOT NULL,
      "isActive" BOOLEAN NOT NULL DEFAULT true,
      "order" INTEGER NOT NULL DEFAULT 0,
      "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`,
  },
  {
    label: "DailyReportQuestion table",
    check: `SELECT 1 FROM information_schema.tables WHERE table_name='DailyReportQuestion'`,
    sql: `CREATE TABLE IF NOT EXISTS "DailyReportQuestion" (
      "id" TEXT PRIMARY KEY,
      "type" "DailyReportType" NOT NULL,
      "label" TEXT NOT NULL,
      "kind" "DailyReportAnswerKind" NOT NULL DEFAULT 'YES_NO',
      "order" INTEGER NOT NULL DEFAULT 0,
      "isActive" BOOLEAN NOT NULL DEFAULT true,
      "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`,
  },
  {
    label: "DailyReport table",
    check: `SELECT 1 FROM information_schema.tables WHERE table_name='DailyReport'`,
    sql: `CREATE TABLE IF NOT EXISTS "DailyReport" (
      "id" TEXT PRIMARY KEY,
      "type" "DailyReportType" NOT NULL,
      "date" DATE NOT NULL,
      "educatorId" TEXT NOT NULL REFERENCES "User"("id") ON DELETE CASCADE,
      "branchId" TEXT REFERENCES "Branch"("id") ON DELETE SET NULL,
      "subjectId" TEXT REFERENCES "DailyReportSubject"("id") ON DELETE SET NULL,
      "lessons" JSONB NOT NULL DEFAULT '[]',
      "answers" JSONB NOT NULL DEFAULT '{}',
      "checkedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
      "latitude" DOUBLE PRECISION,
      "longitude" DOUBLE PRECISION,
      "editedById" TEXT REFERENCES "User"("id") ON DELETE SET NULL,
      "editedAt" TIMESTAMP(3),
      "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
      CONSTRAINT "DailyReport_educatorId_date_type_key" UNIQUE ("educatorId", "date", "type")
    );
    CREATE INDEX IF NOT EXISTS "DailyReport_branchId_date_idx" ON "DailyReport"("branchId", "date");
    CREATE INDEX IF NOT EXISTS "DailyReport_date_idx" ON "DailyReport"("date");`,
  },
  {
    label: "DailyReportAnswerKind.MCQ enum value",
    check: `SELECT 1 FROM pg_enum WHERE enumlabel = 'MCQ' AND enumtypid = (SELECT oid FROM pg_type WHERE typname = 'DailyReportAnswerKind')`,
    sql: `ALTER TYPE "DailyReportAnswerKind" ADD VALUE IF NOT EXISTS 'MCQ'`,
  },
  {
    label: "DailyReportQuestion.options column",
    check: `SELECT 1 FROM information_schema.columns WHERE table_name='DailyReportQuestion' AND column_name='options'`,
    sql: `ALTER TABLE "DailyReportQuestion" ADD COLUMN IF NOT EXISTS "options" JSONB NOT NULL DEFAULT '[]'`,
  },
  // Seed data, not schema — but these are admin-editable defaults the admin
  // can edit or delete afterwards from Admin → Daily Check-in. Each check
  // only looks for ANY row of that kind, so an admin who deletes every
  // default on purpose won't have it silently reseeded.
  {
    label: "Seed default daily report subjects (STEM, Computer)",
    check: `SELECT 1 FROM "DailyReportSubject" LIMIT 1`,
    sql: `INSERT INTO "DailyReportSubject" ("id", "name", "order") VALUES
      (md5(random()::text || clock_timestamp()::text), 'STEM', 0),
      (md5(random()::text || clock_timestamp()::text), 'Computer', 1)`,
  },
  {
    label: "Seed default morning check-in questions",
    check: `SELECT 1 FROM "DailyReportQuestion" WHERE type = 'MORNING' LIMIT 1`,
    sql: `INSERT INTO "DailyReportQuestion" ("id", "type", "label", "kind", "order") VALUES
      (md5(random()::text || clock_timestamp()::text), 'MORNING', 'Resources Ready', 'YES_NO', 0),
      (md5(random()::text || clock_timestamp()::text), 'MORNING', 'Curriculum Sheet Updated', 'YES_NO', 1),
      (md5(random()::text || clock_timestamp()::text), 'MORNING', 'Support Required', 'TEXT', 2)`,
  },
  {
    label: "Seed default end-of-day check-out questions",
    check: `SELECT 1 FROM "DailyReportQuestion" WHERE type = 'END_OF_DAY' LIMIT 1`,
    sql: `INSERT INTO "DailyReportQuestion" ("id", "type", "label", "kind", "options", "order") VALUES
      (md5(random()::text || clock_timestamp()::text), 'END_OF_DAY', 'LO Achieved', 'YES_NO', '[]', 0),
      (md5(random()::text || clock_timestamp()::text), 'END_OF_DAY', 'Student Engagement', 'MCQ', '["Excellent","Good","Average","Needs Improvement"]', 1),
      (md5(random()::text || clock_timestamp()::text), 'END_OF_DAY', 'Photos/Videos Captured', 'YES_NO', '[]', 2),
      (md5(random()::text || clock_timestamp()::text), 'END_OF_DAY', 'Curriculum Sheet Updated', 'YES_NO', '[]', 3),
      (md5(random()::text || clock_timestamp()::text), 'END_OF_DAY', 'Drive Updated', 'YES_NO', '[]', 4),
      (md5(random()::text || clock_timestamp()::text), 'END_OF_DAY', 'Parent Sharing', 'YES_NO', '[]', 5),
      (md5(random()::text || clock_timestamp()::text), 'END_OF_DAY', 'Activity Pending', 'YES_NO', '[]', 6),
      (md5(random()::text || clock_timestamp()::text), 'END_OF_DAY', 'Support Required', 'YES_NO', '[]', 7),
      (md5(random()::text || clock_timestamp()::text), 'END_OF_DAY', 'Class/Chapter Updated', 'YES_NO', '[]', 8),
      (md5(random()::text || clock_timestamp()::text), 'END_OF_DAY', 'Video Topic Taught — Covered Curriculum', 'YES_NO', '[]', 9)`,
  },
  {
    label: "DailyReportQuestion.subjectId column",
    check: `SELECT 1 FROM information_schema.columns WHERE table_name='DailyReportQuestion' AND column_name='subjectId'`,
    sql: `ALTER TABLE "DailyReportQuestion" ADD COLUMN IF NOT EXISTS "subjectId" TEXT REFERENCES "DailyReportSubject"("id") ON DELETE CASCADE;
    CREATE INDEX IF NOT EXISTS "DailyReportQuestion_subjectId_idx" ON "DailyReportQuestion"("subjectId")`,
  },
];
