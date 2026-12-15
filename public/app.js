const $ = id => document.getElementById(id);
let token = localStorage.getItem("bluedesk_token") || "";
let leadsCache = [];
let activeLead = null;

async function api(url, options = {}) {
  const headers = { "Content-Type": "application/json", ...(options.headers || {}) };
  if (token) headers.Authorization = `Bearer ${token}`;
  const response = await fetch(url, { ...options, headers });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.message || "Something went wrong.");
  return data;
}
function toast(message) {
  $("toast").textContent = message; $("toast").classList.add("show");
  setTimeout(() => $("toast").classList.remove("show"), 2600);
}
function showApp() { $("loginView").classList.add("hidden"); $("appView").classList.remove("hidden"); }
function showLogin() { $("appView").classList.add("hidden"); $("loginView").classList.remove("hidden"); }
function escapeHtml(value="") {
  return String(value).replace(/[&<>"']/g, c => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" }[c]));
}
function statusClass(s) { return s === "Converted" ? "green" : s === "Lost" ? "red" : s === "Qualified" ? "orange" : ""; }
function date(value) { return value ? new Date(value).toLocaleDateString() : "Not set"; }

$("loginForm").addEventListener("submit", async e => {
  e.preventDefault(); $("loginError").textContent = "";
  try {
    const result = await api("/api/auth/login", { method:"POST", body:JSON.stringify({ email:$("loginEmail").value, password:$("loginPassword").value }) });
    token = result.token; localStorage.setItem("bluedesk_token", token);
    $("adminName").textContent = result.admin.name; showApp(); await loadDashboard();
  } catch (err) { $("loginError").textContent = err.message; }
});
$("logoutBtn").addEventListener("click", () => { token=""; localStorage.removeItem("bluedesk_token"); showLogin(); });
document.querySelectorAll(".nav-link").forEach(btn => btn.addEventListener("click", () => navigate(btn.dataset.page)));
function navigate(page) {
  document.querySelectorAll(".nav-link").forEach(b => b.classList.toggle("active", b.dataset.page === page));
  $("dashboardPage").classList.toggle("hidden", page !== "dashboard");
  $("leadsPage").classList.toggle("hidden", page !== "leads");
  $("pageTitle").textContent = page === "dashboard" ? "Dashboard" : "All leads";
  if (page === "leads") loadLeads();
}
$("viewAllBtn").addEventListener("click", () => navigate("leads"));
$("addLeadTop").addEventListener("click", () => openLeadModal());
$("themeBtn").addEventListener("click", () => { document.body.classList.toggle("dark"); localStorage.setItem("bluedesk_dark", document.body.classList.contains("dark") ? "1" : "0"); });
if (localStorage.getItem("bluedesk_dark") === "1") document.body.classList.add("dark");

async function loadDashboard() {
  try {
    const data = await api("/api/dashboard");
    $("statTotal").textContent = data.stats.total;
    ["New","Contacted","Qualified","Converted"].forEach(s => $("stat"+s).textContent = data.stats[s]);
    $("statFollowups").textContent = data.pendingFollowUps;
    $("recentList").innerHTML = data.recent.length ? data.recent.map(l => `<div class="recent-row"><div class="recent-avatar">${escapeHtml(l.name.slice(0,1).toUpperCase())}</div><div class="recent-info"><b>${escapeHtml(l.name)}</b><small>${escapeHtml(l.company || l.email)} · ${date(l.createdAt)}</small></div><span class="pill ${statusClass(l.status)}">${escapeHtml(l.status)}</span></div>`).join("") : '<div class="empty">No leads yet. Add your first lead.</div>';
  } catch (err) { toast(err.message); }
}
async function loadLeads() {
  try {
    const params = new URLSearchParams({ search:$("searchInput").value, status:$("statusFilter").value, priority:$("priorityFilter").value });
    leadsCache = await api("/api/leads?" + params.toString());
    $("leadRows").innerHTML = leadsCache.map(l => `<tr>
      <td class="client-cell"><b>${escapeHtml(l.name)}</b><small>${escapeHtml(l.email)}${l.company ? " · "+escapeHtml(l.company) : ""}</small></td>
      <td>${escapeHtml(l.service || "—")}</td><td><span class="pill ${statusClass(l.status)}">${escapeHtml(l.status)}</span></td>
      <td>${escapeHtml(l.priority)}</td><td>${date(l.createdAt)}</td>
      <td><div class="actions"><button class="mini-btn" data-detail="${l._id}">View</button><button class="mini-btn" data-edit="${l._id}">Edit</button><button class="mini-btn danger" data-delete="${l._id}">Delete</button></div></td>
    </tr>`).join("");
    $("emptyState").classList.toggle("hidden", leadsCache.length !== 0);
  } catch (err) { toast(err.message); }
}
["searchInput","statusFilter","priorityFilter"].forEach(id => $(id).addEventListener(id === "searchInput" ? "input" : "change", loadLeads));

