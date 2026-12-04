/**
 * ============================================================================
 * Main Application Module (RoboPapiu Theme)
 * ============================================================================
 * Central entrypoint that imports, instantiates, and coordinates all theme
 * UI components and graphics subsystems:
 * 
 * 1. Dropdown: Multi-column mega-navigation dropdown menu.
 * 2. Gallery: Animated photo carousel with tab switching and progress indicator.
 * 3. Gears: High-DPI canvas-based rotating mechanical cogs.
 * 4. RunRender: Interactive 3D WebGL robot mesh renderer with drag inertia.
 */
import Dropdown from "./modules/dropdown.js";
import Gallery from "./modules/gallery.js";
import Gears from "./modules/gears.js";
import Responsive from "./modules/responsive.js";
import RunRender from "./modules/runrender.js";
import Alpine from '/node_modules/alpinejs/dist/module.esm.js';

/**
 * App class that manages and maintains references to all theme subsystems.
 */
export default class App {
    /**
     * Initializes each subsystem instance.
     */
    constructor() {
        // Initialize the multi-level navigation dropdown menu
        this.dropdown = new Dropdown();

        // Initialize the featured image and news slider
        this.gallery = new Gallery();

        // Initialize the canvas header gears animation
        this.gears = new Gears();

        // Initialize the 3D WebGL robot model viewer
        this.runRender = new RunRender();

        this.responsive = new Responsive();
    }
}

/**
 * Bootstraps the application once the DOM is ready.
 */
function initApp() {
    new App();
}

// Ensure the DOM is fully parsed before initializing UI components
if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initApp);
} else {
    initApp();
}
 
Alpine.start()