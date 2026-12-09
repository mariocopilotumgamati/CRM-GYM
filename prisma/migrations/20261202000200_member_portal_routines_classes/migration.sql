CREATE TYPE "ClassReservationStatus" AS ENUM ('BOOKED', 'CANCELLED', 'ATTENDED', 'NO_SHOW');

CREATE TABLE "MemberPortalAccount" (
    "id" TEXT NOT NULL,
    "gymId" TEXT NOT NULL,
    "customerId" TEXT NOT NULL,
    "passwordHash" VARCHAR(256) NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "mustChangePassword" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    CONSTRAINT "MemberPortalAccount_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "member_portal_account_version" CHECK ("version" > 0),
    CONSTRAINT "MemberPortalAccount_gymId_fkey" FOREIGN KEY ("gymId") REFERENCES "Gym"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "MemberPortalAccount_customerId_gymId_fkey" FOREIGN KEY ("customerId", "gymId") REFERENCES "Customer"("id", "gymId") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "MemberPortalAccount_id_gymId_key" ON "MemberPortalAccount"("id", "gymId");
CREATE UNIQUE INDEX "MemberPortalAccount_customerId_gymId_key" ON "MemberPortalAccount"("customerId", "gymId");
CREATE INDEX "MemberPortalAccount_gymId_isActive_idx" ON "MemberPortalAccount"("gymId", "isActive");

CREATE TABLE "MemberPortalSession" (
    "id" TEXT NOT NULL,
    "gymId" TEXT NOT NULL,
    "accountId" TEXT NOT NULL,
    "accountVersion" INTEGER NOT NULL,
    "tokenHash" CHAR(64) NOT NULL,
    "expiresAt" TIMESTAMPTZ(3) NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "MemberPortalSession_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "MemberPortalSession_accountId_gymId_fkey" FOREIGN KEY ("accountId", "gymId") REFERENCES "MemberPortalAccount"("id", "gymId") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "MemberPortalSession_tokenHash_key" ON "MemberPortalSession"("tokenHash");
CREATE INDEX "MemberPortalSession_gymId_accountId_idx" ON "MemberPortalSession"("gymId", "accountId");
CREATE INDEX "MemberPortalSession_expiresAt_idx" ON "MemberPortalSession"("expiresAt");

CREATE TABLE "TrainingRoutine" (
    "id" TEXT NOT NULL,
    "gymId" TEXT NOT NULL,
    "customerId" TEXT NOT NULL,
    "createdById" TEXT NOT NULL,
    "requestKey" UUID NOT NULL,
    "requestFingerprint" CHAR(64) NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "notes" VARCHAR(1000) NOT NULL DEFAULT '',
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    CONSTRAINT "TrainingRoutine_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "TrainingRoutine_gymId_fkey" FOREIGN KEY ("gymId") REFERENCES "Gym"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "TrainingRoutine_customerId_gymId_fkey" FOREIGN KEY ("customerId", "gymId") REFERENCES "Customer"("id", "gymId") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "TrainingRoutine_createdById_gymId_fkey" FOREIGN KEY ("createdById", "gymId") REFERENCES "User"("id", "gymId") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "TrainingRoutine_id_gymId_key" ON "TrainingRoutine"("id", "gymId");
CREATE UNIQUE INDEX "TrainingRoutine_id_gymId_customerId_key" ON "TrainingRoutine"("id", "gymId", "customerId");
CREATE UNIQUE INDEX "TrainingRoutine_requestKey_key" ON "TrainingRoutine"("requestKey");
CREATE UNIQUE INDEX "training_routine_one_active_per_customer" ON "TrainingRoutine"("gymId", "customerId") WHERE "isActive" = true;
CREATE INDEX "TrainingRoutine_gymId_customerId_isActive_idx" ON "TrainingRoutine"("gymId", "customerId", "isActive");

CREATE TABLE "RoutineExercise" (
    "id" TEXT NOT NULL,
    "gymId" TEXT NOT NULL,
    "routineId" TEXT NOT NULL,
    "dayOfWeek" INTEGER NOT NULL,
    "position" INTEGER NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "sets" INTEGER NOT NULL,
    "reps" VARCHAR(40) NOT NULL,
    "restSeconds" INTEGER NOT NULL,
    "instructions" VARCHAR(500) NOT NULL DEFAULT '',
    CONSTRAINT "RoutineExercise_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "RoutineExercise_routineId_gymId_fkey" FOREIGN KEY ("routineId", "gymId") REFERENCES "TrainingRoutine"("id", "gymId") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "routine_exercise_day" CHECK ("dayOfWeek" BETWEEN 1 AND 7),
    CONSTRAINT "routine_exercise_position" CHECK ("position" >= 0),
    CONSTRAINT "routine_exercise_sets" CHECK ("sets" BETWEEN 1 AND 50),
    CONSTRAINT "routine_exercise_rest" CHECK ("restSeconds" BETWEEN 0 AND 3600)
);
CREATE UNIQUE INDEX "RoutineExercise_id_gymId_routineId_key" ON "RoutineExercise"("id", "gymId", "routineId");
CREATE UNIQUE INDEX "RoutineExercise_routineId_dayOfWeek_position_key" ON "RoutineExercise"("routineId", "dayOfWeek", "position");
CREATE INDEX "RoutineExercise_gymId_routineId_dayOfWeek_position_idx" ON "RoutineExercise"("gymId", "routineId", "dayOfWeek", "position");

CREATE TABLE "RoutineProgress" (
    "id" TEXT NOT NULL,
    "gymId" TEXT NOT NULL,
    "customerId" TEXT NOT NULL,
    "routineId" TEXT NOT NULL,
    "exerciseId" TEXT NOT NULL,
    "requestKey" UUID NOT NULL,
    "requestFingerprint" CHAR(64) NOT NULL,
    "performedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "setsCompleted" INTEGER NOT NULL,
    "repsCompleted" INTEGER NOT NULL,
    "weightKg" DECIMAL(7,2),
    "note" VARCHAR(500) NOT NULL DEFAULT '',
    CONSTRAINT "RoutineProgress_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "RoutineProgress_gymId_fkey" FOREIGN KEY ("gymId") REFERENCES "Gym"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "RoutineProgress_customerId_gymId_fkey" FOREIGN KEY ("customerId", "gymId") REFERENCES "Customer"("id", "gymId") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "RoutineProgress_routineId_gymId_customerId_fkey" FOREIGN KEY ("routineId", "gymId", "customerId") REFERENCES "TrainingRoutine"("id", "gymId", "customerId") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "RoutineProgress_exerciseId_gymId_routineId_fkey" FOREIGN KEY ("exerciseId", "gymId", "routineId") REFERENCES "RoutineExercise"("id", "gymId", "routineId") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "routine_progress_sets" CHECK ("setsCompleted" BETWEEN 1 AND 50),
    CONSTRAINT "routine_progress_reps" CHECK ("repsCompleted" BETWEEN 1 AND 1000),
    CONSTRAINT "routine_progress_weight" CHECK ("weightKg" IS NULL OR "weightKg" >= 0)
);
CREATE UNIQUE INDEX "RoutineProgress_requestKey_key" ON "RoutineProgress"("requestKey");
CREATE INDEX "RoutineProgress_gymId_customerId_performedAt_idx" ON "RoutineProgress"("gymId", "customerId", "performedAt");
CREATE INDEX "RoutineProgress_gymId_routineId_performedAt_idx" ON "RoutineProgress"("gymId", "routineId", "performedAt");

CREATE TABLE "GroupClass" (
    "id" TEXT NOT NULL,
    "gymId" TEXT NOT NULL,
    "createdById" TEXT NOT NULL,
    "requestKey" UUID NOT NULL,
    "requestFingerprint" CHAR(64) NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "description" VARCHAR(500) NOT NULL DEFAULT '',
    "coachName" VARCHAR(120) NOT NULL,
    "startsAt" TIMESTAMPTZ(3) NOT NULL,
    "endsAt" TIMESTAMPTZ(3) NOT NULL,
    "capacity" INTEGER NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    CONSTRAINT "GroupClass_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "GroupClass_gymId_fkey" FOREIGN KEY ("gymId") REFERENCES "Gym"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "GroupClass_createdById_gymId_fkey" FOREIGN KEY ("createdById", "gymId") REFERENCES "User"("id", "gymId") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "group_class_time" CHECK ("startsAt" < "endsAt"),
    CONSTRAINT "group_class_capacity" CHECK ("capacity" BETWEEN 1 AND 10000)
);
CREATE UNIQUE INDEX "GroupClass_id_gymId_key" ON "GroupClass"("id", "gymId");
CREATE UNIQUE INDEX "GroupClass_requestKey_key" ON "GroupClass"("requestKey");
CREATE INDEX "GroupClass_gymId_isActive_startsAt_idx" ON "GroupClass"("gymId", "isActive", "startsAt");

CREATE TABLE "ClassReservation" (
    "id" TEXT NOT NULL,
    "gymId" TEXT NOT NULL,
    "classId" TEXT NOT NULL,
    "customerId" TEXT NOT NULL,
    "requestKey" UUID NOT NULL,
    "status" "ClassReservationStatus" NOT NULL DEFAULT 'BOOKED',
    "bookedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "cancelledAt" TIMESTAMPTZ(3),
    "checkedInAt" TIMESTAMPTZ(3),
    "checkedInById" TEXT,
    CONSTRAINT "ClassReservation_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "ClassReservation_gymId_fkey" FOREIGN KEY ("gymId") REFERENCES "Gym"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "ClassReservation_classId_gymId_fkey" FOREIGN KEY ("classId", "gymId") REFERENCES "GroupClass"("id", "gymId") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "ClassReservation_customerId_gymId_fkey" FOREIGN KEY ("customerId", "gymId") REFERENCES "Customer"("id", "gymId") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "ClassReservation_checkedInById_gymId_fkey" FOREIGN KEY ("checkedInById", "gymId") REFERENCES "User"("id", "gymId") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "class_reservation_state" CHECK (
        ("status" = 'BOOKED' AND "cancelledAt" IS NULL AND "checkedInAt" IS NULL AND "checkedInById" IS NULL)
        OR ("status" = 'CANCELLED' AND "cancelledAt" IS NOT NULL AND "checkedInAt" IS NULL AND "checkedInById" IS NULL)
        OR ("status" = 'ATTENDED' AND "cancelledAt" IS NULL AND "checkedInAt" IS NOT NULL AND "checkedInById" IS NOT NULL)
        OR ("status" = 'NO_SHOW' AND "cancelledAt" IS NULL AND "checkedInAt" IS NULL AND "checkedInById" IS NULL)
    )
);
CREATE UNIQUE INDEX "ClassReservation_id_gymId_key" ON "ClassReservation"("id", "gymId");
CREATE UNIQUE INDEX "ClassReservation_requestKey_key" ON "ClassReservation"("requestKey");
CREATE UNIQUE INDEX "class_reservation_one_active_per_customer" ON "ClassReservation"("gymId", "classId", "customerId") WHERE "status" <> 'CANCELLED';
CREATE INDEX "ClassReservation_gymId_classId_status_idx" ON "ClassReservation"("gymId", "classId", "status");
CREATE INDEX "ClassReservation_gymId_customerId_bookedAt_idx" ON "ClassReservation"("gymId", "customerId", "bookedAt");
