// Match the exact installed PNG when the native filesystem sandbox denies binary reads.
export const SHIPPED_WORLD_DIGESTS = Object.freeze({
  'mods/pixel-mine/art/experimental/island-background/horizon.png': '366110641D93545A7FE6BAD6A974B021FBF39D69F774478FD3D7BA7FFA2215F0',
  'mods/pixel-mine/art/experimental/island-background/ocean.png': '4381CFB941648457307B455FF94D84F760BCD4B74DFF9E66540009D54AFC9C4B',
  'mods/pixel-mine/art/experimental/island-background/sky.png': '8AED41272FAEBBA9CA77A1962131284CCE47DBE51CAB81E0F2E2E18B25B37133',
  'mods/pixel-mine/art/experimental/island-occlusion/courtyard-west-sakura.png': '234E82DC2007DDCCDF291F13AD790851354BE7DC2A7A0AF113099C5F48704697',
  'mods/pixel-mine/art/experimental/island-occlusion/red-bridge-railing.png': '47828135C1A93851D2CE82CA51247639A6BD12F28E590FF9DC126EBC22F304B2',
  'mods/pixel-mine/art/experimental/island-occlusion/torii-arch.png': 'A2AE8952E23CF7557EB46DA8B0D42B41A740C783A6B6D06892B53FAF86533007',
  'mods/pixel-mine/art/experimental/island-occlusion/torii-left-pillar.png': '6431DBE8A64F2B613377694AE67564358C9ED71F527FB1BC01C1C80438C52837',
  'mods/pixel-mine/art/experimental/island-occlusion/torii-right-pillar.png': '5408227BFB1D4A695B660E1DF891A213C89F6BBB45A0307DF5637DD4E2435F92',
  'mods/pixel-mine/sprites/chibi/amber/walk.png': 'CC81477170717913DE4C2C955C8D526D8E80D37159E21967DCB5365335AD319B',
  'mods/pixel-mine/sprites/chibi/golden/walk.png': 'BF0C164C5A618D75F0D463682C13301CD7A8F34BB7894763A5FEF66EC66EDA75',
  'mods/pixel-mine/sprites/chibi/lavender/walk.png': 'DB2F2B27D94341F1C04725A9B001470F316D74AD54080EB56E027C95BD44493D',
  'mods/pixel-mine/sprites/chibi/luna-moon/walk.png': '0E216E3E06C87D2E2028EFB8C82AACECD56B8B1550D4852A0F291FD95C93BBA9',
  'mods/pixel-mine/sprites/chibi/nao-star/walk.png': '218439ED6DED1C0CD96C2872C56796E4E5E3A30B115E2755CDB8C1EE566FBFF1',
  'mods/pixel-mine/sprites/chibi/prism-hanfu/walk.png': '1579BDD7899B06E14F5848C7406003697ED6E50F1CE1B38EC465D1DF142B6D94',
  'mods/pixel-mine/sprites/chibi/sakura/walk.png': '514D1A43E437683D0343E3AB7E509CFAA6CBA8828978C92C4BC188358215C59A',
  'mods/pixel-mine/sprites/chibi/thunder/walk.png': '76C335585DB6DB87C6D715F8F2DE8D88A23D307C233A208C2C068AFF9E516153',
});


export function windowsWorldDigestCommand() {
  // Only paths from the immutable runtime allowlist are interpolated.
  const paths = Object.keys(SHIPPED_WORLD_DIGESTS).map(path => "'" + path + "'").join(',');
  return "$hashes = @{}; foreach ($path in " + paths + ") {" +
    " if (Test-Path -LiteralPath $path -PathType Leaf) { $hashes[$path] = (Get-FileHash -LiteralPath $path).Hash } };" +
    " ConvertTo-Json -InputObject $hashes -Compress";
}

export async function recoverIslandAssets(load, specs, read, getDigests, warn = message => console.warn(message)) {
  const verified = await load(read, () => {}, specs);
  if (verified.size === specs.length) return verified;
  let hashes;
  try { hashes = await getDigests?.(); } catch {}
  for (const { id, asset } of specs) {
    if (verified.has(id)) continue;
    const expected = SHIPPED_WORLD_DIGESTS[asset];
    const actual = hashes?.[asset];
    if (expected && typeof actual === 'string' && actual.toUpperCase() === expected) verified.add(id);
    else warn('Pixel Mine island asset unavailable for ' + id + '. Using the existing rendering fallback.');
  }
  return verified;
}
