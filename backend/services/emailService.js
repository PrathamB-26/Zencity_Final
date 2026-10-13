/**
 * ============================================================================
 * ZENCITY: EMAIL DELIVERY SERVICE (NODEMAILER SMTP INTEGRATION)
 * ============================================================================
 * Dispatches transactional notifications and authentication emails.
 * Supports TLS-secured SMTP transport, responsive ZenCity green branding (#1b4332),
 * and transparent local development logging fallback.
 * ============================================================================
 */

const nodemailer = require('nodemailer');

/**
 * Checks whether outbound SMTP delivery is fully configured in the environment
 * @returns {boolean}
 */
function isEmailConfigured() {
  return Boolean(
    process.env.SMTP_HOST &&
    process.env.SMTP_PORT &&
    process.env.SMTP_USER &&
    process.env.SMTP_PASS
  );
}

/**
 * Creates and returns a configured Nodemailer transporter instance with TLS support
 * @returns {nodemailer.Transporter|null}
 */
function createTransporter() {
  if (!isEmailConfigured()) {
    return null;
  }

  const port = parseInt(process.env.SMTP_PORT, 10) || 587;
  const isSecure = port === 465;

  return nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: port,
    secure: isSecure,
    auth: {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASS,
    },
    tls: {
      rejectUnauthorized: process.env.NODE_ENV === 'production',
    },
  });
}

/**
 * Generates branded HTML template with ZenCity green theme (#1b4332)
 * @param {string} resetLink
 * @param {string} token
 * @returns {string}
 */
function buildPasswordResetHtml(resetLink, token) {
  return `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>ZenCity Password Reset</title>
</head>
<body style="margin: 0; padding: 0; background-color: #f3f4f6; font-family: 'Helvetica Neue', Helvetica, Arial, sans-serif; color: #1f2937;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color: #f3f4f6; padding: 40px 10px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" style="max-width: 600px; background-color: #ffffff; border-radius: 8px; overflow: hidden; box-shadow: 0 4px 6px -1px rgba(0,0,0,0.1), 0 2px 4px -1px rgba(0,0,0,0.06);">
          
          <!-- Header Banner -->
          <tr>
            <td style="background-color: #1b4332; padding: 32px 40px; text-align: left;">
              <h1 style="margin: 0; color: #ffffff; font-size: 26px; font-weight: 700; letter-spacing: -0.5px;">ZenCity</h1>
              <p style="margin: 6px 0 0 0; color: #d8f3dc; font-size: 14px;">Smart City Municipal Management Platform</p>
            </td>
          </tr>

          <!-- Main Content Body -->
          <tr>
            <td style="padding: 40px;">
              <h2 style="margin: 0 0 16px 0; color: #111827; font-size: 20px; font-weight: 600;">Password Reset Request</h2>
              <p style="margin: 0 0 24px 0; color: #4b5563; font-size: 15px; line-height: 1.6;">
                We received a request to reset your password for your ZenCity municipal account. Click the button below to choose a new password:
              </p>

              <!-- CTA Button -->
              <table role="presentation" cellspacing="0" cellpadding="0" style="margin: 28px 0;">
                <tr>
                  <td align="center" style="border-radius: 6px; background-color: #1b4332;">
                    <a href="${resetLink}" target="_blank" style="display: inline-block; padding: 14px 32px; font-size: 15px; font-weight: 600; color: #ffffff; text-decoration: none; border-radius: 6px;">
                      Reset Password
                    </a>
                  </td>
                </tr>
              </table>

              <!-- Expiry Warning -->
              <div style="background-color: #fffbeb; border-left: 4px solid #f59e0b; padding: 12px 16px; margin: 24px 0; border-radius: 4px;">
                <p style="margin: 0; color: #92400e; font-size: 13px; font-weight: 500;">
                  ⚠️ <strong>Notice:</strong> This password reset link will expire in <strong>15 minutes</strong>.
                </p>
              </div>

              <p style="margin: 20px 0 10px 0; color: #6b7280; font-size: 13px; line-height: 1.5;">
                If you have difficulty clicking the button, copy and paste this link into your browser:
              </p>
              <p style="margin: 0 0 24px 0; word-break: break-all; font-size: 12px; color: #2d6a4f;">
                <a href="${resetLink}" style="color: #2d6a4f;">${resetLink}</a>
              </p>

              <hr style="border: 0; border-top: 1px solid #e5e7eb; margin: 32px 0 24px 0;">

              <!-- Security Notice -->
              <p style="margin: 0; color: #9ca3af; font-size: 12px; line-height: 1.5;">
                <strong>Security Notice:</strong> If you did not request this password reset, please ignore this email or contact municipal IT support. Your account password remains secure and unchanged.
              </p>
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="background-color: #f9fafb; padding: 20px 40px; text-align: center; border-top: 1px solid #e5e7eb;">
              <p style="margin: 0; color: #9ca3af; font-size: 12px;">
                &copy; ${new Date().getFullYear()} ZenCity Municipal Administration. All rights reserved.
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>
  `.trim();
}

