// ============================================================
//  GUEST SOS — Logic
// ============================================================

let selectedType = null;
let gpsLocation = null;
let currentIncidentKey = null;

// ─── Init ────────────────────────────────────────────────────
window.addEventListener('DOMContentLoaded', () => {
  acquireGPS();
  setupTypeButtons();
});

// ─── GPS Acquisition ─────────────────────────────────────────
async function acquireGPS() {
  const badge  = document.getElementById('gps-badge');
  const coords = document.getElementById('gps-coords');
  gpsLocation = await Utils.getLocation();
  if (gpsLocation) {
    badge.textContent = '📍 Location Captured';
    badge.classList.remove('acquiring');
    coords.textContent = `${gpsLocation.lat.toFixed(4)}, ${gpsLocation.lng.toFixed(4)}`;
  } else {
    badge.textContent = '📍 Location Unavailable';
    badge.classList.remove('acquiring');
    coords.textContent = '(manual room number used)';
  }
}

// ─── Type Selector ────────────────────────────────────────────
function setupTypeButtons() {
  document.querySelectorAll('.type-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.type-btn').forEach(b => b.classList.remove('selected'));
      btn.classList.add('selected');
      selectedType = btn.dataset.type;
    });
  });
}

// ─── Trigger SOS ─────────────────────────────────────────────
async function triggerSOS() {
  const btn  = document.getElementById('sos-trigger');
  const name = document.getElementById('guest-name').value.trim();
  const room = document.getElementById('room-number').value.trim();
  const desc = document.getElementById('description').value.trim();

  // Validation
  if (!selectedType) {
    Toast.show('warning', 'Select Emergency Type', 'Please choose what kind of emergency this is.');
    // Pulse the type grid
    document.getElementById('type-grid').style.animation = 'none';
    document.getElementById('type-grid').getBoundingClientRect();
    return;
  }
  if (!room) {
    Toast.show('warning', 'Room Number Required', 'Please enter your room number so staff can find you.');
    document.getElementById('room-number').focus();
    return;
  }

  // Disable button
  btn.disabled = true;
  btn.innerHTML = '<div class="spinner"></div>';

  // Play alert sound
  SoundAlert.playAlert('sos');

  // Build incident
  const incidentId = Utils.generateId();
  const floor = room.length > 1 ? room[0] : '1';
  const incident = {
    type:        selectedType,
    room:        room,
    floor:       floor,
    guestName:   name || 'Anonymous Guest',
    description: desc,
    status:      'new',
    timestamp:   Date.now(),
    incidentId:  incidentId,
    location:    gpsLocation,
    acknowledgedBy: null,
    resolvedAt:  null
  };

  try {
    const result = await DB.push('incidents', incident);
    currentIncidentKey = result.key;

    // Store locally
    sessionStorage.setItem('rcr_my_incident', JSON.stringify({ key: currentIncidentKey, ...incident }));

    // Show post-SOS UI
    showPostSOSUI(incident);
    Toast.show('success', 'SOS Sent!', 'Hotel staff have been alerted immediately.');

    // Subscribe to incident status updates
    if (currentIncidentKey) {
      DB.on(`incidents/${currentIncidentKey}`, updateIncidentStatus);
    }
  } catch (err) {
    console.error('SOS failed:', err);
    Toast.show('error', 'Send Failed', 'Please try again or call the front desk directly.');
    btn.disabled = false;
    btn.innerHTML = '<span class="sos-icon">🆘</span><span>SOS</span>';
  }
}

// ─── Show Post-SOS UI ─────────────────────────────────────────
function showPostSOSUI(incident) {
  document.getElementById('sos-form-section').style.display = 'none';
  const postSection = document.getElementById('post-sos-section');
  postSection.classList.add('visible');
  postSection.scrollIntoView({ behavior: 'smooth' });

  document.getElementById('display-incident-id').textContent = incident.incidentId;
  document.getElementById('display-type').textContent = Utils.incidentLabel(incident.type);
  document.getElementById('display-room').textContent = 'Room ' + incident.room;
  document.getElementById('display-time').textContent = Utils.formatTime(incident.timestamp);
  document.getElementById('tl-time-1').textContent = Utils.formatTime(incident.timestamp);

  // Post-SOS AI greeting
  const postMsg = `Incident type is ${incident.type}. Guest is in Room ${incident.room}. ${incident.description || ''}`.trim();
  setTimeout(() => {
    addChatMessagePost('user', incident.description || `I have a ${incident.type} emergency in room ${incident.room}`);
    addTypingIndicatorPost();
    AI.ask(postMsg, 'You are a calm, precise emergency response AI assistant for a hotel. Give short, actionable safety instructions. Be warm but urgent.').then(reply => {
      removeTypingIndicatorPost();
      addChatMessagePost('ai', reply);
    });
  }, 1000);
}

