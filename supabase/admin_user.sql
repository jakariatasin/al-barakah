-- Add admin user to members table
INSERT INTO members (auth_id, member_no, name, rate, is_admin, active)
VALUES
('00000000-0000-0000-0000-000000000001', 1, 'Admin User', 2000, true, true)
ON CONFLICT (member_no) DO NOTHING;