import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { basename, dirname, extname, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const appRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const repoRoot = resolve(appRoot, '..');
const outDir = resolve(appRoot, 'public/catalog-glb');
const reportDir = resolve(appRoot, 'public/reports');
const validator = '/Users/workwork/.codex/skills/gltf-asset-pipeline/scripts/validate_glb.mjs';

const sourceRoots = [
  resolve(repoRoot, 'Assets'),
  resolve(repoRoot, 'RJ-1/Assets'),
  resolve(repoRoot, 'RJ-3/app/Assets')
];

const excludedParts = new Set(['node_modules', 'build', 'dist', '.svelte-kit', '.vercel']);

function walk(dir, files = []) {
  if (!existsSync(dir)) return files;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (excludedParts.has(entry.name)) continue;
    const full = resolve(dir, entry.name);
    if (entry.isDirectory()) walk(full, files);
    if (entry.isFile() && entry.name.toLowerCase().endsWith('.glb')) files.push(full);
  }
  return files;
}

function slugify(value) {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 96);
}

function titleCase(value) {
  return value
    .replace(/[-_]+/g, ' ')
    .replace(/\b\w/g, (match) => match.toUpperCase());
}

function labelSegment(value) {
  return titleCase(String(value || 'model').split('/').filter(Boolean).at(-1) || 'model');
}

