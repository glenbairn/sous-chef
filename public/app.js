/* Sous-Chef frontend. Plain JavaScript, no framework. */
"use strict";

const $ = (s) => document.querySelector(s);
const state = { tab: "plan", plan: null, pantry: [], meals: [], settings: null, busy: false };
const DAYS = ["monday","tuesday","wednesday","thursday","friday","saturday","sunday"];
const DAY_LABEL = { monday:"Mon", tuesday:"Tue", wednesday:"Wed", thursday:"Thu", friday:"Fri", saturday:"Sat", sunday:"Sun" };

/* ---------- plumbing ---------- */
function toast(msg) {
  const t = $("#toast");
  t.textContent = msg;
  t.classList.add("show");
  clearTimeout(t._h);
  t._h = setTimeout(() => t.classList.remove("show"), 2600);
}

async function api(path, opts = {}) {
  const r = await fetch("/api/" + path, {
    method: opts.method || (opts.body ? "POST" : "GET"),
    headers: { "Content-Type": "application/json", "x-app-token": localStorage.token || "" },
    body: opts.body ? JSON.stringify(opts.body) : undefined,
  });
  if (r.status === 401) { showLogin(); throw new Error("Signed out"); }
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.error || "Something went wrong");
  return d;
}

function esc(s) {
  return String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;" }[c]));
}

function fmtDate(iso, offsetDays = 0) {
  const d = new Date(iso + "T12:00:00");
  d.setDate(d.getDate() + offsetDays);
  return d;
}

/* ---------- auth ---------- */
function showLogin() {
  $("#app").hidden = true;
  $("#login").hidden = false;
}

async function doLogin() {
  const btn = $("#loginBtn");
  btn.disabled = true;
  $("#loginErr").textContent = "";
  try {
    const d = await api("auth", { body: { pin: $("#pin").value } });
    localStorage.token = d.token;
    $("#login").hidden = true;
    $("#app").hidden = false;
    boot();
  } catch (e) {
    $("#loginErr").textContent = e.message;
  } finally { btn.disabled = false; }
}

/* ---------- data loads ---------- */
async function loadPlan()   { state.plan = (await api("plan")).plan; }
async function loadPantry() { state.pantry = await api("pantry"); }
async function loadMeals()  { state.meals = await api("meals"); }
async function loadSettings(){ state.settings = await api("settings"); }

/* ---------- views ---------- */
function render() {
  document.querySelectorAll("nav.tabs button").forEach((b) => b.classList.toggle("on", b.dataset.tab === state.tab));
  const v = { plan: viewPlan, grocery: viewGrocery, pantry: viewPantry, meals: viewMeals, settings: viewSettings }[state.tab];
  $("#view").innerHTML = v();
  wire();
}

