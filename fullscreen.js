/* Full screen toggle: the button in the top bar. */
(function () {
  var d = document, el = d.documentElement, btn = d.getElementById('fsbtn');
  var req = el.requestFullscreen || el.webkitRequestFullscreen;
  if (!btn || !req) return;               // e.g. iPhone Safari: no full screen for pages
  btn.hidden = false;
  function isFull() { return !!(d.fullscreenElement || d.webkitFullscreenElement); }
  function toggle() {
    if (isFull()) (d.exitFullscreen || d.webkitExitFullscreen).call(d);
    else { var p = req.call(el); if (p && p.catch) p.catch(function () {}); }
  }
  function sync() {
    var on = isFull();
    d.body.classList.toggle('isfull', on);
    btn.title = on ? 'Exit full screen' : 'Full screen';
    btn.setAttribute('aria-label', on ? 'Exit full screen' : 'Full screen');
  }
  btn.addEventListener('click', toggle);
  d.addEventListener('fullscreenchange', sync);
  d.addEventListener('webkitfullscreenchange', sync);
})();
