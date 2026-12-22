CREATE TABLE IF NOT EXISTS Feedback (
    user_name TEXT,
    user_email TEXT,
    category TEXT NOT NULL,
    feedback TEXT NOT NULL,
    created_at TEXT
);