function viewPlan() {
  const p = state.plan;
  if (!p) return `
    <div class="empty">
      <h2>No plan yet</h2>
      <p>Sous-Chef drafts a new week automatically every Monday at 7 am.<br>Or start one right now.</p>
      <button class="btn green" data-act="draft">Draft this week's plan</button>
    </div>`;
  const start = fmtDate(p.week_start);
  const end = fmtDate(p.week_start, 6);
  const fmt = (d) => d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
  const missing = p.grocery.filter((g) => !g.have).length;
  const rows = DAYS.map((day, i) => {
    const d = p.days[day] || {};
    const date = fmtDate(p.week_start, i);
    const bits = [];
    if (d.time_minutes) bits.push(`${d.time_minutes} min`);
    if (d.kid_note) bits.push(esc(d.kid_note));
    const acts = d.made
      ? `<button class="iconbtn ${d.verdict === "up" ? "on" : ""}" data-act="verdict" data-day="${day}" data-up="1" title="Loved it">&#128077;</button>
         <button class="iconbtn ${d.verdict === "down" ? "on" : ""}" data-act="verdict" data-day="${day}" data-up="0" title="Not again">&#128078;</button>`
      : `<button class="iconbtn" data-act="made" data-day="${day}" title="We made this">&#10003;</button>
         <button class="iconbtn" data-act="swap" data-day="${day}" title="Swap this meal">&#8634;</button>`;
    return `
    <div class="day ${d.made ? "made" : ""}">
      <div class="dcol"><div class="dname">${DAY_LABEL[day]}</div><div class="dnum">${date.getDate()}</div></div>
      <div style="flex:1;min-width:0">
        <div class="meal">${esc(d.meal)}</div>
        ${d.why ? `<div class="why">${esc(d.why)}</div>` : ""}
        ${bits.length ? `<div class="why">${bits.join(" · ")}</div>` : ""}
      </div>
      <div class="acts">${acts}</div>
    </div>`;
  }).join("");
  return `
    <div class="row spread" style="margin-bottom:10px">
      <div><h2 style="margin:0">Week of ${fmt(start)}&ndash;${fmt(end)}</h2>
        <span class="muted">${p.status === "draft" ? "Drafted for your review" : "Approved"}</span></div>
      <span class="chip ${p.status === "draft" ? "blue" : "green"}">${p.status === "draft" ? "Draft" : "Approved"}</span>
    </div>
    ${p.notes ? `<div class="card" style="background:var(--green-bg);border-color:transparent"><span class="muted" style="color:var(--green)">${esc(p.notes)}</span></div>` : ""}
    <div class="card">${rows}</div>
    <div class="row">
      ${p.status === "draft" ? `<button class="btn green" data-act="approve" style="flex:1">Approve week</button>` : ""}
      <button class="btn" data-act="tab" data-tab="grocery" style="flex:1">Grocery list (${missing})</button>
    </div>
    <p class="muted" style="text-align:center;margin-top:10px">
      <button class="btn sm" data-act="redraft">Re-draft the whole week</button>
    </p>`;
}

function viewGrocery() {
  const p = state.plan;
  if (!p) return `<div class="empty"><h2>No list yet</h2><p>Draft a plan first and the grocery list builds itself.</p></div>`;
  const need = p.grocery.filter((g) => !g.have);
  const haveCount = p.grocery.length - need.length;
  if (!need.length) return `<div class="empty"><h2>Nothing to buy</h2><p>All ${p.grocery.length} ingredients are already in your pantry.</p></div>`;
  const groups = {};
  need.forEach((g) => (groups[g.aisle] = groups[g.aisle] || []).push(g));
  const html = Object.keys(groups).sort().map((aisle) => `
    <div class="aisle">${esc(aisle)}</div>
    ${groups[aisle].map((g) => `
      <div class="gitem ${g.checked ? "checked" : ""}">
        <input type="checkbox" ${g.checked ? "checked" : ""} data-act="gcheck" data-item="${esc(g.item)}">
        <div class="n">${esc(g.item)}${g.qty ? ` <span class="q">${esc(g.qty)}</span>` : ""}</div>
        <button class="btn sm" data-act="ghave" data-item="${esc(g.item)}">Have it</button>
      </div>`).join("")}
  `).join("");
  return `
    <h2>Grocery list</h2>
    <p class="lead">${need.length} to buy · ${haveCount} already in your pantry (hidden). Tap "Have it" if the app guessed wrong &mdash; it learns.</p>
    <div class="card">${html}</div>`;
}

function viewPantry() {
  const items = state.pantry.map((p) => `
    <div class="pitem">
      <div class="n">${esc(p.name)}${p.qty ? ` <span class="q muted">${esc(p.qty)}</span>` : ""}
        ${p.expires_on ? ` <span class="chip amber">exp ${esc(p.expires_on.slice(5))}</span>` : ""}</div>
      <button class="iconbtn" data-act="pdel" data-id="${p.id}" title="Remove">&times;</button>
    </div>`).join("");
  return `
    <h2>Pantry</h2>
    <p class="lead">What Sous-Chef thinks you have. It updates from receipts, photos, and cooked meals &mdash; fix anything it gets wrong.</p>
    <div class="row" style="margin-bottom:12px">
      <button class="btn" data-act="scan" data-mode="receipt" style="flex:1">&#128247; Scan receipt</button>
      <button class="btn" data-act="scan" data-mode="photo" style="flex:1">&#128247; Snap shelf photo</button>
      <input id="photoInput" type="file" accept="image/*" capture="environment" hidden>
    </div>
    <div class="card">
      ${items || `<div class="empty">Pantry is empty. Scan a receipt or add staples below.</div>`}
      <div class="addrow">
        <input id="pName" placeholder="Item (e.g. rice)">
        <input id="pQty" placeholder="Qty">
        <button class="btn primary" data-act="padd">Add</button>
      </div>
    </div>`;
}

