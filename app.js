const KEY = "protection-platform-data-v2";
const $ = (s) => document.querySelector(s);
let state = { view: "dashboard", query: "", selected: null, editing: null, projects: [], logs: [] };

const viewTitles = { dashboard: "总览看板", projects: "项目管理", evaluation: "效果评估", reports: "报告中心" };
const indicatorNames = { ecology: "生态成效", management: "过程管理", fund: "资金规范", public: "公众参与" };

const els = {
  viewTitle: $("#viewTitle"), search: $("#searchInput"), metricGrid: $("#metricGrid"), rankList: $("#rankList"),
  budgetChart: $("#budgetChart"), projectRows: $("#projectRows"), projectCount: $("#projectCount"),
  evaluationList: $("#evaluationList"), evaluationTitle: $("#evaluationTitle"), evaluationRating: $("#evaluationRating"),
  indicatorGrid: $("#indicatorGrid"), milestoneList: $("#milestoneList"), logList: $("#logList"),
  todayFocus: $("#todayFocus"), dialog: $("#projectDialog"), form: $("#projectForm"), dialogTitle: $("#dialogTitle"),
  deleteButton: $("#deleteProjectButton"), toast: $("#toast"),
};

function money(v) { return `${Number(v || 0).toFixed(1)} 万`; }
function pct(v) { return `${Math.round(Number(v || 0))}%`; }
function clamp(v, d = 0) {
  const n = Number(v);
  return Math.max(0, Math.min(100, Number.isFinite(n) ? Math.round(n) : d));
}
function score(p) {
  const i = p.indicators || {};
  return Number(((i.ecology || 0) * 0.4 + (i.management || 0) * 0.25 + (i.fund || 0) * 0.2 + (i.public || 0) * 0.15).toFixed(1));
}
function rating(s) { return s >= 85 ? "优秀" : s >= 75 ? "良好" : s >= 60 ? "合格" : "需整改"; }
function enrich(p) {
  const s = score(p);
  return { ...p, score: s, rating: rating(s) };
}
function riskClass(r) { return r === "高" ? "high" : r === "中" ? "mid" : "low"; }
function nowLabel() {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
function overview() {
  const ps = state.projects;
  if (!ps.length) return { totalProjects: 0, activeProjects: 0, totalBudget: 0, spentBudget: 0, averageProgress: 0, averageScore: 0, warningCount: 0 };
  return {
    totalProjects: ps.length,
    activeProjects: ps.filter((p) => p.status === "实施中").length,
    totalBudget: Number(ps.reduce((n, p) => n + Number(p.budget || 0), 0).toFixed(1)),
    spentBudget: Number(ps.reduce((n, p) => n + Number(p.spent || 0), 0).toFixed(1)),
    averageProgress: Number((ps.reduce((n, p) => n + Number(p.progress || 0), 0) / ps.length).toFixed(1)),
    averageScore: Number((ps.reduce((n, p) => n + Number(p.score || 0), 0) / ps.length).toFixed(1)),
    warningCount: ps.filter((p) => p.risk === "高" || p.status === "预警").length,
  };
}
function save() { localStorage.setItem(KEY, JSON.stringify({ projects: state.projects, logs: state.logs })); }
function toast(msg) {
  els.toast.textContent = msg;
  els.toast.classList.add("show");
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => els.toast.classList.remove("show"), 2400);
}
function filtered() {
  const q = state.query.trim().toLowerCase();
  if (!q) return state.projects;
  return state.projects.filter((p) => [p.name, p.area, p.owner, p.category, p.status].join(" ").toLowerCase().includes(q));
}
function recompute() { state.projects = state.projects.map(enrich); }

async function load() {
  const cached = localStorage.getItem(KEY);
  const data = cached ? JSON.parse(cached) : await (await fetch("./platform.json")).json();
  state.projects = data.projects || [];
  state.logs = data.logs || [];
  recompute();
  state.selected = state.projects[0]?.id || null;
  save();
  render();
}

