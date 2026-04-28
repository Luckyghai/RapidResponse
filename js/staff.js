// ============================================================
//  STAFF COMMAND CENTER — Logic
// ============================================================

let allIncidents     = {};
let currentFilter    = 'all';
let selectedKey      = null;
let elapsedInterval  = null;
let lastIncidentCount = 0;

// ─── Init ────────────────────────────────────────────────────
window.addEventListener('DOMContentLoaded', () => {
  DB.on('incidents', onIncidentsUpdate);
});

// ─── Live Incidents Update ────────────────────────────────────
function onIncidentsUpdate(data) {
  const prev = Object.keys(allIncidents).length;
  allIncidents = data || {};
  const curr  = Object.keys(allIncidents).length;

  // Alert on new incident
  if (curr > prev && prev !== 0) {
    SoundAlert.playAlert('beep');
    Toast.show('warning', '🚨 New Incident!', 'A new emergency has been reported. Check the dashboard.');
  }

  updateStats();
  renderIncidentList();

  // Refresh selected detail if open
  if (selectedKey && allIncidents[selectedKey]) {
    showDetail(selectedKey);
  }
}

// ─── Stats ───────────────────────────────────────────────────
function updateStats() {
  const incidents = Object.values(allIncidents);
  const newCount      = incidents.filter(i => i.status === 'new').length;
  const activeCount   = incidents.filter(i => i.status === 'active').length;
  const resolvedCount = incidents.filter(i => i.status === 'resolved').length;

  document.getElementById('stat-new').textContent     = newCount;
  document.getElementById('stat-active').textContent  = activeCount;
  document.getElementById('stat-resolved').textContent = resolvedCount;

  const newBadge = document.getElementById('new-count');
  newBadge.textContent = `${newCount} New`;
  newBadge.style.display = newCount > 0 ? 'inline-flex' : 'none';
}

// ─── Render Incident List ─────────────────────────────────────
function renderIncidentList() {
  const container = document.getElementById('incident-list');
  let incidents = Object.entries(allIncidents);

  // Apply filter
  if (currentFilter === 'new')      incidents = incidents.filter(([,i]) => i.status === 'new');
  else if (currentFilter === 'active') incidents = incidents.filter(([,i]) => i.status === 'active');
  else if (['fire','medical','security','other'].includes(currentFilter))
    incidents = incidents.filter(([,i]) => i.type === currentFilter);

  // Sort by timestamp desc
  incidents.sort(([,a],[,b]) => (b.timestamp || 0) - (a.timestamp || 0));

  if (incidents.length === 0) {
    container.innerHTML = `<div class="empty-state"><div class="empty-icon">${currentFilter === 'all' ? '📡' : '🔍'}</div><div>${currentFilter === 'all' ? 'No incidents yet' : 'No matching incidents'}</div></div>`;
    return;
  }

  container.innerHTML = '';
  incidents.forEach(([key, incident]) => {
    const card = buildIncidentCard(key, incident);
    container.appendChild(card);
  });
}

function buildIncidentCard(key, incident) {
  const div = document.createElement('div');
  div.className = `incident-card type-${incident.type} ${incident.status === 'new' ? 'priority-critical' : ''} ${selectedKey === key ? 'card-selected' : ''}`;
  div.style.cursor = 'pointer';
  if (selectedKey === key) {
    div.style.background = 'rgba(255,255,255,0.1)';
    div.style.borderColor = 'rgba(255,255,255,0.25)';
  }

  const statusBadge = incident.status === 'new'      ? '<span class="badge badge-new">New</span>'
                    : incident.status === 'active'    ? '<span class="badge badge-active">Active</span>'
                    : '<span class="badge badge-resolved">Resolved</span>';

  div.innerHTML = `
    <div class="incident-icon ${incident.type}">${Utils.incidentIcon(incident.type)}</div>
    <div class="incident-meta">
      <div class="incident-title">${Utils.incidentLabel(incident.type)}</div>
      <div class="incident-sub">Room ${incident.room || '?'} · ${incident.guestName || 'Guest'}</div>
      <div class="incident-time">${Utils.timeAgo(incident.timestamp)}</div>
    </div>
    <div class="incident-actions">${statusBadge}</div>
  `;
  div.onclick = () => showDetail(key);
  return div;
}

