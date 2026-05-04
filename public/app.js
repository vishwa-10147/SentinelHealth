const state = {
  profile: null,
  entries: [],
  range: "daily"
};

const els = {
  pageTitle: document.querySelector("#pageTitle"),
  weekLabel: document.querySelector("#weekLabel"),
  statusBadge: document.querySelector("#statusBadge"),
  todayCalories: document.querySelector("#todayCalories"),
  calorieDelta: document.querySelector("#calorieDelta"),
  todayWeight: document.querySelector("#todayWeight"),
  weightDelta: document.querySelector("#weightDelta"),
  weeklyDeficit: document.querySelector("#weeklyDeficit"),
  remainingWeight: document.querySelector("#remainingWeight"),
  targetLabel: document.querySelector("#targetLabel"),
  rangeLabel: document.querySelector("#rangeLabel"),
  progressBadge: document.querySelector("#progressBadge"),
  progressFill: document.querySelector("#progressFill"),
  lostWeight: document.querySelector("#lostWeight"),
  remainingStat: document.querySelector("#remainingStat"),
  estimateLabel: document.querySelector("#estimateLabel"),
  startLabel: document.querySelector("#startLabel"),
  endLabel: document.querySelector("#endLabel"),
  sidebarProgress: document.querySelector("#sidebarProgress"),
  entryRows: document.querySelector("#entryRows"),
  entryCount: document.querySelector("#entryCount"),
  entryForm: document.querySelector("#entryForm"),
  formMessage: document.querySelector("#formMessage"),
  profileForm: document.querySelector("#profileForm"),
  profileMessage: document.querySelector("#profileMessage"),
  entryDate: document.querySelector("#entryDate"),
  entryWeight: document.querySelector("#entryWeight"),
  entryCalories: document.querySelector("#entryCalories"),
  entryGoal: document.querySelector("#entryGoal"),
  startWeight: document.querySelector("#startWeight"),
  targetWeight: document.querySelector("#targetWeight"),
  calorieGoal: document.querySelector("#calorieGoal")
};

const fmt = new Intl.NumberFormat("en-US");
const dateFmt = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric" });
const monthFmt = new Intl.DateTimeFormat("en-US", { month: "short", year: "numeric" });

async function api(path, options = {}) {
  const response = await fetch(path, {
    headers: { "Content-Type": "application/json" },
    ...options
  });
  const payload = await response.json();
  if (!response.ok) throw new Error(payload.error || "Request failed");
  return payload;
}

function todayLocal() {
  const date = new Date();
  date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
  return date.toISOString().slice(0, 10);
}

function parseDate(date) {
  return new Date(`${date}T00:00:00`);
}

function lastEntryWith(key) {
  return [...state.entries].reverse().find(entry => entry[key] !== null && entry[key] !== undefined);
}

function getRecentEntries(count) {
  return state.entries.slice(-count);
}

function currentWeekEntries() {
  const latest = parseDate(state.entries.at(-1)?.date || todayLocal());
  const day = latest.getDay() || 7;
  const monday = new Date(latest);
  monday.setDate(latest.getDate() - day + 1);
  return state.entries.filter(entry => parseDate(entry.date) >= monday);
}

function calculateTrend(entries) {
  const first = entries.find(entry => entry.weight);
  const last = [...entries].reverse().find(entry => entry.weight);
  if (!first || !last || first.date === last.date) return 0;
  return Number((last.weight - first.weight).toFixed(1));
}

function estimateCompletion(profile, latestWeight, trendEntries) {
  const remaining = latestWeight - profile.targetWeight;
  const weighted = trendEntries.filter(entry => entry.weight);
  if (remaining <= 0) return "Reached";
  if (weighted.length < 2) return "Collecting data";

  const first = weighted[0];
  const last = weighted.at(-1);
  const days = Math.max(1, (parseDate(last.date) - parseDate(first.date)) / 86400000);
  const rate = (first.weight - last.weight) / days;
  if (rate <= 0) return "Off trend";

  const result = new Date(parseDate(last.date));
  result.setDate(result.getDate() + Math.ceil(remaining / rate));
  return monthFmt.format(result);
}

function setBadgeByDelta(element, delta, unit) {
  element.className = "badge";
  if (delta >= 0) {
    element.classList.add("badge-teal");
    element.textContent = `${unit === "kg" ? "-" : "-"}${fmt.format(Number(delta.toFixed ? delta.toFixed(1) : delta))} ${unit} under goal`;
  } else {
    element.classList.add("badge-red");
    element.textContent = `+${fmt.format(Math.abs(delta))} ${unit} over goal`;
  }
}

