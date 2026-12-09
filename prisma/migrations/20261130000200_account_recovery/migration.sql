CREATE TABLE "RecoveryCode" (
 "id" TEXT PRIMARY KEY, "gymId" TEXT NOT NULL, "userId" TEXT NOT NULL,
 "tokenHash" CHAR(64) NOT NULL UNIQUE, "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 FOREIGN KEY ("userId","gymId") REFERENCES "User"(id,"gymId") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "RecoveryCode_gymId_userId_idx" ON "RecoveryCode"("gymId","userId");