// ─── Show Incident Detail ─────────────────────────────────────
async function showDetail(key) {
  selectedKey = key;
  const incident = allIncidents[key];
  if (!incident) return;

  // Rebuild list to highlight selected
  renderIncidentList();

  // Show detail content
  document.getElementById('empty-detail').style.display = 'none';
  const content = document.getElementById('detail-content');
  content.style.display = 'flex';
  content.style.flexDirection = 'column';

  // Fill header
  document.getElementById('d-type-icon').textContent = Utils.incidentIcon(incident.type);
  document.getElementById('d-title').textContent     = Utils.incidentLabel(incident.type);
  document.getElementById('d-id').textContent        = incident.incidentId || key;
  document.getElementById('d-room').textContent      = 'Room ' + (incident.room || 'N/A');
  document.getElementById('d-floor').textContent     = 'Floor ' + (incident.floor || 'N/A');
  document.getElementById('d-time').textContent      = Utils.formatTime(incident.timestamp);
  document.getElementById('d-guest').textContent     = incident.guestName || 'Anonymous';
  document.getElementById('d-desc').textContent      = incident.description || 'No description provided';

  // Status badge
  const sb = document.getElementById('d-status-badge');
  sb.className = `badge badge-${incident.status === 'new' ? 'new' : incident.status === 'active' ? 'active' : 'resolved'}`;
  sb.textContent = incident.status === 'new' ? 'NEW' : incident.status === 'active' ? 'ACTIVE' : 'RESOLVED';

  // GPS
  const gpsEl = document.getElementById('d-gps');
  if (incident.location) {
    gpsEl.textContent = `📍 ${incident.location.lat.toFixed(4)}, ${incident.location.lng.toFixed(4)}`;
  } else {
    gpsEl.textContent = '📍 Location not available';
  }

  // Elapsed timer
  clearInterval(elapsedInterval);
  updateElapsed(incident.timestamp);
  elapsedInterval = setInterval(() => updateElapsed(incident.timestamp), 30000);

  // Assigned to
  const assignEl = document.getElementById('d-assigned-to');
  assignEl.textContent = incident.assignedTo ? `✅ Assigned to: ${incident.assignedTo}` : '';
  if (incident.assignedTo) document.getElementById('assignee-select').value = incident.assignedTo;

  // Buttons
  const btnAck = document.getElementById('btn-acknowledge');
  const btnRes = document.getElementById('btn-resolve');
  if (incident.status === 'new') {
    btnAck.style.display = 'inline-flex'; btnRes.style.display = 'none';
  } else if (incident.status === 'active') {
    btnAck.style.display = 'none'; btnRes.style.display = 'inline-flex';
  } else {
    btnAck.style.display = 'none'; btnRes.style.display = 'none';
  }

  // Activity log
  renderActivityLog(incident);

  // AI Brief
  const briefEl = document.getElementById('d-ai-brief');
  const spinner = document.getElementById('ai-spinner');
  if (incident.aiBrief) {
    briefEl.textContent = incident.aiBrief;
    spinner.style.display = 'none';
  } else {
    briefEl.textContent = 'Generating incident brief...';
    spinner.style.display = 'block';
    const brief = await AI.generateIncidentBrief(incident);
    briefEl.innerHTML = brief.replace(/\n/g, '<br>');
    spinner.style.display = 'none';
    // Cache brief in DB
    DB.update(`incidents/${key}`, { aiBrief: brief });
  }
}

function updateElapsed(ts) {
  if (!ts) return;
  const secs = Math.floor((Date.now() - ts) / 1000);
  const txt  = secs < 60 ? `${secs}s elapsed` : `${Math.floor(secs/60)}m ${secs%60}s elapsed`;
  const el   = document.getElementById('d-elapsed');
  if (el) {
    el.textContent = txt;
    el.style.color = secs > 300 ? 'var(--red)' : secs > 120 ? 'var(--orange)' : 'var(--text-muted)';
  }
}

