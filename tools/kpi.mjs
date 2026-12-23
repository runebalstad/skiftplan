#!/usr/bin/env node
// Henter og viser viktigste KPI-er for Skiftplan uten app-sporing:
// GitHub Releases-nedlastinger per plattform, repo-aktivitet og oppetid på skiftplan.runeball.no.

const REPO = 'runebalstad/skiftplan';
const SITE_ENDPOINTS = [
  'https://runeball.no/',
  'https://skiftplan.runeball.no/',
  'https://skiftplan.runeball.no/app/',
  'https://skiftplan.runeball.no/personvern/',
  'https://skiftplan.runeball.no/stats/',
  'https://skiftplan.runeball.no/stats/count.js',
];

function classifyPlatform(name) {
  if (/\.exe$/i.test(name)) return 'Windows';
  if (/\.apk$/i.test(name)) return 'Android';
  if (/\.ipa$/i.test(name)) return 'iPhone';
  if (/\.(deb|rpm|pkg\.tar\.zst|flatpak|AppImage|tar\.gz)$/i.test(name)) return 'Linux';
  return 'Annet';
}

async function fetchJson(url) {
  const res = await fetch(url, {
    headers: { 'User-Agent': 'skiftplan-kpi/1.0', Accept: 'application/vnd.github+json' },
  });
  if (!res.ok) throw new Error(`${url} -> HTTP ${res.status}`);
  return res.json();
}

async function checkEndpoint(url) {
  const start = Date.now();
  try {
    const res = await fetch(url, { method: 'GET', redirect: 'manual' });
    await res.body?.cancel();
    return { url, status: res.status, ms: Date.now() - start, ok: res.status >= 200 && res.status < 400 };
  } catch (err) {
    return { url, status: 0, ms: Date.now() - start, ok: false, error: err.message };
  }
}

async function main() {
  const asJson = process.argv.includes('--json');
  const [releases, repo, checks] = await Promise.all([
    fetchJson(`https://api.github.com/repos/${REPO}/releases`),
    fetchJson(`https://api.github.com/repos/${REPO}`),
    Promise.all(SITE_ENDPOINTS.map(checkEndpoint)),
  ]);

  const byPlatform = { Linux: 0, Windows: 0, Android: 0, iPhone: 0, Annet: 0 };
  const releaseSummaries = releases.map((rel) => {
    let total = 0;
    const assets = (rel.assets || []).map((a) => {
      const platform = classifyPlatform(a.name);
      if (platform !== 'Annet') {
        byPlatform[platform] += a.download_count;
        total += a.download_count;
      }
      return { name: a.name, platform, downloads: a.download_count };
    });
    return { tag: rel.tag_name, published_at: rel.published_at, downloads: total, assets };
  });

  const totalDownloads = Object.entries(byPlatform)
    .filter(([k]) => k !== 'Annet')
    .reduce((sum, [, v]) => sum + v, 0);

  const report = {
    generated_at: new Date().toISOString(),
    repo: {
      stars: repo.stargazers_count,
      forks: repo.forks_count,
      open_issues: repo.open_issues_count,
    },
    downloads: { total: totalDownloads, by_platform: byPlatform, releases: releaseSummaries },
    site_health: checks,
  };

  if (asJson) {
    console.log(JSON.stringify(report, null, 2));
    return;
  }

  console.log(`Skiftplan KPI (${report.generated_at.slice(0, 10)})`);
  console.log(`GitHub: ${report.repo.stars} stjerner, ${report.repo.forks} forks, ${report.repo.open_issues} åpne issues`);
  console.log(`\nNedlastinger (GitHub Releases, ekskl. SHA256SUMS): ${totalDownloads}`);
  for (const [plat, count] of Object.entries(byPlatform)) {
    if (plat === 'Annet') continue;
    console.log(`  - ${plat.padEnd(8)} ${count}`);
  }
  if (releaseSummaries[0]) {
    console.log(`\nSiste utgivelse (${releaseSummaries[0].tag}):`);
    for (const a of releaseSummaries[0].assets.filter((x) => x.platform !== 'Annet')) {
      console.log(`  - ${a.name.padEnd(36)} ${a.downloads}`);
    }
  }
  console.log('\nNettside (skiftplan.runeball.no):');
  for (const c of checks) {
    const tag = c.ok ? 'OK' : 'IKKE KLAR';
    console.log(`  - ${c.url.padEnd(42)} HTTP ${c.status} (${c.ms} ms) [${tag}]`);
  }
  console.log('\nManuelle konsoll-KPI-er (ikke tilgjengelig via API uten innlogging):');
  console.log('  - Google Play Console: lukket test (mål 12 testere i 14 dager), krasjfrie økter, aktive enheter');
  console.log('  - Microsoft Partner Center: Store-nedlastinger og krasj');
}

main().catch((err) => {
  console.error(`KPI-feil: ${err.message}`);
  process.exit(1);
});
