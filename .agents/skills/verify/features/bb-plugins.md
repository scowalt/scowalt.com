# bb Plugins

`/bb` lists the bb plugins Scott built or patched, in two groups: `Built by me` and `Forks I maintain`. Each card opens the plugin's GitHub repository in a new tab, and a fork shows a `Fork of <upstream>` credit link. The last card on `/projects` links to it. A `← Home` link returns to the landing page.

## Sub-features

- `bb-render`: the page returns 200 with the title `bb Plugins - Scott Walters` and no robots meta tag.
- `bb-order`: the h3 plugin names appear grouped (`built`, then `fork`) and sorted by the `order` field in `src/content/bb-plugins.json`.
- `bb-links`: each card's `href` is the plugin's `repo`, with `target="_blank"` and `rel="noopener noreferrer"`.
- `bb-art`: each card shows `public/images/bb-plugins/<id>.svg` as a decorative image (`alt=""`).
- `bb-fork-credit`: each plugin with `forkOf` shows a link named `forkOf.name` that points to `forkOf.url`.
- `bb-projects-card`: the `bb Plugins` card on `/projects` opens `/bb`.
- `bb-home`: `← Home` returns to `/`.

## How to get to it (user POV)

- Open `/projects` and choose the `bb Plugins` card, or open `https://scowalt.com/bb` directly.

## Driving it with drive.mjs

Preconditions:

- The site is launched in `preview` mode, and doctor passes.

- **Open the page.** Visit `/bb`. The response is 200, the title matches, and there is no robots meta tag.
- **Check the list.** The h3 texts equal the `name` fields from `src/content/bb-plugins.json`, grouped `built` then `fork`, each sorted by `order`.
- **Check links.** Each `a.plugin` card has the plugin's `repo` as its `href` and opens in a new tab. Each card's image loads. Each fork credit links to `forkOf.url`.
- **Come in from Projects.** Visit `/projects` and choose the `bb Plugins` card. The h1 is `bb Plugins`.
- **Go home.** Screenshot `bb-plugins-01-bb-plugins.png`, choose `← Home`. The h1 is `Scott Walters`.
- **Run it.** `bun .agents/skills/verify/scripts/drive.mjs bb-plugins`.

## Gotchas

- The list lives in `src/content/bb-plugins.json`, loaded by the `bbPlugins` collection in `src/content.config.ts`. A JSON entry that fails the schema (for example, a `repo` that is not a URL) fails the build, not the journey.
- A new plugin needs an SVG named after its `id` in `public/images/bb-plugins/`; without one, its card shows a broken image and the journey fails on the 404.
- `getCollection` returns entries sorted by `id`, not in file order. The page sorts by `order`; a missing or duplicate `order` changes what visitors see.
