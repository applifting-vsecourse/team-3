-- CreateIndex
CREATE INDEX "event_message_senderId_idx" ON "event_message"("senderId");

-- CreateIndex
CREATE INDEX "notification_log_userId_idx" ON "notification_log"("userId");
