// ============================================================
//  RAPID CRISIS RESPONSE — Firebase Config + App Core
//  Demo Mode: works without real Firebase (uses localStorage)
// ============================================================

// ─── PASTE YOUR FIREBASE CONFIG HERE ────────────────────────
// To use real Firebase: replace these values from your
// Firebase Console → Project Settings → Your Apps → SDK setup
const FIREBASE_CONFIG = {
  apiKey:            "YOUR_API_KEY",
  authDomain:        "YOUR_PROJECT.firebaseapp.com",
  databaseURL:       "https://YOUR_PROJECT-default-rtdb.firebaseio.com",
  projectId:         "YOUR_PROJECT",
  storageBucket:     "YOUR_PROJECT.appspot.com",
  messagingSenderId: "YOUR_SENDER_ID",
  appId:             "YOUR_APP_ID"
};

// ─── GEMINI API KEY ──────────────────────────────────────────
const GEMINI_API_KEY = "YOUR_GEMINI_API_KEY";
const GEMINI_MODEL   = "gemini-2.0-flash";

// ─── Demo Mode Detection ─────────────────────────────────────
const DEMO_MODE = FIREBASE_CONFIG.apiKey === "YOUR_API_KEY";

// ─── DB Abstraction ──────────────────────────────────────────
// Provides a unified API whether using Firebase or localStorage demo

let _firebaseDB = null;

function initFirebase() {
  if (DEMO_MODE) {
    console.info("🟡 DEMO MODE: Using localStorage. Add Firebase config to go live.");
    return;
  }
  try {
    firebase.initializeApp(FIREBASE_CONFIG);
    _firebaseDB = firebase.database();
    console.info("🟢 Firebase connected.");
  } catch (e) {
    console.warn("Firebase init failed, falling back to demo mode:", e.message);
  }
}

// ─── Storage Helpers ─────────────────────────────────────────
const DB = {
  // Write a value at a path
  set(path, data) {
    if (_firebaseDB) return _firebaseDB.ref(path).set(data);
    let store = this._getStore();
    store[path] = data;
    this._saveStore(store);
    this._triggerListeners(path, data);
    return Promise.resolve();
  },

  // Push a new item to a list path
  push(path, data) {
    const id = 'id_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7);
    data.id = id;
    if (_firebaseDB) {
      return _firebaseDB.ref(path).push(data).then(ref => ({ key: ref.key, data }));
    }
    let store = this._getStore();
    if (!store[path]) store[path] = {};
    store[path][id] = data;
    this._saveStore(store);
    this._triggerListeners(path, store[path]);
    return Promise.resolve({ key: id, data });
  },

  // Get once
  get(path) {
    if (_firebaseDB) {
      return _firebaseDB.ref(path).once('value').then(snap => snap.val());
    }
    const store = this._getStore();
    const val = this._getByPath(store, path);
    return Promise.resolve(val);
  },

  // Update specific fields
  update(path, data) {
    if (_firebaseDB) return _firebaseDB.ref(path).update(data);
    let store = this._getStore();
    let existing = this._getByPath(store, path) || {};
    const merged = Object.assign({}, existing, data);
    this._setByPath(store, path, merged);
    this._saveStore(store);
    this._triggerListeners(path, merged);
    return Promise.resolve();
  },

  // Listen to changes (realtime)
  on(path, callback) {
    if (_firebaseDB) {
      _firebaseDB.ref(path).on('value', snap => callback(snap.val()));
      return;
    }
    // Demo: register listener
    if (!this._listeners) this._listeners = {};
    if (!this._listeners[path]) this._listeners[path] = [];
    this._listeners[path].push(callback);
    // Fire immediately with current value
    const val = this._getByPath(this._getStore(), path);
    callback(val);
  },

  // Remove listener
  off(path) {
    if (_firebaseDB) { _firebaseDB.ref(path).off(); return; }
    if (this._listeners && this._listeners[path]) {
      delete this._listeners[path];
    }
  },

  _listeners: {},
  _triggerListeners(path, data) {
    if (!this._listeners) return;
    // Trigger exact path
    if (this._listeners[path]) {
      this._listeners[path].forEach(cb => cb(data));
    }
    // Trigger parent paths
    const parts = path.split('/');
    for (let i = parts.length - 1; i >= 1; i--) {
      const parentPath = parts.slice(0, i).join('/');
      if (this._listeners[parentPath]) {
        const parentData = this._getByPath(this._getStore(), parentPath);
        this._listeners[parentPath].forEach(cb => cb(parentData));
      }
    }
  },

  _getStore()    { try { return JSON.parse(localStorage.getItem('rcr_db') || '{}'); } catch { return {}; } },
  _saveStore(s)  { localStorage.setItem('rcr_db', JSON.stringify(s)); },
  _getByPath(obj, path) {
    return path.split('/').reduce((o, k) => (o && o[k] !== undefined ? o[k] : null), obj);
  },
  _setByPath(obj, path, val) {
    const keys = path.split('/');
    let cur = obj;
    for (let i = 0; i < keys.length - 1; i++) {
      if (!cur[keys[i]]) cur[keys[i]] = {};
      cur = cur[keys[i]];
    }
    cur[keys[keys.length - 1]] = val;
  }
};

