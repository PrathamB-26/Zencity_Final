// Who may see which complaints. This is the single visibility rule used by the
// complaint list, complaint detail and the map:
//   ADMIN    sees every complaint
//   OFFICER  sees complaints assigned to them or routed to their department
//   CITIZEN  sees only complaints they filed
// Only admins and the assigned officer see the reporter's email and phone (maskCitizenContact).

// Appends the visibility condition for `user` to an existing conditions/params pair.
function addScopeCondition(user, conditions, params, alias = 'c') {
  if (user.role === 'CITIZEN') {
    params.push(user.userId);
    conditions.push(`${alias}.user_id = $${params.length}`);
  } else if (user.role === 'OFFICER') {
    params.push(user.userId);
    const officerParam = `$${params.length}`;
    if (user.departmentId) {
      params.push(user.departmentId);
      conditions.push(`(${alias}.assigned_officer_id = ${officerParam} OR ${alias}.department_id = $${params.length})`);
    } else {
      conditions.push(`${alias}.assigned_officer_id = ${officerParam}`);
    }
  } else if (user.role !== 'ADMIN') {
    conditions.push('FALSE');
  }
}

function canView(user, complaint) {
  if (user.role === 'ADMIN') return true;
  if (user.role === 'CITIZEN') return complaint.user_id === user.userId;
  if (user.role === 'OFFICER') {
    return complaint.assigned_officer_id === user.userId
      || (!!user.departmentId && complaint.department_id === user.departmentId);
  }
  return false;
}

function maskCitizenContact(complaint, user) {
  if (user.role === 'OFFICER' && complaint.assigned_officer_id !== user.userId) {
    complaint.citizen_email = null;
    complaint.citizen_phone = null;
  }
  return complaint;
}

module.exports = { addScopeCondition, canView, maskCitizenContact };
