/* ---------------------------------------------------------------
   Firebase settings for the worldwide leaderboard and Google
   sign-in (project "gambit-chess" in the Firebase console).
   These values are not secrets; they are meant to be public and
   only identify the project. The Firestore security rules (see
   SETUP.md) are what protect the data.
   --------------------------------------------------------------- */
window.FIREBASE_CONFIG = {
  apiKey:            "AIzaSyD_yw1BVXq9wKW4XtTTSAsdpEzkPg_nUa4",
  authDomain:        "gambetchess.com",   /* sign-in runs on our own address; see __/auth */
  projectId:         "gambit-chess-927c9",
  storageBucket:     "gambit-chess-927c9.firebasestorage.app",
  messagingSenderId: "820548748633",
  appId:             "1:820548748633:web:83b7adba00b88f524fb848"
};
