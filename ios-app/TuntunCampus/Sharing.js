// Share rendered images only. The site owns redaction, preview and consent.
(() => {
  'use strict';
  const bridge = window.webkit.messageHandlers.poster;
  const maxBytes = 8 * 1024 * 1024;
  const supported = file => file instanceof Blob && file.size > 0 && file.size <= maxBytes
    && ['image/png', 'image/jpeg'].includes(file.type.toLowerCase());
  const oneImage = data => data?.files?.length === 1 && supported(data.files[0]);
  const encode = file => new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
  let allowedUntil = 0;
  document.addEventListener('click', event => {
    if (event.isTrusted) allowedUntil = performance.now() + 1200;
  }, true);

  async function share(file) {
    if (performance.now() >= allowedUntil || !supported(file)) {
      throw new DOMException('请先点按海报分享按钮', 'NotAllowedError');
    }
    allowedUntil = 0;
    const result = await bridge.postMessage(await encode(file));
    if (result === 'cancelled') throw new DOMException('已取消', 'AbortError');
  }
  // WKWebView may omit Web Share on HTTP. Use the same native sheet on both protocols.
  try {
    Object.defineProperties(navigator, {
      canShare: { configurable: true, value: oneImage },
      share: { configurable: true, value: data => oneImage(data)
        ? share(data.files[0]) : Promise.reject(new TypeError('仅支持一张 PNG 或 JPEG')) }
    });
  } catch { /* The download action remains available. */ }

  function imageLink(link) {
    if (!link?.hasAttribute('download')) return false;
    const url = link.href;
    return url.startsWith('blob:' + location.origin + '/') || /^data:image\/(png|jpeg);base64,/i.test(url);
  }
  async function download(link, fallback) {
    try {
      const file = await (await fetch(link.href)).blob();
      await share(file);
    } catch (error) {
      if (error.name !== 'AbortError') fallback();
    }
  }
  // savePoster uses a detached <a download>. Document click listeners alone miss it.
  const click = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function () {
    if (!imageLink(this) || performance.now() >= allowedUntil) return click.call(this);
    download(this, () => click.call(this));
  };
  document.addEventListener('click', event => {
    const link = event.target.closest?.('a[download]');
    if (!event.isTrusted || !imageLink(link)) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    download(link, () => click.call(link));
  }, true);
})();