function renderMetrics() {
  const profile = state.profile;
  const latestWeight = lastEntryWith("weight");
  const latestCalories = lastEntryWith("calories");
  const previousWeight = [...state.entries].reverse().find(entry => entry.weight && entry.date !== latestWeight?.date);
  const weekEntries = currentWeekEntries();
  const weekBalance = weekEntries.reduce((sum, entry) => sum + ((entry.calorieGoal || profile.calorieGoal) - (entry.calories || 0)), 0);

  const currentWeight = latestWeight?.weight || profile.startWeight;
  const lost = Math.max(0, profile.startWeight - currentWeight);
  const totalLoss = Math.max(0.1, profile.startWeight - profile.targetWeight);
  const remaining = Math.max(0, currentWeight - profile.targetWeight);
  const progress = Math.min(100, Math.max(0, Math.round((lost / totalLoss) * 100)));
  const calorieBalance = latestCalories ? (latestCalories.calorieGoal || profile.calorieGoal) - latestCalories.calories : 0;
  const weightChange = previousWeight ? latestWeight.weight - previousWeight.weight : 0;

  els.todayCalories.textContent = latestCalories ? fmt.format(latestCalories.calories) : "--";
  setBadgeByDelta(els.calorieDelta, calorieBalance, "kcal");
  els.todayWeight.textContent = currentWeight.toFixed(1);
  els.weightDelta.textContent = weightChange === 0 ? "No change" : `${weightChange < 0 ? "-" : "+"}${Math.abs(weightChange).toFixed(1)} kg`;
  els.weeklyDeficit.textContent = `${weekBalance >= 0 ? "-" : "+"}${fmt.format(Math.abs(weekBalance))}`;
  els.remainingWeight.textContent = remaining.toFixed(1);
  els.targetLabel.textContent = `Target: ${profile.targetWeight} kg`;
  els.rangeLabel.textContent = `Start: ${profile.startWeight} kg to target: ${profile.targetWeight} kg`;
  els.progressBadge.textContent = `${progress}% complete`;
  els.progressFill.style.width = `${progress}%`;
  els.sidebarProgress.textContent = `${progress}%`;
  els.lostWeight.textContent = `${lost.toFixed(1)} kg`;
  els.remainingStat.textContent = `${remaining.toFixed(1)} kg`;
  els.estimateLabel.textContent = estimateCompletion(profile, currentWeight, getRecentEntries(28));
  els.startLabel.textContent = `${profile.startWeight} kg`;
  els.endLabel.textContent = `${profile.targetWeight} kg`;
  els.statusBadge.className = `badge ${weekBalance >= 0 ? "badge-teal" : "badge-red"}`;
  els.statusBadge.textContent = weekBalance >= 0 ? "On track" : "Over target";

  const week = currentWeekEntries();
  if (week.length) {
    els.weekLabel.textContent = `Week of ${dateFmt.format(parseDate(week[0].date))} - ${dateFmt.format(parseDate(week.at(-1).date))}`;
  }
}

function chartData() {
  const entries = state.range === "daily" ? getRecentEntries(7) : getRecentEntries(28).filter((_, index) => index % 4 === 0 || index > getRecentEntries(28).length - 5);
  return entries.map(entry => ({
    label: dateFmt.format(parseDate(entry.date)),
    weight: entry.weight,
    calories: entry.calories,
    goal: entry.calorieGoal || state.profile.calorieGoal
  }));
}

function setupCanvas(canvas) {
  const ratio = window.devicePixelRatio || 1;
  const rect = canvas.getBoundingClientRect();
  canvas.width = Math.max(1, Math.floor(rect.width * ratio));
  canvas.height = Math.max(1, Math.floor(rect.height * ratio));
  const ctx = canvas.getContext("2d");
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  return { ctx, width: rect.width, height: rect.height };
}

function drawAxes(ctx, width, height, padding) {
  ctx.strokeStyle = "#252e40";
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let i = 0; i < 4; i += 1) {
    const y = padding.top + ((height - padding.top - padding.bottom) / 3) * i;
    ctx.moveTo(padding.left, y);
    ctx.lineTo(width - padding.right, y);
  }
  ctx.stroke();
}

function drawLabels(ctx, labels, width, height, padding) {
  ctx.fillStyle = "#7a86a6";
  ctx.font = "12px Consolas, monospace";
  ctx.textAlign = "center";
  const plotWidth = width - padding.left - padding.right;
  labels.forEach((label, index) => {
    const x = padding.left + (plotWidth / Math.max(1, labels.length - 1)) * index;
    ctx.fillText(label, x, height - 8);
  });
}

