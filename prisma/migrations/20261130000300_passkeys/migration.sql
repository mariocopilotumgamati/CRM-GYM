CREATE TABLE "Passkey" (
 id TEXT PRIMARY KEY,"gymId" TEXT NOT NULL,"userId" TEXT NOT NULL,name VARCHAR(80) NOT NULL,
 "publicKey" BYTEA NOT NULL,counter BIGINT NOT NULL DEFAULT 0,"createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 FOREIGN KEY ("userId","gymId") REFERENCES "User"(id,"gymId") ON DELETE CASCADE ON UPDATE CASCADE,
 CHECK (counter>=0)
);
CREATE INDEX "Passkey_gymId_userId_idx" ON "Passkey"("gymId","userId");
CREATE TABLE "PasskeyChallenge" (
 id CHAR(64) PRIMARY KEY,"gymId" TEXT NOT NULL REFERENCES "Gym"(id) ON DELETE CASCADE ON UPDATE CASCADE,
 "userId" TEXT,"sessionId" TEXT,challenge VARCHAR(128) NOT NULL,kind VARCHAR(12) NOT NULL,
 name VARCHAR(80) NOT NULL DEFAULT '',"expiresAt" TIMESTAMPTZ(3) NOT NULL,
 CHECK (kind IN ('REGISTER','LOGIN'))
);
CREATE INDEX "PasskeyChallenge_expiresAt_idx" ON "PasskeyChallenge"("expiresAt");