function render() {
  recompute();
  renderNav();
  renderDashboard();
  renderProjects();
  renderEvaluation();
  renderReports();
}
function renderNav() {
  document.querySelectorAll(".nav-button").forEach((b) => b.classList.toggle("active", b.dataset.view === state.view));
  document.querySelectorAll(".view").forEach((v) => v.classList.toggle("active", v.id === `${state.view}View`));
  els.viewTitle.textContent = viewTitles[state.view];
}
function renderDashboard() {
  const o = overview();
  els.metricGrid.innerHTML = [
    ["项目总数", o.totalProjects, "台账项目"], ["实施中", o.activeProjects, "过程监管"], ["总预算", money(o.totalBudget), "资金计划"],
    ["已支出", money(o.spentBudget), "执行金额"], ["平均进度", pct(o.averageProgress), "实施进展"], ["平均评分", o.averageScore, "综合成效"],
  ].map(([a, b, c]) => `<article class="metric-card"><span>${a}</span><strong>${b}</strong><em>${c}</em></article>`).join("");
  els.todayFocus.textContent = o.warningCount ? `${o.warningCount} 个项目需关注` : "暂无高风险项目";
  els.rankList.innerHTML = [...state.projects].sort((a, b) => b.score - a.score).map((p) => `
    <div class="rank-item"><div class="rank-top"><strong>${p.name}</strong><span class="score-pill">${p.score} ${p.rating}</span></div>
    <span class="project-meta">${p.area || "未填区域"} · ${p.category}</span><div class="meter"><span style="width:${p.score}%"></span></div></div>`).join("");
  els.budgetChart.innerHTML = state.projects.map((p) => {
    const r = p.budget > 0 ? Math.min(100, p.spent / p.budget * 100) : 0;
    return `<div class="chart-row"><span class="chart-label">${p.name}</span><div class="chart-track"><span style="width:${r}%"></span></div><strong>${r.toFixed(0)}%</strong></div>`;
  }).join("");
}
function renderProjects() {
  const ps = filtered();
  els.projectCount.textContent = `${ps.length} 个项目`;
  els.projectRows.innerHTML = ps.map((p) => {
    const f = p.budget > 0 ? Math.min(100, p.spent / p.budget * 100) : 0;
    return `<tr><td><strong>${p.name}</strong><span class="project-meta">${p.area || "未填区域"} · ${p.owner || "未填负责人"}</span></td>
    <td>${p.category}</td><td><span class="status-pill">${p.status}</span></td><td>${pct(p.progress)}<div class="meter"><span style="width:${p.progress}%"></span></div></td>
    <td>${money(p.spent)} / ${money(p.budget)}<span class="project-meta">${f.toFixed(0)}%</span></td><td><span class="risk-pill ${riskClass(p.risk)}">${p.risk}</span></td>
    <td><span class="score-pill">${p.score}</span></td><td><div class="row-actions"><button data-edit="${p.id}">编辑</button><button data-eval="${p.id}">评估</button></div></td></tr>`;
  }).join("") || `<tr><td colspan="8">没有匹配的项目</td></tr>`;
}
function renderEvaluation() {
  const ps = filtered();
  if (!ps.some((p) => p.id === state.selected)) state.selected = ps[0]?.id || null;
  els.evaluationList.innerHTML = ps.map((p) => `<button class="evaluation-item ${p.id === state.selected ? "active" : ""}" data-select="${p.id}" type="button">
    <div class="evaluation-top"><strong>${p.name}</strong><span class="score-pill">${p.score}</span></div><span class="project-meta">${p.status} · ${p.rating}</span></button>`).join("");
  const p = state.projects.find((x) => x.id === state.selected);
  if (!p) {
    els.evaluationTitle.textContent = "请选择项目"; els.evaluationRating.textContent = "--"; els.indicatorGrid.innerHTML = ""; els.milestoneList.innerHTML = ""; return;
  }
  els.evaluationTitle.textContent = p.name;
  els.evaluationRating.textContent = `${p.score} · ${p.rating}`;
  els.indicatorGrid.innerHTML = Object.entries(p.indicators || {}).map(([k, v]) =>
    `<div class="indicator-card"><span>${indicatorNames[k]}</span><strong>${v}</strong><div class="meter"><span style="width:${v}%"></span></div></div>`).join("");
  els.milestoneList.innerHTML = (p.milestones || []).map((m) =>
    `<div class="milestone-item"><span class="check ${m.done ? "" : "pending"}">${m.done ? "✓" : "·"}</span><strong>${m.name}</strong><span class="project-meta">${m.date}</span></div>`).join("");
}
function renderReports() {
  els.logList.innerHTML = state.logs.slice(0, 12).map((l) =>
    `<div class="log-item"><div><strong>${l.action}</strong><small class="project-meta">${l.detail}</small></div><small>${l.time}</small></div>`).join("") || `<div class="log-item">暂无操作日志</div>`;
}