function drawLineChart() {
  const canvas = document.querySelector("#weightChart");
  const { ctx, width, height } = setupCanvas(canvas);
  const padding = { top: 14, right: 18, bottom: 34, left: 44 };
  const data = chartData().filter(item => item.weight);
  ctx.clearRect(0, 0, width, height);
  drawAxes(ctx, width, height, padding);
  if (!data.length) return;

  const values = data.map(item => item.weight);
  const min = Math.min(...values) - 0.4;
  const max = Math.max(...values) + 0.4;
  const plotWidth = width - padding.left - padding.right;
  const plotHeight = height - padding.top - padding.bottom;
  const points = data.map((item, index) => ({
    x: padding.left + (plotWidth / Math.max(1, data.length - 1)) * index,
    y: padding.top + ((max - item.weight) / (max - min || 1)) * plotHeight
  }));

  ctx.strokeStyle = "#00c9a7";
  ctx.lineWidth = 2;
  ctx.beginPath();
  points.forEach((point, index) => index ? ctx.lineTo(point.x, point.y) : ctx.moveTo(point.x, point.y));
  ctx.stroke();

  ctx.fillStyle = "#00c9a7";
  points.forEach(point => {
    ctx.beginPath();
    ctx.arc(point.x, point.y, 3.5, 0, Math.PI * 2);
    ctx.fill();
  });

  ctx.fillStyle = "#7a86a6";
  ctx.font = "12px Consolas, monospace";
  ctx.textAlign = "left";
  ctx.fillText(`${max.toFixed(1)}kg`, 4, padding.top + 4);
  ctx.fillText(`${min.toFixed(1)}kg`, 4, height - padding.bottom);
  drawLabels(ctx, data.map(item => item.label), width, height, padding);
}

function drawBarChart() {
  const canvas = document.querySelector("#calorieChart");
  const { ctx, width, height } = setupCanvas(canvas);
  const padding = { top: 14, right: 18, bottom: 34, left: 42 };
  const data = chartData().filter(item => item.calories);
  ctx.clearRect(0, 0, width, height);
  drawAxes(ctx, width, height, padding);
  if (!data.length) return;

  const max = Math.max(...data.map(item => Math.max(item.calories, item.goal))) + 250;
  const plotWidth = width - padding.left - padding.right;
  const plotHeight = height - padding.top - padding.bottom;
  const step = plotWidth / data.length;
  const barWidth = Math.max(16, Math.min(38, step * 0.55));

  data.forEach((item, index) => {
    const x = padding.left + step * index + (step - barWidth) / 2;
    const barHeight = (item.calories / max) * plotHeight;
    const y = padding.top + plotHeight - barHeight;
    ctx.fillStyle = item.calories <= item.goal ? "#00c9a7" : "#ff5c7a";
    ctx.beginPath();
    ctx.roundRect(x, y, barWidth, barHeight, 4);
    ctx.fill();
  });

  const goal = data.at(-1).goal;
  const goalY = padding.top + plotHeight - (goal / max) * plotHeight;
  ctx.strokeStyle = "#f5a623";
  ctx.setLineDash([4, 4]);
  ctx.beginPath();
  ctx.moveTo(padding.left, goalY);
  ctx.lineTo(width - padding.right, goalY);
  ctx.stroke();
  ctx.setLineDash([]);
  drawLabels(ctx, data.map(item => item.label), width, height, padding);
}

function weekBuckets() {
  const buckets = new Map();
  state.entries.forEach(entry => {
    const date = parseDate(entry.date);
    const day = date.getDay() || 7;
    const monday = new Date(date);
    monday.setDate(date.getDate() - day + 1);
    const key = monday.toISOString().slice(0, 10);
    const current = buckets.get(key) || { label: dateFmt.format(monday), balance: 0 };
    current.balance += (entry.calorieGoal || state.profile.calorieGoal) - (entry.calories || 0);
    buckets.set(key, current);
  });
  return [...buckets.values()].slice(-4);
}

function drawWeeklyChart() {
  const canvas = document.querySelector("#weeklyChart");
  const { ctx, width, height } = setupCanvas(canvas);
  const padding = { top: 14, right: 18, bottom: 34, left: 50 };
  const data = weekBuckets();
  ctx.clearRect(0, 0, width, height);
  drawAxes(ctx, width, height, padding);
  if (!data.length) return;

  const max = Math.max(...data.map(item => Math.abs(item.balance)), 1000) * 1.2;
  const plotWidth = width - padding.left - padding.right;
  const plotHeight = height - padding.top - padding.bottom;
  const zeroY = padding.top + plotHeight / 2;
  const step = plotWidth / data.length;
  const barWidth = Math.max(26, Math.min(54, step * 0.5));

  ctx.strokeStyle = "#3a4460";
  ctx.beginPath();
  ctx.moveTo(padding.left, zeroY);
  ctx.lineTo(width - padding.right, zeroY);
  ctx.stroke();

  data.forEach((item, index) => {
    const x = padding.left + step * index + (step - barWidth) / 2;
    const barHeight = (Math.abs(item.balance) / max) * (plotHeight / 2);
    const y = item.balance >= 0 ? zeroY - barHeight : zeroY;
    ctx.fillStyle = item.balance >= 0 ? "#00c9a7" : "#ff5c7a";
    ctx.beginPath();
    ctx.roundRect(x, y, barWidth, barHeight, 5);
    ctx.fill();
  });

  drawLabels(ctx, data.map(item => item.label), width, height, padding);
}

