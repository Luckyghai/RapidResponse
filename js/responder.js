// ============================================================
//  RESPONDER BRIEFING — Logic
// ============================================================

let allIncidents   = {};
let selectedKey    = null;
let checklistItems = [];

// ─── Checklists per type ──────────────────────────────────────
const CHECKLISTS = {
  fire: [
    'Confirm fire location and extent with hotel staff',
    'Don protective gear and breathing apparatus',
    'Identify all guests on the affected floor',
    'Locate and use nearest fire extinguisher',
    'Ensure evacuation routes are clear',
    'Coordinate with fire department on arrival',
    'Check for trapped persons room by room',
    'Prevent re-entry until all-clear is given'
  ],
  medical: [
    'Gather patient history from staff en route',
    'Locate AED on designated floor',
    'Assess patient airway, breathing, circulation',
    'Stabilize patient — do not move if spinal injury suspected',
    'Set up IV access if trained and equipped',
    'Document vitals every 2 minutes',
    'Coordinate ambulance access route with front desk',
    'Prepare patient for transfer to hospital'
  ],
  security: [
    'Get suspect/threat description from staff',
    'Secure perimeter — restrict access to affected area',
    'Evacuate guests from immediate area',
    'Locate all CCTV coverage for the zone',
    'Do NOT engage armed threat — wait for police',
    'Account for all staff in the affected zone',
    'Maintain communication channel with manager',
    'Document all observations for police report'
  ],
  other: [
    'Assess situation and gather full incident details',
    'Identify immediate risk to guests and staff',
    'Coordinate with relevant hotel department',
    'Implement appropriate safety protocols',
    'Document all actions taken with timestamps',
    'Notify manager of developing situation',
    'Ensure emergency services are on standby',
    'Provide regular status updates to command'
  ]
};

const SAFETY_INFO = {
  fire:     { exit: 'Stairwell B — East Wing', aed: 'Corridor C, Floor 2', extinguisher: 'Outside Room 305' },
  medical:  { exit: 'Main Elevator (service)', aed: 'Lobby First Aid Station', extinguisher: 'N/A' },
  security: { exit: 'Staff Exit — Service Corridor', aed: 'Reception Desk', extinguisher: 'N/A' },
  other:    { exit: 'Nearest marked exit', aed: 'Lobby', extinguisher: 'Nearest hallway mount' }
};

// ─── Init ────────────────────────────────────────────────────
window.addEventListener('DOMContentLoaded', () => {
  DB.on('incidents', onIncidentsUpdate);
});

function onIncidentsUpdate(data) {
  allIncidents = data || {};
  renderPicker();
  if (selectedKey && allIncidents[selectedKey]) {
    updateLiveStatus(allIncidents[selectedKey]);
  }
}

// ─── Incident Picker ─────────────────────────────────────────
function renderPicker() {
  const picker   = document.getElementById('incident-picker');
  const active   = Object.entries(allIncidents)
    .filter(([,i]) => i.status !== 'resolved')
    .sort(([,a],[,b]) => (b.timestamp||0) - (a.timestamp||0));

  if (active.length === 0) {
    picker.innerHTML = `<div class="empty-state"><div class="empty-icon">✅</div><div>No active incidents — all clear!</div></div>`;
    return;
  }

  picker.innerHTML = '';
  active.forEach(([key, inc]) => {
    const card = document.createElement('div');
    card.className = 'picker-card';
    card.innerHTML = `
      <div class="incident-icon ${inc.type}" style="width:48px;height:48px;border-radius:12px;display:flex;align-items:center;justify-content:center;font-size:24px;flex-shrink:0;background:rgba(255,59,85,0.12)">${Utils.incidentIcon(inc.type)}</div>
      <div class="flex-1">
        <div class="font-bold">${Utils.incidentLabel(inc.type)}</div>
        <div class="text-sm" style="color:var(--text-secondary)">Room ${inc.room} · Floor ${inc.floor} · ${inc.guestName || 'Guest'}</div>
        <div class="text-xs" style="color:var(--text-muted);margin-top:2px">${Utils.timeAgo(inc.timestamp)} · ${inc.description ? inc.description.slice(0,60)+'...' : 'No description'}</div>
      </div>
      <div>
        ${inc.status === 'new' ? '<span class="badge badge-new">New</span>' : '<span class="badge badge-active">Active</span>'}
      </div>
    `;
    card.onclick = () => loadBriefing(key);
    picker.appendChild(card);
  });
}

