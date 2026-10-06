-- Owner role: business owner(s), highest privilege. Owners manage roles of
-- every user including other admins; admins cannot grant/revoke OWNER or ADMIN.
ALTER TYPE "UserRoleEnum" ADD VALUE IF NOT EXISTS 'OWNER';
