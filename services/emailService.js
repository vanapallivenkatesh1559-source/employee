
const nodemailer = require("nodemailer");

const transporter = nodemailer.createTransport({
  service: "gmail",
  auth: {
    user: process.env.EMAIL_USER,
    pass: process.env.EMAIL_PASSWORD,
  },
});

const sendTrainingEmail = async ({
  to,
  subject,
  message,
}) => {
  if (!to) {
    throw new Error("Recipient email is required");
  }

  return transporter.sendMail({
    from: `"HRMS Training" <${process.env.EMAIL_USER}>`,
    to,
    subject,
    html: `
      <div style="font-family:Arial,sans-serif;padding:24px;">
        <h2>HRMS Training Notification</h2>
        <p>${message}</p>
        <p>Regards,<br/>HRMS Team</p>
      </div>
    `,
  });
};

module.exports = { sendTrainingEmail };