function openDialog(p) {
  state.editing = p?.id || null;
  els.dialogTitle.textContent = p ? "编辑项目" : "新增项目";
  els.deleteButton.style.display = p ? "inline-flex" : "none";
  els.form.reset();
  const d = { category: "湿地保护", status: "实施中", risk: "低", budget: 0, spent: 0, progress: 0, ecology: 75, management: 75, fund: 75, public: 75,
    startDate: new Date().toISOString().slice(0, 10), endDate: new Date().toISOString().slice(0, 10) };
  const v = p ? { ...p, ...p.indicators } : d;
  Object.entries({ ...d, ...v }).forEach(([k, val]) => { if (els.form.elements[k]) els.form.elements[k].value = val; });
  els.dialog.showModal();
}
function payload(id) {
  const f = els.form.elements;
  const old = state.projects.find((p) => p.id === id);
  return enrich({
    id: id || Math.max(0, ...state.projects.map((p) => p.id || 0)) + 1,
    name: f.name.value.trim() || "未命名项目", category: f.category.value, area: f.area.value, owner: f.owner.value,
    status: f.status.value, risk: f.risk.value, budget: Number(f.budget.value || 0), spent: Number(f.spent.value || 0), progress: clamp(f.progress.value),
    startDate: f.startDate.value, endDate: f.endDate.value, description: f.description.value,
    indicators: { ecology: clamp(f.ecology.value, 75), management: clamp(f.management.value, 75), fund: clamp(f.fund.value, 75), public: clamp(f.public.value, 75) },
    milestones: old?.milestones || [],
  });
}
function saveProject() {
  const p = payload(state.editing);
  if (state.editing) {
    state.projects = state.projects.map((x) => x.id === state.editing ? p : x);
    state.logs.unshift({ time: nowLabel(), action: "更新项目", detail: p.name });
    toast("项目已更新");
  } else {
    state.projects.push(p);
    state.logs.unshift({ time: nowLabel(), action: "创建项目", detail: p.name });
    toast("项目已创建");
  }
  els.dialog.close(); save(); render();
}
function deleteProject() {
  const p = state.projects.find((x) => x.id === state.editing);
  state.projects = state.projects.filter((x) => x.id !== state.editing);
  state.logs.unshift({ time: nowLabel(), action: "删除项目", detail: p?.name || "项目" });
  state.selected = state.projects[0]?.id || null;
  els.dialog.close(); save(); render(); toast("项目已删除");
}
function report(type) {
  const o = overview();
  if (type === "risk") {
    const ps = state.projects.filter((p) => p.risk === "高" || p.status === "预警" || p.score < 60);
    return ps.length ? ps.map((p, i) => `${i + 1}. ${p.name}：风险${p.risk}，进度${p.progress}%，综合评分${p.score}。`).join("\n") : "当前暂无高风险或低评分项目。";
  }
  return `本期共监管 ${o.totalProjects} 个保护项目，实施中 ${o.activeProjects} 个。\n项目总预算 ${money(o.totalBudget)}，已支出 ${money(o.spentBudget)}，平均进度 ${pct(o.averageProgress)}。\n综合成效平均分 ${o.averageScore}，当前需重点关注 ${o.warningCount} 个项目。`;
}
async function copyReport(type) {
  const text = report(type);
  try { await navigator.clipboard.writeText(text); toast("报告摘要已复制"); } catch { toast(text); }
}

document.querySelectorAll(".nav-button").forEach((b) => b.onclick = () => { state.view = b.dataset.view; render(); });
els.search.oninput = () => { state.query = els.search.value; renderProjects(); renderEvaluation(); };
$("#newProjectButton").onclick = () => openDialog();
$("#closeDialogButton").onclick = () => els.dialog.close();
els.deleteButton.onclick = deleteProject;
els.form.onsubmit = (e) => { e.preventDefault(); saveProject(); };
$("#copyMonthlyReport").onclick = () => copyReport("monthly");
$("#copyRiskReport").onclick = () => copyReport("risk");
document.addEventListener("click", (e) => {
  const edit = e.target.closest("[data-edit]")?.dataset.edit;
  const ev = e.target.closest("[data-eval]")?.dataset.eval;
  const sel = e.target.closest("[data-select]")?.dataset.select;
  if (edit) openDialog(state.projects.find((p) => p.id === Number(edit)));
  if (ev) { state.selected = Number(ev); state.view = "evaluation"; render(); }
  if (sel) { state.selected = Number(sel); renderEvaluation(); }
});
load().catch((e) => toast(e.message));
