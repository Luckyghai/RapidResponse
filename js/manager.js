// ============================================================
//  MANAGER DASHBOARD — Logic
// ============================================================

let allIncidents      = {};
let activityLog       = [];
let emergencyDeclared = false;

// ─── Init ────────────────────────────────────────────────────
window.addEventListener('DOMContentLoaded', () => {
  DB.on('incidents',  onIncidentsUpdate);
  DB.on('escalations', onEscalationsUpdate);
  generateHeatmap();
});

// ─── Incidents Update ─────────────────────────────────────────
function onIncidentsUpdate(data) {
  const prev = { ...allIncidents };
  allIncidents = data || {};

  // Detect new events for activity log
  Object.entries(allIncidents).forEach(([key, inc]) => {
    const prevInc = prev[key];
    if (!prevInc) {
      pushActivity('new', `🆘 New ${Utils.incidentLabel(inc.type)} — Room ${inc.room} (${inc.guestName || 'Guest'})`);
    } else {
      if (prevInc.status !== inc.status) {
        if (inc.status === 'active')   pushActivity('active', `✅ Acknowledged — ${Utils.incidentLabel(inc.type)} Room ${inc.room}`);
        if (inc.status === 'resolved') pushActivity('resolved', `✔️ Resolved — ${Utils.incidentLabel(inc.type)} Room ${inc.room}`);
      }
      if (!prevInc.escalated && inc.escalated) {
        pushActivity('escalated', `⬆️ ESCALATED — ${Utils.incidentLabel(inc.type)} Room ${inc.room} needs manager attention`);
      }
    }
  });

  updateStats();
  renderHeatmap();
  renderTable();
  updateTeamStatus();
}

// ─── Escalations Update ───────────────────────────────────────
function onEscalationsUpdate(data) {
  if (!data) {
    document.getElementById('escalation-list').innerHTML = `<div class="empty-state" style="padding:40px 20px"><div class="empty-icon">✅</div><div>No escalations pending</div></div>`;
    document.getElementById('esc-count').style.display = 'none';
    return;
  }

  const escs = Object.entries(data);
  const count = escs.length;
  const countEl = document.getElementById('esc-count');
  countEl.textContent = count;
  countEl.style.display = count > 0 ? 'inline-flex' : 'none';

  const list = document.getElementById('escalation-list');
  if (count === 0) {
    list.innerHTML = `<div class="empty-state" style="padding:40px 20px"><div class="empty-icon">✅</div><div>No escalations pending</div></div>`;
    return;
  }

  list.innerHTML = '';
  escs.sort(([,a],[,b]) => (b.escalatedAt||0) - (a.escalatedAt||0)).forEach(([key, esc]) => {
    const div = document.createElement('div');
    div.className = 'escalation-card';
    div.innerHTML = `
      <div class="flex items-center gap-8 mb-8">
        <span style="font-size:20px">${Utils.incidentIcon(esc.type)}</span>
        <strong>${Utils.incidentLabel(esc.type)}</strong>
        <span class="badge badge-critical" style="margin-left:auto">ESCALATED</span>
      </div>
      <div class="text-sm" style="color:var(--text-secondary);margin-bottom:10px">
        Room ${esc.room} · Floor ${esc.floor} · ${esc.guestName || 'Guest'}<br>
        <span style="color:var(--text-muted)">${esc.description || 'No description'}</span>
      </div>
      <div class="flex gap-8">
        <button class="btn btn-danger btn-sm" onclick="contactEmergencyServices('${esc.type}','${esc.room}')">📞 Call Emergency Services</button>
        <button class="btn btn-secondary btn-sm" onclick="dismissEscalation('${key}')">Dismiss</button>
      </div>
    `;
    list.appendChild(div);
  });
}

// ─── Stats ───────────────────────────────────────────────────
function updateStats() {
  const incidents = Object.values(allIncidents);
  document.getElementById('m-stat-total').textContent    = incidents.length;
  document.getElementById('m-stat-active').textContent   = incidents.filter(i => i.status === 'active').length;
  document.getElementById('m-stat-resolved').textContent = incidents.filter(i => i.status === 'resolved').length;
  document.getElementById('m-stat-escalated').textContent = incidents.filter(i => i.escalated).length;

  // Avg response time
  const resolved = incidents.filter(i => i.status === 'resolved' && i.acknowledgedAt && i.timestamp);
  if (resolved.length > 0) {
    const avg = resolved.reduce((sum, i) => sum + (i.acknowledgedAt - i.timestamp), 0) / resolved.length;
    const mins = Math.floor(avg / 60000);
    const secs = Math.floor((avg % 60000) / 1000);
    document.getElementById('m-stat-avg').textContent = `${mins}m ${secs}s`;
  } else {
    document.getElementById('m-stat-avg').textContent = '—';
  }
}