function renderTable() {
  els.entryCount.textContent = `${state.entries.length} entries`;
  els.entryRows.innerHTML = [...state.entries].reverse().map(entry => {
    const balance = (entry.calorieGoal || state.profile.calorieGoal) - (entry.calories || 0);
    return `
      <tr>
        <td>${entry.date}</td>
        <td>${entry.weight ? `${entry.weight.toFixed(1)} kg` : "--"}</td>
        <td>${entry.calories ? fmt.format(entry.calories) : "--"}</td>
        <td>${fmt.format(entry.calorieGoal || state.profile.calorieGoal)}</td>
        <td class="${balance >= 0 ? "text-teal" : ""}">${balance >= 0 ? "-" : "+"}${fmt.format(Math.abs(balance))}</td>
      </tr>
    `;
  }).join("");
}

function renderForms() {
  els.entryDate.value = todayLocal();
  els.entryGoal.value = state.profile.calorieGoal;
  els.startWeight.value = state.profile.startWeight;
  els.targetWeight.value = state.profile.targetWeight;
  els.calorieGoal.value = state.profile.calorieGoal;
}

function renderAll() {
  renderMetrics();
  renderTable();
  renderForms();
  drawLineChart();
  drawBarChart();
  drawWeeklyChart();
}

async function loadData() {
  const data = await api("/api/health");
  state.profile = data.profile;
  state.entries = data.entries;
  renderAll();
}

document.querySelectorAll(".nav-item").forEach(button => {
  button.addEventListener("click", () => {
    document.querySelectorAll(".nav-item").forEach(item => item.classList.remove("active"));
    button.classList.add("active");
    document.querySelectorAll(".view").forEach(view => view.classList.remove("view-active"));
    document.querySelector(`#${button.dataset.view}View`).classList.add("view-active");
    els.pageTitle.textContent = button.textContent.trim();
  });
});

document.querySelectorAll("[data-range]").forEach(button => {
  button.addEventListener("click", () => {
    document.querySelectorAll("[data-range]").forEach(item => item.classList.remove("active"));
    button.classList.add("active");
    state.range = button.dataset.range;
    drawLineChart();
    drawBarChart();
  });
});

els.entryForm.addEventListener("submit", async event => {
  event.preventDefault();
  els.formMessage.style.color = "#7a86a6";
  els.formMessage.textContent = "Saving...";
  try {
    const result = await api("/api/entries", {
      method: "POST",
      body: JSON.stringify({
        date: els.entryDate.value,
        weight: els.entryWeight.value,
        calories: els.entryCalories.value,
        calorieGoal: els.entryGoal.value
      })
    });
    state.profile = result.data.profile;
    state.entries = result.data.entries;
    els.entryWeight.value = "";
    els.entryCalories.value = "";
    els.formMessage.style.color = "#00c9a7";
    els.formMessage.textContent = "Entry saved.";
    renderAll();
  } catch (error) {
    els.formMessage.style.color = "#ff5c7a";
    els.formMessage.textContent = error.message;
  }
});

els.profileForm.addEventListener("submit", async event => {
  event.preventDefault();
  els.profileMessage.style.color = "#7a86a6";
  els.profileMessage.textContent = "Saving...";
  try {
    const data = await api("/api/profile", {
      method: "PUT",
      body: JSON.stringify({
        startWeight: els.startWeight.value,
        targetWeight: els.targetWeight.value,
        calorieGoal: els.calorieGoal.value
      })
    });
    state.profile = data.profile;
    state.entries = data.entries;
    els.profileMessage.style.color = "#00c9a7";
    els.profileMessage.textContent = "Settings saved.";
    renderAll();
  } catch (error) {
    els.profileMessage.style.color = "#ff5c7a";
    els.profileMessage.textContent = error.message;
  }
});

window.addEventListener("resize", () => {
  drawLineChart();
  drawBarChart();
  drawWeeklyChart();
});

loadData().catch(error => {
  els.weekLabel.textContent = error.message;
});
