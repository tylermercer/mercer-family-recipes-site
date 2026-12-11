-- The family's accounts aren't in the repo, which is public: `pnpm family-members add` puts them
-- straight into each database (scripts/family-members.ts). This migration only clears out the
-- accounts made with magic links while testing, which have no username and can't sign in any more.
-- Their sessions and other rows go with them (ON DELETE CASCADE).
DELETE FROM `user` WHERE `username` IS NULL;