function viewMeals() {
  const items = state.meals.map((m) => `
    <div class="pitem">
      <div class="n">${esc(m.name)}
        <div class="muted">${m.rating ? `<span class="stars">${"★".repeat(Math.round(m.rating))}${"☆".repeat(5 - Math.round(m.rating))}</span> · ` : ""}${m.times_made ? `made ${m.times_made}x` : "not made yet"}${m.last_made ? ` · last ${esc(m.last_made)}` : ""}</div>
      </div>
      <button class="iconbtn" data-act="mdel" data-id="${m.id}" title="Remove">&times;</button>
    </div>`).join("");
  return `
    <h2>Meal library</h2>
    <p class="lead">The family rotation. It grows on its own when you mark meals as made, and ratings move with your thumbs.</p>
    <div class="card">
      ${items || `<div class="empty">No meals saved yet. Add the family favorites, or let the app learn them as you cook.</div>`}
      <div class="addrow" style="grid-template-columns:1fr auto">
        <input id="mName" placeholder="Meal name (e.g. sheet-pan fajitas)">
        <button class="btn primary" data-act="madd">Add</button>
      </div>
      <input id="mIngr" placeholder="Ingredients, comma separated (optional)" style="width:100%;margin-top:8px;padding:9px;border:1px solid var(--line);border-radius:9px">
    </div>`;
}

function viewSettings() {
  return `
    <h2>Settings</h2>
    <p class="lead">This profile rides along with every request to the meal planner. Write it like you'd brief a personal chef.</p>
    <div class="card">
      <textarea id="profile" placeholder="Example: Family of 4 (kids 3 and 6). No mushrooms, kid 2 won't eat fish. Weeknight dinners under 35 min. We like Mexican and Mediterranean. Taco night most weeks. Staples always on hand: rice, pasta, olive oil, butter, eggs, flour tortillas.">${esc(state.settings?.profile || "")}</textarea>
      <div class="row" style="margin-top:10px">
        <button class="btn primary" data-act="saveProfile">Save profile</button>
      </div>
    </div>
    <div class="card">
      <div class="row spread"><strong>Auto-draft</strong><span class="chip green">Mondays 7 am</span></div>
      <p class="muted" style="margin:6px 0 0">A fresh draft appears every Monday morning. You can always re-draft from the Plan tab.</p>
    </div>
    <div class="card">
      <button class="btn" data-act="logout">Sign out on this device</button>
    </div>`;
}

/* ---------- actions ---------- */
async function busyRun(btn, label, fn) {
  if (state.busy) return;
  state.busy = true;
  const old = btn ? btn.innerHTML : "";
  if (btn) { btn.disabled = true; btn.innerHTML = `<span class="spin"></span>${label}`; }
  try { await fn(); }
  catch (e) { toast(e.message); }
  finally {
    state.busy = false;
    if (btn) { btn.disabled = false; btn.innerHTML = old; }
    render();
  }
}

