# Contributing to Tech in Nepal

Thank you for helping maintain this community directory. `README.md` is the source of truth for every listing, and the website is generated from it.

## Ways to contribute

### Edit on GitHub

1. Open [`README.md`](https://github.com/sparshrestha/tech-in-nepal/edit/main/README.md) in GitHub's editor.
2. Add, update or remove the entry in the appropriate category.
3. Keep the table of index and category headings unchanged unless your proposal adds a genuinely new category.
4. Describe why the change is needed and submit the pull request.

### Submit a request

To add a listing, fill in the [short form](https://tech-in-nepal.sparsh.dev/add/). It opens GitHub with your request filled in; sign in and tap **Create**. To update or remove a listing, or to propose a new category, use the [GitHub request form](https://github.com/sparshrestha/tech-in-nepal/issues/new?template=listing.yml).

1. A bot checks the request and comments with the exact README line it would add, change or remove, or with the problems to fix.
2. If it needs changes, edit the issue. The bot checks it again and updates its comment.
3. A maintainer comments `/approve`. The bot opens a pull request with the change to `README.md`. Once it is merged, the issue closes and the site redeploys.

For updates and removals, fill in **Existing listing URL** with the URL currently listed. Proposals for a new category are handled by a maintainer.

### Dead links

Links are checked every night. When one stays broken for 7 days, the bot opens a removal request labelled `dead-link`. A maintainer comments `/approve` to remove the listing or closes the issue to keep it. If the link recovers, the bot closes the issue.

## Listing format

Use one Markdown line per listing:

```markdown
- [Name](https://example.com/) - Short, factual and neutral description.
```

Descriptions should explain what the organization, product or resource does. Avoid slogans, unverifiable superlatives, keyword stuffing, calls to action and promotional pricing.

## Checklist

Before submitting, confirm that:

- The listing has a clear connection to Nepal's technology ecosystem.
- The URL is public, working, uses HTTPS when available and points to the primary source where possible.
- The same URL is not already listed.
- The listing is placed alphabetically by name within its category.
- The description is concise, factual and written in neutral language.

## Keep changes reviewable

Prefer one logical change per pull request. Related updates may be grouped, but avoid mixing catalog changes with unrelated formatting or generated-site changes.

Do not edit `_site`; it is generated during the build.

## Validate locally

The project requires Node.js 22 or newer. No dependency installation is currently needed.

```sh
npm test
npm run validate
npm run build
```

To find broken links and legacy HTTP redirects, run `npm run audit:http`. The site shows a red warning only on links that are clearly broken: a missing page, a missing domain or a wrong certificate.

CI runs the same catalog checks. A maintainer may edit a description for neutrality or ask for evidence of relevance before merging.

## Corrections and removals

Use the same pull-request or listing-request process for a correction, rebrand, broken URL or removal. Include a short explanation and a reliable source when the reason is not visible from the linked page.

## Badge

If your company, project, blog or community is listed in Tech in Nepal, you can optionally display a badge on your website or GitHub README.

<a href="https://github.com/sparshrestha/tech-in-nepal">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://tech-in-nepal.sparsh.dev/badge-dark.svg" />
    <img src="https://tech-in-nepal.sparsh.dev/badge-light.svg" alt="Listed on Tech in Nepal" width="180" height="44" />
  </picture>
</a>

**Markdown (light):**

```markdown
[![Listed on Tech in Nepal](https://tech-in-nepal.sparsh.dev/badge-light.svg)](https://github.com/sparshrestha/tech-in-nepal)
```

**Markdown (dark):**

```markdown
[![Listed on Tech in Nepal](https://tech-in-nepal.sparsh.dev/badge-dark.svg)](https://github.com/sparshrestha/tech-in-nepal)
```

**HTML (adapts to light and dark mode):**

```html
<a href="https://github.com/sparshrestha/tech-in-nepal" target="_blank" rel="noopener noreferrer">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://tech-in-nepal.sparsh.dev/badge-dark.svg" />
    <img src="https://tech-in-nepal.sparsh.dev/badge-light.svg" alt="Listed on Tech in Nepal" width="180" height="44" />
  </picture>
</a>
```

You can also link the badge directly to your listing on [tech-in-nepal.sparsh.dev](https://tech-in-nepal.sparsh.dev/).

## Contribution licensing

By submitting a contribution to this repository, you agree that:

* Source-code, test, configuration and automation contributions are licensed under the MIT License.
* Listing, documentation, description and other editorial-content contributions are licensed under the Creative Commons Attribution 4.0 International License.

You confirm that you created the submitted material or have the necessary rights to contribute it under the applicable license.
