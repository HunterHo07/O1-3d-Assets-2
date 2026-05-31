import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import './styles.css';

document.querySelector('#app').innerHTML = `
  <div class="app-shell">
    <header class="page-header">
      <div>
        <p class="eyebrow">RunJian 3D Model Catalog</p>
        <h1>All project 3D models</h1>
        <p class="page-copy">Every asset renders directly in the homepage gallery. No selection step required.</p>
      </div>
      <div class="viewer-count">
        <span id="modelCount">0</span>
        <small>models</small>
      </div>
    </header>

    <section class="toolbar-panel">
      <div class="catalog-toolbar">
        <label>
          <span>Search</span>
          <input id="search" type="search" placeholder="project or model name" />
        </label>
        <label>
          <span>Category</span>
          <select id="categoryFilter"></select>
        </label>
        <label>
          <span>Visual tier</span>
          <select id="tierFilter"></select>
        </label>
      </div>
      <div class="stats-row">
        <div><span>Shown</span><strong id="shownCount">0</strong></div>
        <div><span>Total meshes</span><strong id="meshCount">0</strong></div>
        <div><span>Total materials</span><strong id="materialCount">0</strong></div>
        <div><span>Total triangles</span><strong id="triangleCount">0</strong></div>
      </div>
    </section>

    <main id="cards" class="cards"></main>
  </div>
`;

const catalog = await fetch('/model-catalog.json').then((response) => response.json());
const loader = new GLTFLoader();

const modelCount = document.querySelector('#modelCount');
const shownCount = document.querySelector('#shownCount');
const meshCount = document.querySelector('#meshCount');
const materialCount = document.querySelector('#materialCount');
const triangleCount = document.querySelector('#triangleCount');
const search = document.querySelector('#search');
const categoryFilter = document.querySelector('#categoryFilter');
const tierFilter = document.querySelector('#tierFilter');
const cards = document.querySelector('#cards');

const categoryRank = {
  'building candidate': 6,
  'world scene': 5,
  'interior scene': 4,
  'industrial asset': 3,
  'grid asset': 3,
  'solar asset': 3,
  'agent prop': 2,
  'scene asset': 1,
  'concept blockout': 0
};

const tierRank = {
  refined: 5,
  stylized: 4,
  catalog: 3,
  reference: 2,
  blockout: 1
};

const models = [...catalog.models].sort((a, b) => {
  const heroRank = Number(b.isHeroCandidate) - Number(a.isHeroCandidate);
  if (heroRank !== 0) return heroRank;
  const visualTierRank = (tierRank[b.visualTier] ?? 0) - (tierRank[a.visualTier] ?? 0);
  if (visualTierRank !== 0) return visualTierRank;
  const assetTypeRank = (categoryRank[b.assetType] ?? 0) - (categoryRank[a.assetType] ?? 0);
  if (assetTypeRank !== 0) return assetTypeRank;
  return (b.trianglesEstimated ?? 0) - (a.trianglesEstimated ?? 0);
});

modelCount.textContent = models.length.toLocaleString();

for (const category of ['all', ...catalog.categories]) {
  const option = document.createElement('option');
  option.value = category;
  option.textContent = category === 'all' ? 'All categories' : category;
  categoryFilter.append(option);
}

for (const tier of ['all', ...(catalog.visualTiers ?? [])]) {
  const option = document.createElement('option');
  option.value = tier;
  option.textContent = tier === 'all' ? 'All tiers' : tier;
  tierFilter.append(option);
}

const previewStates = new Map();
let observer = null;

function formatNumber(value) {
  return Number.isFinite(value) ? value.toLocaleString() : 'n/a';
}

function formatSize(bytes) {
  if (!Number.isFinite(bytes)) return 'n/a';
  return `${(bytes / 1048576).toFixed(2)} MB`;
}

function modelMatches(model, term, category, tier) {
  const matchesCategory = category === 'all' || model.category === category;
  const matchesTier = tier === 'all' || model.visualTier === tier;
  const haystack = `${model.displayName} ${model.projectName} ${model.modelName} ${model.category} ${model.locationLabel} ${model.assetType} ${model.visualTier}`.toLowerCase();
  return matchesCategory && matchesTier && haystack.includes(term);
}

function updateStats(filtered) {
  shownCount.textContent = filtered.length.toLocaleString();
  meshCount.textContent = formatNumber(filtered.reduce((sum, model) => sum + (model.meshes ?? 0), 0));
  materialCount.textContent = formatNumber(filtered.reduce((sum, model) => sum + (model.materials ?? 0), 0));
  triangleCount.textContent = formatNumber(filtered.reduce((sum, model) => sum + (model.trianglesEstimated ?? 0), 0));
}

function disposeObject(object) {
  object.traverse((node) => {
    if (!node.isMesh) return;
    node.geometry?.dispose();
    const materials = Array.isArray(node.material) ? node.material : [node.material];
    for (const material of materials) {
      if (!material) continue;
      for (const value of Object.values(material)) {
        if (value?.isTexture) value.dispose();
      }
      material.dispose();
    }
  });
}

function disposePreview(state) {
  state.disposed = true;
  state.renderer.dispose();
  disposeObject(state.assetRoot);
}

