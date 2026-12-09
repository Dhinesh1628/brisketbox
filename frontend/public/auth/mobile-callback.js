// Google sends the sign-in result here (in the URL fragment). This page hands it to the BrisketBox
// mobile app and does nothing else. It only returns to the app's own link types: brisketbox:// and
// exp:// on a private network address (Expo Go while testing). Any other target is refused, so a
// crafted link cannot send someone's Google token to a stranger.
(function () {
  var msg = document.getElementById('msg');
  function fail(why) {
    msg.textContent = 'Could not return to the app. Please close this window and try again.' + (why ? ' (' + why + ')' : '');
  }
  function allowed(url) {
    if (/^brisketbox:\/\//i.test(url)) return true;
    return /^exp:\/\/(10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+)(:\d+)?(\/|$)/i.test(url);
  }
  try {
    var params = new URLSearchParams(window.location.hash.replace(/^#/, ''));
    var raw = (params.get('state') || '').replace(/-/g, '+').replace(/_/g, '/');
    var state = JSON.parse(atob(raw));
    var back = String(state.r || '');
    if (!allowed(back)) {
      // Say what was refused (only the address type and host, never the sign-in token)
      var m = /^([a-z][a-z0-9+.-]*):\/\/([^\/?#]*)/i.exec(back);
      return fail(/exp\.direct$/i.test(m ? m[2].replace(/:\d+$/, '') : '')
        ? 'Expo tunnel mode is not supported for Google sign-in. Restart Expo with npx expo start, on the same Wi-Fi as your phone'
        : 'the app address ' + (m ? m[1] + '://' + m[2] : 'was missing') + ' is not allowed');
    }
    var out = [];
    ['id_token', 'error', 'state'].forEach(function (k) {
      if (params.get(k)) out.push(k + '=' + encodeURIComponent(params.get(k)));
    });
    window.location.replace(back + (back.indexOf('?') > -1 ? '&' : '?') + out.join('&'));
  } catch (e) {
    fail('no sign-in result was received from Google');
  }
})();
