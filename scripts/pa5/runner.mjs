export function mount(cases, { analyze, report, launch, median }) {
  const $ = (id) => document.getElementById(id);
  const storageKey = "atp.pa5.c4.1";
  let data = { tester: "", origin: "https://ai-travel-planner-pa3-hcmus.onrender.com" };
  let active = 0;
  let logText = "";
  let rows = [];
  const manualName = { manual: "Thủ công", agent: "Agent" };
  const value = (key) => data[cases[active].id][key] ?? "";
  const make = (tag, text) => {
    const el = document.createElement(tag);
    el.textContent = text ?? "";
    return el;
  };
  function download(name, text) {
    const a = make("a");
    a.download = name;
    const href = URL.createObjectURL(new Blob([text], { type: "text/plain;charset=utf-8" }));
    a.href = href;
    a.click();
    setTimeout(() => URL.revokeObjectURL(href), 1500);
  }
  function store() {
    $("attest").checked = false;
    try {
      localStorage.setItem(storageKey, JSON.stringify(data));
      $("storage").textContent = "Đã lưu cục bộ. Tải bản nháp để dự phòng.";
    } catch {
      $("storage").textContent = "Trình duyệt chặn lưu cục bộ. Hãy tải bản nháp.";
    }
  }
  function restore(obj) {
    if (typeof obj?.origin !== "string" || typeof obj.tester !== "string")
      throw Error("Không đúng định dạng bản nháp.");
    const next = { tester: obj.tester, origin: obj.origin };
    for (const { id } of cases) {
      next[id] = {};
      for (const key of ["seen", "manual", "agent", "note"]) {
        const t = obj[id]?.[key] ?? "";
        if (typeof t !== "string" || t.length > 500) throw Error("Dữ liệu sai định dạng.");
        next[id][key] = t;
      }
    }
    data = next;
    $("origin").value = data.origin;
    $("tester").value = data.tester;
  }
  function showError(e) {
    $("message").textContent = e.message;
  }
  function links() {
    $("brief").hidden = !value("seen");
    $("linkError").textContent = "";
    for (const a of $("runs").querySelectorAll("a")) {
      try {
        if (!value("seen")) throw Error("Ghi nhận đã xem đề chưa.");
        a.href = launch(data.origin, cases[active]);
        a.removeAttribute("aria-disabled");
        a.title = "Mở biểu mẫu. Tự chọn đúng chế độ.";
      } catch (e) {
        a.removeAttribute("href");
        a.setAttribute("aria-disabled", "true");
        a.title = e.message;
        $("linkError").textContent = e.message;
      }
    }
  }
  function page(i) {
    active = i;
    const c = cases[i];
    $("title").textContent = `Yêu cầu ${c.id.toUpperCase()}`;
    $("facts").textContent =
      `${c.date.split("-").reverse().join("/")}　${c.start} – ${c.end}　${c.budget.toLocaleString("vi-VN")} đ`;
    $("group").textContent = `${c.people} người · 3 điểm dừng`;
    $("start").textContent = `Xuất phát từ ${c.name} (${c.origin})`;
    $("seen").value = value("seen");
    $("note").value = value("note");
    $("prev").disabled = i === 0;
    $("next").textContent = i === 9 ? "Xem bảng đo ↓" : "Đề kế tiếp →";
    $("runs").replaceChildren();
    for (const [j, mode] of [c.first, c.first === "agent" ? "manual" : "agent"].entries()) {
      const wrap = make("div");
      wrap.className = "mode";
      const a = make("a", `Lượt ${j + 1} · ${manualName[mode]} ↗`);
      a.className = "link";
      a.target = "_blank";
      a.rel = "noopener noreferrer";
      const label = make("label", `Mã lượt ${manualName[mode]}`);
      const input = make("input");
      input.placeholder = "Run ID";
      input.value = value(mode);
      input.autocomplete = "off";
      input.maxLength = 40;
      input.oninput = () => {
        input.value = input.value.trim();
        data[c.id][mode] = input.value;
        store();
        update();
      };
      label.append(input);
      wrap.append(a, label);
      $("runs").append(wrap);
    }
    links();
    update();
  }
  function update() {
    $("message").textContent = "";
    $("export").disabled = true;
    $("result").textContent = "";
    $("body").replaceChildren();
    $("nav").replaceChildren();
    let entered = 0;
    for (const [i, c] of cases.entries()) {
      const n = Number(!!data[c.id].manual) + Number(!!data[c.id].agent);
      entered += n;
      const b = make("button", c.id.toUpperCase());
      b.append(make("span", `${n}/2`));
      if (i !== active) b.className = "outline";
      b.setAttribute("aria-current", String(i === active));
      b.onclick = () => page(i);
      $("nav").append(b);
    }
    $("count").textContent = `${entered} / 20 mã đã nhập`;
    try {
      rows = analyze(cases, data, logText);
      for (const r of rows) {
        const tr = make("tr");
        const status =
          !data[r.id].manual && !data[r.id].agent
            ? "Chưa đo"
            : r.error ||
              (r.manual.error && `Thủ công · ${r.manual.error}`) ||
              (r.agent.error && `Agent · ${r.agent.error}`) ||
              (r.loss ? "Cần xem lại nguyên nhân" : "Đủ log");
        for (const cell of [
          r.id,
          r.manual.ms ?? "—",
          r.agent.ms ?? "—",
          r.ratio?.toFixed(4) ?? "—",
          r.ratio ? [r.manual.edits, r.agent.edits].join(" / ") : "—",
          status,
        ])
          tr.append(make("td", cell));
        tr.lastChild.className = r.ratio
          ? "good"
          : !data[r.id].manual && !data[r.id].agent
            ? "muted"
            : "bad";
        $("body").append(tr);
      }
      const n = rows.filter((r) => r.ratio).length;
      $("result").textContent = `${n} / 10 cặp có đủ log hợp lệ.`;
      if (n === 10) {
        const ratio = median(rows);
        $("result").textContent +=
          ` Trung vị ${ratio.toFixed(6)}${ratio <= 0.5 ? " · Đạt mục tiêu" : " · Chưa đạt mục tiêu"}`;
        report(cases, data, rows);
        $("export").disabled = !$("attest").checked;
      }
    } catch (e) {
      showError(e);
    }
  }
  $("backup").onclick = () => download("PA5-session.json", JSON.stringify(data, null, 2));
  $("restore").onclick = () => $("sessionFile").click();
  $("sessionFile").onchange = async (e) => {
    const f = e.target.files[0];
    if (!f) return;
    try {
      restore(JSON.parse(await f.text()));
      store();
      page(0);
    } catch {
      showError(Error("Không đọc được bản nháp."));
    }
    e.target.value = "";
  };
  for (const key of ["tester", "origin", "seen", "note"]) {
    $(key).oninput = () => {
      const target = key === "tester" || key === "origin" ? data : data[cases[active].id];
      target[key] = $(key).value.trim();
      store();
      links();
      update();
    };
  }
  $("prev").onclick = () => page(active - 1);
  $("next").onclick = () => (active === 9 ? $("evidence").scrollIntoView() : page(active + 1));
  $("parse").onclick = () => {
    $("attest").checked = false;
    $("logs").value = "";
    logText = $("pasted").value;
    $("source").textContent = "Đã đọc phần văn bản đã dán.";
    update();
  };
  $("logs").onchange = async (e) => {
    $("source").textContent = "";
    $("parse").disabled = true;
    $("logs").disabled = true;
    logText = "";
    $("attest").checked = false;
    update();
    try {
      const files = Array.from(e.target.files);
      logText = (await Promise.all(files.map((f) => f.text()))).join("\n");
      $("source").textContent = `Đã đọc ${files.length} tệp.`;
      update();
    } catch {
      showError(Error("Không đọc được log."));
    } finally {
      $("parse").disabled = false;
      $("logs").disabled = false;
    }
  };
  $("attest").onchange = update;
  $("export").onclick = () => {
    if (!$("attest").checked) return;
    try {
      download("manual-vs-agent.md", report(cases, data, rows));
    } catch (e) {
      showError(e);
    }
  };
  try {
    restore(JSON.parse(localStorage.getItem(storageKey)) ?? data);
  } catch {
    restore(data);
  }
  page(0);
}
