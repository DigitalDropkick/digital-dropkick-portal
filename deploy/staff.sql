INSERT INTO staff(email, role) VALUES('addam@digital-dropkick.com', 'owner')
ON CONFLICT(email) DO NOTHING;