function inferVisualTier(relativePath, trianglesEstimated) {
  const lower = relativePath.toLowerCase();
  if (/final-premium-import-ready|rj3-final-modeling-pass|runjian-hero-quality-comparison/.test(lower)) return 'refined';
  if (/high-quality-.*reference/.test(lower)) return 'reference';
  if (/lowpoly|q-style|choice-2/.test(lower)) return 'stylized';
  if (/assets\/glb\//.test(lower)) return 'blockout';
  if (/downloaded-energy-models/.test(lower)) return 'catalog';
  if (Number.isFinite(trianglesEstimated) && trianglesEstimated < 900) return 'blockout';
  return 'catalog';
}

function inferAssetType({ category, modelName, section, relativePath, visualTier }) {
  const lower = `${relativePath} ${modelName} ${section}`.toLowerCase();
  if (visualTier === 'blockout') return 'concept blockout';
  if (/world|big map|terrain/.test(lower) || category === 'world / map') return 'world scene';
  if (/interior|room|floor|bay/.test(lower) || category === 'interior') return 'interior scene';
  if (/landmark|campus|hq|command|office|outpost/.test(lower) || category === 'building / control') return 'building candidate';
  if (/substation|battery|tower|grid|storage|line/.test(lower) || category === 'grid / storage') return 'grid asset';
  if (/factory|power|plant|industrial/.test(lower) || category === 'power / industrial') return 'industrial asset';
  if (/drone|truck|vehicle|worker|robot|agent|camera|cart/.test(lower) || category === 'agent / operations') return 'agent prop';
  if (/solar|panel/.test(lower) || category === 'solar') return 'solar asset';
  return 'scene asset';
}

function buildDescription(meta, visualTier, assetType) {
  if (visualTier === 'blockout') {
    return `${titleCase(meta.modelName)} from ${meta.projectName}; rough blockout used for layout, not a finished production building.`;
  }
  if (visualTier === 'reference') {
    return `${titleCase(meta.modelName)} from ${meta.projectName}; external reference asset for look and proportion checks.`;
  }
  if (visualTier === 'stylized') {
    return `${titleCase(meta.modelName)} from ${meta.projectName}; stylized simworld ${assetType}.`;
  }
  if (visualTier === 'refined') {
    return `${titleCase(meta.modelName)} from ${meta.projectName}; refined ${assetType} prepared as a presentation candidate.`;
  }
  return `${titleCase(meta.modelName)} from ${meta.projectName}; catalog ${assetType}.`;
}

function classify(filePath) {
  const relativePath = relative(repoRoot, filePath);
  const parts = relativePath.split('/');
  const fileBase = basename(filePath, extname(filePath));
  const lower = relativePath.toLowerCase();

  let projectName = parts[0] ?? 'R1';
  let sourceSet = 'root';
  let section = 'model';

  if (parts[0] === 'Assets') {
    if (parts[1] === 'sets') {
      projectName = parts[2] ?? 'Assets';
      sourceSet = parts[2] ?? 'set';
      const glbIndex = parts.indexOf('glb');
      section = glbIndex >= 0 ? parts.slice(glbIndex + 1, -1).join('/') || 'glb' : 'glb';
    } else if (parts[1] === 'downloaded-energy-models-2026-05-31') {
      projectName = 'downloaded-energy-models';
      sourceSet = parts[1];
      section = parts.slice(3, -1).join('/') || 'models';
    } else if (parts[1] === 'glb') {
      projectName = 'R1-root-assets';
      sourceSet = 'Assets/glb';
      section = 'root-glb';
    } else {
      projectName = `Assets-${parts[1] ?? 'misc'}`;
      sourceSet = parts.slice(0, 2).join('/');
      section = parts.slice(2, -1).join('/') || 'model';
    }
  }

  if (parts[0] === 'RJ-1') {
    projectName = `RJ-1-${parts[3] ?? 'assets'}`;
    sourceSet = parts.slice(0, 4).join('/');
    const glbIndex = parts.indexOf('glb');
    section = glbIndex >= 0 ? parts.slice(glbIndex + 1, -1).join('/') || 'glb' : 'glb';
  }

  if (parts[0] === 'RJ-3') {
    projectName = `RJ-3-${parts[4] ?? 'assets'}`;
    sourceSet = parts.slice(0, 5).join('/');
    const glbIndex = parts.indexOf('glb');
    section = glbIndex >= 0 ? parts.slice(glbIndex + 1, -1).join('/') || 'glb' : 'glb';
  }

  let category = 'model';
  if (/hq|office|building|campus|command|control/.test(lower)) category = 'building / control';
  if (/solar|panel/.test(lower)) category = 'solar';
  if (/substation|tower|grid|line|microgrid|battery|storage/.test(lower)) category = 'grid / storage';
  if (/power|factory|industrial|plant/.test(lower)) category = 'power / industrial';
  if (/drone|truck|vehicle|worker|operator|robot|agent|camera|cart/.test(lower)) category = 'agent / operations';
  if (/world|terrain|map|road|mountain/.test(lower)) category = 'world / map';
  if (/interior|floor|room|bay|dispatch/.test(lower)) category = 'interior';
  if (/tree|bench|park|satellite|antenna|screen|box/.test(lower)) category = 'prop / environment';

  return {
    relativePath,
    projectName,
    sourceSet,
    section,
    modelName: fileBase,
    displayName: `${projectName}-${fileBase}`,
    category,
    description: `${titleCase(fileBase)} from ${projectName}; catalog group ${labelSegment(section)}.`,
    locationLabel: `${projectName} / ${labelSegment(section)}`
  };
}

function validate(filePath) {
  try {
    return JSON.parse(execFileSync('node', [validator, filePath], { encoding: 'utf8' }));
  } catch (error) {
    return {
      sizeBytes: statSync(filePath).size,
      nodes: null,
      meshes: null,
      materials: null,
      vertices: null,
      trianglesEstimated: null,
      warnings: [String(error.message ?? error)]
    };
  }
}

const sourceFiles = sourceRoots.flatMap((root) => walk(root)).sort();

if (sourceFiles.length === 0 && existsSync(resolve(appRoot, 'public/model-catalog.json'))) {
  const existing = JSON.parse(readFileSync(resolve(appRoot, 'public/model-catalog.json'), 'utf8'));
  console.log(`Preserved ${existing.modelCount ?? existing.models?.length ?? 0} catalog models.`);
  process.exit(0);
}

rmSync(outDir, { recursive: true, force: true });
mkdirSync(outDir, { recursive: true });
mkdirSync(reportDir, { recursive: true });

const usedSlugs = new Map();
const models = sourceFiles.map((filePath, index) => {
  const meta = classify(filePath);
  const baseSlug = slugify(`${meta.projectName}-${meta.section}-${meta.modelName}`) || `model-${index + 1}`;
  const count = usedSlugs.get(baseSlug) ?? 0;
  usedSlugs.set(baseSlug, count + 1);
  const slug = count === 0 ? baseSlug : `${baseSlug}-${count + 1}`;
  const publicPath = `catalog-glb/${slug}.glb`;
  copyFileSync(filePath, resolve(appRoot, 'public', publicPath));
  const stats = validate(filePath);
  const visualTier = inferVisualTier(meta.relativePath, stats.trianglesEstimated);
  const assetType = inferAssetType({ ...meta, visualTier });
  const isHeroCandidate = visualTier === 'refined' && assetType === 'building candidate';
  return {
    id: slug,
    displayName: meta.displayName,
    projectName: meta.projectName,
    modelName: meta.modelName,
    category: meta.category,
    assetType,
    visualTier,
    isHeroCandidate,
    section: meta.section,
    description: buildDescription(meta, visualTier, assetType),
    locationLabel: meta.locationLabel,
    publicPath,
    sizeBytes: stats.sizeBytes,
    nodes: stats.nodes,
    meshes: stats.meshes,
    materials: stats.materials,
    vertices: stats.vertices,
    trianglesEstimated: stats.trianglesEstimated,
    warnings: stats.warnings ?? []
  };
});

const summary = {
  generatedAt: new Date().toISOString(),
  sourceRoots: sourceRoots.map((root) => relative(repoRoot, root)),
  modelCount: models.length,
  categories: [...new Set(models.map((model) => model.category))].sort(),
  visualTiers: [...new Set(models.map((model) => model.visualTier))].sort(),
  models
};

writeFileSync(resolve(appRoot, 'public/model-catalog.json'), `${JSON.stringify(summary, null, 2)}\n`);
writeFileSync(resolve(reportDir, 'model-catalog-summary.json'), `${JSON.stringify({
  generatedAt: summary.generatedAt,
  modelCount: summary.modelCount,
  categories: summary.categories,
  invalidCount: models.filter((model) => model.warnings.length > 0).length
}, null, 2)}\n`);

console.log(`Generated ${models.length} catalog models.`);