// ─── Load Briefing ────────────────────────────────────────────
async function loadBriefing(key) {
  selectedKey = key;
  const incident = allIncidents[key];
  if (!incident) return;

  // Show incident display
  document.getElementById('no-incident').style.display    = 'none';
  document.getElementById('incident-display').style.display = 'block';
  window.scrollTo({ top: 0, behavior: 'smooth' });

  // Banner
  document.getElementById('banner-icon').textContent  = Utils.incidentIcon(incident.type);
  document.getElementById('banner-type').textContent  = Utils.incidentLabel(incident.type);
  document.getElementById('banner-sub').textContent   = `Room ${incident.room} · ${incident.guestName || 'Guest'} · Reported ${Utils.timeAgo(incident.timestamp)}`;
  document.getElementById('banner-room').textContent  = 'Room ' + incident.room;

  // Severity
  const sev     = incident.type === 'fire' || (incident.status === 'new' && Date.now() - incident.timestamp > 60000) ? 'high' : 'med';
  const sevBadge = document.getElementById('brief-severity');
  sevBadge.textContent = sev.toUpperCase();
  sevBadge.className   = `severity-badge severity-${sev}`;

  // Brief header
  document.getElementById('brief-icon').textContent  = Utils.incidentIcon(incident.type);
  document.getElementById('brief-title').textContent = Utils.incidentLabel(incident.type);
  document.getElementById('brief-id').textContent    = incident.incidentId || key;
  document.getElementById('brief-time').textContent  = Utils.formatTime(incident.timestamp);
  document.getElementById('brief-guest').textContent = incident.guestName || 'Anonymous';

  // Floor map
  renderFloorMap(incident);

  // Safety info
  const safety = SAFETY_INFO[incident.type] || SAFETY_INFO.other;
  document.getElementById('exit-info').textContent         = safety.exit;
  document.getElementById('aed-info').textContent          = safety.aed;
  document.getElementById('extinguisher-info').textContent = safety.extinguisher;

  // Checklist
  renderChecklist(incident.type);

  // AI Brief
  const briefEl = document.getElementById('ai-brief-text');
  if (incident.aiBrief) {
    briefEl.innerHTML = incident.aiBrief.replace(/\n/g, '<br>');
  } else {
    briefEl.innerHTML = '<div class="flex items-center gap-8"><div class="spinner"></div> Generating AI briefing with Gemini...</div>';
    const brief = await AI.generateIncidentBrief(incident);
    briefEl.innerHTML = brief.replace(/\n/g, '<br>');
    DB.update(`incidents/${key}`, { aiBrief: brief });
  }

  // Live updates
  updateLiveStatus(incident);

  // Listen to this specific incident for updates
  DB.on(`incidents/${key}`, (inc) => {
    if (inc) updateLiveStatus(inc);
  });
}

// ─── Floor Map ────────────────────────────────────────────────
function renderFloorMap(incident) {
  const grid   = document.getElementById('floor-grid');
  const floor  = incident.floor || '3';
  const room   = parseInt(incident.room) || 304;
  const prefix = Math.floor(room / 100) * 100;

  document.getElementById('map-floor').textContent = floor;
  document.getElementById('map-zone').textContent  = `Zone ${String.fromCharCode(64 + (parseInt(floor) || 1))}`;

  const rooms = [];
  for (let i = prefix + 1; i <= prefix + 12; i++) rooms.push(i);

  grid.innerHTML = rooms.map(r => {
    const isIncident = r === room;
    const isNearby   = Math.abs(r - room) <= 2 && !isIncident;
    const cls = isIncident ? 'floor-room incident-room' : isNearby ? 'floor-room nearby' : 'floor-room';
    return `<div class="${cls}" title="${isIncident ? '🚨 INCIDENT HERE' : 'Room '+r}">${r}${isIncident ? ' 🚨' : ''}</div>`;
  }).join('');
}

