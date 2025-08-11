# Enhanced Graph View Plugin

This plugin enhances Obsidian's graph view by customizing how nodes and edges are displayed based on link relationships.

## Features

- **Dynamic Node Sizing**: Nodes become larger based on the number of incoming links (backlinks) they receive
- **Edge Thickness**: Connections between nodes get thicker when there are multiple links between the same pair of notes
- **Real-time Updates**: Automatically updates the graph visualization when your vault changes
- **Customizable Settings**: Adjust minimum/maximum sizes, update intervals, and toggle features
- **Smooth Animations**: CSS transitions for smooth visual changes

## How It Works

The plugin analyzes your vault's link structure to:

1. **Count Incoming Links**: For each note, count how many other notes link to it
2. **Track Connection Frequency**: Count multiple links between the same pair of notes
3. **Apply Visual Scaling**: Scale node sizes and edge thickness based on these metrics
4. **Update Dynamically**: Refresh the analysis when files are created, modified, or deleted

## Installation

### Manual Installation

1. Copy the `main.js`, `styles.css`, and `manifest.json` files to your vault's plugin folder: `VaultFolder/.obsidian/plugins/enhanced-graph-view/`
2. Reload Obsidian or restart the application
3. Enable the "Enhanced Graph View" plugin in Settings → Community Plugins

### Development Installation

1. Clone this repository to your vault's plugins folder: `VaultFolder/.obsidian/plugins/enhanced-graph-view/`
2. Run `bun install` to install dependencies
3. Run `bun run dev` for development mode or `bun run build` for production
4. Reload Obsidian and enable the plugin

## Usage

1. **Enable the Plugin**: Go to Settings → Enhanced Graph View and toggle "Enable Enhanced Graph View"
2. **Open Graph View**: Use Obsidian's graph view (Ctrl/Cmd + G)
3. **Customize Settings**: Adjust node sizes, edge thickness, and update intervals in the plugin settings

## Commands

- **Toggle Enhanced Graph View**: Quickly enable/disable the enhanced features
- **Refresh Graph Analysis**: Manually trigger a refresh of the link analysis

## Settings

### Node Sizing
- **Minimum Node Size**: Base size for nodes with few incoming links (4-16px)
- **Maximum Node Size**: Maximum size for highly connected nodes (16-48px)

### Edge Thickness
- **Minimum Edge Width**: Thickness for single connections (0.5-4px)
- **Maximum Edge Width**: Thickness for multiple connections (4-16px)

### Performance
- **Update Interval**: How often to refresh analysis in milliseconds (minimum 500ms)
- **Manual Refresh**: Button to immediately update the graph analysis

## Releasing new releases

- Update your `manifest.json` with your new version number, such as `1.0.1`, and the minimum Obsidian version required for your latest release.
- Update your `versions.json` file with `"new-plugin-version": "minimum-obsidian-version"` so older versions of Obsidian can download an older version of your plugin that's compatible.
- Create new GitHub release using your new version number as the "Tag version". Use the exact version number, don't include a prefix `v`. See here for an example: https://github.com/obsidianmd/obsidian-sample-plugin/releases
- Upload the files `manifest.json`, `main.js`, `styles.css` as binary attachments. Note: The manifest.json file must be in two places, first the root path of your repository and also in the release.
- Publish the release.

> You can simplify the version bump process by running `bun version patch`, `bun version minor` or `bun version major` after updating `minAppVersion` manually in `manifest.json`.
> The command will bump version in `manifest.json` and `package.json`, and add the entry for the new version to `versions.json`

## Adding your plugin to the community plugin list

- Check the [plugin guidelines](https://docs.obsidian.md/Plugins/Releasing/Plugin+guidelines).
- Publish an initial version.
- Make sure you have a `README.md` file in the root of your repo.
- Make a pull request at https://github.com/obsidianmd/obsidian-releases to add your plugin.

## How to use

- Clone this repo.
- Make sure your NodeJS is at least v16 (`node --version`).
- `bun i` to install dependencies.
- `bun run dev` to start compilation in watch mode.

## Manually installing the plugin

- Copy over `main.js`, `styles.css`, `manifest.json` to your vault `VaultFolder/.obsidian/plugins/your-plugin-id/`.

## Improve code quality with eslint (optional)
- [ESLint](https://eslint.org/) is a tool that analyzes your code to quickly find problems. You can run ESLint against your plugin to find common bugs and ways to improve your code. 
- To use eslint with this project, make sure to install eslint from terminal:
  - `bun install -g eslint`
- To use eslint to analyze this project use this command:
  - `eslint main.ts`
  - eslint will then create a report with suggestions for code improvement by file and line number.
- If your source code is in a folder, such as `src`, you can use eslint with this command to analyze all files in that folder:
  - `eslint .\src\`

## Funding URL

You can include funding URLs where people who use your plugin can financially support it.

The simple way is to set the `fundingUrl` field to your link in your `manifest.json` file:

```json
{
    "fundingUrl": "https://buymeacoffee.com"
}
```

If you have multiple URLs, you can also do:

```json
{
    "fundingUrl": {
        "Buy Me a Coffee": "https://buymeacoffee.com",
        "GitHub Sponsor": "https://github.com/sponsors",
        "Patreon": "https://www.patreon.com/"
    }
}
```

## API Documentation

See https://github.com/obsidianmd/obsidian-api