function clearPreviews() {
  observer?.disconnect();
  for (const state of previewStates.values()) disposePreview(state);
  previewStates.clear();
}

function createCard(model) {
  const article = document.createElement('article');
  article.className = 'model-card';
  article.dataset.model = model.id;
  article.innerHTML = `
    <div class="preview-shell">
      <canvas class="preview-canvas"></canvas>
      <div class="preview-overlay">
        <span class="card-tier">${model.visualTier}</span>
        <span class="card-type">${model.assetType}</span>
      </div>
      <div class="preview-status">Rendering preview…</div>
    </div>
    <div class="card-body">
      <strong>${model.displayName}</strong>
      <small>${model.description}</small>
      <span class="card-location">${model.locationLabel}</span>
      <span class="card-meta">${formatNumber(model.trianglesEstimated)} tris · ${formatSize(model.sizeBytes)}</span>
    </div>
  `;
  if (model.visualTier === 'blockout' || model.visualTier === 'reference') {
    const note = document.createElement('p');
    note.className = 'card-note';
    note.textContent = model.visualTier === 'blockout'
      ? 'Rough blockout. Layout only.'
      : 'Reference import. Comparison only.';
    article.querySelector('.card-body').append(note);
  }
  return article;
}

function createPreviewState(card, model, gltf) {
  const canvas = card.querySelector('.preview-canvas');
  const status = card.querySelector('.preview-status');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#dbe7ee');

  const hemi = new THREE.HemisphereLight('#fff8f0', '#88a1b1', 2.1);
  scene.add(hemi);

  const key = new THREE.DirectionalLight('#ffffff', 2.2);
  key.position.set(10, 16, 14);
  scene.add(key);

  const fill = new THREE.DirectionalLight('#ffc974', 0.65);
  fill.position.set(-8, 6, -8);
  scene.add(fill);

  const camera = new THREE.PerspectiveCamera(34, 1, 0.01, 100000);
  const pivot = new THREE.Group();
  scene.add(pivot);

  const assetRoot = gltf.scene;
  assetRoot.traverse((node) => {
    if (!node.isMesh) return;
    node.castShadow = false;
    node.receiveShadow = false;
  });

  const box = new THREE.Box3().setFromObject(assetRoot);
  const sphere = box.getBoundingSphere(new THREE.Sphere());
  assetRoot.position.sub(sphere.center);
  pivot.add(assetRoot);

  const radius = Math.max(1, sphere.radius);
  camera.position.set(radius * 1.55, radius * 0.9, radius * 1.8);
  camera.lookAt(0, 0, 0);
  camera.near = Math.max(0.01, radius / 500);
  camera.far = Math.max(1000, radius * 12);
  camera.updateProjectionMatrix();

  status.textContent = '';
  status.hidden = true;

  return {
    card,
    model,
    canvas,
    renderer,
    scene,
    camera,
    pivot,
    assetRoot,
    radius,
    visible: false,
    disposed: false
  };
}

async function ensurePreview(card, model) {
  if (previewStates.has(model.id)) {
    previewStates.get(model.id).visible = true;
    return;
  }

  const status = card.querySelector('.preview-status');
  try {
    const gltf = await loader.loadAsync(`/${model.publicPath}`);
    if (!card.isConnected) {
      disposeObject(gltf.scene);
      return;
    }
    const state = createPreviewState(card, model, gltf);
    previewStates.set(model.id, state);
    state.visible = true;
    resizePreview(state);
  } catch (error) {
    status.textContent = 'Preview failed';
    console.error(error);
  }
}

function resizePreview(state) {
  const width = state.canvas.clientWidth;
  const height = state.canvas.clientHeight;
  if (!width || !height) return;
  state.renderer.setSize(width, height, false);
  state.camera.aspect = width / height;
  state.camera.updateProjectionMatrix();
}

function renderCards() {
  clearPreviews();

  const term = search.value.trim().toLowerCase();
  const category = categoryFilter.value || 'all';
  const tier = tierFilter.value || 'all';
  const filtered = models.filter((model) => modelMatches(model, term, category, tier));
  updateStats(filtered);

  cards.innerHTML = '';
  const fragment = document.createDocumentFragment();
  for (const model of filtered) fragment.append(createCard(model));
  cards.append(fragment);

  observer = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      const model = filtered.find((item) => item.id === entry.target.dataset.model);
      if (!model) continue;
      if (entry.isIntersecting) {
        ensurePreview(entry.target, model);
      } else if (previewStates.has(model.id)) {
        previewStates.get(model.id).visible = false;
      }
    }
  }, { root: null, rootMargin: '300px 0px' });

  for (const card of cards.querySelectorAll('.model-card')) observer.observe(card);
}

function animate() {
  for (const state of previewStates.values()) {
    if (state.disposed || !state.visible) continue;
    resizePreview(state);
    state.pivot.rotation.y += 0.0035;
    state.renderer.render(state.scene, state.camera);
  }
  requestAnimationFrame(animate);
}

search.addEventListener('input', renderCards);
categoryFilter.addEventListener('change', renderCards);
tierFilter.addEventListener('change', renderCards);
window.addEventListener('resize', () => {
  for (const state of previewStates.values()) resizePreview(state);
});

renderCards();
animate();
