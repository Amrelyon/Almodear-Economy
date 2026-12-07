(function () {
  var s = document.currentScript;
  if (!s) return;
  var scriptUrl = new URL(s.src, window.location.href);
  var baseUrl = scriptUrl.href.replace(/\/almodear-widget-sdk\.js(\?.*)?$/, '');
  var ownerUid = s.getAttribute('data-owner-uid') || 'ALM-1';
  var mode = s.getAttribute('data-mode') || 'owner_to_user';
  var services =
    s.getAttribute('data-services') ||
    'order_confirm,p2p_pay,client_time,clients_batch,time_availability,service_location,subscription_cancel,listener_trigger';
  var label = s.getAttribute('data-label') || 'Pay & Deal with Almodear';
  var targetId = s.getAttribute('data-target') || 'almodear-widget-root';
  var host = document.getElementById(targetId) || s.parentElement;
  if (!host) return;

  var btn = document.createElement('button');
  btn.type = 'button';
  btn.textContent = label;
  btn.style.cssText =
    'display:inline-flex;align-items:center;gap:8px;padding:10px 18px;border-radius:12px;border:1px solid #C5A45E;background:#9E7B32;color:#FFFFFF;font-family:system-ui,-apple-system,sans-serif;font-size:13px;font-weight:600;cursor:pointer;box-shadow:0 4px 14px rgba(158,123,50,0.28);';
  host.appendChild(btn);

  var overlay = null;
  function closeModal() {
    if (overlay && overlay.parentNode) overlay.parentNode.removeChild(overlay);
    overlay = null;
  }

  btn.addEventListener('click', function () {
    if (overlay) {
      closeModal();
      return;
    }
    overlay = document.createElement('div');
    overlay.style.cssText =
      'position:fixed;inset:0;z-index:999999;background:rgba(0,0,0,0.55);display:flex;align-items:center;justify-content:center;padding:16px;';
    var box = document.createElement('div');
    box.style.cssText =
      'width:100%;max-width:440px;background:#FFFFFF;border:1px solid #C5A45E;border-radius:16px;overflow:hidden;box-shadow:0 20px 50px rgba(0,0,0,0.35);';
    var topBar = document.createElement('div');
    topBar.style.cssText =
      'display:flex;align-items:center;justify-content:space-between;padding:10px 14px;background:#FAF6EC;border-bottom:1px solid rgba(197,164,94,0.35);font-family:system-ui,sans-serif;font-size:12px;font-weight:600;color:#8A6924;';
    var titleEl = document.createElement('span');
    titleEl.textContent = 'Almodear Network Services';
    var closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.textContent = 'Close';
    closeBtn.style.cssText =
      'border:1px solid #C5A45E;background:#FFFFFF;color:#333;border-radius:8px;padding:4px 10px;font-size:11px;cursor:pointer;';
    closeBtn.addEventListener('click', closeModal);
    topBar.appendChild(titleEl);
    topBar.appendChild(closeBtn);

    var iframe = document.createElement('iframe');
    iframe.src =
      baseUrl +
      '/?widget=1&open=1&ownerUid=' +
      encodeURIComponent(ownerUid) +
      '&mode=' +
      encodeURIComponent(mode) +
      '&services=' +
      encodeURIComponent(services);
    iframe.style.cssText = 'width:100%;height:520px;border:0;display:block;';
    iframe.title = 'Almodear General Services Widget';

    box.appendChild(topBar);
    box.appendChild(iframe);
    overlay.appendChild(box);
    overlay.addEventListener('click', function (ev) {
      if (ev.target === overlay) closeModal();
    });
    document.body.appendChild(overlay);
  });
})();
