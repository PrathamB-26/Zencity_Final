-- Migration 012: record disputes in a column instead of a remarks-text convention
-- The one-dispute-per-complaint rule used to be enforced by searching history remarks
-- for 'Citizen dispute:%', which any remark starting with those words could trigger.
-- Idempotent: databases initialised from schema.sql already have the column.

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