// ─── Update incident status in real time ─────────────────────
function updateIncidentStatus(data) {
  if (!data) return;
  const badge = document.getElementById('incident-status-badge');
  if (!badge) return;

  if (data.status === 'active') {
    badge.className = 'badge badge-active';
    badge.textContent = 'Staff En Route';
    // Update timeline step 3
    const dots = document.querySelectorAll('.timeline-dot');
    if (dots[2]) { dots[2].className = 'timeline-dot active'; dots[2].textContent = ''; }
    const times = document.querySelectorAll('.timeline-time');
    if (times[2]) times[2].textContent = 'Now — ' + (data.acknowledgedBy || 'Staff');
  }
  if (data.status === 'resolved') {
    badge.className = 'badge badge-resolved';
    badge.textContent = 'Resolved ✓';
    const dots = document.querySelectorAll('.timeline-dot');
    dots.forEach(d => { d.className = 'timeline-dot done'; d.textContent = '✓'; });
    Toast.show('success', 'Incident Resolved', 'Your emergency has been handled. Stay safe!');
    addChatMessagePost('ai', '✅ Great news — hotel staff have marked your incident as resolved. You are safe. If you need further assistance, please contact the front desk.');
  }
}

// ─── Chat Functions ───────────────────────────────────────────
function addChatMessage(role, text) {
  const msgs = document.getElementById('chat-messages');
  const div  = document.createElement('div');
  div.className = `msg ${role}`;
  div.innerHTML = `<div class="msg-label">${role === 'ai' ? 'AI Guide' : 'You'}</div>${escapeHtml(text)}`;
  msgs.appendChild(div);
  msgs.scrollTop = msgs.scrollHeight;
}

function addTypingIndicator() {
  const msgs = document.getElementById('chat-messages');
  const div  = document.createElement('div');
  div.className = 'msg ai';
  div.id = 'typing-indicator';
  div.innerHTML = '<div class="msg-label">AI Guide</div><div class="typing-dots"><span></span><span></span><span></span></div>';
  msgs.appendChild(div);
  msgs.scrollTop = msgs.scrollHeight;
}

function removeTypingIndicator() {
  const el = document.getElementById('typing-indicator');
  if (el) el.remove();
}

async function sendChat() {
  const input = document.getElementById('chat-input');
  const text  = input.value.trim();
  if (!text) return;
  input.value = '';
  input.disabled = true;

  addChatMessage('user', text);
  addTypingIndicator();

  const reply = await AI.ask(text, 'You are a calm, professional emergency response AI assistant for a hotel. Give short, clear, actionable safety guidance. If user confirms an emergency, instruct them to press the SOS button.');
  removeTypingIndicator();
  addChatMessage('ai', reply);
  input.disabled = false;
  input.focus();
}

// Post-SOS chat
function addChatMessagePost(role, text) {
  const msgs = document.getElementById('chat-messages-post');
  const div  = document.createElement('div');
  div.className = `msg ${role}`;
  div.innerHTML = `<div class="msg-label">${role === 'ai' ? 'AI Guide' : 'You'}</div>${escapeHtml(text)}`;
  msgs.appendChild(div);
  msgs.scrollTop = msgs.scrollHeight;
}

function addTypingIndicatorPost() {
  const msgs = document.getElementById('chat-messages-post');
  const div  = document.createElement('div');
  div.className = 'msg ai';
  div.id = 'typing-indicator-post';
  div.innerHTML = '<div class="msg-label">AI Guide</div><div class="typing-dots"><span></span><span></span><span></span></div>';
  msgs.appendChild(div);
  msgs.scrollTop = msgs.scrollHeight;
}

function removeTypingIndicatorPost() {
  const el = document.getElementById('typing-indicator-post');
  if (el) el.remove();
}

async function sendChatPost() {
  const input = document.getElementById('chat-input-post');
  const text  = input.value.trim();
  if (!text) return;
  input.value = '';
  input.disabled = true;

  addChatMessagePost('user', text);
  addTypingIndicatorPost();

  const reply = await AI.ask(text, 'You are an emergency response AI. The guest has already sent an SOS. Keep them calm and give clear survival/safety instructions. Short responses only.');
  removeTypingIndicatorPost();
  addChatMessagePost('ai', reply);
  input.disabled = false;
  input.focus();
}

// ─── Reset ────────────────────────────────────────────────────
function resetSOS() {
  selectedType = null;
  currentIncidentKey = null;
  document.querySelectorAll('.type-btn').forEach(b => b.classList.remove('selected'));
  document.getElementById('guest-name').value = '';
  document.getElementById('room-number').value = '';
  document.getElementById('description').value = '';
  document.getElementById('chat-messages').innerHTML = `
    <div class="msg ai">
      <div class="msg-label">AI Guide</div>
      Hi, I'm your emergency assistant. If you're in danger, press the SOS button above. You can also tell me what's happening and I'll guide you through it.
    </div>`;

  const btn = document.getElementById('sos-trigger');
  btn.disabled = false;
  btn.innerHTML = '<span class="sos-icon">🆘</span><span>SOS</span>';

  document.getElementById('post-sos-section').classList.remove('visible');
  document.getElementById('sos-form-section').style.display = 'block';
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

// ─── Helper ───────────────────────────────────────────────────
function escapeHtml(text) {
  const d = document.createElement('div');
  d.appendChild(document.createTextNode(text));
  return d.innerHTML;
}
