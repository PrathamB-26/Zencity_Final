ALTER TABLE complaints ADD COLUMN IF NOT EXISTS disputed_at TIMESTAMPTZ;

UPDATE complaints c
   SET disputed_at = h.first_dispute
  FROM (
        SELECT complaint_id, MIN(changed_at) AS first_dispute
          FROM complaint_status_history
         WHERE remarks LIKE 'Citizen dispute:%'
         GROUP BY complaint_id
       ) h
 WHERE h.complaint_id = c.complaint_id
   AND c.disputed_at IS NULL;