// ─── Gemini AI Helper ─────────────────────────────────────────
const AI = {
  async ask(prompt, systemPrompt = '') {
    if (!GEMINI_API_KEY || GEMINI_API_KEY === 'YOUR_GEMINI_API_KEY') {
      // Demo responses based on keywords
      return AI._demoResponse(prompt);
    }
    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent?key=${GEMINI_API_KEY}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [
              ...(systemPrompt ? [{ role: 'user', parts: [{ text: systemPrompt }] }, { role: 'model', parts: [{ text: 'Understood.' }] }] : []),
              { role: 'user', parts: [{ text: prompt }] }
            ],
            generationConfig: { temperature: 0.7, maxOutputTokens: 512 }
          })
        }
      );
      const json = await res.json();
      return json?.candidates?.[0]?.content?.parts?.[0]?.text || 'I am processing your request.';
    } catch (err) {
      console.error('Gemini error:', err);
      return AI._demoResponse(prompt);
    }
  },

  _demoResponse(prompt) {
    const p = prompt.toLowerCase();
    if (p.includes('fire')) return "🔥 FIRE EMERGENCY: Stay calm and evacuate immediately using the nearest stairwell. Do NOT use elevators. Meet at the designated assembly point outside. Cover your nose with a cloth if there is smoke. I am alerting hotel staff and emergency services now.";
    if (p.includes('medical') || p.includes('chest') || p.includes('breathing')) return "🚑 MEDICAL EMERGENCY: Help is on the way. Keep the person calm and still. If unconscious and not breathing, begin CPR if trained. Do not give food or water. Staff with a defibrillator have been alerted to your location.";
    if (p.includes('security') || p.includes('threat') || p.includes('suspicious')) return "🔒 SECURITY ALERT: Lock your door and stay away from windows. Do not open the door for anyone except uniformed police. Stay quiet and call emergency services if safe to do so. Hotel security has been dispatched to your floor.";
    if (p.includes('help') || p.includes('sos') || p.includes('emergency')) return "🆘 I understand you need immediate help. Your location has been shared with hotel staff. They are responding now. Please describe your situation briefly so I can provide specific guidance.";
    if (p.includes('flood') || p.includes('water')) return "🌊 FLOOD EMERGENCY: Move to higher floors immediately. Avoid elevators. Do not attempt to walk through flood water. Staff have been alerted and evacuation is being coordinated.";
    return "I am analyzing your situation and coordinating with hotel staff. Help is on the way. Please stay calm and describe what is happening so I can guide you better.";
  },

  async generateIncidentBrief(incident) {
    const prompt = `You are an emergency response AI. Generate a concise incident brief for first responders.
Incident: ${incident.type}
Location: Room ${incident.room || 'Unknown'}, Floor ${incident.floor || 'Unknown'}
Description: ${incident.description || 'No description provided'}
Time: ${new Date(incident.timestamp).toLocaleTimeString()}
Guest: ${incident.guestName || 'Anonymous'}

Provide: 1) Situation summary (2 sentences) 2) Recommended immediate actions (3 bullet points) 3) Required resources. Keep it concise and actionable.`;
    return AI.ask(prompt);
  }
};