/**
 * Dispatches a password reset email via SMTP, or logs to console in development
 * @param {object} params
 * @param {string} params.toEmail - Recipient email address
 * @param {string} params.resetLink - Full password reset URL
 * @param {string} params.token - Raw reset token
 * @returns {Promise<{ success: boolean, delivered: boolean, mode?: string, messageId?: string }>}
 */
async function sendPasswordResetEmail({ toEmail, resetLink, token }) {
  if (isEmailConfigured()) {
    try {
      const transporter = createTransporter();
      const fromAddress = process.env.EMAIL_FROM || '"ZenCity Administration" <no-reply@zencity.local>';
      const htmlContent = buildPasswordResetHtml(resetLink, token);

      const info = await transporter.sendMail({
        from: fromAddress,
        to: toEmail,
        subject: 'ZenCity Password Reset Request',
        text: `You requested a password reset for your ZenCity municipal account.\n\nReset your password here: ${resetLink}\n\nThis link expires in 15 minutes.\n\nIf you did not request this, please ignore this email.`,
        html: htmlContent,
      });

      console.log(`[EMAIL DISPATCH] Password reset instructions dispatched to ${toEmail} (MessageId: ${info.messageId})`);
      return { success: true, delivered: true, messageId: info.messageId };
    } catch (err) {
      console.error('[EMAIL DISPATCH ERROR] Failed to send email via SMTP:', err.message);
      if (process.env.NODE_ENV === 'production') {
        throw err;
      }
      // In non-production, fallback to console logging
    }
  }

  // Fail closed in production when outbound delivery is not configured
  if (process.env.NODE_ENV === 'production') {
    const error = new Error('Outbound email delivery provider is not configured in production.');
    error.code = 'EMAIL_NOT_CONFIGURED';
    throw error;
  }

  // In development / local testing, log clearly to console without faking delivery
  console.log('\n======================================================');
  console.log(`[DEV MODE: PASSWORD RESET REQUEST] for ${toEmail}`);
  console.log(`Reset Token: ${token}`);
  console.log(`Reset Link:  ${resetLink}`);
  console.log('======================================================\n');

  return { success: true, delivered: false, mode: 'dev_console' };
}

async function sendStatusUpdateEmail({ toEmail, toName, complaintId, complaintTitle, oldStatus, newStatus, remarks }) {
  const subject = `ZenCity — Complaint #${complaintId} Updated: ${newStatus}`;
  const html = `
    <div style="font-family:sans-serif;max-width:560px;margin:0 auto;background:#fff;border-radius:8px;overflow:hidden;">
      <div style="background:#1b4332;padding:24px;text-align:center;">
        <h1 style="color:#fff;margin:0;font-size:22px;">ZenCity</h1>
        <p style="color:#74c69d;margin:4px 0 0;font-size:13px;">Smart City Complaint Platform</p>
      </div>
      <div style="padding:28px;">
        <p style="color:#374151;font-size:15px;">Hi ${toName},</p>
        <p style="color:#374151;font-size:15px;">Your complaint <strong>#${complaintId}: ${complaintTitle}</strong> has been updated.</p>
        <div style="background:#f0fdf4;border:1px solid #bbf7d0;border-radius:8px;padding:16px;margin:20px 0;">
          <p style="margin:0 0 8px;color:#374151;font-size:14px;">
            <strong>Status:</strong> ${oldStatus || 'N/A'} → <strong style="color:#1b4332">${newStatus}</strong>
          </p>
          ${remarks ? `<p style="margin:0;color:#374151;font-size:14px;"><strong>Remarks:</strong> ${remarks}</p>` : ''}
        </div>
        <p style="color:#6b7280;font-size:13px;">Log in to track your complaint's progress.</p>
      </div>
    </div>`;

  if (!isEmailConfigured()) {
    if (process.env.NODE_ENV === 'production') return { success: false, delivered: false, mode: 'unconfigured' };
    console.log(`\n[DEV MODE: STATUS UPDATE EMAIL] to ${toEmail}`);
    console.log(`  Complaint #${complaintId}: ${oldStatus} → ${newStatus}`);
    if (remarks) console.log(`  Remarks: ${remarks}`);
    console.log('');
    return { success: true, delivered: false, mode: 'dev_console' };
  }

  const transporter = createTransporter();
  await transporter.sendMail({
    from: `"ZenCity" <${process.env.SMTP_USER}>`,
    to: toEmail,
    subject,
    html,
  });
  return { success: true, delivered: true, mode: 'smtp' };
}

module.exports = {
  isEmailConfigured,
  createTransporter,
  sendPasswordResetEmail,
  sendStatusUpdateEmail,
};
