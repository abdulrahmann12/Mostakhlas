-- The first admin, only for a database that has no users yet.
-- This is a hash of a random one-time password, not the password: the system asks for a new one at the first sign in.
INSERT INTO users (name, email, password_hash, role_id)
SELECT 'Admin', 'admin@mostakhlas.local', 'scrypt1$xvftJxuxN2qCGk8vhyo3mw==$fDjquYL1rx0J7ZXc+RXMp37Xk+D9zKbXxCuNNII8T2U=', id FROM roles
WHERE key = 'ADMIN' AND NOT EXISTS (SELECT 1 FROM users);