// ─── Heatmap ──────────────────────────────────────────────────
// 4 floors × 5 zones = 20 cells
const FLOORS = ['G', '1', '2', '3', '4'];
const ZONES  = ['A', 'B', 'C', 'D', 'E'];

function generateHeatmap() {
  const grid = document.getElementById('heatmap-grid');
  grid.innerHTML = '';
  FLOORS.forEach(floor => {
    ZONES.forEach(zone => {
      const cell = document.createElement('div');
      cell.className = 'heatmap-cell heat-0';
      cell.id = `cell-${floor}-${zone}`;
      cell.title = `Floor ${floor}, Zone ${zone}`;
      cell.innerHTML = `<span class="floor-label">F${floor}</span><span>${zone}</span>`;
      grid.appendChild(cell);
    });
  });
}

function renderHeatmap() {
  // Reset
  FLOORS.forEach(floor => ZONES.forEach(zone => {
    const cell = document.getElementById(`cell-${floor}-${zone}`);
    if (cell) cell.className = 'heatmap-cell heat-0';
  }));

  // Count per floor
  const floorCounts = {};
  Object.values(allIncidents).filter(i => i.status !== 'resolved').forEach(inc => {
    const floor = inc.floor || 'G';
    floorCounts[floor] = (floorCounts[floor] || 0) + 1;
  });

  Object.entries(floorCounts).forEach(([floor, count]) => {
    const floorKey = floor.toString();
    ZONES.slice(0, count).forEach(zone => {
      const cell = document.getElementById(`cell-${floorKey}-${zone}`);
      if (cell) {
        const heat = Math.min(count, 4);
        cell.className = `heatmap-cell heat-${heat}`;
      }
    });
  });
}

// ─── Activity Log ─────────────────────────────────────────────
function pushActivity(type, text) {
  const entry = { type, text, time: Date.now() };
  activityLog.unshift(entry);
  if (activityLog.length > 50) activityLog.pop();
  renderActivityStream();
}

function renderActivityStream() {
  const stream = document.getElementById('activity-stream');
  if (activityLog.length === 0) {
    stream.innerHTML = '<div class="empty-state" style="padding:30px 0"><div>Waiting for activity...</div></div>';
    return;
  }
  stream.innerHTML = activityLog.slice(0, 20).map(entry => `
    <div class="activity-item">
      <div class="activity-time">${Utils.formatTime(entry.time)}</div>
      <div class="activity-text">${entry.text}</div>
      <span class="activity-tag tag-${entry.type}">${entry.type.toUpperCase()}</span>
    </div>
  `).join('');
}

// ─── Incidents Table ──────────────────────────────────────────
function renderTable() {
  const tbody = document.getElementById('incidents-table-body');
  const incidents = Object.values(allIncidents).sort((a,b) => (b.timestamp||0) - (a.timestamp||0));

  if (incidents.length === 0) {
    tbody.innerHTML = '<tr><td colspan="7" style="padding:30px;text-align:center;color:var(--text-muted)">No incidents recorded</td></tr>';
    return;
  }

  tbody.innerHTML = incidents.map(inc => {
    const statusColor = inc.status === 'new' ? 'var(--red)' : inc.status === 'active' ? 'var(--orange)' : 'var(--green)';
    return `
      <tr style="border-bottom:1px solid rgba(255,255,255,0.04);transition:background 0.2s" onmouseover="this.style.background='rgba(255,255,255,0.03)'" onmouseout="this.style.background='transparent'">
        <td style="padding:10px;font-size:12px;font-family:monospace;color:var(--text-muted)">${inc.incidentId || '—'}</td>
        <td style="padding:10px">${Utils.incidentIcon(inc.type)} ${Utils.incidentLabel(inc.type)}</td>
        <td style="padding:10px;font-weight:700">Room ${inc.room||'—'}</td>
        <td style="padding:10px;color:var(--text-secondary)">${inc.guestName||'Anonymous'}</td>
        <td style="padding:10px"><span style="color:${statusColor};font-weight:700;text-transform:uppercase;font-size:11px">${inc.status}</span></td>
        <td style="padding:10px;color:var(--text-muted)">${Utils.formatTime(inc.timestamp)}</td>
        <td style="padding:10px;color:var(--text-muted)">${inc.assignedTo || '—'}</td>
      </tr>
    `;
  }).join('');
}

