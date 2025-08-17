# Advanced Graph View for Obsidian

This plugin adds a new, advanced graph view to Obsidian, transforming it from a simple map into a dynamic, interactive, and highly customizable workspace for exploring your thoughts.

It provides a high-performance, GPU-rendered view powered by Pixi.js, featuring a sophisticated force-directed layout, rich animations, and deep customization options. Discover hidden connections and gain new insights into your knowledge base.

![Advanced Graph Demo](assets/advanced-graph-demo.gif)

## Key Features

The core philosophy of this plugin is deep customization, allowing you to tune the graph's physics and visuals to perfectly match your needs.

### Advanced Physics & Layout Engine
- **Deep Customization:** Fine-tune the graph's behavior with in-graph sliders for repulsion strength, link force, link length, and center force. Advanced users can access even more parameters in the plugin settings.
- **Node Mass Attraction:** A unique gravity-like force that causes massive nodes (those with many backlinks) to attract other nodes within their cluster, naturally forming visible hubs around your most important concepts.
- **Adaptive Link Strength:** Links become stronger and pull nodes closer together based on the number of references between them, visually reinforcing strong relationships in your vault.

### Advanced Visuals & Theming
- **Hierarchical Coloring:** Go beyond a single color for your folders with advanced coloring modes that show the depth and relationship of your notes:
    - **Folder Blending:** Smoothly blends colors for nested folders.
    - **Concentric Circles:** Displays folder depth with elegant, colored rings.
    - **Radial Gradients:** Uses beautiful gradients to visualize note hierarchy.
- **Customizable Node Sizing:** Control how node size scales with the number of backlinks. You can adjust the growth rate to make hubs stand out more or less prominently.
- **Advanced Hover Effects:** An elegant hover effect that highlights the selected node and its direct connections, while dimming the rest of the graph and animating pulses along links to show the direction of relationships.

## How It Works

This plugin introduces a new `ItemView` to Obsidian. It uses `graphology` to build a robust graph data structure from your vault's metadata and `Pixi.js` to render it on a high-performance `<canvas>` element. All physics are calculated in real-time to provide a fluid, dynamic experience.

## Installation

> [!important]
> This plugin is not yet available in the official Community Plugins store. Please follow the manual installation instructions below.

### Manual Installation

1.  Download the `main.js`, `styles.css`, and `manifest.json` files from the [latest release](https://github.com/your-repo/obsidian-advanced-graph/releases).
2.  Navigate to your vault's plugin folder: `YourVault/.obsidian/plugins/`.
3.  Create a new folder named `obsidian-advanced-graph`.
4.  Copy the downloaded files into this new folder.
5.  Reload Obsidian (Ctrl/Cmd + R).
6.  Enable the plugin in the "Community Plugins" tab in your Obsidian settings.

## Usage

1.  Click the **git-fork icon** in the left sidebar (ribbon) to open the Advanced Graph.
2.  Alternatively, open the Command Palette (Ctrl/Cmd + P) and search for "Open Advanced Graph".
3.  A new tab will open with the advanced graph view.
4.  Click the gear icon (⚙️) in the top-right corner of the graph to open the settings panel and customize the view to your liking.

## Roadmap & Feedback

This plugin is under active development, and user feedback is highly welcome! If you have a feature request or encounter a bug, please [open an issue on GitHub](https://github.com/heraghon/obsidian-advanced-graph/issues).

---


## Acknowledgements

-   **Pixi.js:** For the powerful and fast rendering engine.
-   **Graphology:** For the robust graph data structures.
-   **Obsidian API:** For providing the tools to build plugins for this amazing app.