function openLeadModal(lead=null) {
  $("leadForm").reset(); $("leadId").value = lead?._id || "";
  $("modalTitle").textContent = lead ? "Edit lead" : "Add new lead";
  if (lead) {
    $("leadName").value=lead.name; $("leadCompany").value=lead.company||""; $("leadEmail").value=lead.email;
    $("leadPhone").value=lead.phone||""; $("leadService").value=lead.service||""; $("leadSource").value=lead.source||"Website";
    $("leadStatus").value=lead.status; $("leadPriority").value=lead.priority;
  }
  $("leadModal").classList.remove("hidden");
}
$("leadForm").addEventListener("submit", async e => {
  e.preventDefault();
  const id=$("leadId").value;
  const body={name:$("leadName").value.trim(),company:$("leadCompany").value.trim(),email:$("leadEmail").value.trim(),phone:$("leadPhone").value.trim(),service:$("leadService").value.trim(),source:$("leadSource").value,status:$("leadStatus").value,priority:$("leadPriority").value};
  try {
    await api(id?`/api/leads/${id}`:"/api/leads",{method:id?"PUT":"POST",body:JSON.stringify(body)});
    $("leadModal").classList.add("hidden"); toast(id?"Lead updated.":"Lead created."); await loadLeads(); await loadDashboard();
  } catch(err) { toast(err.message); }
});
$("leadRows").addEventListener("click", async e => {
  const edit=e.target.dataset.edit, del=e.target.dataset.delete, detail=e.target.dataset.detail;
  if (edit) openLeadModal(leadsCache.find(x=>x._id===edit));
  if (detail) openDetails(leadsCache.find(x=>x._id===detail));
  if (del && confirm("Delete this lead permanently?")) {
    try { await api(`/api/leads/${del}`,{method:"DELETE"}); toast("Lead deleted."); await loadLeads(); await loadDashboard(); } catch(err) { toast(err.message); }
  }
});
function openDetails(lead) {
  activeLead=lead; $("detailName").textContent=lead.name;
  renderDetails(); $("detailModal").classList.remove("hidden");
}
function renderDetails() {
  const l=activeLead;
  $("detailContent").innerHTML = `
    <div class="detail-meta"><span class="pill ${statusClass(l.status)}">${escapeHtml(l.status)}</span><span class="pill">Priority: ${escapeHtml(l.priority)}</span><span class="pill">${escapeHtml(l.source||"Website")}</span></div>
    <p class="muted" style="font-size:12px;line-height:1.8">${escapeHtml(l.email)} · ${escapeHtml(l.phone||"No phone")}<br>${escapeHtml(l.company||"No company")} · ${escapeHtml(l.service||"No service selected")}</p>
    <div class="detail-section"><h3>Update lead status</h3><div class="inline-form"><select id="detailStatus">${["New","Contacted","Qualified","Converted","Lost"].map(s=>`<option ${s===l.status?"selected":""}>${s}</option>`).join("")}</select><button id="saveStatus" class="primary">Update</button></div></div>
    <div class="detail-section"><h3>Notes</h3><div id="notesList">${(l.notes||[]).slice().reverse().map(n=>`<div class="note-item">${escapeHtml(n.text)}<small>${date(n.createdAt)}</small></div>`).join("") || '<p class="muted" style="font-size:11px">No notes yet.</p>'}</div><form id="noteForm" class="inline-form"><input id="noteText" placeholder="Add a note..." required><button class="primary">Add note</button></form></div>
    <div class="detail-section"><h3>Follow-ups</h3><div id="followList">${(l.followUps||[]).map(f=>`<div class="follow-item"><input type="checkbox" data-follow="${f._id}" ${f.completed?"checked":""}><span>${escapeHtml(f.text)}<small>${date(f.dueDate)}</small></span></div>`).join("") || '<p class="muted" style="font-size:11px">No follow-ups yet.</p>'}</div><form id="followForm" class="inline-form"><input id="followText" placeholder="Follow-up action..." required><input id="followDate" type="date" aria-label="Due date"><button class="primary">Add</button></form></div>`;
  $("saveStatus").addEventListener("click", async()=>{try{activeLead=await api(`/api/leads/${l._id}`,{method:"PUT",body:JSON.stringify({status:$("detailStatus").value})});renderDetails();await loadLeads();await loadDashboard();toast("Status updated.");}catch(e){toast(e.message);}});
  $("noteForm").addEventListener("submit", async e=>{e.preventDefault();try{activeLead=await api(`/api/leads/${l._id}/notes`,{method:"POST",body:JSON.stringify({text:$("noteText").value})});renderDetails();toast("Note added.");}catch(err){toast(err.message);}});
  $("followForm").addEventListener("submit", async e=>{e.preventDefault();try{activeLead=await api(`/api/leads/${l._id}/followups`,{method:"POST",body:JSON.stringify({text:$("followText").value,dueDate:$("followDate").value||null})});renderDetails();await loadDashboard();toast("Follow-up added.");}catch(err){toast(err.message);}});
  $("followList").addEventListener("change", async e=>{const id=e.target.dataset.follow;if(!id)return;try{activeLead=await api(`/api/leads/${l._id}/followups/${id}`,{method:"PATCH",body:JSON.stringify({completed:e.target.checked})});renderDetails();await loadDashboard();}catch(err){toast(err.message);}});
}
document.querySelectorAll("[data-close]").forEach(b=>b.addEventListener("click",()=>$(b.dataset.close).classList.add("hidden")));
document.querySelectorAll(".modal").forEach(m=>m.addEventListener("click",e=>{if(e.target===m)m.classList.add("hidden");}));

async function boot() {
  if (!token) return showLogin();
  try { const data=await api("/api/auth/me"); $("adminName").textContent=data.admin.name; showApp(); await loadDashboard(); }
  catch { token=""; localStorage.removeItem("bluedesk_token"); showLogin(); }
}
boot();
