const withTransaction = require('../db/withTransaction');
const { forbidden, notFound, badRequest, conflict } = require('../utils/httpError');

exports.createFeedback = async (req, res) => {
  const userId = req.user.userId;
  const { complaint_id: cid, rating, comment } = req.valid.body;

  const feedback = await withTransaction(async (client) => {
    // Verify the complaint is the citizen's own and is resolved
    const cRes = await client.query('SELECT * FROM complaints WHERE complaint_id = $1 FOR UPDATE', [cid]);
    const complaint = cRes.rows[0];
    if (!complaint) throw notFound('Complaint not found.');
    if (complaint.user_id !== userId) throw forbidden('You can only provide feedback on your own complaints.');
    if (complaint.status !== 'RESOLVED' && complaint.status !== 'CLOSED') {
      throw badRequest('Feedback is only eligible once a complaint has been RESOLVED.');
    }

    const existing = await client.query('SELECT feedback_id FROM feedback WHERE complaint_id = $1', [cid]);
    if (existing.rows.length > 0) throw conflict('Feedback has already been submitted for this complaint.');

    const fbRes = await client.query(
      'INSERT INTO feedback (complaint_id, user_id, rating, comment) VALUES ($1, $2, $3, $4) RETURNING *',
      [cid, userId, rating, comment]
    );

    // Citizen confirmation closes a resolved case
    if (complaint.status === 'RESOLVED') {
      await client.query("UPDATE complaints SET status = 'CLOSED' WHERE complaint_id = $1", [cid]);
      await client.query(
        `INSERT INTO complaint_status_history (complaint_id, old_status, new_status, changed_by, remarks)
         VALUES ($1, 'RESOLVED', 'CLOSED', $2, 'Citizen feedback recorded. Case verified and closed.')`,
        [cid, userId]
      );
    }
    return fbRes.rows[0];
  });

  res.status(201).json({ success: true, feedback, message: 'Thank you! Your feedback has been recorded.' });
};
