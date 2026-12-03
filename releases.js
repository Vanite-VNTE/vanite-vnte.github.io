const organization = "Vanite-VNTE";
const version = "0.2.0";
const tag = "v" + version;
const github = "https://github.com/" + organization;
const api = "https://api.github.com";

async function readPublicJson(path) {
  const response = await fetch(api + path, {
    credentials: "omit",
    referrerPolicy: "no-referrer",
    headers: { Accept: "application/vnd.github+json" },
  });
  return response.ok ? response.json() : null;
}

async function loadKit(repository) {
  const release = await readPublicJson("/repos/" + organization + "/" + repository + "/releases/tags/" + tag);
  if (!release || release.draft || !release.published_at || release.tag_name !== tag) return null;

  const assets = new Set(release.assets.filter(asset => asset.state === "uploaded").map(asset => asset.name));
  const prefix = repository + "-" + version;
  const complete = assets.has("SHA256SUMS")
    && assets.has(prefix + "-windows-x86_64.zip")
    && assets.has(prefix + "-linux-x86_64.tar.gz");
  return complete ? { repository, assets } : null;
}

function addReleaseLink(label, url) {
  const list = document.getElementById("release-links");
  const item = document.createElement("li");
  const link = document.createElement("a");
  link.textContent = label;
  link.href = url;
  item.append(link);
  list.append(item);
  list.hidden = false;
}

async function documentUrl(file, kits, mayBePublic) {
  const kit = kits.find(item => item.assets.has(file));
  if (kit) return github + "/" + kit.repository + "/releases/download/" + tag + "/" + file;
  if (!mayBePublic("vanite-docs")) return null;
  const response = await fetch(api + "/repos/" + organization + "/vanite-docs/contents/" + file + "?ref=main", {
    method: "HEAD",
    credentials: "omit",
    referrerPolicy: "no-referrer",
  });
  return response.ok ? github + "/vanite-docs/blob/main/" + file : null;
}

async function showPublicRelease() {
  const repositories = await readPublicJson("/orgs/" + organization + "/repos?type=public&per_page=100");
  if (!Array.isArray(repositories)) return;
  const publicNames = new Set(repositories.map(repo => repo.name));
  const mayBePublic = name => publicNames.has(name) || repositories.length === 100;
  const candidates = ["vanite-node", "vanite-tools"].filter(mayBePublic);
  const results = await Promise.allSettled(candidates.map(loadKit));
  const kits = results.filter(result => result.status === "fulfilled" && result.value).map(result => result.value);
  if (kits.length === 0) return;

  document.getElementById("release-status").textContent =
    "Choose your Windows or Linux archive on the release page. Verify its SHA-256 against the accompanying SHA256SUMS file before running it.";
  for (const kit of kits) {
    const label = kit.repository === "vanite-node" ? "Node downloads" : "Miner, wallet and explorer downloads";
    addReleaseLink(label, github + "/" + kit.repository + "/releases/tag/" + tag);
    if (kit.repository === "vanite-tools") {
      const guide = document.getElementById("friend-guide");
      guide.href = github + "/vanite-tools/blob/" + tag + "/README.md#search-for-a-friend";
      guide.hidden = false;
    }
  }
  if (kits.length !== 2) return;

  const documents = [
    ["Whitepaper (PDF)", "Vanite-Whitepaper.pdf"],
    ["Protocol specification", "PROTOCOL.md"],
  ];
  const urls = await Promise.allSettled(documents.map(([, file]) => documentUrl(file, kits, mayBePublic)));
  urls.forEach((result, index) => {
    if (result.status === "fulfilled" && result.value) addReleaseLink(documents[index][0], result.value);
  });
}

// The page also provides an ordinary GitHub link when public metadata is unavailable.
showPublicRelease().catch(() => {});
