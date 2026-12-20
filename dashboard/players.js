(function () {
  "use strict";
  const { $, esc, flag, enc, getJSON, carIcon, cleanLabel, ago, fmtSpeed } = ACE;
  ACE.header("players");
  new ACE.Live();
  const SORTS = [["sessions", "Entries"], ["secs", "Time"], ["km", "Distance"], ["last_seen", "Recent"], ["top", "Top speed"]];
  const hours = (s) => (s >= 3600 ? (s / 3600).toFixed(s >= 36000 ? 0 : 1) + " h" : Math.round(s / 60) + " min");
  const km = (v) => (v >= 100 ? Math.round(v).toLocaleString(ACE.SITE.locale) : (+v).toFixed(1));
  let data = null, sort = "sessions", query = "";

  function stat(k, v, s) { return `<div class="stat"><div class="k">${k}</div><div class="v">${v}${s ? ` <small>${s}</small>` : ""}</div></div>`; }

  function draw() {
    if (!data) return;
    const rows = data.players.filter((p) => p.name.toLowerCase().includes(query) || (p.nick || "").toLowerCase().includes(query))
      .sort((a, b) => (b[sort] || 0) - (a[sort] || 0) || (b.last_seen || 0) - (a.last_seen || 0));
    const maxS = Math.max(1, ...data.players.map((p) => p.sessions));
    $("#plist").innerHTML = rows.length ? `<table class="tight"><thead><tr><th class="c">#</th><th>Driver</th><th class="r">Entries</th><th class="r hide-sm">Time</th><th class="r hide-sm">Avg visit</th><th class="r">Distance</th><th class="r hide-sm">Top speed</th><th class="c hide-sm">Clean</th><th class="r">Last seen</th></tr></thead><tbody>${rows.map((p, i) => {
      const cl = cleanLabel(p.score);
      return `<tr class="click" data-href="/driver/${enc(p.name)}"><td class="pos c num muted">${i + 1}</td>
        <td><div class="who">${carIcon(p.main_color, p.main_paint || p.main_car || "", 28)}<div style="min-width:0">
          <div class="n">${flag(p.cc)}${esc(p.name)}${p.nick ? ` <span class="nick">@${esc(p.nick)}</span>` : ""}${p.online ? ' <span class="tag ontrack">ONLINE</span>' : ""}</div>
          <div class="s">${esc(p.car_now || p.main_car || "")}${p.cars_n > 1 ? ` · ${p.cars_n} cars` : ""}</div></div></div></td>
        <td class="r num"><b>${p.sessions}</b><div class="pbar"><i style="width:${(p.sessions / maxS) * 100}%"></i></div></td>
        <td class="r num hide-sm">${p.secs ? hours(p.secs) : "–"}</td>
        <td class="r num hide-sm muted">${p.avg_session ? hours(p.avg_session) : "–"}</td>
        <td class="r num">${km(p.km)} <small class="muted">km</small></td>
        <td class="r num hide-sm">${p.top ? fmtSpeed(p.top) : "–"}</td>
        <td class="c hide-sm">${p.score != null && p.km >= 2 ? `<span class="score ${cl.c}" title="${esc(cl.t)}">${p.score}</span>` : '<span class="muted">–</span>'}</td>
        <td class="r muted">${p.online ? "now" : esc(ago(p.last_seen))}</td></tr>`;
    }).join("")}</tbody></table>` : '<div class="empty">No driver matches.</div>';
    document.querySelectorAll("#sortseg button").forEach((b) => b.classList.toggle("on", b.dataset.s === sort));
  }

  async function load() {
    try { data = await getJSON("/api/players"); } catch (e) { return; }
    $("#pstats").innerHTML = stat("Drivers", data.total) + stat("Total entries", data.sessions.toLocaleString(ACE.SITE.locale)) +
      stat("Time driven", hours(data.secs)) + stat("Distance", km(data.km), "km");
    draw();
  }

  $("#sortseg").innerHTML = SORTS.map(([k, l]) => `<button data-s="${k}">${l}</button>`).join("");
  $("#sortseg").onclick = (e) => { if (e.target.dataset.s) { sort = e.target.dataset.s; draw(); } };
  $("#q").oninput = (e) => { query = e.target.value.trim().toLowerCase(); draw(); };
  load();
  setInterval(() => { if (!document.hidden) load(); }, 30000);
})();
