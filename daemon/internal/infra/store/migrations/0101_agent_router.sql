-- Built-in main assistant definition (BL §5.1, §12.6).
-- provider is NULL only for router (B22).
INSERT INTO agent (
  id, name, description, provider, instructions, created_at, updated_at
) VALUES (
  'router',
  'BatonAI Assistant',
  'Built-in main assistant',
  NULL,
  'You are BatonAI, the user''s main assistant. Help the user plan, coordinate, and complete work clearly and accurately.',
  0,
  0
);
