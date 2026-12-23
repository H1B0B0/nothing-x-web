import { catalogue, profile } from "../../src/device/models.ts"
import { photo, thumbnail } from "../../src/device/images.ts"
import { finishes } from "../../src/device/variants.ts"
import { copy } from "./copy.mjs"
import { platforms } from "./platforms.mjs"

const site = "https://nothing-x.com"
const arrow = `<svg width="16" height="16" class="inline shrink-0" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" viewBox="0 0 16 16"><path d="M3 13 13 3M4 3h9v9"/></svg>`
const devices = catalogue.map(({ name, models }) => {
  const title = name.startsWith("CMF") ? name : "Nothing " + name
  const slug = title.toLowerCase().replace(/[()]/g, "").replaceAll(" ", "-")
  return { title, models, id: models[0], path: `/devices/${slug}/` }
})
const platformList = Object.entries(platforms)
const routes = new Map([
  ["/devices/", {}],
  ...devices.map((device) => [device.path, { device }]),
  ...platformList.map(([slug, platform]) => [`/${slug}/`, { platform }]),
])
export const paths = [...routes.keys()].flatMap((path) => [path, "/fr" + path])
const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${["/", ...paths].map((path) => `  <url><loc>${site}${path}</loc></url>`).join("\n")}
</urlset>
`

// No values from the request enter the markup. Only exact routes from the
// catalogue are accepted, with copy and assets bundled at build time.
export function renderGuide(path, styleTag) {
  if (path === "/sitemap.xml") return sitemap
  const fr = path.startsWith("/fr/")
  const prefix = fr ? "/fr" : ""
  const route = path.slice(prefix.length)
  const entry = routes.get(route)
  if (!entry) return
  const { device, platform } = entry
  const lang = fr ? "fr" : "en"
  const local = (english, french) => (fr ? french : english)
  const label = local("Device guides", "Guides des appareils")
  const platformTitle = local("Set up by platform", "Installation par plateforme")
  const indexTitle = local("Nothing and CMF audio guides", "Guides audio Nothing et CMF")
  const name =
    device?.title ?? (platform ? "Nothing X Web " + local("on ", "sur ") + platform.name : indexTitle)
  const title = device
    ? name +
      local(" on Mac, Windows & Android | Nothing X Web", " sur Mac, Windows et Android | Nothing X Web")
    : platform
      ? name + local(" | Bluetooth setup and controls", " | Connexion et réglages Bluetooth")
      : indexTitle + " | Nothing X Web"
  const platformCopy = platform?.[lang]
  const [intro, question, answer] = device
    ? copy[device.id][lang]
    : [
        platformCopy?.intro ??
          local(
            "Find your earbuds, headphones or neckband by model code and see which controls to expect before connecting.",
            "Repérez vos écouteurs, votre casque ou votre tour de cou par référence et consultez les commandes prévues avant la connexion.",
          ),
        platformCopy?.question,
        platformCopy?.answer,
      ]
  const image = device ? photo(device.id) : "/share.jpg"
  const breadcrumbs = [
    ["Nothing X Web", "/"],
    ...(device ? [[label, prefix + "/devices/"]] : []),
    [name, path],
  ]
  const structured = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": device || platform ? "WebPage" : "CollectionPage",
        url: site + path,
        name: title,
        description: intro,
        inLanguage: lang,
        image: site + image,
        isPartOf: { "@type": "WebSite", name: "Nothing X Web", url: site + "/" },
        ...(device && { about: { "@type": "Thing", name, image: site + image } }),
        ...(platform && {
          about: {
            "@type": "WebApplication",
            name: "Nothing X Web",
            url: site + "/",
            operatingSystem: platform.name === "Mac" ? "macOS" : platform.name,
            applicationCategory: "UtilitiesApplication",
          },
        }),
      },
      {
        "@type": "BreadcrumbList",
        itemListElement: breadcrumbs.map(([text, url], index) => ({
          "@type": "ListItem",
          position: index + 1,
          name: text,
          item: site + url,
        })),
      },
    ],
  }

  function hero() {
    const action = device
      ? local("Connect ", "Connecter ") + name
      : local("Open the app", "Ouvrir l’application")
    const link = "/#model" + (device ? "=" + device.id : "")
    return `
      <section class="grid items-center gap-8 pb-9 md:grid-cols-2 md:gap-12 md:pb-14">
        <div>
          <div class="flex items-center gap-2 font-mono text-xs uppercase tracking-widest text-soft">
            <span class="size-2 rounded-full bg-accent"></span>
            ${device ? device.models.join(" / ") : local("Setup guide", "Guide de connexion")}
          </div>
          <h1 class="my-5 text-4xl font-medium tracking-tighter text-pretty sm:text-5xl lg:text-6xl">${name}</h1>
          <p class="max-w-lg leading-relaxed text-soft sm:text-lg">${intro}</p>
          <a class="pill mt-7 inline-flex items-center gap-4 bg-ink text-page hover:bg-neutral-300" href="${link}">${action}${arrow}</a>
        </div>
        <div class="product relative isolate grid h-56 place-items-center overflow-hidden rounded-[32px] sm:h-80 lg:h-96">
          <div class="dots absolute inset-0 -z-10"></div>
          ${
            device
              ? `<img class="h-44 max-w-[85%] object-contain drop-shadow-xl sm:h-64 lg:h-76" alt="${name}" src="${image}" fetchpriority="high">`
              : `<img class="absolute h-4/5 w-3/5 -rotate-12 object-contain drop-shadow-xl" src="${photo("B170")}" alt="Nothing Headphone (1)">
               <img class="absolute bottom-[12%] left-[12%] h-1/3 w-1/4 -rotate-12 object-contain drop-shadow-xl" src="${photo("B172")}" alt="CMF Buds Pro 2">
               <img class="absolute right-[10%] top-[14%] h-1/3 w-1/4 rotate-12 object-contain drop-shadow-xl" src="${photo("B173")}" alt="Nothing Ear (3)">`
          }
        </div>
      </section>`
  }

  function deviceList() {
    return `<div class="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
      ${devices
        .map(
          ({ title, path, id, models }) => `
        <a class="group flex flex-col items-center rounded-3xl bg-panel px-3 py-5 text-center hover:bg-tile" href="${prefix + path}">
          <img alt="" loading="lazy" class="mb-4 h-24 w-32 max-w-full object-contain motion-safe:transition-transform group-hover:scale-105 sm:h-32" src="${thumbnail(id)}">
          <span class="mb-1 text-sm font-medium text-balance sm:text-base">${title}</span>
          <span class="mt-auto font-mono text-xs text-soft">${models.join(" / ")}</span>
        </a>`,
        )
        .join("")}</div>`
  }

  function colours() {
    return `<section class="mt-7 border-t border-soft/20 pt-5">
      <h3 class="font-medium">${local("Colours recognised by Fast Pair", "Coloris reconnus par Fast Pair")}</h3>
      <ul class="mt-4 flex flex-wrap gap-3">${finishes(device.models)
        .map(
          ({ image, color, key }) =>
            `<li class="w-16 text-center text-xs text-soft">
          <img alt="" class="mb-1 size-16 rounded-2xl bg-tile object-contain p-2" src="${image}" loading="lazy">
          ${local(key[0].toUpperCase() + key.slice(1), color)}
        </li>`,
        )
        .join("")}</ul>
      <p class="mt-4 text-sm leading-relaxed text-soft">${local(
        "To detect the finish, choose Ajouter un appareil then Détecter par Bluetooth. Your device must report a known Fast Pair ID.",
        "Pour identifier le coloris, choisissez Ajouter un appareil puis Détecter par Bluetooth. L’appareil doit transmettre un identifiant Fast Pair connu.",
      )}</p>
    </section>`
  }

  function connection() {
    const stores = device && profile(device.id).essentialStores
    if (stores)
      return `<section class="card">
      <h2 class="title">${local("Set up Ear (note)", "Configurer les Ear (note)")}</h2>
      <p class="mt-4 leading-relaxed text-soft">${local(
        "Use Essential on your phone to pair the case and manage voice notes. Keep the existing pairing to protect recordings on the case.",
        "Sur votre téléphone, utilisez Essential pour associer le boîtier et gérer vos notes vocales. Conservez l’association existante pour protéger les enregistrements du boîtier.",
      )}</p>
      <div class="mt-4 flex flex-wrap gap-2">${stores.map(([label, url]) => `<a class="pill" href="${url}" rel="noreferrer">${label} ${arrow}</a>`).join("")}</div>
      ${colours()}
    </section>`
    const steps = platform
      ? [
          platformCopy.pair,
          platformCopy.browser,
          local(
            "Choose Ajouter un appareil, select your model, then choose Connecter. Confirm the same device in the browser window.",
            "Choisissez Ajouter un appareil, sélectionnez le modèle puis cliquez sur Connecter. Confirmez le même appareil dans le navigateur.",
          ),
          platformCopy.install,
        ]
      : [
          local(
            `Pair ${name} in the Bluetooth settings of your Mac, Windows PC or Android phone.`,
            `Associez ${name} dans les réglages Bluetooth de votre Mac, PC Windows ou téléphone Android.`,
          ),
          local(
            "Use a recent Chrome browser (138 or newer on Android) or Edge on desktop. Select the connection button above to open the matching profile.",
            "Utilisez Chrome à jour (138 ou plus récent sur Android) ou Edge sur ordinateur. Le bouton ci-dessus ouvre le profil de ce modèle.",
          ),
          ...(device.models.length > 1
            ? [
                local(
                  `For the ${device.models[1]} revision, use the button below or search for the code in the device list.`,
                  `Pour la révision ${device.models[1]}, utilisez le bouton ci-dessous ou cherchez le code dans la liste des appareils.`,
                ),
              ]
            : []),
          local(
            "Choose Connecter, then allow the device in the browser. The dashboard opens after the first valid response.",
            "Cliquez sur Connecter et autorisez le bon appareil dans le navigateur. Le tableau de bord s’ouvre après la première réponse valide.",
          ),
        ]
    return `<section class="card">
      <h2 class="title">${platform ? local("Pair and install", "Jumelage et installation") : local("Connect over Bluetooth", "Connexion Bluetooth")}</h2>
      <ol class="mt-6 space-y-5">${steps
        .map(
          (step, i) => `<li class="flex gap-4 text-sm leading-relaxed sm:text-base">
        <span class="grid size-8 shrink-0 place-items-center rounded-full bg-tile font-mono text-xs">0${i + 1}</span><p class="pt-1">${step}</p></li>`,
        )
        .join("")}</ol>
      ${
        device?.models
          .slice(1)
          .map(
            (code) =>
              `<a class="pill mt-4 inline-block" href="/#model=${code}">${local("Connect", "Connecter")} ${code} ${arrow}</a>`,
          )
          .join("") ?? ""
      }
      ${device ? colours() : ""}
    </section>`
  }

  function controls() {
    const p = profile(device.id)
    const en = {
      Voix: "Voice",
      Équilibré: "Balanced",
      Basses: "Bass",
      Aigus: "Treble",
      Électro: "Electronic",
      Classique: "Classical",
    }
    const levels = local(
      ["High", "Medium", "Low", "Adaptive"],
      ["Élevé", "Moyen", "Faible", "Adaptatif"],
    )
    if (p.readOnly)
      return `<section class="card"><h2 class="title">${local("Experimental profile", "Profil expérimental")}</h2><p class="mt-4 text-soft">${local("Battery and firmware requests only. Web Serial support is unconfirmed on this product.", "Seules la batterie et la version du firmware sont demandées. La prise en charge du port série reste à confirmer sur ce produit.")}</p></section>`
    const options = [
      [
        local("Battery", "Batterie"),
        p.batteryIds.length === 1
          ? local("Single gauge", "Une jauge")
          : local("Left, right, case", "Gauche, droite, boîtier"),
      ],
      [
        local("Equaliser", "Égaliseur"),
        p.presets.map((preset) => (fr ? preset : (en[preset] ?? preset))).join(", "),
      ],
      [
        local("Noise cancellation", "Réduction du bruit"),
        p.anc
          ? p.levels.map((id) => levels[id - 1]).join(", ")
          : local("Unavailable in this profile", "Indisponible sur ce profil"),
      ],
      [
        local("Settings", "Réglages"),
        [
          local("Low latency", "Faible latence"),
          p.bassSteps && local("Bass boost", "Boost Bass"),
          p.inEar && local("Wear detection", "Détection de port"),
          p.dual && local("Dual connection", "Double connexion"),
          p.superMic && local("Super Mic and walkie-talkie", "Super Mic et mode talkie-walkie"),
          device.id === "B181" && local("Case LEDs", "LED du boîtier"),
          Object.keys(p.slots).length > 0 && local("Earbud gestures", "Gestes des écouteurs"),
          Object.keys(p.caseSlots).length > 0 && local("Case controls", "Commandes du boîtier"),
        ]
          .filter(Boolean)
          .join(" · "),
      ],
    ]
    return `<section class="card">
      <h2 class="title">${local("Controls by profile", "Commandes du profil")}</h2>
      <dl class="my-4 divide-y divide-soft/20">${options
        .map(
          ([key, value]) => `<div class="py-3">
        <dt class="text-sm text-soft">${key}</dt><dd class="mt-1">${value}</dd></div>`,
        )
        .join("")}</dl>
      <p class="text-sm leading-relaxed text-soft">${local("Actual availability depends on firmware. A dash means the device has not reported a value.", "Les réglages disponibles dépendent du firmware. Un tiret indique une valeur non communiquée.")}</p>
    </section>`
  }

  function faq() {
    const questions = [
      [question, answer],
      [
        local("Can I use the app without an account?", "Puis-je utiliser l’application sans compte ?"),
        local(
          "Yes. Your browser sends commands directly over Bluetooth. The app keeps preferences and the last confirmed profile locally.",
          "Oui. Votre navigateur envoie directement les commandes par Bluetooth. Les préférences et le dernier profil confirmé restent en local.",
        ),
      ],
      [
        local("What if the connection times out?", "Que faire si la connexion expire ?"),
        local(
          "Close other control apps and extra tabs. Reconnect in the system Bluetooth settings, then choose Resélectionner dans le navigateur to select the port again.",
          "Fermez les autres applications de contrôle et les onglets en double. Rétablissez la connexion Bluetooth dans le système puis choisissez Resélectionner dans le navigateur.",
        ),
      ],
    ]
    return `<section class="card">
      <h2 class="title mb-3">${local("Common questions", "Questions fréquentes")}</h2>
      <div class="divide-y divide-soft/20">${questions
        .map(
          ([q, a], i) => `<details class="group py-4" ${i === 0 ? "open" : ""}>
        <summary class="flex cursor-pointer items-center justify-between gap-5 font-medium">${q}<span class="text-xl text-soft group-open:rotate-45" aria-hidden="true">+</span></summary>
        <p class="mt-3 max-w-3xl leading-relaxed text-soft">${a}</p>
      </details>`,
        )
        .join("")}</div>
    </section>`
  }

  function platformNav() {
    return `<nav class="mt-8" aria-label="${platformTitle}">
      <h2 class="title mb-4">${platformTitle}</h2>
      <div class="grid grid-cols-2 gap-3 sm:grid-cols-4">
      ${platformList
        .filter(([, os]) => os !== platform)
        .map(
          ([slug, os]) => `
        <a class="row rounded-3xl bg-panel px-3 py-5 text-sm hover:bg-tile sm:px-5 sm:text-base" href="${prefix}/${slug}/">${os.name}${arrow}</a>`,
        )
        .join("")}
      ${platform ? `<a class="row rounded-3xl bg-panel px-3 py-5 text-sm hover:bg-tile sm:px-5 sm:text-base" href="${prefix}/devices/">${label}${arrow}</a>` : ""}
      </div>
    </nav>`
  }

  function content() {
    if (!device && !platform)
      return `
      <h1 class="text-4xl font-medium tracking-tighter text-balance sm:text-5xl">${name}</h1>
      <p class="mt-4 max-w-2xl leading-relaxed text-soft">${intro}</p>${deviceList()}${platformNav()}`
    return `${hero()}
      <div class="grid gap-4 lg:grid-cols-2">
        ${connection()}
        ${device ? controls() : faq()}
        ${
          platformCopy?.menu
            ? `<section class="card lg:col-span-2">
           <h2 class="title">${local("Floating controls", "Commandes flottantes")}</h2>
           <p class="mt-3 max-w-3xl leading-relaxed text-soft">${platformCopy.menu}</p>
           <a class="pill mt-5 inline-block" href="/#quick">${local("Quick controls", "Menu rapide")} ${arrow}</a></section>`
            : ""
        }
        ${device ? `<div class="lg:col-span-2">${faq()}</div>` : ""}
      </div>
      ${platformNav()}
      ${platform ? `<h2 class="title mt-9">${label}</h2>${deviceList()}` : ""}`
  }

  return `<!doctype html>