// ─── Checklist ───────────────────────────────────────────────
function renderChecklist(type) {
  checklistItems = CHECKLISTS[type] || CHECKLISTS.other;
  const container = document.getElementById('response-checklist');
  const done      = new Set();

  const render = () => {
    container.innerHTML = checklistItems.map((item, i) => `
      <div class="check-item ${done.has(i) ? 'done' : ''}" onclick="toggleCheck(${i})" id="check-${i}">
        <div class="check-box">${done.has(i) ? '✓' : ''}</div>
        <span class="check-label">${item}</span>
      </div>
    `).join('');
    document.getElementById('check-progress').textContent = `${done.size} / ${checklistItems.length} completed`;
  };

  window.toggleCheck = (i) => {
    if (done.has(i)) done.delete(i);
    else             done.add(i);
    render();
    if (done.size === checklistItems.length) {
      Toast.show('success', '✅ Checklist Complete!', 'All response steps have been completed.');
    }
  };

  render();
}

// ─── Live Status ──────────────────────────────────────────────
function updateLiveStatus(incident) {
  const el = document.getElementById('live-updates');
  const updates = [];

  updates.push({ icon: '🆘', text: `SOS received from Room ${incident.room}`, time: incident.timestamp });
  if (incident.acknowledgedAt) updates.push({ icon: '✅', text: `Acknowledged by ${incident.acknowledgedBy || 'Staff'}`, time: incident.acknowledgedAt });
  if (incident.assignedTo)     updates.push({ icon: '👷', text: `Assigned to ${incident.assignedTo}`, time: incident.assignedAt || incident.timestamp + 5000 });
  if (incident.arrivedAt)      updates.push({ icon: '📍', text: 'Responder arrived on scene', time: incident.arrivedAt });
  if (incident.resolvedAt)     updates.push({ icon: '✔️', text: 'Incident resolved and closed', time: incident.resolvedAt });

  updates.sort((a,b) => a.time - b.time);

  el.innerHTML = updates.map(u => `
    <div class="flex items-center gap-8 mb-8">
      <span style="font-size:16px">${u.icon}</span>
      <span class="flex-1 text-sm">${u.text}</span>
      <span class="text-xs" style="color:var(--text-muted)">${Utils.formatTime(u.time)}</span>
    </div>
  `).join('') || '<div class="text-sm" style="color:var(--text-muted)">No updates yet</div>';
}

// ─── Actions ─────────────────────────────────────────────────
async function markArrived() {
  if (!selectedKey) return;
  await DB.update(`incidents/${selectedKey}`, { arrivedAt: Date.now(), responderStatus: 'on_scene' });
  document.getElementById('btn-arrived').textContent = '✅ On Scene';
  document.getElementById('btn-arrived').disabled    = true;
  document.getElementById('responder-status').textContent = 'On Scene';
  document.getElementById('responder-status').className   = 'badge badge-resolved';
  Toast.show('success', 'Arrival Logged', 'You are marked as on scene. Staff and manager have been notified.');
}

async function markResolved() {
  if (!selectedKey) return;
  if (!confirm('Confirm: Has this incident been fully handled and the situation is safe?')) return;
  await DB.update(`incidents/${selectedKey}`, { status: 'resolved', resolvedAt: Date.now(), resolvedBy: 'Responder' });
  Toast.show('success', '✔ Incident Closed', 'The incident has been marked as resolved. Great work!');
  setTimeout(() => backToPicker(), 2000);
}

function backToPicker() {
  selectedKey = null;
  document.getElementById('no-incident').style.display      = 'block';
  document.getElementById('incident-display').style.display = 'none';
  window.scrollTo({ top: 0, behavior: 'smooth' });
}