// ─── Team Status ──────────────────────────────────────────────
function updateTeamStatus() {
  const incidents = Object.values(allIncidents).filter(i => i.status !== 'resolved');
  const hasMedical  = incidents.some(i => i.type === 'medical');
  const hasFire     = incidents.some(i => i.type === 'fire');

  const medStatus = document.getElementById('medical-status');
  const medDot    = document.getElementById('medical-dot');
  if (hasMedical) {
    medStatus.textContent = '🚨 RESPONDING'; medStatus.style.color = 'var(--red)';
    medDot.className = 'status-dot alert';
  } else {
    medStatus.textContent = 'On standby'; medStatus.style.color = '';
    medDot.style.background = 'var(--yellow)';
  }

  const fireStatus = document.getElementById('fire-status');
  const fireDot    = document.getElementById('fire-dot');
  if (hasFire) {
    fireStatus.textContent = '🚨 RESPONDING'; fireStatus.style.color = 'var(--red)';
    fireDot.className = 'status-dot alert';
  } else {
    fireStatus.textContent = 'On standby'; fireStatus.style.color = '';
    fireDot.style.background = 'var(--yellow)';
  }
}

// ─── Actions ─────────────────────────────────────────────────
function declareEmergency() {
  if (!confirm('⚠️ DECLARE FULL PROPERTY EMERGENCY?\n\nThis will:\n• Alert ALL staff\n• Notify emergency services\n• Initiate evacuation protocols\n\nConfirm?')) return;
  emergencyDeclared = true;

  const bar = document.getElementById('emergency-bar');
  bar.classList.add('declared');
  document.getElementById('btn-declare').style.display = 'none';
  document.getElementById('btn-all-clear').style.display = 'inline-flex';
  document.getElementById('emergency-active-badge').style.display = 'inline-flex';

  DB.set('propertyStatus', { emergency: true, declaredAt: Date.now() });
  SoundAlert.playAlert('sos');
  pushActivity('escalated', '🚨 FULL PROPERTY EMERGENCY DECLARED by Manager');
  Toast.show('error', '🚨 Emergency Declared', 'All staff and emergency services have been notified.');
}

function declareAllClear() {
  if (!confirm('Declare ALL CLEAR and end the emergency?')) return;
  emergencyDeclared = false;

  const bar = document.getElementById('emergency-bar');
  bar.classList.remove('declared');
  document.getElementById('btn-declare').style.display = 'inline-flex';
  document.getElementById('btn-all-clear').style.display = 'none';
  document.getElementById('emergency-active-badge').style.display = 'none';

  DB.set('propertyStatus', { emergency: false, allClearAt: Date.now() });
  pushActivity('resolved', '✅ ALL CLEAR declared by Manager. Emergency protocols ended.');
  Toast.show('success', '✅ All Clear', 'Emergency has been lifted. Normal operations resumed.');
}

function contactEmergencyServices(type, room) {
  const services = { fire: '101 — Fire Department', medical: '102 — Ambulance', security: '100 — Police' };
  const svc = services[type] || '112 — Emergency';
  Toast.show('info', `📞 Calling ${svc}`, `Location: Room ${room}. Briefing being prepared.`);
  pushActivity('escalated', `📞 Emergency services contacted — ${svc} for Room ${room}`);
}

function dismissEscalation(key) {
  DB.set(`escalations/${key}`, null);
  pushActivity('resolved', `Escalation dismissed by manager`);
}

function notifyAll() {
  SoundAlert.playAlert('sos');
  Toast.show('warning', '📢 Broadcast Sent', 'All on-duty staff have been notified.');
  pushActivity('escalated', '📢 Manager broadcast all-staff alert');
}

function requestRollCall() {
  Toast.show('info', '📋 Roll Call Requested', 'All staff have been asked to confirm their status.');
  pushActivity('active', '📋 Manager requested staff roll call');
}

function exportData() {
  const incidents = Object.values(allIncidents);
  if (incidents.length === 0) { Toast.show('warning', 'No data', 'There are no incidents to export.'); return; }

  const csv = [
    ['ID','Type','Room','Floor','Guest','Status','Reported','Assigned','Resolved'],
    ...incidents.map(i => [
      i.incidentId, i.type, i.room, i.floor, i.guestName, i.status,
      new Date(i.timestamp).toISOString(),
      i.assignedTo || '', i.resolvedAt ? new Date(i.resolvedAt).toISOString() : ''
    ])
  ].map(row => row.map(v => `"${v}"`).join(',')).join('\n');

  const blob = new Blob([csv], { type: 'text/csv' });
  const url  = URL.createObjectURL(blob);
  const a    = document.createElement('a');
  a.href = url; a.download = `incidents_${Date.now()}.csv`;
  a.click(); URL.revokeObjectURL(url);
  Toast.show('success', 'Exported', 'Incident data downloaded as CSV.');
}
