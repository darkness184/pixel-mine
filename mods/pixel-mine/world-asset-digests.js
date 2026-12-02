// Match the exact installed PNG when the native filesystem sandbox denies binary reads.
export const SHIPPED_WORLD_DIGESTS = Object.freeze({
  'mods/pixel-mine/art/experimental/ferry-boat.png': '3265B5291ECD4D16ABFA710B666F596F68794E2E6AB970040196E4360034AAA0',
  'mods/pixel-mine/art/experimental/island-background/horizon.png': '366110641D93545A7FE6BAD6A974B021FBF39D69F774478FD3D7BA7FFA2215F0',
  'mods/pixel-mine/art/experimental/island-background/ocean.png': '4381CFB941648457307B455FF94D84F760BCD4B74DFF9E66540009D54AFC9C4B',
  'mods/pixel-mine/art/experimental/island-background/sky.png': '8AED41272FAEBBA9CA77A1962131284CCE47DBE51CAB81E0F2E2E18B25B37133',
  'mods/pixel-mine/art/experimental/island-occlusion/courtyard-west-sakura.png': '22F936D09181948B29D7AF8CE72F72E60B36C1F95BEB1CD61E7B8C4752E628E4',
  'mods/pixel-mine/art/experimental/island-occlusion/red-bridge-railing.png': '08EC9FDE6C47564A9D13398BBB8B47452C957D8574640E597793EFF6EC702991',
  'mods/pixel-mine/art/experimental/island-occlusion/torii-arch.png': 'D29CF370613B60575665F89339492F5365A044B48415A1D503839CE8C27D80A3',
  'mods/pixel-mine/art/experimental/island-occlusion/torii-left-pillar.png': 'C0F18A0ADB7490114E201DE3839FC33BE7B49602C0A948268163656687BCAABD',
  'mods/pixel-mine/art/experimental/island-occlusion/torii-right-pillar.png': '582227F1AC8F9FE0E4A37AB7576C38F65775C1F3218DC5A9E52F0A93CC12B7E8',
  'mods/pixel-mine/art/experimental/main-dock-water-patch.png': 'CB806332BAB276E4DA509FC0DCD116C578730499694DCEF7D6E8BDE3B2EAB823',
  'mods/pixel-mine/art/experimental/quiet-hideout-island.png': '371F6360D0E9AC8AF9FE5FC97AF015EE965708082D284567D0B92AF5A8B4AEED',
  'mods/pixel-mine/sprites/chibi/amber/interact.png': '09DB52E5E4B233BB2222F3A0D4927F90CBBD4A367957C7B8CA9386CA2032CDAC',
  'mods/pixel-mine/sprites/chibi/amber/walk.png': '7451BB6E38720360B6DBCB4E3F497EE6A9E2707748852112A9DC57F104C67D5A',
  'mods/pixel-mine/sprites/chibi/golden/interact.png': 'EACCD5CAD04804FECDF57A2B583BCEAE390BEB9AA7083E24AEBC75D4330E4C09',
  'mods/pixel-mine/sprites/chibi/golden/walk.png': 'BF0C164C5A618D75F0D463682C13301CD7A8F34BB7894763A5FEF66EC66EDA75',
  'mods/pixel-mine/sprites/chibi/lavender/interact.png': '7D2AB47077FF03392028E40ACD5130D32CE54B110DEDD373968D6C286820931C',
  'mods/pixel-mine/sprites/chibi/lavender/walk.png': 'AB2747996AC271E448704677D8E51768F5270CFBCD50AA02CD102502D237B79F',
  'mods/pixel-mine/sprites/chibi/luna-moon/interact.png': '0A08D7D563EDBA9C0FF5D53A20A9A43DF246731616263FE04FD7D5ADFB31BB8F',
  'mods/pixel-mine/sprites/chibi/luna-moon/walk.png': '91EDE70E0584EBB543DA0C8E5C2E8DD006529D0409112E94540A3C127679A112',
  'mods/pixel-mine/sprites/chibi/nao-star/interact.png': '2CA12D94DC01429D093E9BA2691E9A7B5C3F9D2390E0851C7250CE1DEA0DA16B',
  'mods/pixel-mine/sprites/chibi/nao-star/walk.png': 'D8B135625576C25FEBA19E728F0BF6F8E07E4A372133D9036E4B24FA2BFF0215',
  'mods/pixel-mine/sprites/chibi/prism-hanfu/interact.png': 'F9372264B0187DF1F638926DD0086820BD9AD6FD45A4458D5BC583784520F006',
  'mods/pixel-mine/sprites/chibi/prism-hanfu/walk.png': '1579BDD7899B06E14F5848C7406003697ED6E50F1CE1B38EC465D1DF142B6D94',
  'mods/pixel-mine/sprites/chibi/sakura/interact.png': 'E5EFDACA9663F0633B7BA23F3B0B1DE01B19A1466B9BC8D74BE73BD574949E20',
  'mods/pixel-mine/sprites/chibi/sakura/walk.png': 'A84596177B21D0062FB1F6CFC65E5982C4FBB728499B1D050F6D1A8549FCE5EE',
  'mods/pixel-mine/sprites/chibi/thunder/interact.png': '7EC903C7022C82F9C4DE2CA9C64DFD96D2870AB7531CE4A685984D1134604F4B',
  'mods/pixel-mine/sprites/chibi/thunder/walk.png': '18CE27E26B9B523AA07F1531A3BA699FEF61EE8611FE94CC55749F248EBB2732',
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