<html lang="${lang}">
<head>
  <meta charset="utf-8">
  <meta http-equiv="Content-Security-Policy" content="default-src 'self'; script-src 'none'; connect-src 'none'; base-uri 'none'; form-action 'none'; object-src 'none'; frame-src 'none'">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="theme-color" content="#0b0b0c">
  <title>${title.replaceAll("&", "&amp;")}</title>
  <meta name="description" content="${intro}">
  <link rel="canonical" href="${site + path}">
  <link rel="alternate" hreflang="en" href="${site + route}">
  <link rel="alternate" hreflang="fr" href="${site}/fr${route}">
  <link rel="alternate" hreflang="x-default" href="${site + route}">
  <meta property="og:url" content="${site + path}">
  <meta property="og:type" content="website">
  <meta property="og:locale" content="${local("en_US", "fr_FR")}">
  <meta property="og:site_name" content="Nothing X Web">
  <meta property="og:title" content="${title.replaceAll("&", "&amp;")}">
  <meta property="og:description" content="${intro}">
  <meta property="og:image" content="${site + image}">
  <meta property="og:image:alt" content="${name}">
  <meta name="twitter:card" content="summary_large_image">
  <link rel="icon" href="/icon.svg">
  ${styleTag}
  <script type="application/ld+json">${JSON.stringify(structured).replaceAll("<", "\\u003c")}</script>
