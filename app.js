const STORAGE_KEY = "protection-platform-data-v1";

const state = {
  projects: [],
  logs: [],
  overview: {},
  view: "dashboard",
  query: "",
  selectedProjectId: null,
  editingProjectId: null,
};

const els = {
  viewTitle: document.querySelector("#viewTitle"),
  searchInput: document.querySelector("#searchInput"),
  newProjectButton: document.querySelector("#newProjectButton"),
  metricGrid: document.querySelector("#metricGrid"),
  rankList: document.querySelector("#rankList"),
  budgetChart: document.querySelector("#budgetChart"),
  projectRows: document.querySelector("#projectRows"),
  projectCount: document.querySelector("#projectCount"),
  evaluationList: document.querySelector("#evaluationList"),
  evaluationTitle: document.querySelector("#evaluationTitle"),
  evaluationRating: document.querySelector("#evaluationRating"),
  indicatorGrid: document.querySelector("#indicatorGrid"),
  milestoneList: document.querySelector("#milestoneList"),
  logList: document.querySelector("#logList"),
  todayFocus: document.querySelector("#todayFocus"),
  projectDialog: document.querySelector("#projectDialog"),
  projectForm: document.querySelector("#projectForm"),
  dialogTitle: document.querySelector("#dialogTitle"),
  closeDialogButton: document.querySelector("#closeDialogButton"),
  deleteProjectButton: document.querySelector("#deleteProjectButton"),
  copyMonthlyReport: document.querySelector("#copyMonthlyReport"),
  copyRiskReport: document.querySelector("#copyRiskReport"),
  toast: document.querySelector("#toast"),
};

const viewTitles = {
  dashboard: "总览看板",
  projects: "项目管理",
  evaluation: "效果评估",
  reports: "报告中心",
};

const indicatorLabels = {
  ecology: "生态成效",
  management: "过程管理",
  fund: "资金规范",
  public: "公众参与",
};

function money(value) {
  return `${Number(value || 0).toFixed(1)} 万`;
}

function pct(value) {
  return `${Number(value || 0).toFixed(0)}%`;
}

