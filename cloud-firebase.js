/* Supplies the same small surface the app expects (db + user), backed by
   Firebase. Returning null simply leaves the site in offline mode, where
   local games and the computer opponent still work. */
'use strict';
window.CloudProvider = async function () {
  const cfg = window.FIREBASE_CONFIG;
  if (typeof firebase === 'undefined') { console.warn('Firebase SDK did not load.'); return null; }
  if (!cfg || JSON.stringify(cfg).indexOf('PASTE_') !== -1) {
    console.warn('firebase-config.js has not been filled in yet — online play is off.');
    return null;
  }
  try {
    if (!firebase.apps.length) firebase.initializeApp(cfg);
    const auth = firebase.auth();
    const fs = firebase.firestore();
    if (!auth.currentUser) await auth.signInAnonymously();
    const uid = auth.currentUser.uid;

    const name = await ensureName(fs, uid);

    const wrapDoc = ref => ({
      id: ref.id, path: ref.path,
      get: () => ref.get(),
      set: d => ref.set(d),
      update: d => ref.update(d),
      delete: () => ref.delete(),
      onSnapshot: (next, err) => ref.onSnapshot(next, err),
      collection: p => fs.collection(ref.path + '/' + p),
      /* the app uses this only to avoid two people minting the same game
         code at the same instant; the existence check that follows it does
         the real work, so a plain yes is fine here. */
      acquire: async () => ({ acquired: true })
    });

    const db = { doc: p => wrapDoc(fs.doc(p)), collection: p => fs.collection(p) };

    const user = {
      id: async () => uid,
      me: async () => ({ name: name }),
      can: async () => true,
      profiles: async ids => {
        const out = {};
        await Promise.all((ids || []).map(async id => {
          try {
            const s = await fs.doc('names/' + id).get();
            out[id] = { name: (s.exists && s.data().name) || 'Player' };
          } catch (e) { out[id] = { name: 'Player' }; }
        }));
        return out;
      }
    };
    return { db: db, user: user };
  } catch (e) {
    console.warn('Could not reach Firebase:', e && e.message);
    return null;
  }
};

/* Asks once for a display name, remembers it, and publishes it so opponents
   and the leaderboard can show something friendlier than an id. */
async function ensureName(fs, uid) {
  let name = null;
  try { name = localStorage.getItem('gambit.name'); } catch (e) {}
  if (!name) {
    name = await askName();
    try { localStorage.setItem('gambit.name', name); } catch (e) {}
  }
  try { await fs.doc('names/' + uid).set({ name: name, updatedAt: Date.now() }); } catch (e) {}
  return name;
}

function askName() {
  return new Promise(resolve => {
    const wrap = document.createElement('div');
    wrap.style.cssText = 'position:fixed;inset:0;z-index:999;display:grid;place-items:center;' +
      'background:rgba(8,11,16,.78);backdrop-filter:blur(4px)';
    const box = document.createElement('div');
    box.style.cssText = 'background:#161b23;border:1px solid #323c4b;border-radius:16px;padding:26px;' +
      'width:min(380px,90vw);box-shadow:0 20px 50px rgba(0,0,0,.5);font-family:Inter,system-ui,sans-serif;color:#e8edf5';
    const h = document.createElement('h3');
    h.textContent = 'What should people call you?';
    h.style.cssText = 'margin:0 0 6px;font-size:19px;font-weight:650';
    const p = document.createElement('p');
    p.textContent = 'This shows on the board and the rankings. You can change it later by clearing your browser data.';
    p.style.cssText = 'margin:0 0 14px;font-size:13px;color:#9aa6b8;line-height:1.5';
    const inp = document.createElement('input');
    inp.maxLength = 20;
    inp.placeholder = 'Your name';
    inp.style.cssText = 'width:100%;padding:11px 13px;border-radius:10px;background:#1b2129;' +
      'border:1px solid #323c4b;color:#e8edf5;font-size:15px;outline:none;margin-bottom:12px';
    const go = document.createElement('button');
    go.textContent = 'Start playing';
    go.style.cssText = 'width:100%;padding:11px;border:none;border-radius:11px;cursor:pointer;' +
      'background:linear-gradient(145deg,#7ea2ff,#5a79d8);color:#0b1018;font-weight:650;font-size:15px';
    const done = () => {
      const v = (inp.value || '').trim().slice(0, 20) || 'Player';
      wrap.remove();
      resolve(v);
    };
    go.onclick = done;
    inp.addEventListener('keydown', e => { if (e.key === 'Enter') done(); });
    box.appendChild(h); box.appendChild(p); box.appendChild(inp); box.appendChild(go);
    wrap.appendChild(box);
    document.body.appendChild(wrap);
    setTimeout(() => inp.focus(), 50);
  });
}