function renderActivityLog(incident) {
  const log = document.getElementById('d-activity-log');
  const entries = [];
  entries.push({ time: incident.timestamp, text: `🆘 Guest ${incident.guestName || 'Anonymous'} triggered SOS` });
  if (incident.acknowledgedAt) entries.push({ time: incident.acknowledgedAt, text: `✅ Acknowledged by ${incident.acknowledgedBy || 'Staff'}` });
  if (incident.assignedTo)     entries.push({ time: incident.assignedAt || incident.timestamp +1000, text: `👷 Assigned to ${incident.assignedTo}` });
  if (incident.resolvedAt)     entries.push({ time: incident.resolvedAt, text: `✔️ Incident resolved` });

  entries.sort((a,b) => a.time - b.time);
  log.innerHTML = entries.map(e => `
    <div class="flex gap-8 items-center">
      <div style="font-size:12px;color:var(--text-muted);white-space:nowrap">${Utils.formatTime(e.time)}</div>
      <div style="font-size:13px">${e.text}</div>
    </div>
  `).join('') || '<div class="text-sm" style="color:var(--text-muted)">No activity yet.</div>';
}

// ─── Actions ─────────────────────────────────────────────────
async function acknowledgeIncident() {
  if (!selectedKey) return;
  await DB.update(`incidents/${selectedKey}`, {
    status: 'active',
    acknowledgedBy: 'Staff on Duty',
    acknowledgedAt: Date.now()
  });
  Toast.show('success', 'Acknowledged', 'You are now responding to this incident.');
  showDetail(selectedKey);
}

async function resolveIncident() {
  if (!selectedKey) return;
  if (!confirm('Mark this incident as fully resolved?')) return;
  await DB.update(`incidents/${selectedKey}`, {
    status: 'resolved',
    resolvedAt: Date.now()
  });
  Toast.show('success', 'Incident Resolved', 'The incident has been closed. Great work!');
  showDetail(selectedKey);
}

async function assignResponder() {
  if (!selectedKey) return;
  const select  = document.getElementById('assignee-select');
  const assignee = select.value;
  if (!assignee) { Toast.show('warning', 'Select a team member', 'Choose who to assign from the dropdown.'); return; }
  await DB.update(`incidents/${selectedKey}`, {
    assignedTo: assignee,
    assignedAt: Date.now()
  });
  Toast.show('success', 'Assigned', `${assignee} has been assigned to this incident.`);
  document.getElementById('d-assigned-to').textContent = `✅ Assigned to: ${assignee}`;
  renderActivityLog({ ...allIncidents[selectedKey], assignedTo: assignee });
}

async function escalateIncident() {
  if (!selectedKey) return;
  await DB.update(`incidents/${selectedKey}`, { escalated: true, escalatedAt: Date.now() });
  Toast.show('warning', 'Escalated to Manager', 'The manager has been notified of this critical incident.');
  DB.update(`escalations/${selectedKey}`, { ...allIncidents[selectedKey], escalatedAt: Date.now() });
}

// ─── Filter ───────────────────────────────────────────────────
function setFilter(filter, el) {
  currentFilter = filter;
  document.querySelectorAll('.filter-tab').forEach(t => t.classList.remove('active'));
  el.classList.add('active');
  renderIncidentList();
}

// ─── Simulate (Demo) ──────────────────────────────────────────
function simulateIncident() {
  const types  = ['fire', 'medical', 'security', 'other'];
  const names  = ['Alice Kumar', 'Bob Singh', 'Carol Patel', 'David Lee', 'Emma Shah'];
  const rooms  = ['101', '204', '312', '401', '518', '630'];
  const descs  = [
    'Smoke visible in corridor near stairwell',
    'Guest unresponsive, not breathing normally',
    'Suspicious individual in hallway',
    'Water leak flooding the bathroom',
    'Strong burning smell from kitchen area',
    'Guest reports intruder at door'
  ];

  const type = types[Math.floor(Math.random() * types.length)];
  const room = rooms[Math.floor(Math.random() * rooms.length)];
  const incident = {
    type, room,
    floor: room[0],
    guestName: names[Math.floor(Math.random() * names.length)],
    description: descs[Math.floor(Math.random() * descs.length)],
    status: 'new',
    timestamp: Date.now(),
    incidentId: Utils.generateId(),
    location: null
  };

  DB.push('incidents', incident);
  SoundAlert.playAlert('sos');
  Toast.show('warning', '🚨 Simulated Incident', `${Utils.incidentLabel(type)} — Room ${room}`);
}