function nowLabel() {
  const now = new Date();
  const pad = (value) => String(value).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(now.getHours())}:${pad(now.getMinutes())}`;
}

function riskClass(risk) {
  if (risk === "高") return "high";
  if (risk === "中") return "mid";
  return "low";
}

function bounded(value, fallback = 0) {
  const number = Number(value);
  return Math.max(0, Math.min(100, Number.isFinite(number) ? Math.round(number) : fallback));
}

function scoreProject(project) {
  const indicators = project.indicators || {};
  return Number(
    (
      Number(indicators.ecology || 0) * 0.4 +
      Number(indicators.management || 0) * 0.25 +
      Number(indicators.fund || 0) * 0.2 +
      Number(indicators.public || 0) * 0.15
    ).toFixed(1),
  );
}

function ratingFromScore(score) {
  if (score >= 85) return "优秀";
  if (score >= 75) return "良好";
  if (score >= 60) return "合格";
  return "需整改";
}

function enrichProject(project) {
  const score = scoreProject(project);
  return { ...project, score, rating: ratingFromScore(score) };
}

function computeOverview(projects) {
  if (!projects.length) {
    return {
      totalProjects: 0,
      activeProjects: 0,
      totalBudget: 0,
      spentBudget: 0,
      averageProgress: 0,
      averageScore: 0,
      warningCount: 0,
    };
  }
  const enriched = projects.map(enrichProject);
  return {
    totalProjects: projects.length,
    activeProjects: projects.filter((project) => project.status === "实施中").length,
    totalBudget: Number(projects.reduce((sum, project) => sum + Number(project.budget || 0), 0).toFixed(1)),
    spentBudget: Number(projects.reduce((sum, project) => sum + Number(project.spent || 0), 0).toFixed(1)),
    averageProgress: Number((projects.reduce((sum, project) => sum + Number(project.progress || 0), 0) / projects.length).toFixed(1)),
    averageScore: Number((enriched.reduce((sum, project) => sum + project.score, 0) / enriched.length).toFixed(1)),
    warningCount: projects.filter((project) => project.risk === "高" || project.status === "预警").length,
  };
}

function saveState() {
  localStorage.setItem(
    STORAGE_KEY,
    JSON.stringify({
      projects: state.projects,
      logs: state.logs,
    }),
  );
}

function refreshComputed() {
  state.projects = state.projects.map(enrichProject);
  state.overview = computeOverview(state.projects);
}

async function loadData() {
  const saved = localStorage.getItem(STORAGE_KEY);
  if (saved) {
    const data = JSON.parse(saved);
    state.projects = data.projects || [];
    state.logs = data.logs || [];
  } else {
    const response = await fetch("./platform.json");
    const data = await response.json();
    state.projects = data.projects || [];
    state.logs = data.logs || [];
    saveState();
  }
  refreshComputed();
  state.selectedProjectId = state.selectedProjectId || state.projects[0]?.id || null;
  renderAll();
}

function filteredProjects() {
  const query = state.query.trim().toLowerCase();
  if (!query) return state.projects;
  return state.projects.filter((project) =>
    [project.name, project.area, project.owner, project.category, project.status]
      .join(" ")
      .toLowerCase()
      .includes(query),
  );
}

function nextId() {
  return Math.max(0, ...state.projects.map((project) => Number(project.id || 0))) + 1;
}

function persistAndRender(message) {
  refreshComputed();
  saveState();
  renderAll();
  if (message) showToast(message);
}

function renderAll() {
  renderNavigation();
  renderDashboard();
  renderProjects();
  renderEvaluation();
  renderReports();
}

function renderNavigation() {
  document.querySelectorAll(".nav-button").forEach((button) => {
    button.classList.toggle("active", button.dataset.view === state.view);
  });
  document.querySelectorAll(".view").forEach((view) => {
    view.classList.toggle("active", view.id === `${state.view}View`);
  });
  els.viewTitle.textContent = viewTitles[state.view];
}

function renderDashboard() {
  const overview = state.overview;
  els.metricGrid.innerHTML = [
    ["项目总数", overview.totalProjects, "台账项目"],
    ["实施中", overview.activeProjects, "过程监管"],
    ["总预算", money(overview.totalBudget), "资金计划"],
    ["已支出", money(overview.spentBudget), "执行金额"],
    ["平均进度", pct(overview.averageProgress), "实施进展"],
    ["平均评分", overview.averageScore || 0, "综合成效"],
  ]
    .map(
      ([label, value, note]) => `
        <article class="metric-card">
          <span>${label}</span>
          <strong>${value}</strong>
          <em>${note}</em>
        </article>
      `,
    )
    .join("");

  els.todayFocus.textContent = overview.warningCount > 0 ? `${overview.warningCount} 个项目需关注` : "暂无高风险项目";
  els.rankList.innerHTML = [...state.projects]
    .sort((a, b) => b.score - a.score)
    .map(
      (project) => `
        <div class="rank-item">
          <div class="rank-top">
            <strong>${project.name}</strong>
            <span class="score-pill">${project.score} ${project.rating}</span>
          </div>
          <span class="project-meta">${project.area || "未填区域"} · ${project.category}</span>
          <div class="meter"><span style="width:${project.score}%"></span></div>
        </div>
      `,
    )
    .join("");

  els.budgetChart.innerHTML = state.projects
    .map((project) => {
      const rate = project.budget > 0 ? Math.min(100, (project.spent / project.budget) * 100) : 0;
      return `
        <div class="chart-row">
          <span class="chart-label">${project.name}</span>
          <div class="chart-track"><span style="width:${rate}%"></span></div>
          <strong>${rate.toFixed(0)}%</strong>
        </div>
      `;
    })
    .join("");
}

function renderProjects() {
  const projects = filteredProjects();
  els.projectCount.textContent = `${projects.length} 个项目`;
  els.projectRows.innerHTML =
    projects
      .map((project) => {
        const fundRate = project.budget > 0 ? Math.min(100, (project.spent / project.budget) * 100) : 0;
        return `
          <tr>
            <td>
              <strong>${project.name}</strong>
              <span class="project-meta">${project.area || "未填区域"} · ${project.owner || "未填负责人"}</span>
            </td>
            <td>${project.category}</td>
            <td><span class="status-pill">${project.status}</span></td>
            <td>
              ${pct(project.progress)}
              <div class="meter"><span style="width:${project.progress}%"></span></div>
            </td>
            <td>${money(project.spent)} / ${money(project.budget)}<span class="project-meta">${fundRate.toFixed(0)}%</span></td>
            <td><span class="risk-pill ${riskClass(project.risk)}">${project.risk}</span></td>
            <td><span class="score-pill">${project.score}</span></td>
            <td>
              <div class="row-actions">
                <button type="button" data-edit="${project.id}">编辑</button>
                <button type="button" data-eval="${project.id}">评估</button>
              </div>
            </td>
          </tr>
        `;
      })
      .join("") || `<tr><td colspan="8">没有匹配的项目</td></tr>`;
}

function renderEvaluation() {
  const projects = filteredProjects();
  if (!projects.some((project) => project.id === state.selectedProjectId)) {
    state.selectedProjectId = projects[0]?.id || null;
  }

  els.evaluationList.innerHTML =
    projects
      .map(
        (project) => `
          <button class="evaluation-item ${project.id === state.selectedProjectId ? "active" : ""}" type="button" data-select="${project.id}">
            <div class="evaluation-top">
              <strong>${project.name}</strong>
              <span class="score-pill">${project.score}</span>
            </div>
            <span class="project-meta">${project.status} · ${project.rating}</span>
          </button>
        `,
      )
      .join("") || `<div class="evaluation-item">没有匹配的项目</div>`;

  const project = state.projects.find((item) => item.id === state.selectedProjectId);
  if (!project) {
    els.evaluationTitle.textContent = "请选择项目";
    els.evaluationRating.textContent = "--";
    els.indicatorGrid.innerHTML = "";
    els.milestoneList.innerHTML = "";
    return;
  }

  els.evaluationTitle.textContent = project.name;
  els.evaluationRating.textContent = `${project.score} · ${project.rating}`;
  els.indicatorGrid.innerHTML = Object.entries(project.indicators)
    .map(
      ([key, value]) => `
        <div class="indicator-card">
          <span>${indicatorLabels[key]}</span>
          <strong>${value}</strong>
          <div class="meter"><span style="width:${value}%"></span></div>
        </div>
      `,
    )
    .join("");
  els.milestoneList.innerHTML = (project.milestones || [])
    .map(
      (item) => `
        <div class="milestone-item">
          <span class="check ${item.done ? "" : "pending"}">${item.done ? "✓" : "·"}</span>
          <strong>${item.name}</strong>
          <span class="project-meta">${item.date}</span>
        </div>
      `,
    )
    .join("");
}

function renderReports() {
  els.logList.innerHTML =
    state.logs
      .slice(0, 12)
      .map(
        (log) => `
          <div class="log-item">
            <div><strong>${log.action}</strong><small class="project-meta">${log.detail}</small></div>
            <small>${log.time}</small>
          </div>
        `,
      )
      .join("") || `<div class="log-item">暂无操作日志</div>`;
}

function openProjectDialog(project = null) {
  state.editingProjectId = project?.id || null;
  els.dialogTitle.textContent = project ? "编辑项目" : "新增项目";
  els.deleteProjectButton.style.display = project ? "inline-flex" : "none";
  const form = els.projectForm;
  form.reset();
  const defaults = {
    name: "",
    category: "湿地保护",
    area: "",
    owner: "",
    status: "实施中",
    risk: "低",
    budget: 0,
    spent: 0,
    progress: 0,
    startDate: new Date().toISOString().slice(0, 10),
    endDate: new Date().toISOString().slice(0, 10),
    description: "",
    ecology: 75,
    management: 75,
    fund: 75,
    public: 75,
  };
  const values = project
    ? {
        ...project,
        ecology: project.indicators.ecology,
        management: project.indicators.management,
        fund: project.indicators.fund,
        public: project.indicators.public,
      }
    : defaults;
  Object.entries({ ...defaults, ...values }).forEach(([key, value]) => {
    if (form.elements[key]) form.elements[key].value = value;
  });
  els.projectDialog.showModal();
}

function formPayload(projectId = null) {
  const form = els.projectForm;
  return enrichProject({
    id: projectId ?? nextId(),
    name: form.elements.name.value.trim() || "未命名项目",
    category: form.elements.category.value,
    area: form.elements.area.value,
    owner: form.elements.owner.value,
    status: form.elements.status.value,
    risk: form.elements.risk.value,
    budget: Number(form.elements.budget.value || 0),
    spent: Number(form.elements.spent.value || 0),
    progress: bounded(form.elements.progress.value),
    startDate: form.elements.startDate.value,
    endDate: form.elements.endDate.value,
    description: form.elements.description.value,
    indicators: {
      ecology: bounded(form.elements.ecology.value, 75),
      management: bounded(form.elements.management.value, 75),
      fund: bounded(form.elements.fund.value, 75),
      public: bounded(form.elements.public.value, 75),
    },
    milestones: state.projects.find((project) => project.id === projectId)?.milestones || [],
  });
}

function saveProject() {
  const editing = state.editingProjectId;
  const project = formPayload(editing);
  if (editing) {
    state.projects = state.projects.map((item) => (item.id === editing ? project : item));
    state.logs.unshift({ time: nowLabel(), action: "更新项目", detail: project.name });
    showToast("项目已更新");
  } else {
    state.projects.push(project);
    state.logs.unshift({ time: nowLabel(), action: "创建项目", detail: project.name });
    showToast("项目已创建");
  }
  els.projectDialog.close();
  persistAndRender();
}

function deleteProject() {
  if (!state.editingProjectId) return;
  const project = state.projects.find((item) => item.id === state.editingProjectId);
  state.projects = state.projects.filter((item) => item.id !== state.editingProjectId);
  state.logs.unshift({ time: nowLabel(), action: "删除项目", detail: project?.name || "项目" });
  state.editingProjectId = null;
  state.selectedProjectId = state.projects[0]?.id || null;
  els.projectDialog.close();
  persistAndRender("项目已删除");
}

function reportText(type) {
  const overview = state.overview;
  if (type === "risk") {
    const warnings = state.projects.filter((project) => project.risk === "高" || project.status === "预警" || project.score < 60);
    if (!warnings.length) return "当前暂无高风险或低评分项目。";
    return warnings
      .map((project, index) => `${index + 1}. ${project.name}：风险${project.risk}，进度${project.progress}%，综合评分${project.score}，建议列入整改跟踪。`)
      .join("\n");
  }
  return [
    `本期共监管 ${overview.totalProjects} 个保护项目，实施中 ${overview.activeProjects} 个。`,
    `项目总预算 ${money(overview.totalBudget)}，已支出 ${money(overview.spentBudget)}，平均进度 ${pct(overview.averageProgress)}。`,
    `综合成效平均分 ${overview.averageScore}，当前需重点关注 ${overview.warningCount} 个项目。`,
  ].join("\n");
}

async function copyReport(type) {
  const text = reportText(type);
  try {
    await navigator.clipboard.writeText(text);
    showToast("报告摘要已复制");
  } catch {
    showToast(text);
  }
}

function showToast(message) {
  els.toast.textContent = message;
  els.toast.classList.add("show");
  window.clearTimeout(showToast.timer);
  showToast.timer = window.setTimeout(() => els.toast.classList.remove("show"), 2600);
}

document.querySelectorAll(".nav-button").forEach((button) => {
  button.addEventListener("click", () => {
    state.view = button.dataset.view;
    renderNavigation();
  });
});

els.searchInput.addEventListener("input", () => {
  state.query = els.searchInput.value;
  renderProjects();
  renderEvaluation();
});

els.newProjectButton.addEventListener("click", () => openProjectDialog());
els.closeDialogButton.addEventListener("click", () => els.projectDialog.close());
els.deleteProjectButton.addEventListener("click", deleteProject);
els.projectForm.addEventListener("submit", (event) => {
  event.preventDefault();
  saveProject();
});

document.addEventListener("click", (event) => {
  const editId = event.target.closest("[data-edit]")?.dataset.edit;
  const evalId = event.target.closest("[data-eval]")?.dataset.eval;
  const selectId = event.target.closest("[data-select]")?.dataset.select;
  if (editId) {
    const project = state.projects.find((item) => item.id === Number(editId));
    openProjectDialog(project);
  }
  if (evalId) {
    state.selectedProjectId = Number(evalId);
    state.view = "evaluation";
    renderAll();
  }
  if (selectId) {
    state.selectedProjectId = Number(selectId);
    renderEvaluation();
  }
});

els.copyMonthlyReport.addEventListener("click", () => copyReport("monthly"));
els.copyRiskReport.addEventListener("click", () => copyReport("risk"));

loadData().catch((error) => showToast(error.message));
