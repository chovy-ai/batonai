UPDATE agent
SET conversation_starters = (
  SELECT json_group_array(
    json_object(
      'label', CASE
        WHEN instr(starter.value, char(0)) BETWEEN 1 AND 80 THEN (
          -- SQLite's text substr stops at NUL. Count UTF-8 characters in the
          -- original bytes when the prefix contains an embedded NUL.
          WITH RECURSIVE prefix(bytes, offset, characters) AS (
            SELECT CAST(starter.value AS BLOB), 1, 0
            UNION ALL
            SELECT bytes, offset + max(1, length(CAST(substr(CAST(substr(bytes, offset) AS TEXT), 1, 1) AS BLOB))),
                   characters + 1
            FROM prefix WHERE offset <= length(bytes) AND characters < 80
          )
          SELECT CAST(substr(bytes, 1, offset - 1) AS TEXT)
          FROM prefix ORDER BY characters DESC LIMIT 1
        )
        ELSE substr(starter.value, 1, 80)
      END,
      'prompt', starter.value
    )
  )
  FROM (
    SELECT value FROM json_each(agent.conversation_starters) ORDER BY key
  ) AS starter
)
WHERE json_array_length(conversation_starters) > 0;
