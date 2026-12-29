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

async function fetchImage(model) {
  if (model.image) {
    const res = await fetch(model.image);
    if (!res.ok) return null;
    const blob = await res.blob();
    return blob.size ? blob : null;
  }

  const params = new URLSearchParams({
    action: 'query',
    generator: 'search',
    gsrsearch: model.name + ' filetype:bitmap',
    gsrnamespace: '6',
    gsrlimit: '20',
    prop: 'imageinfo',
    iiprop: 'url|mime',
    iiurlwidth: '500',
    format: 'json',
    origin: '*'
  });

  const res = await fetch(
    'https://commons.wikimedia.org/w/api.php?' + params
  );
  if (!res.ok) return null;

  const data = await res.json();
  const pages = Object.values(data.query?.pages || {});

  const candidates = pages
    .map(page => ({
      title: page.title || '',
      info: page.imageinfo?.[0]
    }))
    .filter(x => x.info)
    .filter(x =>
      x.info.mime === 'image/jpeg' ||
      x.info.mime === 'image/png'
    )
    .filter(x =>
      !/logo|icon|diagram|box|package|manual|advert/i.test(x.title)
    );

  for (const item of candidates) {
    const url = item.info.thumburl || item.info.url;
    if (!url) continue;

    try {
      const imgRes = await fetch(url);
      if (!imgRes.ok) continue;
      const blob = await imgRes.blob();
      if (blob.size > 5000) return blob;
    } catch (e) {}
  }

  return null;
}

async function downloadBrand() {
  downloadBtn.disabled = true;
  deleteBtn.disabled = true;
  modelsEl.innerHTML = '';

  try {
    setProgress(
      0,
      1,
      'كنحملو ملف بيانات ' + currentBrand.name + '...'
    );

    const res = await fetch(
      currentBrand.data + '?t=' + Date.now(),
      { cache: 'no-store' }
    );

    if (!res.ok) {
      throw new Error(
        'ملف بيانات ' + currentBrand.name +
        ' مازال ما تصايبش: ' + currentBrand.data
      );
    }

    const pack = await res.json();
    const availableTones = [];

    pack.models.forEach(model => {
      (model.tones || [])
        .filter(t => t.available)
        .forEach(t => availableTones.push(t));
    });

    const total = pack.models.length + availableTones.length;
    let done = 0;
    const images = new Map();
    const tones = new Map();
    const missingImages = [];

    setProgress(
      done,
      total,
      'تم العثور على ' + pack.models.length +
      ' موديل و' + availableTones.length + ' نغمة متوفرة'
    );

    for (const model of pack.models) {
      setProgress(done, total, 'كنحملو صورة ' + model.name);

      const blob = await fetchImage(model);
      if (blob) images.set(model.id, blob);
      else missingImages.push(model.name);

      done++;
      setProgress(done, total, 'تكمل ' + done + ' من ' + total);
    }

    for (const tone of availableTones) {
      setProgress(done, total, 'كنحملو نغمة ' + tone.name);

      const toneRes = await fetch(tone.file, { cache: 'no-store' });
      if (!toneRes.ok) {
        throw new Error(
          'فشل تحميل نغمة ' + tone.name + ': ' + tone.file
        );
      }

      const blob = await toneRes.blob();
      if (!blob.size) {
        throw new Error('ملف النغمة خاوي: ' + tone.name);
      }

      tones.set(tone.file, blob);
      done++;
      setProgress(done, total, 'تكمل ' + done + ' من ' + total);
    }

    statusEl.textContent = 'كنحفظو الحزمة في الهاتف...';

    for (const [id, blob] of images) {
      await dbSet('image:' + pack.id + ':' + id, blob);
    }

    for (const [file, blob] of tones) {
      await dbSet('file:' + file, blob);
    }

    await dbSet('pack:' + pack.id, pack);
    currentPack = pack;

    setProgress(total, total, 'اكتمل التحميل ✓');
    statusEl.innerHTML =
      '<span class="success">اكتمل تحميل الحزمة كاملة ✓</span>';

    await renderModels();

    if (missingImages.length) {
      statusEl.innerHTML +=
        '<br><span class="error">ما لقيناش صور: ' +
        missingImages.join('، ') +
        '</span>';
    }

    setTimeout(hideProgress, 1400);

  } catch (error) {
    hideProgress();
    statusEl.innerHTML =
      '<span class="error">ما كملش التحميل</span><br>' +
      error.message +
      '<br>ما تحفظات حتى حزمة ناقصة.';
  } finally {
    downloadBtn.disabled = false;
    deleteBtn.disabled = false;
  }
}

