export function offlineWorkerAllowed(production: boolean, hostname: string, framed: boolean, search: string) {
  const host = hostname.toLowerCase();
  const firstLabel = host.split('.')[0] ?? '';
  const lovableDomain = /\.(lovable\.app|gpt-eng\.com|gptengineer\.run)$/.test(host);
  const previewLabel = /^(?:id-preview|preview)(?:-[a-z0-9]+)?--.+$/.test(firstLabel);
  const developmentLabel = /^project--.+-dev$/.test(firstLabel);
  const restrictedDomain = /(^|\.)(lovableproject\.com|lovableproject-dev\.com|beta\.lovable\.dev)$/.test(host);
  return production && !framed && !(lovableDomain && (previewLabel || developmentLabel)) && !restrictedDomain && new URLSearchParams(search).get('sw') !== 'off';
}