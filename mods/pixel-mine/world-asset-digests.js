// Match the exact installed PNG when the native filesystem sandbox denies binary reads.
export const SHIPPED_WORLD_DIGESTS = Object.freeze({
  'mods/pixel-mine/art/experimental/island-background/horizon.png': '08DD0BE2E4DC5638DFAE299B804E9BABBB790E5CBD07CD76CF736D9F822DBFC1',
  'mods/pixel-mine/art/experimental/island-background/ocean.png': '37CD8AF5503CE56E21A8853A533669BB35D3BE17468553629A800DF1ACCCBA57',
  'mods/pixel-mine/art/experimental/island-background/sky.png': 'CD1304CC68A454AF9FA58FDBDE5D6D0E42A0EB9A12BE301B7BD423C5B060CC4A',
  'mods/pixel-mine/art/experimental/island-occlusion/courtyard-west-sakura.png': 'DC1043E12B62DA7E79B2016C00C0429077D396CDF07153647F98DBD5B9C4972C',
  'mods/pixel-mine/art/experimental/island-occlusion/red-bridge-railing.png': 'C1DF64AF13DE035F0C0D5AF295BD2DE7DFFF0D1A3DCA4C6A400FFD9B7CE57242',
  'mods/pixel-mine/art/experimental/island-occlusion/torii-arch.png': '4B9F11D2D69411C4008EB2FC62B2750AC041CCA6A151C9B1E2FBF9255AEB9964',
  'mods/pixel-mine/art/experimental/island-occlusion/torii-left-pillar.png': 'A517A552D8870F27DA688045419E60414F27BA095BEE38B78694E6FB48164328',
  'mods/pixel-mine/art/experimental/island-occlusion/torii-right-pillar.png': '5F76D723E2D6EE579E7F436958FE38B6154B049BF6AB53A15DDC8739F1679B00',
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