async function renderModels() {
  modelsEl.innerHTML = '';
  objectUrls.forEach(u => URL.revokeObjectURL(u));
  objectUrls = [];

  for (const model of currentPack.models) {
    const blob = await dbGet(
      'image:' + currentPack.id + ':' + model.id
    );
    const url = blob ? URL.createObjectURL(blob) : '';
    if (url) objectUrls.push(url);

    const available =
      (model.tones || []).filter(t => t.available).length;
    const total = (model.tones || []).length;

    const card = document.createElement('div');
    card.className = 'card';
    card.innerHTML = `
      ${url
        ? `<img class="modelImg" src="${url}">`
        : `<div class="modelImg noImg">بلا صورة</div>`}
      <div class="modelName">${model.name}</div>
      <div class="small">
        ${model.year || ''}<br>
        ${available} من ${total} نغمة متوفرة
      </div>
    `;

    card.onclick = () => openModel(model, url);
    modelsEl.appendChild(card);
  }
}

function openModel(model, imgUrl) {
  brandPageEl.classList.add('hidden');
  modelPageEl.classList.remove('hidden');

  const detail = document.getElementById('modelDetail');
  const tones = model.tones || [];

  detail.innerHTML = `
    <div class="box">
      <h2>${model.name}</h2>
      <div class="small">
        سنة الإصدار: ${model.year || 'غير معروفة'}
      </div>
      ${imgUrl
        ? `<img class="detailImg" src="${imgUrl}" style="margin-top:12px">`
        : ''}
      <div id="tones"></div>
      ${tones.length
        ? ''
        : '<div class="status" style="margin-top:14px">نغمات هذا الموديل مازال ما تزادت في ملف البيانات.</div>'}
    </div>
  `;

  const tonesEl = document.getElementById('tones');

  tones.forEach(tone => {
    const row = document.createElement('div');
    row.className =
      'tone' + (tone.available ? '' : ' unavailable');

    row.innerHTML = `
      <span>${tone.name}</span>
      <button ${tone.available ? '' : 'disabled'}>
        ${tone.available ? '▶ اسمع' : 'مازال ما ترفعاتش'}
      </button>
    `;

    if (tone.available) {
      row.querySelector('button').onclick = async e => {
        if (currentAudio) {
          currentAudio.pause();
          currentAudio = null;
          e.target.textContent = '▶ اسمع';
          return;
        }

        const blob = await dbGet('file:' + tone.file);

        if (!blob) {
          alert('هذه النغمة ما محفوظةش. عاود حمل الحزمة.');
          return;
        }

        const url = URL.createObjectURL(blob);
        objectUrls.push(url);
        currentAudio = new Audio(url);
        await currentAudio.play();
        e.target.textContent = '■ وقف';

        currentAudio.onended = () => {
          e.target.textContent = '▶ اسمع';
          currentAudio = null;
        };
      };
    }

    tonesEl.appendChild(row);
  });
}

async function deleteBrand() {
  if (!currentBrand) return;

  const pack =
    currentPack || await dbGet('pack:' + currentBrand.id);

  if (pack) {
    for (const model of pack.models) {
      await dbDelete('image:' + pack.id + ':' + model.id);

      for (const tone of model.tones || []) {
        await dbDelete('file:' + tone.file);
      }
    }
  }

  await dbDelete('pack:' + currentBrand.id);
  currentPack = null;
  modelsEl.innerHTML = '';
  hideProgress();
  statusEl.textContent =
    'تحذفات حزمة ' + currentBrand.name + ' من الهاتف.';
}

document.getElementById('search').oninput = renderBrands;
downloadBtn.onclick = downloadBrand;
deleteBtn.onclick = deleteBrand;

loadBrands();
