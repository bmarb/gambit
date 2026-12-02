/* Accounts — Google sign-in, with a rating that follows the player between
 * devices and a real global leaderboard.
 *
 * Games themselves stay browser-to-browser; this only handles who you are and
 * what your record is. That means a signed-in player and a guest can still
 * play each other, which would not be true if games moved onto the server.
 *
 * With firebase-config.js unfilled, everything here switches off cleanly and
 * the site carries on with per-browser profiles.
 */
'use strict';

window.Accounts = (function () {
  let auth = null, fs = null, ready = false, user = null;
  const listeners = new Set();

  function configured() {
    const c = window.FIREBASE_CONFIG;
    return !!(c && JSON.stringify(c).indexOf('PASTE_') === -1 && typeof firebase !== 'undefined');
  }

  async function init() {
    if (!configured()) return false;
    try {
      if (!firebase.apps.length) firebase.initializeApp(window.FIREBASE_CONFIG);
      auth = firebase.auth();
      fs = firebase.firestore();
      await new Promise(resolve => {
        const off = auth.onAuthStateChanged(u => {
          user = u && !u.isAnonymous ? u : null;
          ready = true;
          off();
          resolve();
        });
      });
      auth.onAuthStateChanged(u => {
        user = u && !u.isAnonymous ? u : null;
        listeners.forEach(cb => { try { cb(api.current()); } catch (e) {} });
      });
      return true;
    } catch (e) {
      console.warn('Accounts unavailable:', e && e.message);
      return false;
    }
  }

  const api = {
    get available() { return configured() && ready; },
    current() {
      if (!user) return null;
      return {
        id: user.uid,
        name: user.displayName || (user.email || 'Player').split('@')[0]
      };
    },
    onChange(cb) { listeners.add(cb); return () => listeners.delete(cb); },

    async signIn() {
      if (!auth) throw new Error('not configured');
      const provider = new firebase.auth.GoogleAuthProvider();
      provider.setCustomParameters({ prompt: 'select_account' });
      try {
        await auth.signInWithPopup(provider);
      } catch (e) {
        /* popups are blocked on plenty of phones; fall back to a redirect */
        if (e && /popup/i.test(e.code || e.message || '')) await auth.signInWithRedirect(provider);
        else throw e;
      }
      return api.current();
    },
    async signOut() { if (auth) await auth.signOut(); },

    /* the signed-in player's own record */
    async loadProfile() {
      const me = api.current();
      if (!me || !fs) return null;
      try {
        const snap = await fs.doc('players/' + me.id).get();
        if (snap.exists) return snap.data();
        const fresh = { id: me.id, name: me.name, rating: 1200, wins: 0, losses: 0, draws: 0, games: 0 };
        await fs.doc('players/' + me.id).set(fresh);
        return fresh;
      } catch (e) { return null; }
    },
    async saveProfile(rec) {
      const me = api.current();
      if (!me || !fs || !rec) return false;
      try {
        await fs.doc('players/' + me.id).set(Object.assign({}, rec, {
          id: me.id, name: me.name, updatedAt: Date.now()
        }));
        return true;
      } catch (e) { return false; }
    },
    /* everyone, ranked — the thing a per-browser record can never give you */
    async leaderboard(n) {
      if (!fs) return null;
      try {
        const snap = await fs.collection('players').orderBy('rating', 'desc').limit(n || 25).get();
        return snap.docs.map(d => d.data()).filter(r => r && r.id);
      } catch (e) { return null; }
    }
  };
  api.init = init;
  return api;
})();
