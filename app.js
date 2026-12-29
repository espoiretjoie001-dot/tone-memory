let brands = [];
let currentBrand = null;
let currentPack = null;
let currentAudio = null;
let objectUrls = [];

const homeEl = document.getElementById('home');
const brandPageEl = document.getElementById('brandPage');
const modelPageEl = document.getElementById('modelPage');
const brandsEl = document.getElementById('brands');
const modelsEl = document.getElementById('models');
const statusEl = document.getElementById('status');
const homeStatus = document.getElementById('homeStatus');
const progressBox = document.getElementById('progressBox');
const bar = document.getElementById('bar');
const percentEl = document.getElementById('percent');
const fileNameEl = document.getElementById('fileName');
const downloadBtn = document.getElementById('downloadBtn');
const deleteBtn = document.getElementById('deleteBtn');

function openDB() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open('tone-memory-db', 1);
    req.onupgradeneeded = () => req.result.createObjectStore('files');
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function dbSet(key, value) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('files', 'readwrite');
    tx.objectStore('files').put(value, key);
    tx.oncomplete = resolve;
    tx.onerror = () => reject(tx.error);
  });
}

async function dbGet(key) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const req = db.transaction('files').objectStore('files').get(key);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function dbDelete(key) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('files', 'readwrite');
    tx.objectStore('files').delete(key);
    tx.oncomplete = resolve;
    tx.onerror = () => reject(tx.error);
  });
}

function setProgress(done, total, label) {
  const p = total ? Math.round(done / total * 100) : 0;
  progressBox.style.display = 'block';
  percentEl.style.display = 'block';
  bar.style.width = p + '%';
  percentEl.textContent = p + '%';
  fileNameEl.textContent = label || '';
}

function hideProgress() {
  progressBox.style.display = 'none';
  percentEl.style.display = 'none';
  fileNameEl.textContent = '';
  bar.style.width = '0%';
}

async function loadBrands() {
  try {
    const res = await fetch('data/brands.json?t=' + Date.now());
    if (!res.ok) throw new Error('ما لقيناش data/brands.json');
    const data = await res.json();
    brands = data.brands;
    homeStatus.textContent = '';
    renderBrands();
  } catch (error) {
    homeStatus.innerHTML = '<span class="error">' + error.message + '</span>';
  }
}

function renderBrands() {
  const q = document.getElementById('search').value.trim().toLowerCase();
  brandsEl.innerHTML = '';

  brands
    .filter(b => b.name.toLowerCase().includes(q))
    .forEach(brand => {
      const card = document.createElement('div');
      card.className = 'card brandCard';
      card.innerHTML =
        '<div class="brandName">' + brand.name + '</div>' +
        '<div class="small">اضغط لعرض الموديلات</div>';
      card.onclick = () => openBrand(brand);
      brandsEl.appendChild(card);
    });
}

async function openBrand(brand) {
  currentBrand = brand;
  currentPack = null;
  homeEl.classList.add('hidden');
  modelPageEl.classList.add('hidden');
  brandPageEl.classList.remove('hidden');
  document.getElementById('brandTitle').textContent = brand.name;
  downloadBtn.textContent = '⬇ حمل حزمة ' + brand.name + ' كاملة';
  hideProgress();
  modelsEl.innerHTML = '';

  const cached = await dbGet('pack:' + brand.id);

  if (cached) {
    currentPack = cached;
    statusEl.innerHTML =
      '<span class="success">الحزمة محفوظة وجاهزة بلا إنترنت ✓</span>';
    await renderModels();
  } else {
    statusEl.innerHTML =
      'حزمة <b>' + brand.name + '</b> مازال ما تحملاتش.<br>' +
      'اضغط زر التحميل باش تحمل الصور والنغمات المتوفرة وتتحقق منها كاملة.';
  }
}

function goHome() {
  brandPageEl.classList.add('hidden');
  modelPageEl.classList.add('hidden');
  homeEl.classList.remove('hidden');
}

function backToBrand() {
  modelPageEl.classList.add('hidden');
  brandPageEl.classList.remove('hidden');
}
