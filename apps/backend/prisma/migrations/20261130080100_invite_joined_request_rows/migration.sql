-- #554, review #564: notices written before the type existed are told apart once, by the sentence
-- they were stored with („… díky tvé pozvánce a posílá ti žádost o přátelství.“); from now on the
-- code writes the type and deletes by it.
UPDATE "notification"
SET "type" = 'friend_invite_joined_request'
WHERE "type" = 'friend_invite_joined'
  AND "text" LIKE '% a posílá ti žádost o přátelství.';