function wire() {
  $("#view").onclick = (ev) => {
    const el = ev.target.closest("[data-act]");
    if (!el) return;
    const act = el.dataset.act;

    if (act === "tab") { state.tab = el.dataset.tab; render(); }

    if (act === "draft" || act === "redraft") {
      const force = act === "redraft";
      if (force && !confirm("Throw out this draft and make a new one?")) return;
      busyRun(el, "Drafting…", async () => {
        const d = await api("draft" + (force ? "?force=1" : ""), { method: "POST", body: { force } });
        state.plan = d.plan;
        toast(force ? "New draft ready" : "Draft ready");
      });
    }

    if (act === "approve") busyRun(el, "Approving…", async () => {
      state.plan = (await api("plan", { body: { action: "approve", id: state.plan.id } })).plan;
      toast("Week approved");
    });

    if (act === "swap") {
      const day = el.dataset.day;
      const reason = prompt(`Swap ${day}'s dinner. Any reason? (optional — helps it pick better)`) ?? "";
      busyRun(el, "", async () => {
        state.plan = (await api("swap", { body: { id: state.plan.id, day, reason } })).plan;
        toast("Swapped");
      });
    }

    if (act === "made") busyRun(el, "", async () => {
      state.plan = (await api("plan", { body: { action: "made", id: state.plan.id, day: el.dataset.day } })).plan;
      await loadPantry();
      toast("Marked as made — pantry updated");
    });

    if (act === "verdict") busyRun(el, "", async () => {
      state.plan = (await api("plan", { body: { action: "verdict", id: state.plan.id, day: el.dataset.day, up: el.dataset.up === "1" } })).plan;
      toast("Noted for next time");
    });

    if (act === "gcheck" || act === "ghave") busyRun(null, "", async () => {
      state.plan = (await api("grocery", { body: { id: state.plan.id, item: el.dataset.item, action: act === "gcheck" ? "toggle" : "have" } })).plan;
      if (act === "ghave") { await loadPantry(); toast("Moved to pantry"); }
    });

    if (act === "padd") {
      const name = $("#pName").value.trim();
      if (!name) return;
      busyRun(el, "", async () => {
        await api("pantry", { body: { items: [{ name, qty: $("#pQty").value }] } });
        await loadPantry();
      });
    }

    if (act === "pdel") busyRun(null, "", async () => {
      await api("pantry?id=" + el.dataset.id, { method: "DELETE" });
      await loadPantry();
    });

    if (act === "madd") {
      const name = $("#mName").value.trim();
      if (!name) return;
      busyRun(el, "", async () => {
        await api("meals", { body: { name, ingredients: $("#mIngr").value } });
        await loadMeals();
      });
    }

    if (act === "mdel") busyRun(null, "", async () => {
      await api("meals?id=" + el.dataset.id, { method: "DELETE" });
      await loadMeals();
    });

    if (act === "saveProfile") busyRun(el, "Saving…", async () => {
      state.settings = await api("settings", { body: { profile: $("#profile").value } });
      toast("Profile saved");
    });

    if (act === "scan") {
      const input = $("#photoInput");
      input.onchange = () => {
        const file = input.files[0];
        if (!file) return;
        busyRun(el, "Reading…", async () => {
          const image = await resizeImage(file);
          const d = await api("receipt", { body: { image, mode: el.dataset.mode } });
          await loadPantry();
          toast(d.added.length ? `Added ${d.added.length} item${d.added.length === 1 ? "" : "s"}` : "Couldn't find food items in that photo");
        });
        input.value = "";
      };
      input.click();
    }

    if (act === "logout") { delete localStorage.token; showLogin(); }
  };
}

/* Shrink photos before upload so requests stay small and cheap. */
function resizeImage(file, maxSide = 1600) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const s = Math.min(1, maxSide / Math.max(img.width, img.height));
      const c = document.createElement("canvas");
      c.width = Math.round(img.width * s);
      c.height = Math.round(img.height * s);
      c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
      resolve(c.toDataURL("image/jpeg", 0.8));
    };
    img.onerror = () => reject(new Error("Couldn't read that image"));
    img.src = URL.createObjectURL(file);
  });
}

/* ---------- boot ---------- */
document.querySelectorAll("nav.tabs button").forEach((b) => {
  b.onclick = () => { state.tab = b.dataset.tab; render(); };
});
$("#loginBtn").onclick = doLogin;
$("#pin").addEventListener("keydown", (e) => { if (e.key === "Enter") doLogin(); });

async function boot() {
  $("#headSub").textContent = "";
  render();
  try {
    await Promise.all([loadPlan(), loadPantry(), loadMeals(), loadSettings()]);
    render();
  } catch (e) { /* auth handler already redirected if needed */ }
}

if (localStorage.token) { $("#app").hidden = false; boot(); }
else showLogin();