// ─── Utility Functions ────────────────────────────────────────
const Utils = {
  formatTime(ts) {
    if (!ts) return 'Just now';
    const d = new Date(ts);
    return d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true });
  },

  timeAgo(ts) {
    if (!ts) return 'just now';
    const secs = Math.floor((Date.now() - ts) / 1000);
    if (secs < 60) return `${secs}s ago`;
    if (secs < 3600) return `${Math.floor(secs/60)}m ago`;
    return `${Math.floor(secs/3600)}h ago`;
  },

  incidentIcon(type) {
    const icons = { fire: '🔥', medical: '🚑', security: '🔒', other: '⚠️' };
    return icons[type] || '⚠️';
  },

  incidentLabel(type) {
    const labels = { fire: 'Fire Emergency', medical: 'Medical Emergency', security: 'Security Threat', other: 'General Emergency' };
    return labels[type] || 'Emergency';
  },

  generateId() {
    return 'INC-' + Math.random().toString(36).slice(2, 7).toUpperCase();
  },

  getLocation() {
    return new Promise((resolve) => {
      if (!navigator.geolocation) { resolve(null); return; }
      navigator.geolocation.getCurrentPosition(
        pos => resolve({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
        ()   => resolve(null),
        { timeout: 5000 }
      );
    });
  }
};

// ─── Toast Notification System ────────────────────────────────
const Toast = {
  show(type, title, msg, duration = 4000) {
    let container = document.getElementById('toast-container');
    if (!container) {
      container = document.createElement('div');
      container.id = 'toast-container';
      document.body.appendChild(container);
    }
    const icons = { success: '✅', error: '🚨', warning: '⚠️', info: 'ℹ️' };
    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    toast.innerHTML = `
      <span class="toast-icon">${icons[type] || 'ℹ️'}</span>
      <div class="toast-body">
        <div class="toast-title">${title}</div>
        ${msg ? `<div class="toast-msg">${msg}</div>` : ''}
      </div>
    `;
    container.appendChild(toast);
    setTimeout(() => {
      toast.classList.add('toast-out');
      setTimeout(() => toast.remove(), 300);
    }, duration);
  }
};

// ─── Sound Alerts ─────────────────────────────────────────────
const SoundAlert = {
  _ctx: null,
  _getCtx() {
    if (!this._ctx) this._ctx = new (window.AudioContext || window.webkitAudioContext)();
    return this._ctx;
  },

  playAlert(type = 'beep') {
    try {
      const ctx = this._getCtx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);

      if (type === 'sos') {
        osc.frequency.setValueAtTime(880, ctx.currentTime);
        osc.frequency.setValueAtTime(440, ctx.currentTime + 0.2);
        osc.frequency.setValueAtTime(880, ctx.currentTime + 0.4);
        gain.gain.setValueAtTime(0.3, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.8);
        osc.start(ctx.currentTime);
        osc.stop(ctx.currentTime + 0.8);
      } else {
        osc.frequency.setValueAtTime(660, ctx.currentTime);
        gain.gain.setValueAtTime(0.15, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.4);
        osc.start(ctx.currentTime);
        osc.stop(ctx.currentTime + 0.4);
      }
    } catch (e) { /* Audio not supported */ }
  }
};

// ─── Session Management ───────────────────────────────────────
const Session = {
  setRole(role) { sessionStorage.setItem('rcr_role', role); },
  getRole()     { return sessionStorage.getItem('rcr_role') || 'guest'; },
  setUser(user) { sessionStorage.setItem('rcr_user', JSON.stringify(user)); },
  getUser()     { try { return JSON.parse(sessionStorage.getItem('rcr_user') || '{}'); } catch { return {}; } }
};

// ─── Auto-init ────────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', () => {
  initFirebase();

  // Seed demo data if empty
  if (DEMO_MODE) {
    DB.get('incidents').then(data => {
      if (!data || Object.keys(data).length === 0) {
        const seed = {
          'demo_001': {
            id: 'demo_001', type: 'medical', room: '304', floor: '3',
            guestName: 'John Smith', description: 'Guest reports chest pain and difficulty breathing',
            status: 'active', timestamp: Date.now() - 8 * 60000,
            assignedTo: 'Staff A', incidentId: 'INC-ALPHA'
          },
          'demo_002': {
            id: 'demo_002', type: 'fire', room: '512', floor: '5',
            guestName: 'Sarah Johnson', description: 'Smoke detected near room, fire alarm triggered',
            status: 'new', timestamp: Date.now() - 2 * 60000,
            assignedTo: null, incidentId: 'INC-BETA'
          }
        };
        DB.set('incidents', seed);
      }
    });
  }
});
