# sv

Everything you need to build a Svelte project, powered by [`sv`](https://github.com/sveltejs/cli).

## Creating a project

If you're seeing this, you've probably already done this step. Congrats!

```sh
# create a new project
npx sv create my-app
```

To recreate this project with the same configuration:

```sh
# recreate this project
npx sv@1.12.1 create --template minimal --types ts --add sveltekit-adapter="adapter:static" vitest="usages:unit" playwright="demo:no" --no-download-check --install npm .
```

## Adding features

Add features to your project with `sv add`:

```sh
npx sv add
```

For example, to add Tailwind CSS:

```sh
npx sv add tailwindcss
```

## Developing

Once you've created a project and installed dependencies with `npm install` (or `pnpm install` or `yarn`), start a development server:

```sh
npm run dev

# or start the server and open the app in a new browser tab
npm run dev -- --open
```

## Building

To create a production version of your app:

```sh
npm run build
```

You can preview the production build with `npm run preview`.

## Previews and releases

The [CI workflow](.github/workflows/ci.yml) tests every pull request, puts it online at `https://pr-NUMBER.moodtracker-39h.pages.dev`, and comments with screenshots of every screen next to the ones of `main`. One from a fork is only tested, because GitHub gives forks no secrets. A push to `main` is tested the same way and then goes live at https://moodtracker-39h.pages.dev.

It needs two repository secrets: `CLOUDFLARE_ACCOUNT_ID`, and `CLOUDFLARE_API_TOKEN` with the permission to edit Cloudflare Pages.

To deploy from your own computer, log in with the Cloudflare account that has the site:

```sh
npx wrangler login
npm run build
scripts/deploy.sh build moodtracker main
```
