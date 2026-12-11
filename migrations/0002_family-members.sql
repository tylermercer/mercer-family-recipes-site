-- The family's accounts. Nobody signs up: each person claims theirs by username through the invite
-- link (src/pages/account/join.astro), which adds a passkey to it. Better Auth requires an email
-- address, so each gets a placeholder on the reserved `.invalid` domain, which never receives mail.
-- `name` is the display name, which people can change; `username` never changes.
-- To add someone later, write a new migration with another INSERT like these.

-- Accounts made with magic links while testing (they have no username) can't sign in any more.
-- Their sessions and other rows go with them (ON DELETE CASCADE).
DELETE FROM `user` WHERE `username` IS NULL;
--> statement-breakpoint
INSERT INTO `user` (`id`, `name`, `username`, `email`, `email_verified`, `created_at`, `updated_at`) VALUES
	('family-eejj', 'EJ', 'eejj', 'eejj@family.invalid', 0, unixepoch(), unixepoch()),
	('family-elizam2', 'Eliza', 'elizam2', 'elizam2@family.invalid', 0, unixepoch(), unixepoch()),
	('family-eve', 'Eve', 'eve', 'eve@family.invalid', 0, unixepoch(), unixepoch()),
	('family-jay', 'Jay', 'jay', 'jay@family.invalid', 0, unixepoch(), unixepoch()),
	('family-leanna', 'Leanna', 'leanna', 'leanna@family.invalid', 0, unixepoch(), unixepoch()),
	('family-mercere00', 'Dad-Pops', 'mercere00', 'mercere00@family.invalid', 0, unixepoch(), unixepoch()),
	('family-mom', 'Mom', 'mom', 'mom@family.invalid', 0, unixepoch(), unixepoch()),
	('family-russell', 'Russell', 'russell', 'russell@family.invalid', 0, unixepoch(), unixepoch()),
	('family-tyler', 'Tyler', 'tyler', 'tyler@family.invalid', 0, unixepoch(), unixepoch());
