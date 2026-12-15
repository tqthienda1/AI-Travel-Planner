// AI Travel Planner. Store the signing key only in Script Properties.
function doPost(e) {
  try {
    if (e.postData.contents.length > 2048) throw new Error();
    const { payload, signature } = JSON.parse(e.postData.contents);
    const store = PropertiesService.getScriptProperties();
    const key = store.getProperty("APPS_SCRIPT_SECRET");
    if (!key || key.length < 32 || typeof payload !== "string" || typeof signature !== "string") throw new Error();
    const expected = Utilities.base64Encode(Utilities.computeHmacSha256Signature(payload, key));
    let diff = signature.length ^ expected.length;
    for (let i = 0; i < expected.length; i++) diff |= signature.charCodeAt(i) ^ expected.charCodeAt(i);
    if (diff !== 0) throw new Error();

    const { email, purpose, token, origin, timestamp } = JSON.parse(payload);
    const now = Date.now();
    if (!Number.isSafeInteger(timestamp) || Math.abs(now - timestamp) > 120000 ||
        !/^[a-f0-9]{64}$/.test(token) || !/^https:\/\/[a-z0-9.-]+$/.test(origin) ||
        typeof email !== "string" || !/^[^\s@,;<>]+@[^\s@,;<>]+$/.test(email) ||
        !["verify", "reset"].includes(purpose)) throw new Error();

    const lock = LockService.getScriptLock();
    if (!lock.tryLock(3000)) throw new Error();
    try {
      const id = "used:" + signature;
      if (store.getProperty(id) || MailApp.getRemainingDailyQuota() < 1) throw new Error();
      const previous = store.getProperties();
      for (const name of Object.keys(previous)) {
        if (name.startsWith("used:") && Number(previous[name]) < now) store.deleteProperty(name);
      }
      store.setProperty(id, String(timestamp + 120000));
    } finally {
      lock.releaseLock();
    }

    const verify = purpose === "verify";
    const action = verify ? "Xác thực email" : "Đặt lại mật khẩu";
    const link = origin + "/#" + purpose + "=" + token;
    const body = action + " trên AI Travel Planner:\n\n" + link +
      "\n\nLiên kết chỉ dùng một lần trong " + (verify ? "24 giờ" : "15 phút") +
      ". Nếu bạn không yêu cầu, hãy bỏ qua thư này.";
    MailApp.sendEmail(email, action + " · AI Travel Planner", body, { name: "AI Travel Planner" });
    return ContentService.createTextOutput("sent");
  } catch (_) {
    return ContentService.createTextOutput("rejected");
  }
}
