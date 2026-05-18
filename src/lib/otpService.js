const https = require("https");

let nodemailer = null;
try {
  nodemailer = require("nodemailer");
} catch {
  /* optional */
}

function sendSMS(apiKey, mobile, otp) {
  return new Promise((resolve) => {
    const message = `भगवानकृपा डेअरी: तुमचा OTP आहे ${otp}. हा 10 मिनिटांत कालबाह्य होईल. कोणाला सांगू नका.`;
    const postData = JSON.stringify({
      route: "q",
      message,
      language: "unicode",
      flash: 0,
      numbers: mobile
    });
    const options = {
      hostname: "www.fast2sms.com",
      path: "/dev/bulkV2",
      method: "POST",
      headers: {
        authorization: apiKey,
        "Content-Type": "application/json",
        "Content-Length": Buffer.byteLength(postData)
      }
    };
    const req = https.request(options, (res) => {
      let data = "";
      res.on("data", (chunk) => (data += chunk));
      res.on("end", () => {
        try {
          const parsed = JSON.parse(data);
          resolve({ ok: parsed.return === true, raw: parsed });
        } catch (e) {
          resolve({ ok: false, error: e.message });
        }
      });
    });
    req.on("error", (e) => resolve({ ok: false, error: e.message }));
    req.write(postData);
    req.end();
  });
}

async function sendEmail(gmailAddress, appPassword, toEmail, otp) {
  if (!nodemailer) {
    return { ok: false, error: "Email उपलब्ध नाही. SMS वापरा." };
  }
  const transporter = nodemailer.createTransport({
    service: "gmail",
    auth: { user: gmailAddress, pass: appPassword }
  });
  try {
    await transporter.sendMail({
      from: gmailAddress,
      to: toEmail,
      subject: "भगवानकृपा डेअरी - मालक पॅनल OTP",
      html: [
        '<div style="font-family:sans-serif;max-width:400px;margin:0 auto;padding:24px;">',
        "<h2 style=\"color:#1B5E20;text-align:center;\">भगवानकृपा डेअरी</h2>",
        `<p style="text-align:center;font-size:28px;font-weight:bold;color:#1B5E20;">${otp}</p>`,
        "<p style=\"text-align:center;color:#666;\">हा OTP 10 मिनिटांत कालबाह्य होईल.</p>",
        "</div>"
      ].join("")
    });
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e.message };
  }
}

module.exports = { sendSMS, sendEmail };