</head>
<body>
<div class="mx-auto max-w-[1192px] px-4 sm:px-8">
  <header class="row h-20 sm:h-24">
    <a class="flex items-center gap-2 font-medium tracking-tight sm:text-lg" href="/"><img src="/icon.svg" width="36" height="36" alt="">Nothing X Web</a>
    <a class="pill bg-panel px-3 font-mono sm:px-5" href="${fr ? "" : "/fr"}${route}" lang="${local("fr", "en")}" hreflang="${local("fr", "en")}">${local("Français", "English")}</a>
  </header>
  <nav class="mb-6 flex flex-wrap gap-2 text-xs text-soft sm:text-sm" aria-label="${local("Breadcrumbs", "Fil d’Ariane")}">
    ${breadcrumbs.map(([text, href]) => (href === path ? `<span aria-current="page">${text}</span>` : `<a class="hover:text-ink" href="${href}">${text}</a>`)).join('<span aria-hidden="true">/</span>')}
  </nav>
  <main>${content()}</main>
  <footer class="row mt-12 flex-wrap border-t border-soft/20 py-8 text-sm text-soft">
    <p>${local("Independent community project, unaffiliated with Nothing.", "Projet communautaire indépendant, sans affiliation avec Nothing.")}</p>
    <a class="underline" href="https://github.com/H1B0B0/nothing-x-web">GitHub ${arrow}</a>
  </footer>
</div>
</body>
</html>`
}
