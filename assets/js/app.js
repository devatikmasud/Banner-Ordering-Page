(() => {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const STORE = {
    config: 'bannerpro_demo_config_v2', cart: 'bannerpro_demo_cart_v2', saved: 'bannerpro_demo_saved_v2',
    users: 'bannerpro_demo_users_v2', session: 'bannerpro_demo_session_v2', orders: 'bannerpro_demo_orders_v2',
    support: 'bannerpro_demo_support_v2'
  };
  const DEFAULTS = {
    limits: { minFt: 1, maxFt: 50, maxFileMB: 10 },
    materials: {
      vinyl: { name: '13oz Matte Vinyl', rate: 8.50 },
      heavy: { name: '18oz Heavy Duty', rate: 11.50 },
      mesh: { name: 'Mesh Banner', rate: 13.75 }
    },
    finishing: {
      hem: { name: 'Hemmed Edges', rate: 2.15 },
      pockets: { name: 'Pole Pockets', rate: 3.25 },
      grommets: { name: 'Grommets / Eyelets', rate: 1.10 }
    }
  };
  const read = (key, fallback) => {
    try { const raw = localStorage.getItem(key); return raw ? JSON.parse(raw) : fallback; }
    catch { return fallback; }
  };
  const write = (key, value) => localStorage.setItem(key, JSON.stringify(value));
  const clone = (value) => JSON.parse(JSON.stringify(value));
  const money = (value) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(Number(value) || 0);
  const safe = (value) => String(value ?? '').replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
  const uid = (prefix) => `${prefix}-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
  const storedConfig = read(STORE.config, {});
  let CONFIG = clone(DEFAULTS);
  CONFIG.limits = Object.assign({}, DEFAULTS.limits, storedConfig.limits || {});
  CONFIG.materials = Object.fromEntries(Object.entries({ ...DEFAULTS.materials, ...(storedConfig.materials || {}) }).map(([k, v]) => [k, Object.assign({}, DEFAULTS.materials[k] || { name: 'Custom Material', rate: 0 }, v)]));
  CONFIG.finishing = Object.fromEntries(Object.keys(DEFAULTS.finishing).map(k => [k, Object.assign({}, DEFAULTS.finishing[k], storedConfig.finishing?.[k] || {})]));
  let cart = read(STORE.cart, []);
  let stagedJobs = [];
  let selectedMaterial = 'vinyl';
  let selectedArtwork = null;
  let currentUnitMode = 'ft';
  let galleryIndex = 0;
  const galleryImages = [
    { src: 'assets/images/banner-product-hero.jpg', alt: 'Yellow vinyl grand opening banner with stitched hems and metal grommets' },
    { src: 'assets/images/thumb-grommet.jpg', alt: 'Close-up of banner grommet' },
    { src: 'assets/images/thumb-roll.jpg', alt: 'Rolled vinyl banner material' },
    { src: 'assets/images/thumb-outdoor.jpg', alt: 'Outdoor printed banner display' }
  ];

  function toast(message, isError = false) {
    const node = document.createElement('div'); node.className = `toast${isError ? ' error' : ''}`; node.textContent = message;
    $('toastRegion').append(node); setTimeout(() => node.remove(), 3400);
  }
  function persistCart() { write(STORE.cart, cart); renderCart(); }
  function openOverlay() { $('overlay').hidden = false; document.body.style.overflow = 'hidden'; }
  function closeOverlayIfIdle() { if (!$('cartDrawer').classList.contains('open') && $('modal').hidden) { $('overlay').hidden = true; document.body.style.overflow = ''; } }
  function openModal(title, html) {
    $('modalTitle').textContent = title; $('modalBody').innerHTML = html; $('modal').hidden = false; openOverlay();
    $('modalClose').focus();
  }
  function closeModal() { $('modal').hidden = true; $('modalBody').innerHTML = ''; closeOverlayIfIdle(); }
  function openCart() { $('cartDrawer').classList.add('open'); $('cartDrawer').setAttribute('aria-hidden', 'false'); openOverlay(); }
  function closeCart() { $('cartDrawer').classList.remove('open'); $('cartDrawer').setAttribute('aria-hidden', 'true'); closeOverlayIfIdle(); }
  $('overlay').addEventListener('click', () => { closeCart(); closeModal(); });
  $('modalClose').addEventListener('click', closeModal); $('closeCart').addEventListener('click', closeCart);
  document.addEventListener('keydown', e => { if (e.key === 'Escape') { closeCart(); closeModal(); } });

  function currentDimensionMeters(inputId, unitId) {
    const value = Number($(inputId).value); const unit = $(unitId).value;
    if (!Number.isFinite(value) || value <= 0) return NaN;
    return value * ({ ft: 0.3048, in: 0.0254, m: 1, cm: 0.01 }[unit] || 1);
  }
  function formatArea(value) { return `${value.toFixed(2)} m²`; }
  function currentDimensions() {
    const widthM = currentDimensionMeters('widthValue', 'widthUnit');
    const heightM = currentDimensionMeters('heightValue', 'heightUnit');
    return { widthM, heightM, areaM2: widthM * heightM };
  }
  function dimensionLimitsValid(dims) {
    const min = CONFIG.limits.minFt * 0.3048, max = CONFIG.limits.maxFt * 0.3048;
    return Number.isFinite(dims.widthM) && Number.isFinite(dims.heightM) && dims.widthM >= min && dims.widthM <= max && dims.heightM >= min && dims.heightM <= max;
  }
  function currentFinishing() { return Object.keys(CONFIG.finishing).filter(key => $(key)?.checked); }
  function calculatePrice({ areaM2, material = selectedMaterial, finishing = currentFinishing(), quantity = Number($('quantity').value) || 1 }) {
    const materialCost = areaM2 * CONFIG.materials[material].rate;
    const finishingCost = finishing.reduce((sum, key) => sum + areaM2 * CONFIG.finishing[key].rate, 0);
    const unitPrice = materialCost + finishingCost;
    return { materialCost, finishingCost, unitPrice, total: unitPrice * quantity };
  }
  function renderPrice() {
    const dims = currentDimensions(); const valid = dimensionLimitsValid(dims);
    const areaFt2 = dims.areaM2 / 0.09290304;
    $('areaSqFt').textContent = Number.isFinite(areaFt2) ? `${areaFt2.toFixed(2)} ft²` : '— ft²';
    $('areaSqM').textContent = Number.isFinite(dims.areaM2) ? `(${dims.areaM2.toFixed(2)} m²)` : '(— m²)';
    $('summaryArea').textContent = Number.isFinite(dims.areaM2) ? formatArea(dims.areaM2) : '—';
    const qty = Math.min(999, Math.max(1, Number($('quantity').value) || 1));
    const price = calculatePrice({ areaM2: Number.isFinite(dims.areaM2) ? dims.areaM2 : 0, quantity: qty });
    $('materialCost').textContent = money(price.materialCost); $('finishCost').textContent = money(price.finishingCost);
    $('quantityLabel').textContent = String(qty); $('subtotalTotal').textContent = money(price.total); $('estimatedTotal').textContent = money(price.total);
    $('dimensionError').textContent = valid ? '' : `Each side must be between ${CONFIG.limits.minFt} ft and ${CONFIG.limits.maxFt} ft. Check the selected units.`;
    $('addToCart').disabled = !valid; $('addToCart').classList.toggle('disabled', !valid);
  }
  function renderMaterialCards() {
    const images = { vinyl: 'assets/images/thumb-banner.jpg', heavy: 'assets/images/thumb-roll.jpg', mesh: 'assets/images/thumb-outdoor.jpg' };
    if (!CONFIG.materials[selectedMaterial]) selectedMaterial = Object.keys(CONFIG.materials)[0];
    $('materialGrid').innerHTML = Object.entries(CONFIG.materials).map(([key, item]) => `<button type="button" class="material-card${key === selectedMaterial ? ' selected' : ''}" data-material="${safe(key)}" aria-pressed="${key === selectedMaterial}"><span class="material-image"><img src="${images[key] || images.vinyl}" alt="${safe(item.name)} banner material"></span><span class="material-details"><strong>${safe(item.name)}</strong><small>${key === 'vinyl' ? 'Indoor & outdoor' : key === 'heavy' ? 'Extra durability' : key === 'mesh' ? 'Wind-friendly print' : 'Custom material'}</small><b class="material-price">${money(item.rate)} <small>/m²*</small></b></span><span class="material-check">✓</span></button>`).join('');
  }
  function renderAdminLabels() {
    for (const key of Object.keys(CONFIG.finishing)) {
      const target = $(`${key}Rate`); if (target) target.textContent = `+$${CONFIG.finishing[key].rate.toFixed(2)} /m²*`;
    }
    $('maxFileLabel').textContent = `${CONFIG.limits.maxFileMB} MB`;
    $('dimensionHint').textContent = `Enter the finished banner size. Demo limits: ${CONFIG.limits.minFt} ft minimum · ${CONFIG.limits.maxFt} ft maximum per side.`;
    renderMaterialCards();
  }
  function setMaterial(key) {
    if (!CONFIG.materials[key]) return; selectedMaterial = key;
    document.querySelectorAll('.material-card').forEach(card => {
      const active = card.dataset.material === key; card.classList.toggle('selected', active); card.setAttribute('aria-pressed', String(active));
    }); renderPrice();
  }
  $('materialGrid').addEventListener('click', e => { const card = e.target.closest('.material-card'); if (card) setMaterial(card.dataset.material); });
  ['widthValue', 'heightValue', 'widthUnit', 'heightUnit', 'quantity', 'hem', 'pockets', 'grommets'].forEach(id => $(id).addEventListener('input', renderPrice));
  $('qtyMinus').addEventListener('click', () => { $('quantity').value = Math.max(1, Number($('quantity').value || 1) - 1); renderPrice(); });
  $('qtyPlus').addEventListener('click', () => { $('quantity').value = Math.min(999, Number($('quantity').value || 1) + 1); renderPrice(); });
  $('quantity').addEventListener('change', () => { $('quantity').value = Math.min(999, Math.max(1, Number($('quantity').value) || 1)); renderPrice(); });

  function switchUnitMode(mode) {
    const dims = currentDimensions(); currentUnitMode = mode;
    const unitOptions = mode === 'ft' ? [['ft', 'ft'], ['in', 'in']] : [['m', 'm'], ['cm', 'cm']];
    for (const [id, meters] of [['widthValue', dims.widthM], ['heightValue', dims.heightM]]) {
      const unitSelect = $(id === 'widthValue' ? 'widthUnit' : 'heightUnit');
      unitSelect.innerHTML = unitOptions.map(([value, label]) => `<option value="${value}">${label}</option>`).join('');
      unitSelect.value = mode === 'ft' ? 'ft' : 'm';
      const converted = mode === 'ft' ? meters / 0.3048 : meters;
      $(id).value = Number.isFinite(converted) ? Number(converted.toFixed(3)) : '';
    }
    document.querySelectorAll('.unit-button').forEach(btn => btn.classList.toggle('active', btn.dataset.unit === mode)); renderPrice();
  }
  document.querySelectorAll('.unit-button').forEach(btn => btn.addEventListener('click', () => switchUnitMode(btn.dataset.unit)));

  function renderGallery() {
    const item = galleryImages[galleryIndex]; $('mainProductImage').src = item.src; $('mainProductImage').alt = item.alt;
    $('imageCounter').textContent = `${String(galleryIndex + 1).padStart(2, '0')} / ${String(galleryImages.length).padStart(2, '0')}`;
    document.querySelectorAll('.thumbnail').forEach((button, index) => button.classList.toggle('active', index === galleryIndex));
  }
  $('galleryPrev').addEventListener('click', () => { galleryIndex = (galleryIndex + galleryImages.length - 1) % galleryImages.length; renderGallery(); });
  $('galleryNext').addEventListener('click', () => { galleryIndex = (galleryIndex + 1) % galleryImages.length; renderGallery(); });
  $('thumbnailList').addEventListener('click', e => { const button = e.target.closest('.thumbnail'); if (!button) return; galleryIndex = [...document.querySelectorAll('.thumbnail')].indexOf(button); renderGallery(); });

  function validateArtwork(file) {
    if (!file) return { valid: true, message: '' };
    const allowed = ['image/jpeg', 'image/png', 'application/pdf'];
    const extOk = /\.(jpe?g|png|pdf)$/i.test(file.name);
    if (!allowed.includes(file.type) && !extOk) return { valid: false, message: 'Unsupported file. Please upload a JPG, PNG or PDF.' };
    if (file.size > CONFIG.limits.maxFileMB * 1024 * 1024) return { valid: false, message: `File is too large. Maximum size is ${CONFIG.limits.maxFileMB} MB.` };
    return { valid: true, message: `${file.name} · ${(file.size / 1024 / 1024).toFixed(2)} MB` };
  }
  function setArtwork(file) {
    const result = validateArtwork(file); const status = $('fileStatus');
    if (!result.valid) { selectedArtwork = null; $('artworkFile').value = ''; status.textContent = result.message; status.className = 'file-status error'; return false; }
    selectedArtwork = file ? { name: file.name, size: file.size, type: file.type || 'unknown' } : null;
    status.textContent = file ? `✓ Selected: ${result.message}` : 'No artwork selected yet.'; status.className = file ? 'file-status success' : 'file-status'; return true;
  }
  $('artworkFile').addEventListener('change', e => setArtwork(e.target.files[0] || null));
  const drop = $('uploadZone');
  ['dragenter', 'dragover'].forEach(type => drop.addEventListener(type, e => { e.preventDefault(); drop.classList.add('dragover'); }));
  ['dragleave', 'drop'].forEach(type => drop.addEventListener(type, e => { e.preventDefault(); drop.classList.remove('dragover'); }));
  drop.addEventListener('drop', e => { const file = e.dataTransfer.files[0]; if (!file) return; const transfer = new DataTransfer(); transfer.items.add(file); $('artworkFile').files = transfer.files; setArtwork(file); });

  function getCurrentJob() {
    const dims = currentDimensions(); const finishing = currentFinishing(); const quantity = Math.min(999, Math.max(1, Number($('quantity').value) || 1));
    if (!dimensionLimitsValid(dims)) { $('dimensionError').textContent = `Each side must be between ${CONFIG.limits.minFt} ft and ${CONFIG.limits.maxFt} ft.`; $('widthValue').focus(); return null; }
    const price = calculatePrice({ areaM2: dims.areaM2, material: selectedMaterial, finishing, quantity });
    return { id: uid('JOB'), name: $('jobName').value.trim(), widthM: dims.widthM, heightM: dims.heightM, areaM2: dims.areaM2, material: selectedMaterial, materialName: CONFIG.materials[selectedMaterial].name, finishing, finishingNames: finishing.map(k => CONFIG.finishing[k].name), quantity, artwork: selectedArtwork, unitPrice: price.unitPrice, total: price.total };
  }
  function clearJobDetails() { $('jobName').value = ''; $('quantity').value = '1'; renderPrice(); }
  $('addAnotherJob').addEventListener('click', () => {
    const job = getCurrentJob(); if (!job) return; stagedJobs.push(job); $('jobFeedback').textContent = `${stagedJobs.length} job${stagedJobs.length === 1 ? '' : 's'} ready to add to cart.`; clearJobDetails(); toast('Job added to this order draft. Configure the next job.');
  });
  $('addToCart').addEventListener('click', () => {
    const job = getCurrentJob(); if (!job) return;
    const newItems = [...stagedJobs, job].map(item => ({ ...item, cartId: uid('CART') }));
    cart = [...cart, ...newItems]; stagedJobs = []; $('jobFeedback').textContent = ''; clearJobDetails(); persistCart(); toast(`${newItems.length} banner job${newItems.length === 1 ? '' : 's'} added to cart.`); openCart();
  });
  function renderCart() {
    const count = cart.reduce((sum, item) => sum + item.quantity, 0); const subtotal = cart.reduce((sum, item) => sum + item.total, 0);
    $('cartCount').textContent = String(count); $('drawerCount').textContent = `(${cart.length})`;
    if (!cart.length) {
      $('cartItems').innerHTML = '<div class="empty-state"><span>🛒</span><h3>Your cart is empty</h3><p>Configure a banner and add it to your cart.</p><button class="secondary-button" id="continueShopping">Continue shopping</button></div>';
      $('cartFooter').hidden = true; return;
    }
    $('cartFooter').hidden = false; $('cartSubtotal').textContent = money(subtotal);
    $('cartItems').innerHTML = cart.map((item, index) => `<article class="cart-item" data-cart-id="${safe(item.cartId)}"><div class="cart-item-head"><div class="cart-item-thumb"><img src="assets/images/thumb-hero.jpg" alt="Vinyl banner"></div><div class="cart-item-copy"><h3>${safe(item.name || `Banner job ${index + 1}`)}</h3><p>${safe(item.materialName)}</p><p>${item.widthM.toFixed(2)} m × ${item.heightM.toFixed(2)} m · ${item.areaM2.toFixed(2)} m²</p><p>${safe(item.finishingNames.join(', ') || 'No finishing selected')}</p><p class="cart-artwork-label">Artwork: ${safe(item.artwork?.name || 'Not uploaded')}</p></div><strong class="cart-item-price">${money(item.total)}</strong></div><div class="cart-item-actions"><span class="cart-qty-label">Qty</span><button type="button" data-action="minus" aria-label="Decrease quantity">−</button><strong>${item.quantity}</strong><button type="button" data-action="plus" aria-label="Increase quantity">＋</button><button type="button" data-action="edit">Edit</button><button type="button" class="remove-item" data-action="remove">Remove</button></div></article>`).join('');
  }
  $('cartItems').addEventListener('click', e => {
    const action = e.target.closest('[data-action]'); if (!action) { if (e.target.id === 'continueShopping') closeCart(); return; }
    const itemEl = e.target.closest('[data-cart-id]'); const index = cart.findIndex(item => item.cartId === itemEl?.dataset.cartId); if (index < 0) return;
    const item = cart[index];
    if (action.dataset.action === 'remove') { cart.splice(index, 1); toast('Item removed from cart.'); }
    if (action.dataset.action === 'plus') { item.quantity = Math.min(999, item.quantity + 1); item.total = item.unitPrice * item.quantity; }
    if (action.dataset.action === 'minus') { item.quantity = Math.max(1, item.quantity - 1); item.total = item.unitPrice * item.quantity; }
    if (action.dataset.action === 'edit') { loadJob(item); cart.splice(index, 1); closeCart(); toast('Configuration loaded. Update it and add it to cart.'); }
    persistCart();
  });
  $('cartOpen').addEventListener('click', openCart);

  function loadJob(item) {
    const setDimension = (input, unit, meters) => { $(unit).innerHTML = currentUnitMode === 'ft' ? '<option value="ft">ft</option><option value="in">in</option>' : '<option value="m">m</option><option value="cm">cm</option>'; $(unit).value = currentUnitMode === 'ft' ? 'ft' : 'm'; $(input).value = Number((currentUnitMode === 'ft' ? meters / 0.3048 : meters).toFixed(3)); };
    setDimension('widthValue', 'widthUnit', item.widthM); setDimension('heightValue', 'heightUnit', item.heightM);
    setMaterial(item.material); Object.keys(CONFIG.finishing).forEach(k => { $(k).checked = item.finishing.includes(k); });
    $('jobName').value = item.name || ''; $('quantity').value = item.quantity; selectedArtwork = item.artwork || null;
    $('fileStatus').textContent = selectedArtwork ? `Saved artwork reference: ${selectedArtwork.name} (re-upload required in this session).` : 'No artwork selected yet.';
    $('fileStatus').className = selectedArtwork ? 'file-status success' : 'file-status'; $('artworkFile').value = ''; renderPrice();
  }

  $('saveLater').addEventListener('click', () => {
    const saved = read(STORE.saved, null);
    if (saved) {
      openModal('Saved configuration', `<div class="saved-config"><div><strong>${safe(saved.name || 'Saved banner')}</strong><p class="form-note">${safe(saved.materialName)} · ${saved.widthM.toFixed(2)} m × ${saved.heightM.toFixed(2)} m · ${money(saved.total)}</p></div><button type="button" id="restoreSaved">Restore</button></div><div class="form-grid"><button type="button" class="primary-button" id="replaceSaved">Replace with current</button><button type="button" class="secondary-button" id="clearSaved">Clear saved</button></div><p class="form-note">Artwork files must be uploaded again after restoring a saved configuration.</p>`);
      $('restoreSaved').onclick = () => { loadJob(saved); closeModal(); toast('Saved configuration restored.'); };
      $('replaceSaved').onclick = () => { const job = getCurrentJob(); if (!job) return; delete job.id; write(STORE.saved, job); closeModal(); toast('Saved configuration replaced.'); };
      $('clearSaved').onclick = () => { localStorage.removeItem(STORE.saved); closeModal(); toast('Saved configuration cleared.'); };
      return;
    }
    const job = getCurrentJob(); if (!job) return; delete job.id; write(STORE.saved, job); toast('Configuration saved in this browser.');
  });
  $('emailProof').addEventListener('click', () => openModal('Email proof request', `<div class="admin-note">This control is a frontend demonstration. No email will be sent and no proof is generated by this page. In production, connect this action to your artwork review and email service.</div><div class="checkout-summary"><strong>Current artwork</strong><p>${safe(selectedArtwork?.name || 'No artwork uploaded')}</p></div><button class="primary-button full-width" id="proofAcknowledge" type="button">Understood</button>`));
  $('modalBody').addEventListener('click', e => { if (e.target.id === 'proofAcknowledge') closeModal(); });
  function openSaved() {
    const saved = read(STORE.saved, null);
    if (!saved) { toast('No saved configuration found in this browser.', true); return; }
    openModal('Saved configuration', `<div class="saved-config"><div><strong>${safe(saved.name || 'Banner configuration')}</strong><p class="form-note">${safe(saved.materialName)} · ${saved.widthM.toFixed(2)} m × ${saved.heightM.toFixed(2)} m · ${money(saved.total)}</p></div><button type="button" id="restoreSaved">Restore</button></div><p class="form-note">Artwork files must be uploaded again after restoring a saved configuration.</p>`);
    $('restoreSaved').onclick = () => { loadJob(saved); closeModal(); toast('Saved configuration restored.'); };
  }
  if ($('guidelinesOpen')) $('guidelinesOpen').addEventListener('click', () => openModal('Artwork guidelines', `<div class="guideline-list"><p><strong>Accepted formats</strong><br>JPG, PNG and PDF files.</p><p><strong>File size</strong><br>Maximum ${CONFIG.limits.maxFileMB} MB in this demo.</p><p><strong>Artwork quality</strong><br>Use high-resolution artwork at the intended print size. Keep important text and logos away from trim edges.</p><p><strong>Colour</strong><br>Prepare print-ready artwork using the colour settings requested by your print provider.</p><p class="form-note">These are general demo guidelines. Confirm exact production specifications with the printer.</p><a class="primary-button inline-download" href="artwork-guidelines.txt" download>Download artwork guidelines</a></div>`));
  $('guidelinesDownload').addEventListener('click', () => { const link = document.createElement('a'); link.href = 'artwork-guidelines.txt'; link.download = 'BannerPro-Artwork-Guidelines.txt'; link.click(); });

  async function hashPassword(password, saltHex = null) {
    if (!window.crypto?.subtle) throw new Error('Secure browser hashing is unavailable. Use a modern browser on HTTPS or localhost.');
    const salt = saltHex ? Uint8Array.from(saltHex.match(/.{2}/g).map(v => parseInt(v, 16))) : crypto.getRandomValues(new Uint8Array(16));
    const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
    const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt, iterations: 120000, hash: 'SHA-256' }, key, 256);
    const hash = [...new Uint8Array(bits)].map(b => b.toString(16).padStart(2, '0')).join('');
    const saltText = [...salt].map(b => b.toString(16).padStart(2, '0')).join('');
    return { salt: saltText, hash };
  }
  function currentUser() { const session = read(STORE.session, null); return session ? read(STORE.users, []).find(u => u.email === session.email) || null : null; }
  function updateAccount() { const user = currentUser(); $('accountLabel').textContent = user ? user.name.split(' ')[0] : 'Account'; $('accountOpen').title = user ? `Signed in as ${user.email}` : 'Sign in or create an account'; }
  function openAccount() {
    const user = currentUser();
    if (user) {
      openModal('Your demo account', `<div class="checkout-summary"><strong>${safe(user.name)}</strong><p>${safe(user.email)}</p><p class="form-note">This is a local browser demo account, not a production customer account.</p></div><button class="primary-button full-width" id="signOut">Sign Out</button>`);
      $('signOut').onclick = () => { localStorage.removeItem(STORE.session); updateAccount(); closeModal(); toast('You have signed out.'); };
    } else showAuth('signin');
  }
  function showAuth(mode) {
    const signup = mode === 'signup';
    openModal(signup ? 'Create your account' : 'Sign in to BannerPro', `<p class="form-note">Demo account only. Passwords are hashed in this browser for the demonstration. Do not use a real password.</p><form class="demo-form" id="authForm">${signup ? '<label>Full name<input name="name" autocomplete="name" required minlength="2"></label>' : ''}<label>Email address<input name="email" type="email" autocomplete="email" required></label><label>Password<input name="password" type="password" autocomplete="${signup ? 'new-password' : 'current-password'}" required minlength="8"></label>${signup ? '<label>Confirm password<input name="confirm" type="password" required minlength="8"></label>' : ''}<p class="form-error" id="authError" role="alert"></p><button class="primary-button full-width" type="submit">${signup ? 'Create Account' : 'Sign In'}</button></form><p class="form-switch">${signup ? 'Already have an account?' : 'New to BannerPro?'} <button type="button" id="authSwitch">${signup ? 'Sign in' : 'Create an account'}</button></p>`);
    $('authSwitch').onclick = () => showAuth(signup ? 'signin' : 'signup');
    $('authForm').onsubmit = async e => {
      e.preventDefault(); const fd = new FormData(e.currentTarget); const email = String(fd.get('email')).trim().toLowerCase(); const password = String(fd.get('password'));
      const users = read(STORE.users, []);
      try {
        if (signup) {
          const name = String(fd.get('name')).trim();
          if (name.length < 2 || password.length < 8 || password !== fd.get('confirm')) { $('authError').textContent = 'Enter a name, use at least 8 characters and make both passwords match.'; return; }
          if (users.some(u => u.email === email)) { $('authError').textContent = 'An account with this email already exists in this browser.'; return; }
          users.push({ name, email, passwordHash: await hashPassword(password), createdAt: new Date().toISOString() }); write(STORE.users, users); write(STORE.session, { email }); updateAccount(); closeModal(); toast('Demo account created. You are signed in.');
        } else {
          const user = users.find(u => u.email === email); const hash = user ? await hashPassword(password, user.passwordHash.salt) : null;
          if (!user || user.passwordHash.hash !== hash.hash) { $('authError').textContent = 'Email or password is incorrect.'; return; }
          write(STORE.session, { email }); updateAccount(); closeModal(); toast(`Welcome back, ${user.name.split(' ')[0]}.`);
        }
      } catch (error) { $('authError').textContent = error.message || 'Unable to complete this demo action.'; }
    };
  }
  $('accountOpen').addEventListener('click', openAccount);

  function checkout() {
    if (!cart.length) return; closeCart(); const total = cart.reduce((sum, item) => sum + item.total, 0);
    openModal('Checkout · Demo only', `<div class="admin-note">This is a simulated checkout. No payment is collected, no real order is sent to a print shop, and no shipping is booked.</div><div class="checkout-summary"><strong>Order summary</strong>${cart.map(item => `<p>${safe(item.name || item.materialName)} · Qty ${item.quantity} · ${money(item.total)}</p>`).join('')}<hr><strong>Estimated total: ${money(total)}</strong></div><form class="demo-form" id="checkoutForm"><div class="form-grid"><label>Customer name<input name="name" required autocomplete="name"></label><label>Email address<input name="email" type="email" required autocomplete="email"></label></div><div class="form-grid"><label>Phone number<input name="phone" required autocomplete="tel"></label><label>Country<input name="country" required autocomplete="country-name"></label></div><label>Address<textarea name="address" rows="2" required autocomplete="street-address"></textarea></label><button class="primary-button full-width" type="submit">Submit Demo Order</button><p class="form-error" id="checkoutError" role="alert"></p></form>`);
    const user = currentUser(); if (user) { $('checkoutForm').elements.name.value = user.name; $('checkoutForm').elements.email.value = user.email; }
    $('checkoutForm').onsubmit = e => {
      e.preventDefault(); const fd = new FormData(e.currentTarget); const customer = Object.fromEntries(fd.entries());
      if (!/^\S+@\S+\.\S+$/.test(customer.email)) { $('checkoutError').textContent = 'Enter a valid email address.'; return; }
      const orders = read(STORE.orders, []); const ref = uid('BP'); const order = { ref, date: new Date().toISOString(), customer, items: clone(cart), total };
      orders.unshift(order); write(STORE.orders, orders); cart = []; persistCart(); closeCart();
      openModal('Demo order received', `<div class="success-panel"><span class="success-mark">✓</span><h3>Your demo order has been created</h3><p>Demo order reference</p><div class="order-reference">${safe(ref)}</div><p>Save this reference to try Track Order. No payment or production order has been placed.</p><button class="primary-button full-width" id="trackCreatedOrder" type="button">Track this demo order</button></div>`);
      $('trackCreatedOrder').onclick = () => openTracking(ref);
    };
  }
  $('checkoutOpen').addEventListener('click', checkout);

  function openTracking(prefill = '') {
    const orders = read(STORE.orders, []);
    openModal('Track your order', `<p class="form-note">Search a demo order created in this browser. This is not connected to a shipping carrier.</p><form class="demo-form" id="trackForm"><label>Demo order reference<input name="ref" value="${safe(prefill)}" placeholder="BP-..." required></label><button class="primary-button" type="submit">Find Order</button></form><div id="trackingResult"></div>${orders.length ? `<div class="history-list"><strong>Recent demo orders</strong>${orders.map(o => `<div class="history-item"><button type="button" class="inline-link" data-order-ref="${safe(o.ref)}">${safe(o.ref)}</button><span> · ${new Date(o.date).toLocaleDateString()}</span></div>`).join('')}</div>` : '<p class="form-note">No demo orders have been created yet.</p>'}`);
    function showOrder(ref) {
      const order = read(STORE.orders, []).find(o => o.ref.toLowerCase() === ref.toLowerCase());
      $('trackingResult').innerHTML = order ? `<div class="tracking-card"><h3>${safe(order.ref)}</h3><p>Order date: ${new Date(order.date).toLocaleString()}</p><p>${order.items.length} job(s) · ${money(order.total)}</p><div class="status-flow"><span>✓ Order Received</span><span>Processing</span><span>Completed</span></div><p class="form-note">Status shown for demonstration only.</p></div>` : '<p class="form-error">No matching demo order was found in this browser.</p>';
    }
    $('trackForm').onsubmit = e => { e.preventDefault(); showOrder(String(new FormData(e.currentTarget).get('ref')).trim()); };
    $('modalBody').querySelectorAll('[data-order-ref]').forEach(btn => btn.addEventListener('click', () => showOrder(btn.dataset.orderRef)));
    if (prefill) showOrder(prefill);
  }
  $('trackOpen').addEventListener('click', () => openTracking());

  const FAQS = [
    ['How do I choose banner dimensions?', `Enter the finished width and height. Use ft/in or m/cm. The current demo limit is ${CONFIG.limits.minFt} ft to ${CONFIG.limits.maxFt} ft per side.`],
    ['How is the price calculated?', 'The print area is converted to square metres. The selected material rate and selected finishing surcharges are multiplied by area, then by quantity. Rates shown here are illustrative.'],
    ['Which materials are available?', 'This demo includes 13oz Matte Vinyl, 18oz Heavy Duty and Mesh Banner. In production, an administrator will maintain the material list and rates.'],
    ['What finishing options can I select?', 'Hemmed Edges and Pole Pockets are available in this demo. Grommets / Eyelets are shown as a future option and are currently disabled.'],
    ['Which artwork formats are accepted?', `JPG, PNG and PDF up to ${CONFIG.limits.maxFileMB} MB in this demo. The production server must validate and securely store every upload.`],
    ['What if my artwork is not ready?', 'You can build an estimate without artwork. Upload the finished file before production begins. This frontend demo does not send files to a print shop.'],
    ['How can I add multiple banner jobs?', 'Use Add another job to stage one configuration, then configure another. Add to Cart adds all staged jobs as separate cart lines.'],
    ['How do I check my order?', 'Submit the demo checkout to generate an order reference, then use Track Order. Status updates are simulated.']
  ];
  function openHelp() {
    openModal('Help Center', `<div class="faq-list">${FAQS.map(([q, a]) => `<details><summary>${safe(q)}</summary><p>${safe(a)}</p></details>`).join('')}</div><div class="support-form-wrap"><h3>Contact support</h3><p class="form-note">Simulated support form. No email or real support ticket will be sent.</p><form class="demo-form" id="supportForm"><label>Your name<input name="name" required></label><label>Email address<input name="email" type="email" required></label><label>Subject<select name="subject"><option>Product question</option><option>Artwork assistance</option><option>Pricing question</option><option>Order support</option></select></label><label>Message<textarea name="message" rows="3" minlength="10" required></textarea></label><button class="primary-button" type="submit">Submit Demo Request</button><p class="form-error" id="supportError" role="alert"></p></form><div id="supportHistory"></div></div>`);
    $('supportForm').onsubmit = e => {
      e.preventDefault(); const fd = new FormData(e.currentTarget); const name = String(fd.get('name')).trim(), email = String(fd.get('email')).trim(), message = String(fd.get('message')).trim();
      if (!name || !/^\S+@\S+\.\S+$/.test(email) || message.length < 10) { $('supportError').textContent = 'Enter your name, a valid email and a message of at least 10 characters.'; return; }
      const requests = read(STORE.support, []); const ref = uid('SUP'); requests.unshift({ ref, name, email, subject: fd.get('subject'), message, date: new Date().toISOString() }); write(STORE.support, requests);
      $('supportError').textContent = `Demo request saved. Reference: ${ref}`; $('supportError').className = 'form-success'; e.currentTarget.reset(); renderSupportHistory();
    };
    renderSupportHistory();
  }
  function renderSupportHistory() {
    const target = $('supportHistory'); if (!target) return; const requests = read(STORE.support, []);
    target.innerHTML = requests.length ? `<div class="history-list"><strong>Your saved demo requests</strong>${requests.map(r => `<div class="history-item"><strong>${safe(r.ref)} · ${safe(r.subject)}</strong><span>${safe(r.message)}</span></div>`).join('')}</div>` : '';
  }
  $('helpOpen').addEventListener('click', openHelp); $('helpFooter').addEventListener('click', openHelp);
  $('contactOpen').addEventListener('click', openHelp);
  $('leftHelpOpen').addEventListener('click', openHelp);
  $('searchOpen').addEventListener('click', () => {
    openModal('Search BannerPro', `<form class="demo-form" id="searchForm"><label>Search products and help<input name="query" type="search" placeholder="Try artwork, vinyl, dimensions..." required></label><button class="primary-button" type="submit">Search</button></form><div id="searchResults"></div>`);
    $('searchForm').onsubmit = e => { e.preventDefault(); const q = String(new FormData(e.currentTarget).get('query')).toLowerCase(); const results = [...Object.values(CONFIG.materials).map(m => ({ title: m.name, body: 'Available banner material' })), ...FAQS.map(([title, body]) => ({ title, body }))].filter(x => `${x.title} ${x.body}`.toLowerCase().includes(q)); $('searchResults').innerHTML = results.length ? results.map(x => `<div class="history-item"><strong>${safe(x.title)}</strong><span>${safe(x.body)}</span></div>`).join('') : '<p class="form-note">No matching products or help articles.</p>'; };
  });

  function openAdmin() {
    const field = (label, name, value, step = '0.01') => `<label>${safe(label)}<input name="${safe(name)}" type="number" min="0" step="${step}" value="${Number(value)}" required></label>`;
    let html = `<div class="admin-note">Admin settings are stored in this browser for the contest demo only. A live store must save these settings in PHP/MySQL and recalculate prices on the server.</div><form class="demo-form" id="adminForm"><h3 class="admin-section-title">Dimension limits (feet)</h3><div class="admin-grid">${field('Minimum side (ft)', 'minFt', CONFIG.limits.minFt)}${field('Maximum side (ft)', 'maxFt', CONFIG.limits.maxFt)}${field('Artwork file limit (MB)', 'maxFileMB', CONFIG.limits.maxFileMB, '1')}</div><h3 class="admin-section-title">Material rates (USD / m²)</h3><div class="admin-grid">${Object.entries(CONFIG.materials).map(([key, item]) => `<label class="material-admin-field"><span>Material name</span><input name="material_name_${safe(key)}" value="${safe(item.name)}" required></label>${field(`${item.name} rate (USD / m²)`, `material_rate_${key}`, item.rate)}`).join('')}</div><h3 class="admin-section-title">Add a material</h3><div class="admin-grid"><label>New material name<input name="newMaterialName" placeholder="e.g. Blockout Vinyl"></label><label>New material rate (USD / m²)<input name="newMaterialRate" type="number" min="0" step="0.01" value="0"></label></div><h3 class="admin-section-title">Finishing charges (USD / m²)</h3><div class="admin-grid">${Object.entries(CONFIG.finishing).map(([key, item]) => field(item.name, `finish_${key}`, item.rate)).join('')}</div><div class="form-grid"><button class="primary-button" type="submit">Save demo settings</button><button class="secondary-button" type="button" id="resetAdmin">Reset defaults</button></div><p class="form-error" id="adminError" role="alert"></p></form>`;
    openModal('Admin pricing settings', html);
    $('adminForm').onsubmit = e => {
      e.preventDefault(); const fd = new FormData(e.currentTarget); const minFt = Number(fd.get('minFt')), maxFt = Number(fd.get('maxFt')), maxFileMB = Number(fd.get('maxFileMB'));
      if (!(minFt > 0 && maxFt > minFt && maxFileMB > 0)) { $('adminError').textContent = 'Enter valid positive limits. Maximum must exceed minimum.'; return; }
      const next = clone(CONFIG); next.limits = { minFt, maxFt, maxFileMB };
      for (const key of Object.keys(next.materials)) { const rate = Number(fd.get(`material_rate_${key}`)); const name = String(fd.get(`material_name_${key}`) || '').trim(); if (!name || !Number.isFinite(rate) || rate < 0) { $('adminError').textContent = 'Enter a material name and a valid non-negative rate.'; return; } next.materials[key].name = name; next.materials[key].rate = rate; }
      const newName = String(fd.get('newMaterialName') || '').trim(); const newRate = Number(fd.get('newMaterialRate'));
      if (newName) { if (!Number.isFinite(newRate) || newRate < 0) { $('adminError').textContent = 'Enter a valid rate for the new material.'; return; } const key = `custom_${newName.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '')}_${Date.now().toString(36)}`; next.materials[key] = { name: newName, rate: newRate }; selectedMaterial = key; }
      for (const key of Object.keys(next.finishing)) { const rate = Number(fd.get(`finish_${key}`)); if (!Number.isFinite(rate) || rate < 0) { $('adminError').textContent = 'Finishing charges must be zero or higher.'; return; } next.finishing[key].rate = rate; }
      CONFIG = next; write(STORE.config, CONFIG); renderAdminLabels(); renderPrice(); closeModal(); toast('Demo pricing settings saved in this browser.');
    };
    $('resetAdmin').onclick = () => { CONFIG = clone(DEFAULTS); localStorage.removeItem(STORE.config); renderAdminLabels(); renderPrice(); closeModal(); toast('Demo settings reset to illustrative defaults.'); };
  }
  $('adminOpen').addEventListener('click', openAdmin);
  const nav = document.querySelector('.main-nav'); $('mobileMenu').addEventListener('click', () => nav.classList.toggle('open'));
  nav.querySelectorAll('a').forEach(link => link.addEventListener('click', () => nav.classList.remove('open')));

  const pendingEdit = sessionStorage.getItem('bannerpro_edit_job_v2');
  if (pendingEdit) { try { const item = JSON.parse(pendingEdit); loadJob(item); sessionStorage.removeItem('bannerpro_edit_job_v2'); } catch { sessionStorage.removeItem('bannerpro_edit_job_v2'); } }
  renderAdminLabels(); renderPrice(); renderCart(); updateAccount(); renderGallery();
})();
